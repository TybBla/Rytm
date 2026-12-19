/**
 * Model dokumentu notatki (JSON TipTapa) — czysta logika bez TipTapa i DOM.
 *
 * `normalizeDoc` sprowadza dowolny JSON do białej listy węzłów, znaczników i atrybutów
 * (Ruling 1 planu 1e), tak by każde wejście do edytora, druku i eksportu było poprawnym
 * dokumentem dla schematu ProseMirrora. Wynik jest kanoniczny: klucze tylko z wartością
 * (bez `undefined`, bez pustych `attrs`/`marks`/`content` tam, gdzie treść jest opcjonalna).
 */

export const NOTE_TEXT_COLORS = [
  'gray',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
] as const;
export type NoteTextColor = (typeof NOTE_TEXT_COLORS)[number];

export const NOTE_HIGHLIGHTS = ['yellow', 'green', 'blue', 'pink', 'orange', 'purple'] as const;
export type NoteHighlight = (typeof NOTE_HIGHLIGHTS)[number];

export const CALLOUT_COLORS = ['sage', 'clay', 'sand', 'sky'] as const;
export type CalloutColor = (typeof CALLOUT_COLORS)[number];

export const CALLOUT_EMOJI = ['💡', '⚠️', '✅', '📌', '❓', '📝'] as const;
export type CalloutEmoji = (typeof CALLOUT_EMOJI)[number];

export const TEXT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export const LINK_PROTOCOLS = ['http:', 'https:', 'mailto:'] as const;

/** Typy numeracji listy numerowanej (atrybut `type` w `orderedList`, jak w HTML `<ol type>`). */
export const ORDERED_LIST_TYPES = ['1', 'a', 'A', 'i', 'I'] as const;

export const WIKI_LINK = 'wikiLink';
export const MAX_LABEL_CHARS = 200;
export const MAX_NOTE_ID_CHARS = 64;
export const MAX_CODE_LANGUAGE_CHARS = 32;
/**
 * Limit zagnieżdżenia przy normalizacji (ochrona stosu). Poddrzewo głębsze zamienia się
 * w zwykły tekst. Prawdziwe dokumenty są dużo płytsze.
 */
export const MAX_DOC_DEPTH = 64;

export interface NoteMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface NoteNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NoteNode[];
  marks?: NoteMark[];
  text?: string;
}

export interface NoteDoc {
  type: 'doc';
  content: NoteNode[];
}

export function emptyDoc(): NoteDoc {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

// ---------- odczyt nieznanego wejścia (tylko własne pola, bez prototypu) ----------

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function own(o: Obj, key: string): unknown {
  return Object.hasOwn(o, key) ? o[key] : undefined;
}

function typeOf(v: unknown): string | undefined {
  if (!isObj(v)) return undefined;
  const t = own(v, 'type');
  return typeof t === 'string' ? t : undefined;
}

function attrsOf(o: Obj): Obj {
  const a = own(o, 'attrs');
  return isObj(a) ? a : {};
}

function childrenOf(o: Obj): readonly unknown[] {
  const c = own(o, 'content');
  return Array.isArray(c) ? c : [];
}

function oneOf<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find((x) => x === v);
}

function intAtLeast(v: unknown, min: number): number | undefined {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min ? v : undefined;
}

/** Przycina do `max` punktów kodowych (nie rozcina par surogatów). */
function clip(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max).join('');
}

/** Buduje obiekt atrybutów bez pustych wartości. */
function attrs(entries: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entries)) if (v !== undefined) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

function node(
  type: string,
  a: Record<string, unknown> | undefined,
  content?: NoteNode[],
  marks?: NoteMark[],
): NoteNode {
  const n: NoteNode = { type };
  if (a !== undefined) n.attrs = a;
  if (content !== undefined && content.length > 0) n.content = content;
  if (marks !== undefined && marks.length > 0) n.marks = marks;
  return n;
}

function textNode(text: string, marks?: NoteMark[]): NoteNode[] {
  if (text === '') return [];
  const n: NoteNode = { type: 'text', text };
  if (marks !== undefined && marks.length > 0) n.marks = marks;
  return [n];
}

const emptyParagraph = (): NoteNode => ({ type: 'paragraph' });

