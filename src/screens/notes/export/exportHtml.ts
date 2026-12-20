import { generateHTML } from '@tiptap/core';
import DOMPurify from 'dompurify';
import {
  CALLOUT_COLORS,
  extractLinkedNoteIds,
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  normalizeDoc,
  type NoteDoc,
} from '@/domain/noteDoc';
import type { Lang } from '@/i18n';
import { buildExtensions } from '../editor/extensions';

/**
 * Eksport notatki do samodzielnego pliku HTML (Ruling 26 planu 1e): `generateHTML` na
 * znormalizowanym dokumencie → DOMPurify (tylko http/https/mailto, bez `style`) → dokument
 * budowany z drzewa DOM (tytuł przez `textContent`, nigdy sklejanie tekstu), więc `<title>`
 * i `<h1>` są escapowane. Kolory palety wchodzą jako konkretne wartości w `<style>`
 * (plik nie zna CSS aplikacji); wartość z niebezpiecznymi znakami → reguła pominięta.
 */

export type Palette = Readonly<Record<string, string>>;

const BASE_KEYS = ['ink', 'paper', 'muted', 'hairline', 'sunk', 'field-deep'] as const;

/** Klucze palety = nazwa zmiennej bez `--color-`. */
const PALETTE_KEYS: readonly string[] = [
  ...BASE_KEYS,
  ...NOTE_TEXT_COLORS.map((k) => `note-${k}`),
  ...NOTE_HIGHLIGHTS.map((k) => `note-hl-${k}`),
  ...CALLOUT_COLORS.map((k) => `callout-${k}`),
];

/** Zmienne bieżącego motywu jako konkretne wartości (`getComputedStyle`). */
export function readPalette(root: HTMLElement = document.documentElement): Palette {
  const cs = getComputedStyle(root);
  const out: Record<string, string> = {};
  for (const key of PALETTE_KEYS) {
    const v = cs.getPropertyValue(`--color-${key}`).trim();
    if (v !== '') out[key] = v;
  }
  return out;
}

