import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backupTablesArb, realisticBackupTablesArb } from '../test/arbitraries';
import { BackupTablesSchema, exportBackup, importBackup, type BackupTables } from './backup';
import { createDb, type RytmDB } from './db';
import { newId } from './meta';

async function withDb<R>(fn: (db: RytmDB) => Promise<R>): Promise<R> {
  const db = createDb(`prop-${newId()}`);
  await db.open();
  try {
    return await fn(db);
  } finally {
    db.close();
    await db.delete();
  }
}

/** Zapis surowy (z pominięciem repozytoriów) — symuluje dowolny stan bazy. */
async function fill(db: RytmDB, t: BackupTables): Promise<void> {
  await db.categories.bulkAdd(t.categories);
  await db.tasks.bulkAdd(t.tasks);
  await db.deadlines.bulkAdd(t.deadlines);
  await db.sessions.bulkAdd(t.sessions);
  await db.notes.bulkAdd(t.notes);
  await db.plant.bulkAdd(t.plant);
  await db.settings.bulkAdd(t.settings);
  await db.research.bulkAdd(t.research);
}

/** Dexie zwraca wiersze w kolejności kluczy; porównujemy niezależnie od kolejności. */
function byId(t: BackupTables): BackupTables {
  const sort = <R extends { id: string }>(rs: R[]): R[] =>
    [...rs].sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    categories: sort(t.categories),
    tasks: sort(t.tasks),
    deadlines: sort(t.deadlines),
    sessions: sort(t.sessions),
    notes: sort(t.notes),
    plant: t.plant,
    settings: t.settings,
    research: t.research,
  };
}

describe('kopia zapasowa — właściwości (FR12)', () => {
  it('arbitraries dają rekordy zgodne ze schematami i stabilne przy parse', async () => {
    await fc.assert(
      fc.property(backupTablesArb, (t) => {
        expect(BackupTablesSchema.parse(t)).toEqual(t);
      }),
      { numRuns: 50 },
    );
  });

  it('export → JSON → import do pustej bazy → export daje identyczne tables (kopia realistyczna)', async () => {
    await fc.assert(
      fc.property(realisticBackupTablesArb, async (t) => {
        const first = await withDb(async (src) => {
          await fill(src, t);
          return exportBackup(src, 1);
        });
        const fromDisk: unknown = JSON.parse(JSON.stringify(first));
        const second = await withDb(async (dst) => {
          const res = await importBackup(dst, fromDisk);
          expect(res.ok).toBe(true);
          return exportBackup(dst, 2);
        });
        expect(second.tables).toEqual(first.tables);
        expect(byId(first.tables)).toEqual(byId(t));
      }),
      { numRuns: 25 },
    );
  });

  it('export → JSON → import → export: id rekordów zachowane, a drugi obieg jest stały', async () => {
    // Import normalizuje zegary pól i dosiewa singletony, więc pierwszy obieg może coś dodać;
    // kolejny musi już być tożsamościowy.
    await fc.assert(
      fc.property(backupTablesArb, async (t) => {
        const first = await withDb(async (src) => {
          await fill(src, t);
          return exportBackup(src, 1);
        });
        const second = await withDb(async (dst) => {
          const res = await importBackup(dst, JSON.parse(JSON.stringify(first)));
          expect(res.ok).toBe(true);
          return exportBackup(dst, 2);
        });
        for (const key of ['tasks', 'notes', 'sessions', 'deadlines'] as const) {
          expect(second.tables[key].map((r) => r.id)).toEqual(first.tables[key].map((r) => r.id));
        }
        const third = await withDb(async (dst) => {
          const res = await importBackup(dst, JSON.parse(JSON.stringify(second)));
          expect(res.ok).toBe(true);
          return exportBackup(dst, 3);
        });
        expect(third.tables).toEqual(second.tables);
      }),
      { numRuns: 25 },
    );
  });
});