// ---------- znaczniki ----------

const SIMPLE_MARKS: ReadonlySet<string> = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
]);

function isAllowedHref(href: string): boolean {
  try {
    const protocol = new URL(href).protocol;
    return LINK_PROTOCOLS.some((p) => p === protocol);
  } catch {
    return false;
  }
}

function normMark(raw: unknown): NoteMark | undefined {
  const type = typeOf(raw);
  if (type === undefined || !isObj(raw)) return undefined;
  if (SIMPLE_MARKS.has(type)) return { type };
  const a = attrsOf(raw);
  switch (type) {
    case 'link': {
      const href = own(a, 'href');
      return typeof href === 'string' && isAllowedHref(href)
        ? { type, attrs: { href } }
        : undefined;
    }
    case 'noteColor': {
      const color = oneOf(NOTE_TEXT_COLORS, own(a, 'color'));
      return color === undefined ? undefined : { type, attrs: { color } };
    }
    case 'noteHighlight': {
      const color = oneOf(NOTE_HIGHLIGHTS, own(a, 'color'));
      return color === undefined ? undefined : { type, attrs: { color } };
    }
    default:
      return undefined;
  }
}

function normMarks(o: Obj): NoteMark[] {
  const raw = own(o, 'marks');
  if (!Array.isArray(raw)) return [];
  const out: NoteMark[] = [];
  for (const r of raw) {
    const m = normMark(r);
    if (m !== undefined && !out.some((x) => x.type === m.type)) out.push(m);
  }
  // `code` w TipTapie wyklucza wszystkie inne znaczniki (`excludes: '_'`).
  const code = out.find((m) => m.type === 'code');
  return code === undefined ? out : [code];
}

// ---------- spłaszczanie zbyt głębokich poddrzew (iteracyjnie, bez rekurencji) ----------

function flatText(root: unknown): string {
  let out = '';
  const seen = new Set<unknown>();
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!isObj(cur) || seen.has(cur)) continue;
    seen.add(cur);
    const text = own(cur, 'text');
    if (typeof text === 'string') out += text;
    else if (typeOf(cur) === WIKI_LINK) {
      const label = own(attrsOf(cur), 'label');
      if (typeof label === 'string') out += label;
    }
    const kids = childrenOf(cur);
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

// ---------- węzły ----------

const INLINE_TYPES: ReadonlySet<string> = new Set(['text', 'hardBreak', WIKI_LINK]);

/** Węzły z białej listy (do odróżnienia „znanego bez treści” od „nieznanego z `text`”). */
const KNOWN_TYPES: ReadonlySet<string> = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'hardBreak',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'horizontalRule',
  'codeBlock',
  'callout',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  WIKI_LINK,
]);

function unknownText(o: Obj, type: string): string | undefined {
  if (KNOWN_TYPES.has(type)) return undefined;
  const text = own(o, 'text');
  return typeof text === 'string' ? text : undefined;
}

function normWikiLink(o: Obj): NoteNode[] {
  const a = attrsOf(o);
  const rawLabel = own(a, 'label');
  const label = clip(typeof rawLabel === 'string' ? rawLabel : '', MAX_LABEL_CHARS);
  const noteId = own(a, 'noteId');
  const marks = normMarks(o);
  if (typeof noteId === 'string' && noteId !== '' && noteId.length <= MAX_NOTE_ID_CHARS) {
    return [node(WIKI_LINK, { noteId, label }, undefined, marks)];
  }
  return textNode(label, marks);
}

/** Dzieci w kontekście inline (akapit, nagłówek). */
function inlineChildren(o: Obj, depth: number): NoteNode[] {
  return childrenOf(o).flatMap((c) => normInline(c, depth + 1));
}

function normInline(raw: unknown, depth: number): NoteNode[] {
  const type = typeOf(raw);
  if (type === undefined || !isObj(raw)) return [];
  if (depth >= MAX_DOC_DEPTH) return textNode(flatText(raw));
  switch (type) {
    case 'text': {
      const text = own(raw, 'text');
      return typeof text === 'string' ? textNode(text, normMarks(raw)) : [];
    }
    case 'hardBreak':
      return [node('hardBreak', undefined, undefined, normMarks(raw))];
    case WIKI_LINK:
      return normWikiLink(raw);
    default: {
      const text = unknownText(raw, type);
      if (text !== undefined) return textNode(text, normMarks(raw));
      return inlineChildren(raw, depth);
    }
  }
}

