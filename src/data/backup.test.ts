import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayKey } from '../domain/day';
import { normalizeDoc, type NoteDoc, type NoteNode } from '../domain/noteDoc';
import { BackupFileSchema, exportBackup, importBackup, type BackupFile } from './backup';
import { createDb, type RytmDB } from './db';
import { newId } from './meta';
import { createRepositories, seedDefaults, type Repositories } from './repositories';

const T0 = 1_766_000_000_000;
const day = (s: string): DayKey => s as DayKey; // cast: literały dni w testach są poprawne

let db: RytmDB;
let repo: Repositories;
const opened: RytmDB[] = [];

async function freshDb(): Promise<RytmDB> {
  const d = createDb(`test-${newId()}`);
  await d.open();
  opened.push(d);
  return d;
}

beforeEach(async () => {
  db = await freshDb();
  repo = createRepositories(db);
});

afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await d.delete();
  }
});

/** Baza z danymi: domyślne, zadanie, usunięte zadanie, notatka. */
async function populate(): Promise<void> {
  await seedDefaults(db, T0, 'Europe/Warsaw');
  await repo.tasks.create({ title: 'Zadanie', done: false, source: 'user' }, T0);
  const gone = await repo.tasks.create(
    { title: 'Usunięte', done: false, source: 'user', plannedFor: day('2026-12-18') },
    T0,
  );
  await repo.tasks.remove(gone.id, T0 + 1);
  await repo.notes.create({ title: 'Notatka A' }, T0);
}

async function snapshot(d: RytmDB) {
  return { tables: (await exportBackup(d, 0)).tables, outbox: await d.outbox.toArray() };
}

describe('exportBackup', () => {
  it('zwraca plik rytm v1 ze wszystkimi tabelami (z tombstone’ami), bez outboxa', async () => {
    await populate();
    const file = await exportBackup(db, T0 + 5);
    expect(file).toMatchObject({ app: 'rytm', schemaVersion: 1, exportedAt: T0 + 5 });
    expect(Object.keys(file.tables).sort()).toEqual([
      'categories',
      'deadlines',
      'notes',
      'plant',
      'research',
      'sessions',
      'settings',
      'tasks',
    ]);
    expect(file.tables.tasks).toHaveLength(2);
    expect(file.tables.tasks.filter((t) => t.deletedAt !== undefined)).toHaveLength(1);
    expect(file.tables.categories).toHaveLength(3);
    expect(file.tables.settings).toHaveLength(1);
    expect(file.tables.plant).toHaveLength(1);
    expect(file).not.toHaveProperty('tables.outbox');
    expect(BackupFileSchema.safeParse(file).success).toBe(true);
  });
});

describe('importBackup — odrzucenia (baza nietknięta)', () => {
  let good: BackupFile;
  let before: Awaited<ReturnType<typeof snapshot>>;

  beforeEach(async () => {
    await populate();
    good = await exportBackup(db, T0 + 5);
    // baza docelowa ma INNE dane niż plik — żeby widzieć, czy cokolwiek nadpisano
    await repo.tasks.create({ title: 'Po eksporcie', done: false, source: 'user' }, T0 + 6);
    before = await snapshot(db);
  });

  const cases: [string, unknown, string][] = [
    ['tekst', 'śmieci', 'invalid-format'],
    ['null', null, 'invalid-format'],
    ['tablica', [], 'invalid-format'],
    ['obiekt bez app', { schemaVersion: 1, tables: {} }, 'invalid-format'],
    ['inna aplikacja', { app: 'other', schemaVersion: 1, tables: {} }, 'not-rytm'],
    ['nowsza wersja schematu', { app: 'rytm', schemaVersion: 2, tables: {} }, 'newer-schema'],
    ['brak schemaVersion', { app: 'rytm', exportedAt: 1, tables: {} }, 'invalid-format'],
    ['brak tabel', { app: 'rytm', schemaVersion: 1, exportedAt: 1 }, 'invalid-format'],
  ];

  it.each(cases)('%s → %s', async (_label, file, error) => {
    expect(await importBackup(db, file)).toEqual({ ok: false, error });
    expect(await snapshot(db)).toEqual(before);
  });

  it('nowsza wersja schematu ma pierwszeństwo przed resztą formatu', async () => {
    const file = { ...good, schemaVersion: 2, tables: 'cokolwiek' };
    expect(await importBackup(db, file)).toEqual({ ok: false, error: 'newer-schema' });
    expect(await snapshot(db)).toEqual(before);
  });

  it('jeden błędny rekord → invalid-format, zero zapisanych rekordów', async () => {
    const [first, ...rest] = good.tables.tasks;
    const bad = {
      ...good,
      tables: { ...good.tables, tasks: [...rest, { ...first, done: 'tak' }] },
    };
    expect(await importBackup(db, bad)).toEqual({ ok: false, error: 'invalid-format' });
    expect(await snapshot(db)).toEqual(before);
  });

  it('powtórzone id w tabeli → invalid-format', async () => {
    const t = good.tables.tasks;
    const dup = { ...good, tables: { ...good.tables, tasks: [...t, ...t] } };
    expect(await importBackup(db, dup)).toEqual({ ok: false, error: 'invalid-format' });
    expect(await snapshot(db)).toEqual(before);
  });

  it('singleton z obcym id → invalid-format', async () => {
    const [plant] = good.tables.plant;
    const bad = { ...good, tables: { ...good.tables, plant: [{ ...plant, id: 'other' }] } };
    expect(await importBackup(db, bad)).toEqual({ ok: false, error: 'invalid-format' });
    expect(await snapshot(db)).toEqual(before);
  });

  it('awaria zapisu w trakcie importu → wyjątek i pełne wycofanie transakcji', async () => {
    // notes zapisywane po categories i tasks — te zapisy muszą zostać wycofane
    vi.spyOn(db.notes, 'bulkAdd').mockRejectedValueOnce(new Error('dysk pełny'));
    await expect(importBackup(db, good)).rejects.toThrow('dysk pełny');
    vi.restoreAllMocks();
    expect(await snapshot(db)).toEqual(before);
  });
});

