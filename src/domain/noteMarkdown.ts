/**
 * Eksport notatki do Markdownu (GFM, stratny — Ruling 25 planu 1e) i nazwy plików eksportu.
 *
 * Gubione: podkreślenie, kolor tekstu, zakreślacz, wyrównanie, kolor calloutu, rozpiętość
 * wierszy tabeli. Wejście zawsze przechodzi przez `normalizeDoc` (Ruling 1).
 */
import type { DayKey } from './day';
import {
  docPlainText,
  normalizeDoc,
  WIKI_LINK,
  type NoteDoc,
  type NoteMark,
  type NoteNode,
} from './noteDoc';
import { foldForSearch } from './noteSearch';

// ---------- escapowanie ----------

const ALWAYS_ESCAPED_RE = /[\\`*_[\]<>#|~]/g;
/** `-`/`+` (lista punktowana) na początku wiersza, po opcjonalnym wcięciu. */
const LINE_START_BULLET_RE = /(^|\n)([ \t]*)([-+])/g;
/** `N.`/`N)` (lista numerowana) na początku wiersza. */
const LINE_START_ORDERED_RE = /(^|\n)([ \t]*)(\d+)([.)])/g;
const UNESCAPE_RE = /\\([\\`*_[\]<>#|~\-+.)])/g;

/**
 * Poprzedza `\` znaki `` \ ` * _ [ ] < > # | ~ `` oraz `-`, `+` i kropkę (nawias) po `N`
 * na początku wiersza. `>` na początku wiersza jest już objęte pierwszą regułą.
 */
export function escapeMarkdownText(s: string): string {
  return s
    .replace(ALWAYS_ESCAPED_RE, '\\$&')
    .replace(LINE_START_BULLET_RE, '$1$2\\$3')
    .replace(LINE_START_ORDERED_RE, '$1$2$3\\$4');
}

/** Odwrotność `escapeMarkdownText`. */
export function unescapeMarkdownText(s: string): string {
  return s.replace(UNESCAPE_RE, '$1');
}

// ---------- treść inline ----------

interface Ctx {
  resolveTitle: (noteId: string) => string | undefined;
}

type InlineMode = 'block' | 'heading' | 'table';

/** Znaczniki z odpowiednikiem w Markdownie, od zewnętrznego. */
const MARK_ORDER = ['link', 'bold', 'italic', 'strike'] as const;
type MdMarkType = (typeof MARK_ORDER)[number];

interface MdMark {
  type: MdMarkType;
  href: string;
}

function mdMarks(marks: readonly NoteMark[] | undefined): MdMark[] {
  const out: MdMark[] = [];
  for (const type of MARK_ORDER) {
    const m = marks?.find((x) => x.type === type);
    if (m === undefined) continue;
    const href = m.attrs?.href;
    out.push({ type, href: typeof href === 'string' ? href : '' });
  }
  return out;
}

const sameMark = (a: MdMark, b: MdMark): boolean => a.type === b.type && a.href === b.href;

function encodeUrl(href: string): string {
  return href.replace(
    /[()<>\s]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  );
}

function opener(m: MdMark): string {
  switch (m.type) {
    case 'link':
      return '[';
    case 'bold':
      return '**';
    case 'italic':
      return '*';
    case 'strike':
      return '~~';
  }
}

function closer(m: MdMark): string {
  return m.type === 'link' ? `](${encodeUrl(m.href)})` : opener(m);
}

function longestRun(s: string, ch: string): number {
  let best = 0;
  let cur = 0;
  for (const c of s) {
    cur = c === ch ? cur + 1 : 0;
    if (cur > best) best = cur;
  }
  return best;
}

function codeSpan(text: string, mode: InlineMode): string {
  const fence = '`'.repeat(longestRun(text, '`') + 1);
  const pad =
    text.startsWith('`') ||
    text.endsWith('`') ||
    (text.startsWith(' ') && text.endsWith(' ') && text.trim() !== '')
      ? ' '
      : '';
  // GFM: `|` dzieli komórkę także w kodzie.
  const body = mode === 'table' ? text.replace(/\|/g, '\\|') : text;
  return `${fence}${pad}${body}${pad}${fence}`;
}

function oneLine(s: string): string {
  return s.replace(/\s+/g, ' ');
}