/** Wartość koloru bezpieczna do wstawienia w `<style>`: bez `{ } < > ; \ " ' /*`. */
const SAFE_COLOR_RE = /^[#a-zA-Z0-9(),.%\s-]{1,64}$/;

function safe(palette: Palette, key: string): string | undefined {
  const v = palette[key];
  return v !== undefined && SAFE_COLOR_RE.test(v) ? v : undefined;
}

function rule(selector: string, prop: string, value: string | undefined): string {
  return value === undefined ? '' : `${selector}{${prop}:${value}}\n`;
}

const UNTITLED: Record<Lang, string> = { pl: 'Bez tytułu', en: 'Untitled' };

/** Arkusz stylów pliku: typografia + kolory z palety (fallback: kolory systemowe). */
export function buildStyles(palette: Palette): string {
  const ink = safe(palette, 'ink') ?? 'CanvasText';
  const paper = safe(palette, 'paper') ?? 'Canvas';
  const muted = safe(palette, 'muted') ?? 'GrayText';
  const hairline = safe(palette, 'hairline') ?? 'GrayText';
  const sunk = safe(palette, 'sunk') ?? 'transparent';
  const link = safe(palette, 'field-deep') ?? 'LinkText';
  let css =
    `body{margin:0;background:${paper};color:${ink};` +
    `font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;overflow-wrap:anywhere}\n` +
    `main{max-width:44rem;margin:0 auto;padding:1.5rem 1rem 3rem}\n` +
    `h1,h2,h3{line-height:1.25}\n` +
    `.note-content>*+*{margin-top:.75em}\n` +
    `ul,ol{padding-left:1.5rem}\n` +
    `ul[data-type="taskList"]{list-style:none;padding-left:.25rem}\n` +
    `ul[data-type="taskList"] li{display:flex;gap:.5rem;align-items:flex-start}\n` +
    `ul[data-type="taskList"] li>div{flex:1;min-width:0}\n` +
    `ul[data-type="taskList"] li[data-checked="true"]>div{color:${muted};text-decoration:line-through}\n` +
    `blockquote{margin-left:0;border-left:3px solid ${hairline};padding-left:.875rem;color:${muted}}\n` +
    `hr{border:0;border-top:1px solid ${hairline}}\n` +
    `code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em;background:${sunk};border-radius:4px;padding:.05em .3em}\n` +
    `pre{background:${sunk};border-radius:10px;padding:.75rem .875rem;overflow-x:auto;white-space:pre-wrap}\n` +
    `pre code{background:none;padding:0}\n` +
    `a{color:${link}}\n` +
    `table{border-collapse:collapse;min-width:100%}\n` +
    `th,td{border:1px solid ${hairline};padding:.375rem .5rem;vertical-align:top}\n` +
    `th{background:${sunk};text-align:left}\n` +
    `th>p,td>p{margin:0}\n` +
    `.note-link{color:${link};text-decoration:underline dotted}\n` +
    `.note-link-dead{color:${muted};text-decoration:line-through}\n` +
    `.note-callout{display:flex;gap:.625rem;margin:.75rem 0;padding:.75rem .875rem;border-radius:14px 14px 14px 6px;color:${ink}}\n` +
    `.note-callout-body{flex:1;min-width:0}\n` +
    `.note-callout-body>:first-child{margin-top:0}\n` +
    `.note-callout-body>:last-child{margin-bottom:0}\n` +
    `mark{color:inherit;border-radius:3px;padding:0 1px}\n`;
  for (const k of NOTE_TEXT_COLORS)
    css += rule(`.note-c-${k}`, 'color', safe(palette, `note-${k}`));
  for (const k of NOTE_HIGHLIGHTS) {
    css += rule(`.note-hl-${k}`, 'background', safe(palette, `note-hl-${k}`));
  }
  for (const k of CALLOUT_COLORS) {
    css += rule(`.note-callout-${k}`, 'background', safe(palette, `callout-${k}`));
  }
  css +=
    `@media print{body{background:none}main{padding:0}` +
    `*{-webkit-print-color-adjust:exact;print-color-adjust:exact}` +
    `.note-callout,tr{break-inside:avoid}}\n` +
    `@page{margin:2cm}\n`;
  return css;
}

export interface BuildNoteHtmlOptions {
  lang: Lang;
  /** Bieżący tytuł celu linku; `undefined` = martwy link (zostaje etykieta, przekreślona). */
  resolveTitle: (noteId: string) => string | undefined;
  palette: Palette;
}

/** Pełny dokument HTML (`<!doctype html>…`) jednej notatki. */
export function buildNoteHtml(
  note: { title: string; doc: unknown },
  opts: BuildNoteHtmlOptions,
): string {
  const doc: NoteDoc = normalizeDoc(note.doc);
  const dead = new Set<string>();
  for (const id of extractLinkedNoteIds(doc, '')) {
    if (opts.resolveTitle(id) === undefined) dead.add(id);
  }
  const body = generateHTML(
    doc,
    buildExtensions({ mode: 'export', resolveTitle: opts.resolveTitle }),
  );
  const sanitized = DOMPurify.sanitize(body, {
    USE_PROFILES: { html: true },
    FORBID_ATTR: ['style'],
    FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea'],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
    RETURN_DOM_FRAGMENT: true,
  });

  // `null` = DOMPurify nieobsługiwany w tym środowisku — nie eksportujemy niczego niesanitowanego
  if (sanitized === null) throw new Error('DOMPurify unavailable');
  const fragment = sanitized;

  // Linki wewnętrzne: martwy → przekreślona etykieta; identyfikatory nie wychodzą z aplikacji.
  for (const el of fragment.querySelectorAll('[data-note-id]')) {
    const id = el.getAttribute('data-note-id') ?? '';
    el.removeAttribute('data-note-id');
    el.removeAttribute('data-label');
    if (dead.has(id)) el.setAttribute('class', 'note-link note-link-dead');
    else if (el.textContent === '') el.textContent = UNTITLED[opts.lang];
  }
  for (const a of fragment.querySelectorAll('a[href]')) {
    a.setAttribute('rel', 'noopener noreferrer nofollow');
    a.setAttribute('target', '_blank');
  }
  for (const el of fragment.querySelectorAll('[contenteditable]')) {
    el.removeAttribute('contenteditable');
  }
  for (const el of fragment.querySelectorAll('input')) el.setAttribute('disabled', '');

  const title = note.title.replace(/\s+/g, ' ').trim();
  const out = document.implementation.createHTMLDocument('');
  out.documentElement.setAttribute('lang', opts.lang);
  const meta = out.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  const viewport = out.createElement('meta');
  viewport.setAttribute('name', 'viewport');
  viewport.setAttribute('content', 'width=device-width, initial-scale=1');
  out.title = title === '' ? UNTITLED[opts.lang] : title;
  const style = out.createElement('style');
  style.textContent = buildStyles(opts.palette);
  out.head.prepend(meta, viewport);
  out.head.append(style);
  const main = out.createElement('main');
  if (title !== '') {
    const h1 = out.createElement('h1');
    h1.textContent = title;
    main.append(h1);
  }
  const content = out.createElement('div');
  content.className = 'note-content';
  content.append(out.importNode(fragment, true));
  main.append(content);
  out.body.append(main);
  return `<!doctype html>\n${out.documentElement.outerHTML}\n`;
}
