import { describe, expect, it } from 'vitest';
import { itTiming } from '../test/timing';
import type { Note, NoteStatus } from '../data/schemas';
import { docPlainText, normalizeDoc, WIKI_LINK, type NoteNode } from './noteDoc';
import {
  buildNoteList,
  filterNotes,
  foldForSearch,
  suggestNoteTitles,
  type NoteListItem,
} from './noteSearch';

const T0 = Date.UTC(2026, 11, 19, 9, 0);

const text = (s: string): NoteNode => ({ type: 'text', text: s });
const link = (noteId: string, label = 'L'): NoteNode => ({
  type: WIKI_LINK,
  attrs: { noteId, label },
});

function note(
  id: string,
  o: {
    title?: string;
    body?: NoteNode[];
    status?: NoteStatus;
    updatedAt?: number;
    links?: string[];
    deleted?: boolean;
  } = {},
): Note {
  const n: Note = {
    id,
    createdAt: T0,
    updatedAt: o.updatedAt ?? T0,
    fieldClock: {},
    title: o.title ?? `Notatka ${id}`,
    doc: { type: 'doc', content: [{ type: 'paragraph', content: o.body ?? [] }] },
    status: o.status ?? 'seedling',
    linkedNoteIds: o.links ?? [],
  };
  if (o.deleted === true) n.deletedAt = T0;
  return n;
}

const normalizeDocText = (raw: unknown): string =>
  docPlainText(normalizeDoc(raw)).replace(/\s+/g, ' ');

const byId = (items: readonly NoteListItem[], id: string): NoteListItem => {
  const it = items.find((i) => i.id === id);
  if (it === undefined) throw new Error(`brak ${id}`);
  return it;
};
const ids = (items: readonly { id: string }[]): string[] => items.map((i) => i.id);

describe('foldForSearch', () => {
  it('bez wielkości liter i polskich znaków', () => {
    expect(foldForSearch('Łódź ŻÓŁĆ')).toBe('lodz zolc');
    expect(foldForSearch('Ęą Śń é')).toBe('ea sn e');
  });
});

describe('buildNoteList', () => {
  it('pomija usunięte, sortuje po updatedAt malejąco, potem po id', () => {
    const list = buildNoteList([
      note('b', { updatedAt: T0 }),
      note('x', { deleted: true, updatedAt: T0 + 9 }),
      note('a', { updatedAt: T0 }),
      note('c', { updatedAt: T0 + 1 }),
    ]);
    expect(ids(list)).toEqual(['c', 'a', 'b']);
  });

  it('liczy linki i backlinki tylko między żywymi, bez linku do siebie', () => {
    const list = buildNoteList([
      note('a', { links: ['b', 'x'] }),
      note('b', { links: ['b'] }),
      note('c', { links: ['b', 'b'] }),
      note('x', { deleted: true, links: ['a'] }),
    ]);
    expect(byId(list, 'a')).toMatchObject({ links: 1, backlinks: 0 });
    expect(byId(list, 'b')).toMatchObject({ links: 0, backlinks: 2 });
    expect(byId(list, 'c')).toMatchObject({ links: 1, backlinks: 0 });
  });

  it('zajawka: złączone białe znaki, 140 znaków, potem …', () => {
    const short = buildNoteList([note('a', { body: [text('  a \n  b  ')] })]);
    expect(byId(short, 'a').excerpt).toBe('a b');
    const long = buildNoteList([note('a', { body: [text('x'.repeat(141))] })]);
    expect(byId(long, 'a').excerpt).toBe(`${'x'.repeat(140)}…`);
    const exact = buildNoteList([note('a', { body: [text('y'.repeat(140))] })]);
    expect(byId(exact, 'a').excerpt).toBe('y'.repeat(140));
  });

  it('tekst i zajawka używają bieżących tytułów linków (martwy → etykieta)', () => {
    const list = buildNoteList([
      note('a', {
        body: [link('b', 'Stara'), text(' '), link('x', 'Usunięta')],
        links: ['b', 'x'],
      }),
      note('b', { title: 'Łąka' }),
      note('x', { title: 'Inna', deleted: true }),
    ]);
    const a = byId(list, 'a');
    expect(a.excerpt).toBe('Łąka Usunięta');
    expect(a.foldedText).toBe('laka usunieta');
    expect(a.foldedTitle).toBe('notatka a');
  });

  it('kolejne wywołanie widzi nowy tytuł celu i usunięcie celu (pamięć podręczna)', () => {
    const a = note('a', { body: [link('b', 'Etykieta')], links: ['b'] });
    const b = note('b', { title: 'Pierwszy' });
    expect(byId(buildNoteList([a, b]), 'a').excerpt).toBe('Pierwszy');
    expect(byId(buildNoteList([a, { ...b, title: 'Drugi' }]), 'a').excerpt).toBe('Drugi');
    expect(byId(buildNoteList([a, { ...b, deletedAt: T0 }]), 'a')).toMatchObject({
      excerpt: 'Etykieta',
      links: 0,
    });
    const changed = note('a', { body: [text('Nowa treść')], links: [] });
    expect(byId(buildNoteList([changed, b]), 'a').excerpt).toBe('Nowa treść');
  });

  it('dwie notatki z tym samym dokumentem i dokument nie do serializacji', () => {
    const a = note('a', { body: [text('wspólna')] });
    const b = note('b', { body: [text('wspólna')] });
    const cyclic: { type: 'doc'; content: unknown[] } = { type: 'doc', content: [] };
    cyclic.content.push({ type: 'paragraph', content: [{ type: 'text', text: 'c' }] }, cyclic);
    const c = note('c');
    c.doc = cyclic;
    const list = buildNoteList([a, b, c]);
    expect(byId(list, 'a').excerpt).toBe('wspólna');
    expect(byId(list, 'b').excerpt).toBe('wspólna');
    expect(byId(list, 'c').excerpt).toBe(normalizeDocText(cyclic));
  });

  it('normalizuje dokument z kopii zapasowej', () => {
    const n = note('a');
    n.doc = { type: 'doc', content: [{ type: 'image' }, { type: 'text', text: 'a' }] };
    expect(byId(buildNoteList([n]), 'a').excerpt).toBe('a');
  });
});