function wikiLinkText(n: NoteNode, ctx: Ctx): string {
  const id = n.attrs?.noteId;
  const label = n.attrs?.label;
  const title = typeof id === 'string' ? ctx.resolveTitle(id) : undefined;
  const shown = title ?? (typeof label === 'string' ? label : '');
  return `[[${escapeMarkdownText(oneLine(shown))}]]`;
}

/**
 * Treść inline: znaczniki jako stos (otwierane od zewnętrznego, zamykane od wewnętrznego),
 * białe znaki z brzegów tekstu wychodzą poza znaczniki (`** a**` nie jest pogrubieniem).
 */
function inline(nodes: readonly NoteNode[], ctx: Ctx, mode: InlineMode): string {
  let end = nodes.length;
  while (end > 0 && nodes[end - 1]?.type === 'hardBreak') end--;
  let out = '';
  let pendingWs = '';
  const stack: MdMark[] = [];
  const closeTo = (n: number): void => {
    while (stack.length > n) {
      const m = stack.pop();
      if (m !== undefined) out += closer(m);
    }
  };

  for (const n of nodes.slice(0, end)) {
    if (n.type === 'hardBreak') {
      if (mode !== 'block') {
        pendingWs += ' ';
        continue;
      }
      closeTo(0);
      out += `${pendingWs}\\\n`;
      pendingWs = '';
      continue;
    }
    let lead = '';
    let core: string;
    let trail = '';
    let marks: MdMark[];
    if (n.type === WIKI_LINK) {
      core = wikiLinkText(n, ctx);
      marks = mdMarks(n.marks);
    } else if (n.marks?.some((m) => m.type === 'code') === true) {
      core = codeSpan(n.text ?? '', mode);
      marks = [];
    } else {
      const raw = mode === 'block' ? (n.text ?? '') : oneLine(n.text ?? '');
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
      const body = m?.[2] ?? '';
      if (body === '') {
        pendingWs += raw;
        continue;
      }
      lead = m?.[1] ?? '';
      trail = m?.[3] ?? '';
      core = escapeMarkdownText(body);
      marks = mdMarks(n.marks);
    }
    let keep = 0;
    while (keep < stack.length && keep < marks.length) {
      const a = stack[keep];
      const b = marks[keep];
      if (a === undefined || b === undefined || !sameMark(a, b)) break;
      keep++;
    }
    closeTo(keep);
    out += pendingWs + lead;
    for (const m of marks.slice(keep)) {
      out += opener(m);
      stack.push(m);
    }
    out += core;
    pendingWs = trail;
  }
  closeTo(0);
  return out + pendingWs;
}

// ---------- bloki ----------

const LIST_TYPES: ReadonlySet<string> = new Set(['bulletList', 'orderedList', 'taskList']);

function prefixLines(body: string, first: string, rest: string): string {
  return body
    .split('\n')
    .map((line, i) => {
      if (i === 0) return `${first}${line}`.trimEnd();
      return line === '' ? '' : `${rest}${line}`;
    })
    .join('\n');
}

function quote(body: string): string {
  return body
    .split('\n')
    .map((line) => (line === '' ? '>' : `> ${line}`))
    .join('\n');
}

/** Bloki rozdzielone pustym wierszem; bloki bez treści pomijane (Markdown ich nie ma). */
function blocks(nodes: readonly NoteNode[], ctx: Ctx): string {
  return nodes
    .map((n) => block(n, ctx))
    .filter((s) => s.trim() !== '')
    .join('\n\n');
}

function listItem(item: NoteNode, marker: string, indent: number, ctx: Ctx): string {
  const [head, ...rest] = item.content ?? [];
  let body = head === undefined ? '' : block(head, ctx);
  for (const b of rest) {
    const s = block(b, ctx);
    if (s.trim() === '') continue;
    body += (LIST_TYPES.has(b.type) ? '\n' : '\n\n') + s;
  }
  return prefixLines(body, marker, ' '.repeat(indent));
}

function list(n: NoteNode, ctx: Ctx): string {
  const items = n.content ?? [];
  const start = n.attrs?.start;
  const first = typeof start === 'number' ? start : 1;
  return items
    .map((item, i) => {
      if (n.type === 'orderedList') {
        const marker = `${String(first + i)}. `;
        return listItem(item, marker, marker.length, ctx);
      }
      if (n.type === 'taskList') {
        const box = item.attrs?.checked === true ? '[x]' : '[ ]';
        return listItem(item, `- ${box} `, 2, ctx);
      }
      return listItem(item, '- ', 2, ctx);
    })
    .join('\n');
}

