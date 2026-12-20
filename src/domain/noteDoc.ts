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
 * Limit zagnieżdżenia bloków w wyniku normalizacji (ochrona stosu). Blok głębiej staje się
 * akapitem ze swoimi liśćmi inline (tekst ze znacznikami, `hardBreak`, `wikiLink` — linki
 * nie giną). Prawdziwe dokumenty są dużo płytsze.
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

/** Link www tylko bezwzględny http/https/mailto (ta sama reguła w schemacie edytora). */
export function isAllowedHref(href: string): boolean {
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

// ---------- węzły ----------

const INLINE_TYPES: ReadonlySet<string> = new Set(['text', 'hardBreak', WIKI_LINK]);

/** Bloki z białej listy (w kontekście blokowym obsługiwane przez `normBlock`). */
const BLOCK_TYPES: ReadonlySet<string> = new Set([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'taskList',
  'blockquote',
  'horizontalRule',
  'codeBlock',
  'callout',
  'table',
]);

/** Węzły z białej listy (do odróżnienia „znanego bez treści” od „nieznanego z `text`”). */
const KNOWN_TYPES: ReadonlySet<string> = new Set([
  ...BLOCK_TYPES,
  ...INLINE_TYPES,
  'doc',
  'listItem',
  'taskItem',
  'tableRow',
  'tableHeader',
  'tableCell',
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
  if (isValidNoteId(noteId)) return [node(WIKI_LINK, { noteId, label }, undefined, marks)];
  return textNode(label, marks);
}

function isValidNoteId(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && v.length <= MAX_NOTE_ID_CHARS;
}

/**
 * Liść inline (`text`, `hardBreak`, `wikiLink`, nieznany węzeł z `text`) znormalizowany,
 * albo `undefined`, gdy węzeł nie jest liściem (wtedy liczą się jego dzieci).
 */
function inlineLeaf(o: Obj, type: string): NoteNode[] | undefined {
  switch (type) {
    case 'text': {
      const text = own(o, 'text');
      return typeof text === 'string' ? textNode(text, normMarks(o)) : [];
    }
    case 'hardBreak':
      return [node('hardBreak', undefined, undefined, normMarks(o))];
    case WIKI_LINK:
      return normWikiLink(o);
    default: {
      const text = unknownText(o, type);
      return text === undefined ? undefined : textNode(text, normMarks(o));
    }
  }
}

// ---------- przechodzenie iteracyjne (bez rekurencji, odporne na cykle) ----------

/**
 * Budżet pracy jednego wywołania `normalizeDoc` (odwiedzone węzły). Chroni przed
 * wykładniczym rozrostem, gdy ten sam obiekt jest współdzielony wiele razy (struktura
 * klonowana z IndexedDB może mieć współdzielone referencje i cykle). Prawdziwe notatki
 * są o rzędy wielkości mniejsze.
 */
export const MAX_NORMALIZE_WORK = 1_000_000;
let work = 0;

function spend(): boolean {
  work++;
  return work <= MAX_NORMALIZE_WORK;
}

/**
 * Przechodzi poddrzewa `roots` pre-order. `visit` zwraca `true`, gdy węzeł jest
 * „wynikiem” (bez schodzenia niżej), `false` — gdy jest przezroczysty (liczą się dzieci).
 * Cykl jest wykrywany po ścieżce (przodkowie), więc współdzielone poddrzewa nie giną.
 */
function traverse(roots: readonly unknown[], visit: (o: Obj, type: string) => boolean): void {
  const onPath = new Set<unknown>();
  type Frame = { enter: unknown } | { exit: Obj };
  const stack: Frame[] = [...roots].reverse().map((enter) => ({ enter }));
  while (stack.length > 0) {
    const f = stack.pop();
    if (f === undefined) break;
    if ('exit' in f) {
      onPath.delete(f.exit);
      continue;
    }
    const cur = f.enter;
    const type = typeOf(cur);
    if (type === undefined || !isObj(cur) || onPath.has(cur) || !spend()) continue;
    if (visit(cur, type)) continue;
    onPath.add(cur);
    stack.push({ exit: cur });
    const kids = childrenOf(cur);
    for (let i = kids.length - 1; i >= 0; i--) stack.push({ enter: kids[i] });
  }
}

/** Zbiera wynik `leaf` dla liści; węzły, dla których `leaf` daje `undefined`, są przezroczyste. */
function collect(
  roots: readonly unknown[],
  leaf: (o: Obj, type: string) => NoteNode[] | undefined,
): NoteNode[] {
  const out: NoteNode[] = [];
  traverse(roots, (o, type) => {
    const got = leaf(o, type);
    if (got === undefined) return false;
    out.push(...got);
    return true;
  });
  return out;
}

/** Treść inline (akapit, nagłówek): liście, wszystko inne spłaszczone. Inline się nie zagnieżdża. */
function inlineContent(roots: readonly unknown[]): NoteNode[] {
  return collect(roots, inlineLeaf);
}

/** Treść bloku kodu: tylko tekst bez znaczników. */
function codeContent(roots: readonly unknown[]): NoteNode[] {
  return collect(roots, (o, type) => {
    if (type === 'hardBreak') return textNode('\n');
    const got = inlineLeaf(o, type);
    return got?.flatMap((n) => textNode(n.text ?? stringAttr(n, 'label')));
  });
}

/**
 * Węzły kontekstu blokowego po rozwinięciu przezroczystych (nieznanych bez `text`,
 * pozycji/wierszy/komórek poza rodzicem, zagnieżdżonego `doc`) — iteracyjnie.
 */
function expandBlockLevel(roots: readonly unknown[]): Obj[] {
  const out: Obj[] = [];
  traverse(roots, (o, type) => {
    if (BLOCK_TYPES.has(type) || INLINE_TYPES.has(type) || unknownText(o, type) !== undefined) {
      out.push(o);
      return true;
    }
    return false;
  });
  return out;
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

/**
 * Bloki z surowych węzłów `roots`; `depth` to głębokość, na której te bloki stoją
 * w **wyniku** (korzeń `doc` = 0, jego dzieci = 1). Liczenie po pozycji w wyniku sprawia,
 * że drugi przebieg widzi każdy węzeł na tej samej głębokości (idempotencja przy limicie).
 */
function blockSeq(roots: readonly unknown[], depth: number): NoteNode[] {
  return group(expandBlockLevel(roots).flatMap((c) => normBlock(c, depth)));
}

/** Treść `block+`: pusta → jeden pusty akapit. */
function blocksOrParagraph(roots: readonly unknown[], depth: number): NoteNode[] {
  const b = blockSeq(roots, depth);
  return b.length > 0 ? b : [emptyParagraph()];
}

function textAlign(a: Obj): TextAlign | undefined {
  return oneOf(TEXT_ALIGNS, own(a, 'textAlign'));
}

/**
 * Węzeł kontekstu blokowego (już po `expandBlockLevel`) stojący w wyniku na głębokości
 * `depth`. Zwraca bloki albo węzły inline (te owija `group` w akapit na tej samej głębokości).
 */
function normBlock(raw: Obj, depth: number): NoteNode[] {
  const type = typeOf(raw) ?? '';
  // Liście inline przechodzą zawsze (nie giną przy limicie głębokości).
  const leaf = inlineLeaf(raw, type);
  if (leaf !== undefined) return leaf;
  if (depth > MAX_DOC_DEPTH) {
    // Zbyt głęboko: blok staje się akapitem z jego liśćmi inline (bez dalszej rekurencji).
    const content = inlineContent([raw]);
    return content.length === 0 ? [] : [node('paragraph', undefined, content)];
  }
  const a = attrsOf(raw);
  const kids = childrenOf(raw);
  switch (type) {
    case 'paragraph':
      return [node(type, attrs({ textAlign: textAlign(a) }), inlineContent(kids))];
    case 'heading': {
      const level = intAtLeast(own(a, 'level'), 1);
      const lvl = level !== undefined && level <= 3 ? level : undefined;
      return [node(type, attrs({ level: lvl, textAlign: textAlign(a) }), inlineContent(kids))];
    }
    case 'codeBlock': {
      const lang = own(a, 'language');
      const language =
        typeof lang === 'string' && lang !== '' && lang.length <= MAX_CODE_LANGUAGE_CHARS
          ? lang
          : undefined;
      return [node(type, attrs({ language }), codeContent(kids))];
    }
    case 'horizontalRule':
      return [{ type }];
    case 'blockquote':
      return [node(type, undefined, blocksOrParagraph(kids, depth + 1))];
    case 'callout':
      return [
        node(
          type,
          {
            emoji: oneOf(CALLOUT_EMOJI, own(a, 'emoji')) ?? '💡',
            color: oneOf(CALLOUT_COLORS, own(a, 'color')) ?? 'sage',
          },
          blocksOrParagraph(kids, depth + 1),
        ),
      ];
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      const items = listItems(kids, type === 'taskList' ? 'taskItem' : 'listItem', depth);
      if (items.length === 0) return [];
      const listAttrs =
        type === 'orderedList'
          ? attrs({
              start: intAtLeast(own(a, 'start'), 1),
              type: orderedListType(own(a, 'type')),
            })
          : undefined;
      return [node(type, listAttrs, items)];
    }
    default: {
      // jedyny pozostały typ po `expandBlockLevel`: table
      const rows = tableRows(kids, depth);
      return rows.length === 0 ? [] : [node('table', undefined, rows)];
    }
  }
}

// ---------- listy ----------

/**
 * Typ numeracji listy; `'1'` (zwykłe 1, 2, 3) = brak typu — postać kanoniczna, bo TipTap
 * renderuje `type="1"` jak brak atrybutu.
 */
export function orderedListType(
  v: unknown,
): Exclude<(typeof ORDERED_LIST_TYPES)[number], '1'> | undefined {
  const t = oneOf(ORDERED_LIST_TYPES, v);
  return t === '1' ? undefined : t;
}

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

/** Pozycje listy stojącej na `depth`: pozycje na `depth+1`, ich bloki na `depth+2`. */
function listItems(kids: readonly unknown[], itemType: ItemType, depth: number): NoteNode[] {
  const out: NoteNode[] = [];
  for (const c of kids) {
    const t = typeOf(c);
    if (isObj(c) && (t === 'listItem' || t === 'taskItem')) {
      const checked = t === 'taskItem' ? own(attrsOf(c), 'checked') : undefined;
      out.push(
        makeItem(
          itemType,
          blockSeq(childrenOf(c), depth + 2),
          typeof checked === 'boolean' ? checked : undefined,
        ),
      );
    } else {
      for (const b of blockSeq([c], depth + 2)) out.push(makeItem(itemType, [b]));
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

/** Komórka na `cellDepth`, jej bloki na `cellDepth+1`. */
function makeCell(c: Obj, type: string, cellDepth: number): NoteNode {
  const a = attrsOf(c);
  return node(
    type,
    attrs({
      colspan: intAtLeast(own(a, 'colspan'), 1),
      rowspan: intAtLeast(own(a, 'rowspan'), 1),
      colwidth: colwidth(own(a, 'colwidth')),
    }),
    blocksOrParagraph(childrenOf(c), cellDepth + 1),
  );
}

/** Węzeł niebędący komórką → komórka z jego blokami (albo nic). */
function wrapCell(c: unknown, cellDepth: number): NoteNode[] {
  const b = blockSeq([c], cellDepth + 1);
  return b.length > 0 ? [node('tableCell', undefined, b)] : [];
}

/** Wiersze tabeli stojącej na `depth`: wiersze `depth+1`, komórki `depth+2`, bloki `depth+3`. */
function tableRows(kids: readonly unknown[], depth: number): NoteNode[] {
  const cellDepth = depth + 2;
  const out: NoteNode[] = [];
  let loose: NoteNode[] = [];
  const pushRow = (cells: NoteNode[]): void => {
    if (cells.length > 0) out.push(node('tableRow', undefined, cells));
  };
  const flush = (): void => {
    pushRow(loose);
    loose = [];
  };
  for (const c of kids) {
    const t = typeOf(c);
    if (!isObj(c) || t === undefined) continue;
    if (t === 'tableRow') {
      flush();
      pushRow(
        childrenOf(c).flatMap((cc) => {
          const ct = typeOf(cc);
          return isObj(cc) && ct !== undefined && CELL_TYPES.has(ct)
            ? [makeCell(cc, ct, cellDepth)]
            : wrapCell(cc, cellDepth);
        }),
      );
    } else if (CELL_TYPES.has(t)) {
      loose.push(makeCell(c, t, cellDepth));
    } else {
      flush();
      pushRow(wrapCell(c, cellDepth));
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
  work = 0;
  try {
    if (typeOf(input) !== 'doc' || !isObj(input)) return emptyDoc();
    const content = blockSeq(childrenOf(input), 1);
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
  return isValidNoteId(id) ? id : undefined;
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

// ---------- porównanie treści ----------

/** Porównanie po jednostkach kodu (nie `localeCompare` — kolacja zależy od lokalizacji). */
const cmpCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Klucz porównania niezależny od kolejności kluczy obiektu. */
function stableKey(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableKey).join(',')}]`;
  if (typeof v === 'object' && v !== null) {
    const entries = Object.entries(v).sort(([a], [b]) => cmpCode(a, b));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stableKey(x)}`).join(',')}}`;
  }
  return v === undefined ? 'undefined' : JSON.stringify(v);
}

/**
 * Postać kanoniczna do porównań treści: znaczniki posortowane, sąsiednie teksty o tych samych
 * znacznikach sklejone. `normalizeDoc` zachowuje kolejność wejścia, a ProseMirror (`getJSON`)
 * sortuje znaczniki po randze schematu i może zwrócić niescalone teksty — bez tego każda
 * taka różnica dawałaby zbędny zapis, a przy nieaktualnej bazie zbędną kopię.
 */
export function canonicalNode(n: NoteNode): NoteNode {
  const out: NoteNode = { ...n };
  if (n.marks !== undefined) {
    out.marks = [...n.marks].sort((a, b) => cmpCode(stableKey(a), stableKey(b)));
  }
  if (n.content !== undefined) {
    const kids: NoteNode[] = [];
    for (const k of n.content.map(canonicalNode)) {
      const prev = kids.at(-1);
      if (
        prev?.type === 'text' &&
        k.type === 'text' &&
        stableKey(prev.marks ?? []) === stableKey(k.marks ?? [])
      ) {
        kids[kids.length - 1] = { ...prev, text: (prev.text ?? '') + (k.text ?? '') };
      } else {
        kids.push(k);
      }
    }
    out.content = kids;
  }
  return out;
}

/**
 * Ta sama treść dokumentów (patrz `canonicalNode`). Porównuje postać kanoniczną bez
 * normalizacji — wejście z bazy lub edytora najpierw przez `normalizeDoc`.
 */
export function sameDocContent(a: NoteDoc, b: NoteDoc): boolean {
  return stableKey(canonicalNode(a)) === stableKey(canonicalNode(b));
}