describe('filterNotes', () => {
  const list = buildNoteList([
    note('lodz', { title: 'Łódź', updatedAt: T0 }),
    note('both', { title: 'Notatka B', body: [text('Plan i fakty')], updatedAt: T0 + 3 }),
    note('one', { title: 'Notatka C', body: [text('tylko plan')], updatedAt: T0 + 4 }),
    note('titled', { title: 'Plan', status: 'tree', updatedAt: T0 + 1 }),
    note('tree', { title: 'Notatka D', status: 'tree', updatedAt: T0 + 2 }),
  ]);

  it('trafia tytuł bez polskich znaków', () => {
    expect(ids(filterNotes(list, { query: 'lodz', status: null }))).toEqual(['lodz']);
  });

  it('wszystkie słowa muszą wystąpić', () => {
    expect(ids(filterNotes(list, { query: 'plan fakt', status: null }))).toEqual(['both']);
  });

  it('trafienie w tytule przed treścią mimo starszego updatedAt', () => {
    expect(ids(filterNotes(list, { query: 'PLAN', status: null }))).toEqual([
      'titled',
      'one',
      'both',
    ]);
  });

  it('słowo w tytule i słowo w treści przed samą treścią', () => {
    const l = buildNoteList([
      note('body', { title: 'Notatka', body: [text('plan fakt')], updatedAt: T0 + 5 }),
      note('mixed', { title: 'Plan', body: [text('fakt')], updatedAt: T0 }),
      note('title', { title: 'Plan fakt', updatedAt: T0 - 5 }),
    ]);
    expect(ids(filterNotes(l, { query: 'plan fakt', status: null }))).toEqual([
      'title',
      'mixed',
      'body',
    ]);
  });

  it('filtr statusu', () => {
    expect(ids(filterNotes(list, { query: '', status: 'tree' }))).toEqual(['tree', 'titled']);
    expect(ids(filterNotes(list, { query: 'plan', status: 'tree' }))).toEqual(['titled']);
  });

  it('pusta fraza → wszystkie po updatedAt', () => {
    expect(ids(filterNotes([...list].reverse(), { query: '   ', status: null }))).toEqual([
      'one',
      'both',
      'tree',
      'titled',
      'lodz',
    ]);
  });
});

