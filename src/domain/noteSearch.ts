/**
 * Lista notatek, wyszukiwanie i podpowiedzi tytułów (Ruling 20, 21, 23 planu 1e).
 * Czysta logika: lista w pamięci, bez indeksu — 500 notatek (NFR1) mieści się w budżecie.
 */
import type { Note, NoteStatus } from '../data/schemas';
import { docPlainText, extractLinkedNoteIds, normalizeDoc, type NoteDoc } from './noteDoc';

export const EXCERPT_CHARS = 140;

/** Polskie litery (małe) → ASCII; reszta znaków spoza ASCII przechodzi przez NFD. */
const POLISH: Readonly<Record<string, string>> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};
const POLISH_RE = /[ąćęłńóśźż]/g;
// eslint-disable-next-line no-control-regex -- zakres ASCII
const NON_ASCII_RE = /[^\x00-\x7f]/;

/**
 * Bez wielkości liter i znaków diakrytycznych (`toLocaleLowerCase('pl')`, `ł → l`, NFD bez
 * `\p{M}`). Polskie litery zamieniane wprost (2 kB tekstu × 500 notatek przy każdym
 * odświeżeniu listy — ~2× szybciej niż NFD); NFD tylko, gdy zostały inne znaki spoza ASCII.
 */
export function foldForSearch(s: string): string {
  const lower = s.toLocaleLowerCase('pl').replace(POLISH_RE, (c) => POLISH[c] ?? c);
  return NON_ASCII_RE.test(lower) ? lower.normalize('NFD').replace(/\p{M}/gu, '') : lower;
}

export interface NoteListItem {
  id: string;
  title: string;
  status: NoteStatus;
  updatedAt: number;
  excerpt: string;
  links: number;
  backlinks: number;
  foldedTitle: string;
  foldedText: string;
}

