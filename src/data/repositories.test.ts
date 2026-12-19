import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DayKey } from '../domain/day';
import { applyCommand, type SessionState } from '../domain/session';
import { buildFixtures, loadFixtures } from '../test/fixtures';
import { createDb, PLANT_ID, type RytmDB } from './db';
import { newId } from './meta';
import type { z } from 'zod';
import {
  createRepositories,
  NotFoundError,
  seedDefaults,
  type CreateInput,
  type Repositories,
  type SessionConflict,
  type SessionEndResult,
} from './repositories';
import {
  DEFAULT_CATEGORY_ID,
  RESEARCH_ID,
  SETTINGS_ID,
  SyncOutboxEntrySchema,
  TaskSchema,
} from './schemas';

const T0 = 1_766_000_000_000;
const day = (s: string): DayKey => s as DayKey; // cast: literały dni w testach są poprawne

let name: string;
let db: RytmDB;
let repo: Repositories;

beforeEach(async () => {
  name = `test-${newId()}`;
  db = createDb(name);
  await db.open();
  repo = createRepositories(db);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

type TaskInput = CreateInput<z.input<typeof TaskSchema>>;
const taskInput = (over: Partial<TaskInput> = {}): TaskInput => ({
  title: 'Zadanie A',
  done: false,
  source: 'user',
  plannedFor: day('2026-12-18'),
  ...over,
});
const unplanned = (): TaskInput => ({ title: 'Bez dnia', done: false, source: 'user' });

describe('create', () => {
  it('zapisuje rekord z metadanymi, który przetrwa ponowne otwarcie bazy (FR1)', async () => {
    const t = await repo.tasks.create(taskInput({ estimateMin: 25 }), T0);
    expect(t.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(t).toMatchObject({ createdAt: T0, updatedAt: T0, actualMin: 0 });
    expect(t.fieldClock).toEqual({
      title: T0,
      done: T0,
      source: T0,
      plannedFor: T0,
      estimateMin: T0,
      actualMin: T0,
    });

    db.close();
    const db2 = createDb(name);
    await db2.open();
    try {
      expect(await createRepositories(db2).tasks.get(t.id)).toEqual(t);
    } finally {
      db2.close();
    }
  });

  it('waliduje przed zapisem: błędny rekord odrzucony, nic nie zapisane', async () => {
    await expect(
      repo.tasks.create(taskInput({ plannedFor: day('2026-02-30') }), T0),
    ).rejects.toThrow();
    await expect(repo.tasks.create(taskInput({ estimateMin: 0 }), T0)).rejects.toThrow();
    expect(await db.tasks.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it('pomija nieznane klucze i nie pozwala nadpisać metadanych', async () => {
    const input = { ...taskInput(), bogus: 1, id: 'x', createdAt: 5 };
    const t = await repo.tasks.create(input, T0);
    expect(t.id).not.toBe('x');
    expect(t.createdAt).toBe(T0);
    expect(t).not.toHaveProperty('bogus');
  });
});

describe('outbox', () => {
  it('każda mutacja dopisuje dokładnie 1 wpis z właściwymi changedFields', async () => {
    const t = await repo.tasks.create(taskInput(), T0);
    let entries = await db.outbox.orderBy('at').toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ table: 'tasks', recordId: t.id, at: T0 });
    expect(new Set(entries[0]?.changedFields)).toEqual(
      new Set(['title', 'done', 'source', 'plannedFor', 'actualMin']),
    );

    await repo.tasks.update(
      t.id,
      { title: 'Zadanie B', done: false, plannedFor: undefined },
      T0 + 1,
    );
    entries = await db.outbox.orderBy('at').toArray();
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({ table: 'tasks', recordId: t.id, at: T0 + 1 });
    expect(new Set(entries[1]?.changedFields)).toEqual(new Set(['title', 'plannedFor']));

    await repo.tasks.remove(t.id, T0 + 2);
    entries = await db.outbox.orderBy('at').toArray();
    expect(entries).toHaveLength(3);
    expect(entries[2]).toMatchObject({ changedFields: ['deletedAt'], at: T0 + 2 });

    for (const e of entries) expect(SyncOutboxEntrySchema.safeParse(e).success).toBe(true);
  });

  it('update bez faktycznej zmiany: brak zapisu i brak wpisu outbox', async () => {
    const t = await repo.tasks.create(taskInput(), T0);
    const same = await repo.tasks.update(
      t.id,
      { title: 'Zadanie A', firstStep: undefined },
      T0 + 5,
    );
    expect(same).toEqual(t);
    expect(await repo.tasks.get(t.id)).toEqual(t);
    expect(await db.outbox.count()).toBe(1);
  });

  it('nieudana walidacja update: rekord i outbox bez zmian (jedna transakcja)', async () => {
    const t = await repo.tasks.create(taskInput(), T0);
    await expect(repo.tasks.update(t.id, { estimateMin: -3 }, T0 + 1)).rejects.toThrow();
    expect(await repo.tasks.get(t.id)).toEqual(t);
    expect(await db.outbox.count()).toBe(1);
  });

  it('update ustawia zegar tylko zmienionych pól', async () => {
    const t = await repo.tasks.create(taskInput(), T0);
    const u = await repo.tasks.update(t.id, { done: true, doneAt: T0 + 9 }, T0 + 9);
    expect(u.fieldClock).toEqual({ ...t.fieldClock, done: T0 + 9, doneAt: T0 + 9 });
    expect(u.updatedAt).toBe(T0 + 9);
  });
});

describe('remove i nieznane id', () => {
  it('remove → tombstone z deletedAt, byDay i get go nie zwracają', async () => {
    const a = await repo.tasks.create(taskInput(), T0);
    const b = await repo.tasks.create(taskInput({ title: 'Zadanie B' }), T0);
    const removed = await repo.tasks.remove(a.id, T0 + 1);
    expect(removed.deletedAt).toBe(T0 + 1);
    expect((await db.tasks.get(a.id))?.deletedAt).toBe(T0 + 1);
    expect((await repo.tasks.byDay(day('2026-12-18'))).map((t) => t.id)).toEqual([b.id]);
    expect(await repo.tasks.get(a.id)).toBeUndefined();
    expect((await repo.tasks.all()).map((t) => t.id)).toEqual([b.id]);
  });

  it('ponowne remove nic nie zapisuje; update usuniętego → NotFoundError', async () => {
    const a = await repo.tasks.create(taskInput(), T0);
    await repo.tasks.remove(a.id, T0 + 1);
    const again = await repo.tasks.remove(a.id, T0 + 2);
    expect(again.deletedAt).toBe(T0 + 1);
    expect(await db.outbox.count()).toBe(2);
    await expect(repo.tasks.update(a.id, { title: 'x' }, T0 + 3)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('nieznane id → NotFoundError (update i remove)', async () => {
    await expect(repo.notes.update('nope', { title: 'x' }, T0)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(repo.notes.remove('nope', T0)).rejects.toMatchObject({
      table: 'notes',
      id: 'nope',
    });
    expect(await db.outbox.count()).toBe(0);
  });
});

describe('zapytania', () => {
  it('tasks.byDay zwraca tylko zadania danego dnia, posortowane po plannedStart', async () => {
    const late = await repo.tasks.create(taskInput({ plannedStart: '14:00' }), T0);
    const early = await repo.tasks.create(taskInput({ plannedStart: '08:30' }), T0);
    const noTime = await repo.tasks.create(taskInput(), T0);
    await repo.tasks.create(taskInput({ plannedFor: day('2026-12-19') }), T0);
    await repo.tasks.create(unplanned(), T0);
    const ids = (await repo.tasks.byDay(day('2026-12-18'))).map((t) => t.id);
    expect(ids).toEqual([early.id, late.id, noTime.id]);
  });

  it('tasks.overdue: tylko niezrobione, nieusunięte, sprzed dnia', async () => {
    const a = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-17') }), T0);
    await repo.tasks.create(taskInput({ plannedFor: day('2026-12-18'), done: true }), T0);
    await repo.tasks.create(taskInput({ plannedFor: day('2026-12-19') }), T0);
    const gone = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-16') }), T0);
    await repo.tasks.remove(gone.id, T0 + 1);
    await repo.tasks.create(unplanned(), T0);
    expect((await repo.tasks.overdue(day('2026-12-19'))).map((t) => t.id)).toEqual([a.id]);
  });

  it('tasks.overdue sortuje po dniu, godzinie (bez godziny na końcu), id', async () => {
    const d2NoTime = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-17') }), T0);
    const d2Early = await repo.tasks.create(
      taskInput({ plannedFor: day('2026-12-17'), plannedStart: '08:00' }),
      T0,
    );
    const d1 = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-16') }), T0);
    expect((await repo.tasks.overdue(day('2026-12-19'))).map((t) => t.id)).toEqual([
      d1.id,
      d2Early.id,
      d2NoTime.id,
    ]);
  });

  it('tasks.between: dni włącznie, nieusunięte, także zrobione', async () => {
    const a = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-17') }), T0);
    const b = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-18'), done: true }), T0);
    const c = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-19') }), T0);
    await repo.tasks.create(taskInput({ plannedFor: day('2026-12-21') }), T0);
    await repo.tasks.create(taskInput({ plannedFor: day('2026-12-13') }), T0);
    const gone = await repo.tasks.create(taskInput({ plannedFor: day('2026-12-15') }), T0);
    await repo.tasks.remove(gone.id, T0 + 1);
    await repo.tasks.create(unplanned(), T0);
    const got = await repo.tasks.between(day('2026-12-14'), day('2026-12-20'));
    expect(got.map((t) => t.id)).toEqual([a.id, b.id, c.id]);
  });

  it('deadlines.nearest: pomija przeszłe i spoza horyzontu, bierze najwcześniejszy', async () => {
    const mk = (date: string, title: string) =>
      repo.deadlines.create({ title, date: day(date) }, T0);
    await mk('2026-12-18', 'Wczoraj');
    await mk('2027-01-10', 'Za daleko');
    const near = await mk('2026-12-22', 'Blisko');
    await mk('2026-12-25', 'Dalej');
    const gone = await mk('2026-12-20', 'Usunięty');
    await repo.deadlines.remove(gone.id, T0 + 1);
    expect((await repo.deadlines.nearest(day('2026-12-19'), 14))?.id).toBe(near.id);
    expect(await repo.deadlines.nearest(day('2026-12-26'), 3)).toBeUndefined();
  });

  it('tasks.completedHistory: tylko ukończone z doneAt, od najnowszych, z limitem, bez usuniętych', async () => {
    const mk = (doneAt: number | undefined, done = true) =>
      repo.tasks.create(taskInput(doneAt === undefined ? { done } : { done, doneAt }), T0);
    const a = await mk(T0 + 10);
    const b = await mk(T0 + 30);
    const c = await mk(T0 + 20);
    await mk(undefined); // done bez doneAt
    await mk(T0 + 40, false); // doneAt bez done
    const d = await mk(T0 + 50);
    await repo.tasks.remove(d.id, T0 + 60);
    expect((await repo.tasks.completedHistory(10)).map((t) => t.id)).toEqual([b.id, c.id, a.id]);
    expect((await repo.tasks.completedHistory(2)).map((t) => t.id)).toEqual([b.id, c.id]);
  });

  it('sessions.active() zwraca tylko running|paused', async () => {
    const base = {
      deviceId: 'dev-1',
      plannedMs: 1_500_000,
      accumulatedActiveMs: 0,
      lastResumeEpoch: null,
      lastResumePerf: null,
      startedAt: T0,
      endedAt: null,
      clockSuspect: false,
      distractions: [],
    };
    const running = await repo.sessions.create({ ...base, status: 'running' }, T0);
    const paused = await repo.sessions.create({ ...base, status: 'paused' }, T0);
    await repo.sessions.create({ ...base, status: 'completed', endedAt: T0 + 1 }, T0);
    await repo.sessions.create({ ...base, status: 'abandoned', endedAt: T0 + 1 }, T0);
    const gone = await repo.sessions.create({ ...base, status: 'running' }, T0);
    await repo.sessions.remove(gone.id, T0 + 1);
    const ids = new Set((await repo.sessions.active()).map((s) => s.id));
    expect(ids).toEqual(new Set([running.id, paused.id]));
  });

  it('notes.backlinks(B) zwraca A, gdy A.linkedNoteIds zawiera B', async () => {
    const doc = { type: 'doc' as const };
    const b = await repo.notes.create(
      { title: 'B', doc, status: 'seedling', linkedNoteIds: [] },
      T0,
    );
    const a = await repo.notes.create(
      { title: 'A', doc, status: 'seedling', linkedNoteIds: [b.id, b.id] },
      T0,
    );
    const c = await repo.notes.create(
      { title: 'C', doc, status: 'tree', linkedNoteIds: [a.id] },
      T0,
    );
    const gone = await repo.notes.create(
      { title: 'D', doc, status: 'shrub', linkedNoteIds: [b.id] },
      T0,
    );
    await repo.notes.remove(gone.id, T0 + 1);
    expect((await repo.notes.backlinks(b.id)).map((n) => n.id)).toEqual([a.id]);
    expect((await repo.notes.backlinks(a.id)).map((n) => n.id)).toEqual([c.id]);
    expect(await repo.notes.backlinks(c.id)).toEqual([]);
  });

  it('deadlines.between (włącznie), posortowane po dacie', async () => {
    const mk = (date: string) => repo.deadlines.create({ title: 'T', date: day(date) }, T0);
    await mk('2026-12-01');
    const b = await mk('2026-12-10');
    const a = await mk('2026-12-05');
    await mk('2026-12-11');
    const ids = (await repo.deadlines.between(day('2026-12-05'), day('2026-12-10'))).map(
      (d) => d.id,
    );
    expect(ids).toEqual([a.id, b.id]);
  });

  it('categories: create custom z nazwą, update koloru', async () => {
    const c = await repo.categories.create(
      { key: 'custom', name: 'Hobby', color: 'blue', icon: 'star' },
      T0,
    );
    const u = await repo.categories.update(c.id, { color: 'sage' }, T0 + 1);
    expect(u.color).toBe('sage');
    await expect(repo.categories.update(c.id, { name: undefined }, T0 + 2)).rejects.toThrow();
  });

  it('update: pole znormalizowane przez schemat do tej samej wartości nie rusza zegara', async () => {
    const c = await repo.categories.create(
      { key: 'custom', name: 'Hobby', color: 'blue', icon: 'star' },
      T0,
    );
    const u = await repo.categories.update(c.id, { name: '  Hobby ', color: 'sage' }, T0 + 1);
    expect(u.name).toBe('Hobby');
    expect(u.fieldClock).toEqual({ ...c.fieldClock, color: T0 + 1 });
    expect(await repo.categories.get(c.id)).toEqual(u);
    const entries = await db.outbox.orderBy('at').toArray();
    expect(entries[entries.length - 1]?.changedFields).toEqual(['color']);
    const same = await repo.categories.update(c.id, { name: ' Hobby' }, T0 + 2);
    expect(same).toEqual(u);
  });
});

describe('seedDefaults i singletony', () => {
  it('seedDefaults dwa razy → 3 kategorie, 1 ustawienia, 1 roślina', async () => {
    await seedDefaults(db, T0, 'Europe/Warsaw');
    await seedDefaults(db, T0 + 1, 'UTC');
    const cats = await repo.categories.all();
    expect(cats.map((c) => c.key).sort()).toEqual(['reading', 'study', 'work']);
    const settings = await repo.settings.get();
    expect(settings).toMatchObject({ id: SETTINGS_ID, timeZone: 'Europe/Warsaw', sessionMin: 25 });
    expect(await repo.plant.get()).toMatchObject({
      id: PLANT_ID,
      growthPoints: 0,
      health: 3,
      strictMode: false,
    });
    expect(await db.settings.count()).toBe(1);
    expect(await db.plant.count()).toBe(1);
    expect(await repo.research.get()).toBeUndefined();
    // 3 kategorie + ustawienia + roślina; drugi seed nic nie dopisał
    expect(await db.outbox.count()).toBe(5);
  });

  it('kategorie domyślne mają stałe id — dwie bazy seedowane w różnym czasie dają te same id', async () => {
    const other = createDb(`test-${newId()}`);
    await other.open();
    try {
      await seedDefaults(db, T0, 'UTC');
      await seedDefaults(other, T0 + 86_400_000, 'Europe/Warsaw');
      const ids = async (d: RytmDB) =>
        (await d.categories.toArray()).map((c) => [c.key, c.id] as const).sort();
      expect(await ids(other)).toEqual(await ids(db));
      expect(new Map(await ids(db))).toEqual(new Map(Object.entries(DEFAULT_CATEGORY_ID)));
    } finally {
      other.close();
      await other.delete();
    }
  });

  it('seedDefaults uzupełnia tylko brakujące; usunięta kategoria domyślna nie wraca', async () => {
    await seedDefaults(db, T0, 'UTC');
    const work = (await repo.categories.all()).find((c) => c.key === 'work');
    if (work === undefined) throw new Error('brak work');
    await repo.categories.remove(work.id, T0 + 1);
    await db.plant.clear();
    await seedDefaults(db, T0 + 2, 'UTC');
    expect((await repo.categories.all()).map((c) => c.key).sort()).toEqual(['reading', 'study']);
    expect(await repo.plant.get()).toMatchObject({ createdAt: T0 + 2 });
  });

  it('singleton: update ustawień i stanu badania z outboxem', async () => {
    await seedDefaults(db, T0, 'UTC');
    const s = await repo.settings.update({ theme: 'dark' }, T0 + 1);
    expect(s).toMatchObject({ theme: 'dark', updatedAt: T0 + 1 });
    await expect(repo.research.update({ uploadMode: 'auto' }, T0)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const r = await repo.research.create({ uploadMode: 'file' }, T0 + 2);
    expect(r.id).toBe(RESEARCH_ID);
    await expect(repo.research.create({ uploadMode: 'file' }, T0 + 3)).rejects.toThrow();
    const last = await db.outbox.orderBy('at').last();
    expect(last).toMatchObject({ table: 'research', recordId: RESEARCH_ID });
  });
});

describe('wydajność (fixtury)', () => {
  it('tasks.byDay i notes.backlinks < 200 ms przy 1000 zadań / 500 notatek', async () => {
    const fx = buildFixtures(42);
    expect(fx.tasks).toHaveLength(1000);
    expect(fx.notes).toHaveLength(500);
    expect(fx.sessions).toHaveLength(300);
    await loadFixtures(db, fx);

    const targetDay = fx.tasks[0]?.plannedFor;
    const targetNote = fx.notes[0]?.id;
    if (targetDay === undefined || targetNote === undefined) throw new Error('puste fixtury');
    await repo.tasks.byDay(targetDay); // rozgrzewka
    await repo.notes.backlinks(targetNote);

    let t = performance.now();
    const tasks = await repo.tasks.byDay(targetDay);
    const byDayMs = performance.now() - t;
    t = performance.now();
    const links = await repo.notes.backlinks(targetNote);
    const backlinksMs = performance.now() - t;

    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.every((x) => x.plannedFor === targetDay)).toBe(true);
    expect(links.every((n) => n.linkedNoteIds.includes(targetNote))).toBe(true);
    // próg 200 ms z zapasem na wolne CI (decyzja: ≤ 300 ms)
    expect(byDayMs, `byDay ${byDayMs.toFixed(1)} ms`).toBeLessThan(200);
    expect(backlinksMs, `backlinks ${backlinksMs.toFixed(1)} ms`).toBeLessThan(200);
  });

  it('buildFixtures jest deterministyczne i daje rekordy zgodne ze schematami', async () => {
    const a = buildFixtures(7);
    expect(buildFixtures(7)).toEqual(a);
    expect(buildFixtures(8)).not.toEqual(a);
    await loadFixtures(db, a); // buildFixtures waliduje schematami (parse)
    expect(await db.tasks.count()).toBe(1000);
  });
});

describe('sessions: start, saveState, end, rozproszenia, recent', () => {
  const MIN = 60_000;
  const perfAt = (now: number): number => now - T0;
  const startAt = async (now: number, plannedMin: number, taskId?: string) =>
    (
      await repo.sessions.start(
        { plannedMs: plannedMin * MIN, deviceId: 'dev-1', ...(taskId !== undefined && { taskId }) },
        now,
        perfAt(now),
      )
    ).session;
  const cmd = (s: SessionState, type: 'finish' | 'abandon' | 'tick' | 'pause', now: number) =>
    applyCommand(s, { type, now, perf: perfAt(now) });
  const outboxSince = async (at: number) => (await db.outbox.toArray()).filter((e) => e.at >= at);
  const ok = (r: SessionEndResult | SessionConflict): SessionEndResult => {
    if (r.conflict) throw new Error('nieoczekiwany konflikt');
    return r;
  };

  beforeEach(async () => {
    await seedDefaults(db, T0 - 1, 'Europe/Warsaw');
  });

  it('dwa równoczesne start → jeden rekord: started + existing z tym samym id', async () => {
    const input = { plannedMs: 25 * MIN, deviceId: 'dev-1' };
    const [a, b] = await Promise.all([
      repo.sessions.start(input, T0, 0),
      repo.sessions.start(input, T0 + 1, 1),
    ]);
    expect(new Set([a.kind, b.kind])).toEqual(new Set(['started', 'existing']));
    expect(a.session.id).toBe(b.session.id);
    expect(await db.sessions.count()).toBe(1);
    expect(a.session).toMatchObject({ status: 'running', distractions: [], deviceId: 'dev-1' });
    expect(a.session).not.toHaveProperty('taskId');
  });

  it('start po end poprzedniej → nowa sesja', async () => {
    const s1 = await startAt(T0, 25);
    await repo.sessions.end(s1.id, cmd(s1, 'finish', T0 + 5 * MIN), T0 + 5 * MIN, s1);
    const r = await repo.sessions.start(
      { plannedMs: 25 * MIN, deviceId: 'dev-1' },
      T0 + 6 * MIN,
      perfAt(T0 + 6 * MIN),
    );
    expect(r.kind).toBe('started');
    expect(r.session.id).not.toBe(s1.id);
  });

  it('end 33 min z zadaniem actualMin 10 → 43, roślina +1, outbox sessions/tasks/plant', async () => {
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const plantBefore = await repo.plant.get();
    const s = await startAt(T0, 33, task.id);
    expect(s.taskId).toBe(task.id);
    const endAt = T0 + 33 * MIN;
    const done = cmd(s, 'tick', endAt);
    expect(done.status).toBe('completed');
    const r = ok(await repo.sessions.end(s.id, done, endAt, s));
    expect(r).toMatchObject({ alreadyEnded: false, counted: true, plantGrew: true });
    expect(r.session).toMatchObject({ status: 'completed', accumulatedActiveMs: 33 * MIN });
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(43);
    expect((await repo.plant.get())?.growthPoints).toBe((plantBefore?.growthPoints ?? 0) + 1);
    const tables = new Set((await outboxSince(endAt)).map((e) => e.table));
    expect(tables).toEqual(new Set(['sessions', 'tasks', 'plant']));
  });

  it('podwójne end (Promise.all) → actualMin dodane raz, jedno alreadyEnded', async () => {
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const s = await startAt(T0, 33, task.id);
    const done = cmd(s, 'tick', T0 + 33 * MIN);
    const results = await Promise.all([
      repo.sessions.end(s.id, done, T0 + 33 * MIN, s),
      repo.sessions.end(s.id, done, T0 + 33 * MIN, s),
    ]);
    expect(results.map((r) => ok(r).alreadyEnded).filter(Boolean)).toHaveLength(1);
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(43);
    expect((await repo.plant.get())?.growthPoints).toBe(1);
  });

  it('end 30 s abandoned w trybie ścisłym → zdrowie i actualMin bez zmian, counted false', async () => {
    await repo.plant.update({ strictMode: true }, T0);
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const s = await startAt(T0, 25, task.id);
    const outboxBefore = await db.outbox.count();
    const r = ok(await repo.sessions.end(s.id, cmd(s, 'abandon', T0 + 30_000), T0 + 30_000, s));
    expect(r).toMatchObject({ counted: false, plantGrew: false, alreadyEnded: false });
    expect((await repo.plant.get())?.health).toBe(3);
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(10);
    expect(await db.outbox.count()).toBe(outboxBefore + 1); // tylko sesja
  });

  it('end 20 min abandoned → actualMin += 20; w trybie ścisłym zdrowie − 1', async () => {
    await repo.plant.update({ strictMode: true }, T0);
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const s = await startAt(T0, 25, task.id);
    const r = ok(await repo.sessions.end(s.id, cmd(s, 'abandon', T0 + 20 * MIN), T0 + 20 * MIN, s));
    expect(r).toMatchObject({ counted: true, plantGrew: false });
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(30);
    expect((await repo.plant.get())?.health).toBe(2);
  });

  it('actualMin zaokrąglone do 0,1 po dodaniu', async () => {
    const task = await repo.tasks.create(taskInput({ actualMin: 0.25 }), T0);
    const s = await startAt(T0, 25, task.id);
    await repo.sessions.end(s.id, cmd(s, 'finish', T0 + 90_000), T0 + 90_000, s);
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(1.8);
  });

  it('end z zadaniem usuniętym → sesja zapisana, bez NotFoundError', async () => {
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const s = await startAt(T0, 25, task.id);
    await repo.tasks.remove(task.id, T0 + 1);
    const r = ok(await repo.sessions.end(s.id, cmd(s, 'finish', T0 + 20 * MIN), T0 + 20 * MIN, s));
    expect(r.session.status).toBe('completed');
    expect((await db.tasks.get(task.id))?.actualMin).toBe(10);
  });

  it('end ze stanem nieterminalnym → TypeError, nic nie zapisane', async () => {
    const s = await startAt(T0, 25);
    const before = await db.outbox.count();
    await expect(repo.sessions.end(s.id, cmd(s, 'pause', T0 + MIN), T0 + MIN, s)).rejects.toThrow(
      TypeError,
    );
    expect(await db.outbox.count()).toBe(before);
  });

  it('saveState zapisuje stan; na zakończonej → konflikt, bez zmian i bez outbox', async () => {
    const s = await startAt(T0, 25);
    const saved = await repo.sessions.saveState(s.id, cmd(s, 'pause', T0 + MIN), T0 + MIN, s);
    if (saved.conflict) throw new Error('nieoczekiwany konflikt');
    const paused = saved.session;
    expect(paused).toMatchObject({ status: 'paused', accumulatedActiveMs: MIN });
    await repo.sessions.end(s.id, cmd(paused, 'finish', T0 + 2 * MIN), T0 + 2 * MIN, paused);
    const ended = await db.sessions.get(s.id);
    const before = await db.outbox.count();
    const r = await repo.sessions.saveState(
      s.id,
      applyCommand(paused, { type: 'resume', now: T0 + 3 * MIN, perf: 0 }),
      T0 + 3 * MIN,
      paused,
    );
    expect(r).toEqual({ conflict: true, current: ended });
    expect(await db.sessions.get(s.id)).toEqual(ended);
    expect(await db.outbox.count()).toBe(before);
  });

  it('saveState: stan bazowy nieaktualny (inna karta zapisała) → konflikt, nic nie zapisane', async () => {
    const s = await startAt(T0, 25);
    // nowy właściciel: pauza
    await repo.sessions.saveState(s.id, cmd(s, 'pause', T0 + MIN), T0 + MIN, s);
    const stored = await db.sessions.get(s.id);
    const before = await db.outbox.count();
    // stara karta (oparta na `s`, running): +5 min
    const stale = applyCommand(s, { type: 'extend', ms: 5 * MIN });
    const r = await repo.sessions.saveState(s.id, stale, T0 + 2 * MIN, s);
    expect(r).toEqual({ conflict: true, current: stored });
    expect(await db.sessions.get(s.id)).toEqual(stored);
    expect(await db.outbox.count()).toBe(before);
  });

  it('end: stan bazowy nieaktualny (+5 w innej karcie) → konflikt, actualMin bez zmian', async () => {
    const task = await repo.tasks.create(taskInput({ actualMin: 10 }), T0);
    const s = await startAt(T0, 25, task.id);
    const extended = applyCommand(s, { type: 'extend', ms: 5 * MIN });
    await repo.sessions.saveState(s.id, extended, T0 + MIN, s);
    const stored = await db.sessions.get(s.id);
    const before = await db.outbox.count();
    // stara karta z planem 25 min uważa, że czas minął
    const r = await repo.sessions.end(s.id, cmd(s, 'tick', T0 + 25 * MIN), T0 + 25 * MIN, s);
    expect(r).toEqual({ conflict: true, current: stored });
    expect((await db.sessions.get(s.id))?.status).toBe('running');
    expect((await repo.tasks.get(task.id))?.actualMin).toBe(10);
    expect(await db.outbox.count()).toBe(before);
  });

  it('end na zakończonej z nieaktualnym expected → nadal idempotentne alreadyEnded', async () => {
    const s = await startAt(T0, 25);
    const done = cmd(s, 'finish', T0 + 5 * MIN);
    await repo.sessions.end(s.id, done, T0 + 5 * MIN, s);
    const r = ok(await repo.sessions.end(s.id, done, T0 + 6 * MIN, { ...s, plannedMs: 1 }));
    expect(r.alreadyEnded).toBe(true);
  });

  it('saveState/end nieistniejącej sesji → NotFoundError', async () => {
    const s = await startAt(T0, 25);
    await expect(
      repo.sessions.saveState('brak', cmd(s, 'pause', T0 + MIN), T0 + MIN, s),
    ).rejects.toThrow(NotFoundError);
  });

  it('saveState ze stanem terminalnym → TypeError (koniec tylko przez end)', async () => {
    const s = await startAt(T0, 25);
    await expect(
      repo.sessions.saveState(s.id, cmd(s, 'finish', T0 + MIN), T0 + MIN, s),
    ).rejects.toThrow(TypeError);
    expect((await db.sessions.get(s.id))?.status).toBe('running');
  });

  it('addDistraction + setDistractionReason → reason zapisany', async () => {
    const s = await startAt(T0, 25);
    await repo.sessions.addDistraction(s.id, { at: T0 + MIN, durationMs: 15_000 }, T0 + MIN);
    await repo.sessions.addDistraction(s.id, { at: T0 + 2 * MIN, durationMs: 5_000 }, T0 + 2 * MIN);
    await repo.sessions.setDistractionReason(s.id, T0 + MIN, 'study', T0 + 3 * MIN);
    const before = await db.outbox.count();
    await repo.sessions.setDistractionReason(s.id, T0 + 99 * MIN, 'other', T0 + 4 * MIN);
    expect(await db.outbox.count()).toBe(before);
    expect((await repo.sessions.get(s.id))?.distractions).toEqual([
      { at: T0 + MIN, durationMs: 15_000, reason: 'study' },
      { at: T0 + 2 * MIN, durationMs: 5_000 },
    ]);
  });

  it('recent(10) przy 12 terminalnych i 1 running → 10 najnowszych, od najstarszej', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      const at = T0 + i * 10 * MIN;
      const s = await startAt(at, 25);
      await repo.sessions.end(
        s.id,
        cmd(s, i % 2 === 0 ? 'finish' : 'abandon', at + MIN),
        at + MIN,
        s,
      );
      ids.push(s.id);
    }
    await startAt(T0 + 200 * MIN, 25);
    const recent = await repo.sessions.recent(10);
    expect(recent.map((s) => s.id)).toEqual(ids.slice(2));
  });
});