function cellText(cell: NoteNode, ctx: Ctx): string {
  return (cell.content ?? [])
    .map((b) =>
      b.type === 'paragraph' || b.type === 'heading'
        ? inline(b.content ?? [], ctx, 'table').trim()
        : escapeMarkdownText(
            oneLine(docPlainText({ type: 'doc', content: [b] }, ctx.resolveTitle)).trim(),
          ),
    )
    .filter((s) => s !== '')
    .join(' ');
}

function table(n: NoteNode, ctx: Ctx): string {
  const rows = (n.content ?? []).map((row) =>
    (row.content ?? []).flatMap((cell) => {
      const span = cell.attrs?.colspan;
      const extra = typeof span === 'number' && span > 1 ? span - 1 : 0;
      return [cellText(cell, ctx), ...Array.from({ length: extra }, () => '')];
    }),
  );
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const line = (cells: readonly string[]): string =>
    `| ${Array.from({ length: cols }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  const [header = [], ...body] = rows;
  return [line(header), line(Array.from({ length: cols }, () => '---')), ...body.map(line)].join(
    '\n',
  );
}

function callout(n: NoteNode, ctx: Ctx): string {
  const emoji = typeof n.attrs?.emoji === 'string' ? n.attrs.emoji : '💡';
  const [first, ...rest] = n.content ?? [];
  const firstText = first?.type === 'paragraph' ? block(first, ctx) : '';
  const body =
    firstText.trim() !== ''
      ? [`${emoji} ${firstText}`, blocks(rest, ctx)]
      : [emoji, blocks(n.content ?? [], ctx)];
  return quote(body.filter((s) => s !== '').join('\n\n'));
}

function block(n: NoteNode, ctx: Ctx): string {
  switch (n.type) {
    case 'paragraph':
      return inline(n.content ?? [], ctx, 'block').trimEnd();
    case 'heading': {
      const text = inline(n.content ?? [], ctx, 'heading').trim();
      const level = typeof n.attrs?.level === 'number' ? n.attrs.level : 1;
      return text === '' ? '' : `${'#'.repeat(level)} ${text}`;
    }
    case 'codeBlock': {
      const code = (n.content ?? []).map((t) => t.text ?? '').join('');
      const fence = '`'.repeat(Math.max(3, longestRun(code, '`') + 1));
      const lang = typeof n.attrs?.language === 'string' ? n.attrs.language : '';
      return code === '' ? `${fence}${lang}\n${fence}` : `${fence}${lang}\n${code}\n${fence}`;
    }
    case 'horizontalRule':
      return '---';
    case 'blockquote':
      return quote(blocks(n.content ?? [], ctx));
    case 'callout':
      return callout(n, ctx);
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return list(n, ctx);
    case 'table':
      return table(n, ctx);
    default:
      return '';
  }
}

/**
 * Markdown notatki: `# <tytuł>` (gdy niepusty), bloki rozdzielone pustym wierszem, wynik
 * kończy się jednym `\n`. `[[…]]` z bieżącym tytułem celu, martwy link → etykieta.
 */
export function docToMarkdown(
  doc: NoteDoc,
  opts: { title: string; resolveTitle: (noteId: string) => string | undefined },
): string {
  const ctx: Ctx = { resolveTitle: opts.resolveTitle };
  const title = oneLine(opts.title).trim();
  const parts = [
    title === '' ? '' : `# ${escapeMarkdownText(title)}`,
    blocks(normalizeDoc(doc).content, ctx),
  ].filter((s) => s !== '');
  return `${parts.join('\n\n')}\n`;
}

// ---------- nazwy plików ----------

export const MAX_FILE_STEM_CHARS = 60;

/** `lodz-plan-notatka.md`; pusty tytuł → `notatka-<dzień>.<ext>`. */
const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

export function exportFileName(title: string, ext: 'md' | 'html', day: DayKey): string {
  const stem = foldForSearch(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_FILE_STEM_CHARS)
    .replace(/-+$/, '');
  // Windows nie pozwala na pliki o nazwach urządzeń (CON.md, NUL.html…) — dopisujemy sufiks
  const safeStem = WINDOWS_RESERVED_RE.test(stem) ? `${stem}-notatka` : stem;
  return `${safeStem === '' ? `notatka-${day}` : safeStem}.${ext}`;
}
