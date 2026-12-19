import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { createDb } from './db';

let counter = 0;
const uniqueName = () => `migracja-${String(Date.now())}-${String(counter++)}`;

/** Schemat Dexie z etapu 1a (wersja 1). */
function openV1(name: string): Dexie {
  const raw = new Dexie(name);
  raw.version(1).stores({
    categories: 'id, key',
    tasks: 'id, plannedFor, doneAt, categoryId, updatedAt',
    deadlines: 'id, date',
    sessions: 'id, startedAt, status, taskId',
    notes: 'id, title, *linkedNoteIds, updatedAt',
    plant: 'id',
    settings: 'id',
    research: 'id',
    outbox: 'id, at',
  });
  return raw;
}

describe('migracja Dexie v1 → v2', () => {
  it('uzupełnia listView i textScale bez zmiany reszty i bez wpisu w outbox', async () => {
    const name = uniqueName();
    const old = {
      id: 'settings',
      createdAt: 1000,
      updatedAt: 5000,
      fieldClock: { language: 4000, theme: 3000 },
      language: 'pl',
      theme: 'dark',
      calmView: true,
      sessionMin: 30,
      breakMin: 7,
      graceSeconds: 10,
      soundOn: false,
      aiEnabled: false,
      timeZone: 'Europe/Warsaw',
    };
    const raw = openV1(name);
    await raw.table('settings').put(old);
    raw.close();

    const db = createDb(name);
    try {
      const s = await db.settings.get('settings');
      expect(s).toEqual({
        ...old,
        listView: 'blocks',
        textScale: 'normal',
        fieldClock: { language: 4000, theme: 3000, listView: 5000, textScale: 5000 },
      });
      expect(s?.updatedAt).toBe(5000);
      expect(await db.outbox.count()).toBe(0);
    } finally {
      db.close();
    }
  });

  it('nie nadpisuje istniejących wartości nowych pól', async () => {
    const name = uniqueName();
    const raw = openV1(name);
    await raw.table('settings').put({
      id: 'settings',
      createdAt: 1,
      updatedAt: 2,
      fieldClock: { listView: 1 },
      listView: 'timeline',
      timeZone: 'UTC',
    });
    raw.close();

    const db = createDb(name);
    try {
      const s = await db.settings.get('settings');
      expect(s?.listView).toBe('timeline');
      expect(s?.fieldClock['listView']).toBe(1);
      expect(s?.textScale).toBe('normal');
      expect(s?.fieldClock['textScale']).toBe(2);
    } finally {
      db.close();
    }
  });
});