describe('importBackup — sukces', () => {
  it('zastępuje wszystkie tabele, czyści outbox, zwraca liczności', async () => {
    await populate();
    const file = await exportBackup(db, T0 + 5);

    const target = await freshDb();
    const targetRepo = createRepositories(target);
    await seedDefaults(target, T0 + 100, 'UTC'); // inne kategorie/ustawienia — mają zniknąć
    await targetRepo.deadlines.create({ title: 'Termin', date: day('2026-12-20') }, T0 + 100);

    const res = await importBackup(target, file);
    expect(res).toEqual({
      ok: true,
      counts: {
        categories: 3,
        tasks: 2,
        deadlines: 0,
        sessions: 0,
        notes: 1,
        plant: 1,
        settings: 1,
        research: 0,
      },
    });
    expect((await exportBackup(target, 0)).tables).toEqual(file.tables);
    expect(await target.outbox.count()).toBe(0);
    expect((await targetRepo.settings.get())?.timeZone).toBe('Europe/Warsaw');
  });

  it('plik po JSON.stringify/parse (jak z dysku) importuje się bez strat', async () => {
    await populate();
    const file = await exportBackup(db, T0 + 5);
    const fromDisk: unknown = JSON.parse(JSON.stringify(file));
    const target = await freshDb();
    expect(await importBackup(target, fromDisk)).toMatchObject({ ok: true });
    expect((await exportBackup(target, T0 + 5)).tables).toEqual(file.tables);
  });

  it('notatka z tabelą, calloutem, wikiLink i noteColor → eksport → import: doc i linkedNoteIds bez zmian', async () => {
    const b = await repo.notes.create({ title: 'Notatka B' }, T0);
    const p = (...content: NoteNode[]): NoteNode => ({ type: 'paragraph', content });
    const t = (text: string, marks?: NoteNode['marks']): NoteNode =>
      marks === undefined ? { type: 'text', text } : { type: 'text', text, marks };
    const cell = (text: string): NoteNode => ({ type: 'tableCell', content: [p(t(text))] });
    const doc: NoteDoc = {
      type: 'doc',
      content: [
        p(t('Kolor', [{ type: 'noteColor', attrs: { color: 'blue' } }]), t(' i link ')),
        p({ type: 'wikiLink', attrs: { noteId: b.id, label: 'Notatka B' } }),
        {
          type: 'callout',
          attrs: { emoji: '📌', color: 'sky' },
          content: [p(t('Uwaga'))],
        },
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [cell('a'), cell('b')] },
            { type: 'tableRow', content: [cell('c'), cell('d')] },
          ],
        },
      ],
    };
    const a = await repo.notes.create({ title: 'Notatka A', doc }, T0);
    expect(a.linkedNoteIds).toEqual([b.id]);
    expect(JSON.stringify(a.doc)).toContain('callout');
    expect(JSON.stringify(a.doc)).toContain('noteColor');
    expect(JSON.stringify(a.doc)).toContain('tableCell');

    const fromDisk: unknown = JSON.parse(JSON.stringify(await exportBackup(db, T0 + 5)));
    const target = await freshDb();
    expect(await importBackup(target, fromDisk)).toMatchObject({ ok: true });
    const got = await createRepositories(target).notes.get(a.id);
    expect(got?.doc).toEqual(a.doc);
    expect(got?.linkedNoteIds).toEqual(a.linkedNoteIds);
    expect(normalizeDoc(got?.doc)).toEqual(a.doc);
  });

  it('kopia bez ustawień i rośliny → po imporcie istnieją rekordy domyślne', async () => {
    await populate();
    const file = await exportBackup(db, T0 + 5);
    const empty = { ...file, tables: { ...file.tables, settings: [], plant: [] } };
    const target = await freshDb();
    expect(await importBackup(target, empty)).toMatchObject({ ok: true });
    expect(await createRepositories(target).settings.get()).toBeDefined();
    expect(await target.plant.count()).toBe(1);
  });

  it('kopia sprzed 1b: brakujące zegary pól dostają updatedAt rekordu', async () => {
    await populate();
    const file = await exportBackup(db, T0 + 5);
    const [row] = file.tables.settings;
    if (row === undefined) throw new Error('brak ustawień');
    const old = { ...row, updatedAt: T0 + 7, fieldClock: { timeZone: T0 } };
    const target = await freshDb();
    const res = await importBackup(target, {
      ...file,
      tables: { ...file.tables, settings: [old] },
    });
    expect(res).toMatchObject({ ok: true });
    const got = await createRepositories(target).settings.get();
    expect(got?.fieldClock['timeZone']).toBe(T0);
    expect(got?.fieldClock['language']).toBe(T0 + 7);
  });
});
