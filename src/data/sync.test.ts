import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type RytmDB } from './db';
import { createRepositories, seedDefaults } from './repositories';
import {
  ackPush,
  applyRemote,
  collectPush,
  enqueueAll,
  getSyncState,
  purgeLocalTombstones,
  setSyncState,
  toServerRow,
  wipeLocal,
} from './sync';
import type { NoteDoc } from '../domain/noteDoc';
import { TOMBSTONE_TTL_MS } from '../domain/sync';

const T0 = 1_800_000_000_000;
const OWNER = '00000000-0000-4000-8000-000000000001';
let db: RytmDB;
let n = 0;
beforeEach(() => {
  db = createDb(`sync-${String(Date.now())}-${String(n++)}`);
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const textDoc = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

describe('seedDefaults', () => {
  it('dane startowe mają zegary 0', async () => {
    await seedDefaults(db, T0, 'Europe/Warsaw');
    const s = await db.settings.get('settings');
    expect(Object.values(s?.fieldClock ?? { x: 1 }).every((c) => c === 0)).toBe(true);
    const c = await db.categories.get('category-study');
    expect(Object.values(c?.fieldClock ?? { x: 1 }).every((v) => v === 0)).toBe(true);
  });
});

describe('applyRemote', () => {
  it('świeże urządzenie: ustawienia konta wygrywają z danymi startowymi, bez outboxu', async () => {
    await seedDefaults(db, T0, 'Europe/Warsaw');
    await db.outbox.clear();
    await setSyncState(db, { ownerId: OWNER });
    const local = await db.settings.get('settings');
    if (local === undefined) throw new Error('brak');
    const remote = toServerRow({
      ...local,
      language: 'en',
      createdAt: T0 - 5000,
      updatedAt: T0 - 1000,
      fieldClock: { ...local.fieldClock, language: T0 - 1000 },
    });
    const r = await applyRemote(db, 'settings', [remote]);
    expect(r).toEqual({ applied: 1, invalid: 0 });
    const s = await db.settings.get('settings');
    expect(s?.language).toBe('en');
    expect(s?.ownerId).toBe(OWNER);
    expect(await db.outbox.count()).toBe(0);
  });

  it('scala per pole z lokalną niewysłaną zmianą i ustawia noteBase', async () => {
    const repo = createRepositories(db);
    const note = await repo.notes.create({ title: 'A', doc: textDoc('x') }, T0);
    await repo.notes.update(note.id, { title: 'Lokalny' }, T0 + 10);
    const before = await db.outbox.count();
    const cur = await db.notes.get(note.id);
    if (cur === undefined) throw new Error('brak');
    const row = toServerRow({
      ...cur,
      title: 'Zdalny',
      doc: textDoc('zdalna treść'),
      fieldClock: { ...cur.fieldClock, title: T0 + 5, doc: T0 + 20 },
      updatedAt: T0 + 20,
    });
    await applyRemote(db, 'notes', [row]);
    const got = await db.notes.get(note.id);
    expect(got?.title).toBe('Lokalny');
    expect(got?.doc).toEqual(textDoc('zdalna treść'));
    expect(await db.outbox.count()).toBe(before);
    expect((await getSyncState(db)).noteBase[note.id]).toBe(T0 + 20);
  });

  it('pomija i liczy wiersze z błędnym schematem', async () => {
    const r = await applyRemote(db, 'tasks', [
      {
        id: 'x',
        data: { title: 5 },
        field_clock: {},
        created_at: 1,
        updated_at: 1,
        deleted_at: null,
      },
      {
        id: 'y',
        data: { ownerId: 'z' },
        field_clock: {},
        created_at: 1,
        updated_at: 1,
        deleted_at: null,
      },
      null,
    ]);
    expect(r).toEqual({ applied: 0, invalid: 3 });
    expect(await db.tasks.count()).toBe(0);
  });

  it('tombstone z serwera ustawia deletedAt', async () => {
    const repo = createRepositories(db);
    const c = await repo.categories.create(
      { name: 'X', key: 'custom', color: 'sage', icon: 'leaf' },
      T0,
    );
    const row = {
      ...toServerRow(c),
      deleted_at: T0 + 5,
      field_clock: { ...c.fieldClock, deletedAt: T0 + 5 },
    };
    await applyRemote(db, 'categories', [row]);
    expect((await db.categories.get(c.id))?.deletedAt).toBe(T0 + 5);
  });
});

describe('collectPush / ackPush', () => {
  it('deduplikuje rekord zmieniony 3×, bez ownerId w data, z base_doc_clock dla notatek', async () => {
    const repo = createRepositories(db);
    const note = await repo.notes.create({ title: 'A' }, T0);
    await repo.notes.update(note.id, { title: 'B' }, T0 + 1);
    await repo.notes.update(note.id, { title: 'C' }, T0 + 2);
    await db.notes.update(note.id, { ownerId: OWNER });
    await setSyncState(db, { noteBase: { [note.id]: 7 } });
    const { entryIds, batches } = await collectPush(db);
    expect(entryIds).toHaveLength(3);
    expect(batches).toHaveLength(1);
    const row = batches[0]?.rows[0];
    expect(batches[0]?.rows).toHaveLength(1);
    expect(row?.data['title']).toBe('C');
    expect(row?.data).not.toHaveProperty('ownerId');
    expect(row?.base_doc_clock).toBe(7);
  });

  it('wpisy research są kasowane; ackPush nie kasuje wpisu dodanego po collectPush', async () => {
    const repo = createRepositories(db);
    await db.outbox.add({
      id: 'r1',
      table: 'research',
      recordId: 'research',
      changedFields: ['x'],
      at: 1,
    });
    const t = await repo.tasks.create({ title: 'T', done: false, source: 'user' }, T0);
    const { entryIds, batches } = await collectPush(db);
    expect(batches.map((b) => b.table)).toEqual(['tasks']);
    expect(await db.outbox.get('r1')).toBeUndefined();
    await repo.tasks.update(t.id, { title: 'T2' }, T0 + 1);
    await ackPush(db, entryIds, [{ id: 'n1', docClock: 9 }]);
    expect(await db.outbox.count()).toBe(1);
    expect((await getSyncState(db)).noteBase['n1']).toBe(9);
  });
});

describe('enqueueAll / purge / wipe', () => {
  it('enqueueAll, purgeLocalTombstones, wipeLocal', async () => {
    await seedDefaults(db, T0, 'Europe/Warsaw');
    await db.outbox.clear();
    expect(await enqueueAll(db, T0)).toBe(5);
    const repo = createRepositories(db);
    await repo.categories.remove('category-work', T0);
    expect(await purgeLocalTombstones(db, T0 + TOMBSTONE_TTL_MS + 1)).toBe(1);
    await setSyncState(db, { ownerId: OWNER });
    await wipeLocal(db, T0);
    expect(await db.outbox.count()).toBe(5);
    expect(await db.categories.count()).toBe(3);
    expect((await getSyncState(db)).ownerId).toBeUndefined();
    expect((await db.settings.get('settings'))?.timeZone).toBe('Europe/Warsaw');
  });
});
