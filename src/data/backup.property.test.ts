import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backupTablesArb } from '../test/arbitraries';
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

describe('kopia zapasowa — właściwości (FR12)', () => {
  it('arbitraries dają rekordy zgodne ze schematami i stabilne przy parse', async () => {
    await fc.assert(
      fc.property(backupTablesArb, (t) => {
        expect(BackupTablesSchema.parse(t)).toEqual(t);
      }),
      { numRuns: 50 },
    );
  });

  it('export → JSON → import do pustej bazy → export daje identyczne tables', async () => {
    await fc.assert(
      fc.property(backupTablesArb, async (t) => {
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
      }),
      { numRuns: 25 },
    );
  });
});