/** Dzieci bloku kodu: tylko tekst bez znaczników. */
function normCode(raw: unknown, depth: number): NoteNode[] {
  const type = typeOf(raw);
  if (type === undefined || !isObj(raw)) return [];
  if (depth >= MAX_DOC_DEPTH) return textNode(flatText(raw));
  switch (type) {
    case 'text': {
      const text = own(raw, 'text');
      return typeof text === 'string' ? textNode(text) : [];
    }
    case 'hardBreak':
      return textNode('\n');
    case WIKI_LINK:
      return normWikiLink(raw).flatMap((n) => textNode(n.text ?? stringAttr(n, 'label')));
    default: {
      const text = unknownText(raw, type);
      if (text !== undefined) return textNode(text);
      return childrenOf(raw).flatMap((c) => normCode(c, depth + 1));
    }
  }
}

function stringAttr(n: NoteNode, key: string): string {
  const v = n.attrs?.[key];
  return typeof v === 'string' ? v : '';
}

function isInline(n: NoteNode): boolean {
  return INLINE_TYPES.has(n.type);
}

/** Owija kolejne węzły inline w akapity. */
function group(nodes: readonly NoteNode[]): NoteNode[] {
  const out: NoteNode[] = [];
  let run: NoteNode[] = [];
  const flush = (): void => {
    if (run.length > 0) out.push(node('paragraph', undefined, run));
    run = [];
  };
  for (const n of nodes) {
    if (isInline(n)) run.push(n);
    else {
      flush();
      out.push(n);
    }
  }
  flush();
  return out;
}

/** Bloki z dzieci `o` (inline owinięte w akapity). */
function blocks(o: Obj, depth: number): NoteNode[] {
  return group(childrenOf(o).flatMap((c) => normBlock(c, depth + 1)));
}

/** Treść `block+`: pusta → jeden pusty akapit. */
function blocksOrParagraph(o: Obj, depth: number): NoteNode[] {
  const b = blocks(o, depth);
  return b.length > 0 ? b : [emptyParagraph()];
}

function textAlign(a: Obj): TextAlign | undefined {
  return oneOf(TEXT_ALIGNS, own(a, 'textAlign'));
}

/**
 * Węzeł w kontekście blokowym. Zwraca bloki albo węzły inline (te owija `group`).
 */
function normBlock(raw: unknown, depth: number): NoteNode[] {
  const type = typeOf(raw);
  if (type === undefined || !isObj(raw)) return [];
  if (depth >= MAX_DOC_DEPTH) {
    const text = flatText(raw);
    return text === '' ? [] : [node('paragraph', undefined, textNode(text))];
  }
  const a = attrsOf(raw);
  switch (type) {
    case 'paragraph':
      return [node(type, attrs({ textAlign: textAlign(a) }), inlineChildren(raw, depth))];
    case 'heading': {
      const level = intAtLeast(own(a, 'level'), 1);
      const lvl = level !== undefined && level <= 3 ? level : undefined;
      return [
        node(type, attrs({ level: lvl, textAlign: textAlign(a) }), inlineChildren(raw, depth)),
      ];
    }
    case 'codeBlock': {
      const lang = own(a, 'language');
      const language =
        typeof lang === 'string' && lang !== '' && lang.length <= MAX_CODE_LANGUAGE_CHARS
          ? lang
          : undefined;
      return [
        node(
          type,
          attrs({ language }),
          childrenOf(raw).flatMap((c) => normCode(c, depth + 1)),
        ),
      ];
    }
    case 'horizontalRule':
      return [{ type }];
    case 'blockquote':
      return [node(type, undefined, blocksOrParagraph(raw, depth))];
    case 'callout':
      return [
        node(
          type,
          {
            emoji: oneOf(CALLOUT_EMOJI, own(a, 'emoji')) ?? '💡',
            color: oneOf(CALLOUT_COLORS, own(a, 'color')) ?? 'sage',
          },
          blocksOrParagraph(raw, depth),
        ),
      ];
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      const items = listItems(raw, type === 'taskList' ? 'taskItem' : 'listItem', depth);
      if (items.length === 0) return [];
      const listAttrs =
        type === 'orderedList'
          ? attrs({
              start: intAtLeast(own(a, 'start'), 1),
              type: oneOf(ORDERED_LIST_TYPES, own(a, 'type')),
            })
          : undefined;
      return [node(type, listAttrs, items)];
    }
    case 'table': {
      const rows = tableRows(raw, depth);
      return rows.length === 0 ? [] : [node(type, undefined, rows)];
    }
    case 'text':
    case 'hardBreak':
    case WIKI_LINK:
      return normInline(raw, depth);
    default: {
      // listItem/taskItem/tableRow/komórki poza swoim rodzicem, zagnieżdżony doc i nieznane
      // węzły: przezroczyste (treść w miejscu); nieznany z `text` → tekst.
      const text = unknownText(raw, type);
      if (text !== undefined) return textNode(text, normMarks(raw));
      return childrenOf(raw).flatMap((c) => normBlock(c, depth + 1));
    }
  }
}