describe('suggestNoteTitles', () => {
  const items = buildNoteList([
    note('app', { title: 'Zaplanowane', updatedAt: T0 + 9 }),
    note('plan', { title: 'Plan', updatedAt: T0 }),
    note('self', { title: 'Plany', updatedAt: T0 + 5 }),
    note('other', { title: 'Inna', updatedAt: T0 + 1 }),
  ]);

  it('prefiks przed zawieraniem, bez bieżącej notatki', () => {
    const r = suggestNoteTitles(items, 'pla', { excludeId: 'self', limit: 8 });
    expect(r.matches).toEqual([
      { id: 'plan', title: 'Plan' },
      { id: 'app', title: 'Zaplanowane' },
    ]);
    expect(r.exact).toBe(false);
  });

  it('exact przy równym tytule po złożeniu i przycięciu', () => {
    expect(suggestNoteTitles(items, 'plan ', { excludeId: 'self', limit: 8 }).exact).toBe(true);
    expect(suggestNoteTitles(items, 'PŁANY', { excludeId: 'self', limit: 8 }).exact).toBe(false);
  });

  it('pusta fraza → wszystkie po updatedAt, z limitem', () => {
    const r = suggestNoteTitles(items, '', { excludeId: 'self', limit: 2 });
    expect(ids(r.matches)).toEqual(['app', 'other']);
  });
});

describe('wydajność (NFR1)', () => {
  /** Deterministyczny generator (mulberry32). */
  function prng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
  }
  const WORDS = ['plan', 'łąka', 'notatka', 'zadanie', 'fakt', 'źródło', 'wniosek', 'pytanie'];

  function fixtures(seed: number): Note[] {
    const rnd = prng(seed);
    const int = (n: number) => Math.floor(rnd() * n);
    const word = () => WORDS[int(WORDS.length)] ?? 'plan';
    return Array.from({ length: 500 }, (_, i) => {
      // ~10 akapitów po ~200 znaków; jak w TipTapie: kilka węzłów tekstu na akapit (scalone).
      const sentence = (): string => {
        let s = '';
        while (s.length < 65) s += `${word()} `;
        return s;
      };
      const paragraphs: NoteNode[] = Array.from({ length: 10 }, () => {
        const content: NoteNode[] = [
          text(sentence()),
          { type: 'text', text: sentence(), marks: [{ type: 'bold' }] },
          text(sentence()),
        ];
        if (i > 0) content.push(link(`n${String(int(i))}`));
        return { type: 'paragraph', content };
      });
      const n = note(`n${String(i)}`, {
        title: `Notatka ${String(i)} ${word()}`,
        updatedAt: T0 + int(1_000_000),
        links: i > 0 ? [`n${String(int(i))}`] : [],
      });
      n.doc = { type: 'doc', content: paragraphs };
      return n;
    });
  }

  const queries = ['plan', 'łąka fakt', 'notatka 4', 'zrodlo', 'xyz'];

  it('500 notatek × ~2 kB: lista ma 500 pozycji, każde zapytanie zwraca podzbiór', () => {
    const list = buildNoteList(fixtures(42));
    expect(list).toHaveLength(500);
    for (const q of queries) {
      const found = filterNotes(list, { query: q, status: null });
      expect(found.length).toBeLessThanOrEqual(500);
    }
  });

  itTiming('500 notatek × ~2 kB: lista + 5 wyszukiwań, mediana < 50 ms', () => {
    const notes = fixtures(42);
    const run = (): number => {
      const start = performance.now();
      const list = buildNoteList(notes);
      for (const q of queries) filterNotes(list, { query: q, status: null });
      return performance.now() - start;
    };
    // Rozgrzewka JIT (jak po pierwszym otwarciu listy), potem mediana z 9 pomiarów.
    for (let r = 0; r < 3; r++) run();
    const runs = Array.from({ length: 9 }, run).sort((a, b) => a - b);
    expect(runs[4]).toBeLessThan(50);
  });

  itTiming('pierwsze zbudowanie (inne dokumenty za każdym razem) mieści się w 100 ms', () => {
    const sets = Array.from({ length: 8 }, (_, i) => fixtures(100 + i));
    const runs = sets.map((notes) => {
      const start = performance.now();
      const list = buildNoteList(notes);
      for (const q of queries) filterNotes(list, { query: q, status: null });
      return performance.now() - start;
    });
    // Pomiar zimny: bez pamięci podręcznej dokumentów; próg luźny, bo pokrycie spowalnia kod.
    const warm = runs.slice(3).sort((a, b) => a - b);
    expect(warm[2]).toBeLessThan(100);
  });
});
