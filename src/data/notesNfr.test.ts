/**
 * NFR1 (spec §12): 500 notatek po 10 linków — backlinki i lista poprawne. Bez progu czasu:
 * fake-indexeddb nie odwzorowuje wydajności przeglądarki (czas mierzy e2e, Task 11).
 */
import { afterEach, beforeEach, describe, expect } from 'vitest';
import { itTiming } from '../test/timing';
import type { NoteDoc } from '../domain/noteDoc';
import { createDb, type RytmDB } from './db';
import { newId } from './meta';
import { createRepositories, type Repositories } from './repositories';

const T0 = 1_766_000_000_000;
const NOTES = 500;
const LINKS = 10;

let db: RytmDB;
let repo: Repositories;

beforeEach(async () => {
  db = createDb(`test-${newId()}`);
  await db.open();
  repo = createRepositories(db);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

/** Deterministyczny PRNG (mulberry32) — powtarzalne losowanie celów. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function linksDoc(ids: readonly string[]): NoteDoc {
  return {
    type: 'doc',
    content: ids.map((noteId) => ({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Zob. ' },
        { type: 'wikiLink', attrs: { noteId, label: 'Notatka' } },
      ],
    })),
  };
}

describe('NFR1: 500 notatek × 10 linków', () => {
  itTiming(
    'backlinks poprawne dla 20 losowych celów, all() zwraca 500',
    async () => {
      const rand = rng(1e9 + 7);
      const pick = (n: number): number => Math.floor(rand() * n);
      const ids = Array.from({ length: NOTES }, () => newId());
      const targets = new Map<string, string[]>(); // źródło → cele
      for (const [i, id] of ids.entries()) {
        const set = new Set<string>();
        while (set.size < LINKS) {
          const j = pick(NOTES);
          if (j !== i) set.add(ids[j] ?? id);
        }
        targets.set(id, [...set]);
      }

      await db.transaction('rw', db.notes, db.outbox, async () => {
        for (const [i, id] of ids.entries()) {
          await repo.notes.create(
            { id, title: `Notatka ${String(i)}`, doc: linksDoc(targets.get(id) ?? []) },
            T0 + i,
          );
        }
      });

      expect(await repo.notes.all()).toHaveLength(NOTES);
      for (let k = 0; k < 20; k++) {
        const x = ids[pick(NOTES)];
        if (x === undefined) throw new Error('brak id');
        const expected = ids.filter((src) => targets.get(src)?.includes(x) === true).sort();
        const got = (await repo.notes.backlinks(x)).map((n) => n.id).sort();
        expect(got).toEqual(expected);
      }
      const sample = await repo.notes.get(ids[0] ?? '');
      expect(sample?.linkedNoteIds).toEqual(targets.get(ids[0] ?? ''));
    },
    30_000,
  ); // ~0,3 s lokalnie; zapas na pokrycie i wolne CI (to nie jest próg wydajności)
});