// ---------- listy ----------

type ItemType = 'listItem' | 'taskItem';

/** Treść pozycji listy: `paragraph block*`. */
function itemContent(blocksIn: NoteNode[]): NoteNode[] {
  const first = blocksIn[0];
  return first?.type === 'paragraph' ? blocksIn : [emptyParagraph(), ...blocksIn];
}

function makeItem(itemType: ItemType, content: NoteNode[], checked?: boolean): NoteNode {
  return node(
    itemType,
    itemType === 'taskItem' ? attrs({ checked }) : undefined,
    itemContent(content),
  );
}

function listItems(list: Obj, itemType: ItemType, depth: number): NoteNode[] {
  const out: NoteNode[] = [];
  for (const c of childrenOf(list)) {
    const t = typeOf(c);
    if (isObj(c) && (t === 'listItem' || t === 'taskItem')) {
      const checked = t === 'taskItem' ? own(attrsOf(c), 'checked') : undefined;
      out.push(
        makeItem(
          itemType,
          blocks(c, depth + 1),
          typeof checked === 'boolean' ? checked : undefined,
        ),
      );
    } else {
      for (const b of group(normBlock(c, depth + 1))) out.push(makeItem(itemType, [b]));
    }
  }
  return out;
}

// ---------- tabele ----------

const CELL_TYPES: ReadonlySet<string> = new Set(['tableCell', 'tableHeader']);

function colwidth(v: unknown): number[] | undefined {
  if (!Array.isArray(v) || v.length === 0) return undefined;
  const out: number[] = [];
  for (const x of v) {
    const n = intAtLeast(x, 1);
    if (n === undefined) return undefined;
    out.push(n);
  }
  return out;
}

function makeCell(c: Obj, type: string, depth: number): NoteNode {
  const a = attrsOf(c);
  return node(
    type,
    attrs({
      colspan: intAtLeast(own(a, 'colspan'), 1),
      rowspan: intAtLeast(own(a, 'rowspan'), 1),
      colwidth: colwidth(own(a, 'colwidth')),
    }),
    blocksOrParagraph(c, depth),
  );
}

function rowCells(row: Obj, depth: number): NoteNode[] {
  const out: NoteNode[] = [];
  for (const c of childrenOf(row)) {
    const t = typeOf(c);
    if (isObj(c) && t !== undefined && CELL_TYPES.has(t)) out.push(makeCell(c, t, depth + 1));
    else {
      const b = group(normBlock(c, depth + 1));
      if (b.length > 0) out.push(node('tableCell', undefined, b));
    }
  }
  return out;
}