function byRecency(a: { updatedAt: number; id: string }, b: { updatedAt: number; id: string }) {
  return b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Pierwsze `EXCERPT_CHARS` punktów kodowych tekstu po złączeniu białych znaków, z `…`, gdy
 * dłuższy. Czyta tylko początek tekstu (notatka może mieć wiele kB).
 */
function excerptOf(text: string): string {
  let out = '';
  let count = 0;
  let space = false;
  for (const ch of text) {
    if (/\s/.test(ch)) {
      space = count > 0;
      continue;
    }
    const add = space ? 2 : 1;
    if (count + add > EXCERPT_CHARS) return `${out}…`;
    out += space ? ` ${ch}` : ch;
    count += add;
    space = false;
  }
  return out;
}

/**
 * Unikalne cele linków notatki, które są żywe (w `live`) i różne od niej samej.
 * Wspólna definicja listy i eksportu badawczego (Ruling 21, 29).
 */
export function liveLinkTargets(
  note: Pick<Note, 'id' | 'linkedNoteIds'>,
  live: ReadonlySet<string>,
): Set<string> {
  const out = new Set<string>();
  for (const id of note.linkedNoteIds) if (id !== note.id && live.has(id)) out.add(id);
  return out;
}

/** Tekst dokumentu wyliczony dla danego zestawu tytułów jego linków. */
interface DocText {
  titlesKey: string;
  excerpt: string;
  foldedText: string;
}

interface DocEntry {
  doc: NoteDoc;
  /** Wszystkie cele `wikiLink` dokumentu (także własne id — tekst nie zależy od notatki). */
  linkIds: string[];
  text?: DocText;
}

/**
 * Pamięć podręczna `buildNoteList` (memoizacja, wynik identyczny jak bez niej): klucz to
 * JSON dokumentu, więc zmiana treści zawsze liczy się od nowa; tekst przeliczany, gdy zmieni
 * się tytuł lub istnienie któregoś celu linku. Każde wywołanie zostawia tylko wpisy
 * dokumentów z tego wywołania (pamięć ograniczona do bieżącej listy). Lista odświeża się
 * przy każdej zmianie w tabeli notatek, a normalizacja 500 dokumentów to większość kosztu.
 */
let docCache = new Map<string, DocEntry>();

function docKey(doc: unknown): string | undefined {
  try {
    return JSON.stringify(doc);
  } catch {
    return undefined; // np. cykl albo BigInt w egzotycznym imporcie — bez pamięci podręcznej
  }
}

function docText(entry: DocEntry, titles: ReadonlyMap<string, string>): DocText {
  const titlesKey = entry.linkIds
    .map((id) => {
      const t = titles.get(id);
      return t === undefined ? '0' : `1${t}`;
    })
    .join('\u0000');
  if (entry.text?.titlesKey === titlesKey) return entry.text;
  const text = docPlainText(entry.doc, (id) => titles.get(id));
  entry.text = { titlesKey, excerpt: excerptOf(text), foldedText: foldForSearch(text) };
  return entry.text;
}

/** Żywe notatki z zajawką, licznikami linków i polami do wyszukiwania; `updatedAt` malejąco. */
export function buildNoteList(notes: readonly Note[]): NoteListItem[] {
  const live = notes.filter((n) => n.deletedAt === undefined);
  const titles = new Map(live.map((n) => [n.id, n.title]));
  const liveIds = new Set(titles.keys());
  const targets = new Map(live.map((n) => [n.id, liveLinkTargets(n, liveIds)]));
  const backlinks = new Map<string, number>();
  for (const set of targets.values()) {
    for (const id of set) backlinks.set(id, (backlinks.get(id) ?? 0) + 1);
  }
  const nextCache = new Map<string, DocEntry>();
  const items = live.map((n): NoteListItem => {
    const key = docKey(n.doc);
    let entry = key === undefined ? undefined : (nextCache.get(key) ?? docCache.get(key));
    if (entry === undefined) {
      const doc = normalizeDoc(n.doc);
      entry = { doc, linkIds: extractLinkedNoteIds(doc, '') };
    }
    if (key !== undefined) nextCache.set(key, entry);
    const { excerpt, foldedText } = docText(entry, titles);
    return {
      id: n.id,
      title: n.title,
      status: n.status,
      updatedAt: n.updatedAt,
      excerpt,
      links: targets.get(n.id)?.size ?? 0,
      backlinks: backlinks.get(n.id) ?? 0,
      foldedTitle: foldForSearch(n.title),
      foldedText,
    };
  });
  docCache = nextCache;
  return items.sort(byRecency);
}

function queryWords(query: string): string[] {
  return foldForSearch(query)
    .split(/\s+/)
    .filter((w) => w !== '');
}

/**
 * Wszystkie słowa zapytania muszą wystąpić w tytule lub treści. Kolejność: wszystkie słowa
 * w tytule, potem część w tytule, potem tylko w treści; w grupach `updatedAt` malejąco.
 */
export function filterNotes(
  items: readonly NoteListItem[],
  q: { query: string; status: NoteStatus | null },
): NoteListItem[] {
  const words = queryWords(q.query);
  const ranked: { item: NoteListItem; rank: number }[] = [];
  for (const item of items) {
    if (q.status !== null && item.status !== q.status) continue;
    let inTitle = 0;
    let all = true;
    for (const w of words) {
      if (item.foldedTitle.includes(w)) inTitle++;
      else if (!item.foldedText.includes(w)) {
        all = false;
        break;
      }
    }
    if (!all) continue;
    const rank = words.length === 0 || inTitle === words.length ? 0 : inTitle > 0 ? 1 : 2;
    ranked.push({ item, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank || byRecency(a.item, b.item)).map((r) => r.item);
}

/**
 * Podpowiedzi do wyszukiwarki `[[`: prefiks tytułu przed zawieraniem, potem `updatedAt`;
 * bez `excludeId`. `exact` — któryś tytuł (poza `excludeId`) równy zapytaniu po złożeniu.
 */
export function suggestNoteTitles(
  items: readonly Pick<NoteListItem, 'id' | 'title' | 'foldedTitle' | 'updatedAt'>[],
  query: string,
  opts: { excludeId: string; limit: number },
): { matches: { id: string; title: string }[]; exact: boolean } {
  const q = foldForSearch(query.trim());
  let exact = false;
  const ranked: { item: (typeof items)[number]; rank: number }[] = [];
  for (const item of items) {
    if (item.id === opts.excludeId) continue;
    if (item.foldedTitle === q) exact = true;
    const rank = item.foldedTitle.startsWith(q) ? 0 : item.foldedTitle.includes(q) ? 1 : -1;
    if (rank >= 0) ranked.push({ item, rank });
  }
  const matches = ranked
    .sort((a, b) => a.rank - b.rank || byRecency(a.item, b.item))
    .slice(0, Math.max(0, opts.limit))
    .map(({ item }) => ({ id: item.id, title: item.title }));
  return { matches, exact };
}