function tableRows(table: Obj, depth: number): NoteNode[] {
  const out: NoteNode[] = [];
  let loose: NoteNode[] = [];
  const flush = (): void => {
    if (loose.length > 0) out.push(node('tableRow', undefined, loose));
    loose = [];
  };
  for (const c of childrenOf(table)) {
    const t = typeOf(c);
    if (!isObj(c) || t === undefined) continue;
    if (t === 'tableRow') {
      flush();
      const cells = rowCells(c, depth + 1);
      if (cells.length > 0) out.push(node('tableRow', undefined, cells));
    } else if (CELL_TYPES.has(t)) {
      loose.push(makeCell(c, t, depth + 2));
    } else {
      flush();
      const b = group(normBlock(c, depth + 2));
      if (b.length > 0) out.push(node('tableRow', undefined, [node('tableCell', undefined, b)]));
    }
  }
  flush();
  return out;
}

// ---------- API ----------

/**
 * Sprowadza dowolne wejście do poprawnego dokumentu z białej listy. Nigdy nie rzuca.
 * Idempotentna: `normalizeDoc(normalizeDoc(x))` = `normalizeDoc(x)`.
 */
export function normalizeDoc(input: unknown): NoteDoc {
  try {
    if (typeOf(input) !== 'doc' || !isObj(input)) return emptyDoc();
    const content = blocks(input, 0);
    return content.length > 0 ? { type: 'doc', content } : emptyDoc();
  } catch {
    // np. getter rzucający wyjątek lub egzotyczny obiekt z kopii zapasowej
    return emptyDoc();
  }
}

/** Odwiedza wszystkie węzły (od korzenia, pre-order). */
export function walkDoc(doc: NoteDoc, visit: (n: NoteNode) => void): void {
  const stack: NoteNode[] = [doc];
  while (stack.length > 0) {
    const n = stack.pop();
    if (n === undefined) break;
    visit(n);
    const kids = n.content ?? [];
    for (let i = kids.length - 1; i >= 0; i--) {
      const k = kids[i];
      if (k !== undefined) stack.push(k);
    }
  }
}

function wikiLinkId(n: NoteNode): string | undefined {
  if (n.type !== WIKI_LINK) return undefined;
  const id = n.attrs?.noteId;
  return typeof id === 'string' && id !== '' ? id : undefined;
}

/** Unikalne cele `wikiLink` w kolejności dokumentu, bez `selfId` (Ruling 6). */
export function extractLinkedNoteIds(doc: NoteDoc, selfId: string): string[] {
  const ids = new Set<string>();
  walkDoc(doc, (n) => {
    const id = wikiLinkId(n);
    if (id !== undefined && id !== selfId) ids.add(id);
  });
  return [...ids];
}

/** Węzły, których dzieci to treść inline (sklejana bez separatora). */
const INLINE_CONTAINERS: ReadonlySet<string> = new Set(['paragraph', 'heading', 'codeBlock']);

function plain(n: NoteNode, resolveTitle?: (noteId: string) => string | undefined): string {
  switch (n.type) {
    case 'text':
      return n.text ?? '';
    case 'hardBreak':
      return '\n';
    case WIKI_LINK: {
      const id = wikiLinkId(n);
      const title = id === undefined ? undefined : resolveTitle?.(id);
      return title ?? stringAttr(n, 'label');
    }
    default: {
      const kids = (n.content ?? []).map((k) => plain(k, resolveTitle));
      if (INLINE_CONTAINERS.has(n.type)) return kids.join('');
      return kids.join(n.type === 'tableRow' ? ' ' : '\n');
    }
  }
}

/**
 * Tekst dokumentu do wyszukiwania i zajawki: bloki rozdzielone `\n`, komórki tabeli spacją,
 * `hardBreak` → `\n`, `wikiLink` → bieżący tytuł celu (`resolveTitle`) albo etykieta.
 */
export function docPlainText(
  doc: NoteDoc,
  resolveTitle?: (noteId: string) => string | undefined,
): string {
  return plain(doc, resolveTitle);
}

const NON_TEXT_CONTENT: ReadonlySet<string> = new Set([WIKI_LINK, 'horizontalRule', 'table']);

/** Dokument bez tekstu (poza białymi znakami) i bez linków, linii poziomych i tabel. */
export function isDocEmpty(doc: NoteDoc): boolean {
  if (docPlainText(doc).trim() !== '') return false;
  let hasContent = false;
  walkDoc(doc, (n) => {
    if (NON_TEXT_CONTENT.has(n.type)) hasContent = true;
  });
  return !hasContent;
}
