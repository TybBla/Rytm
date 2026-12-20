import { Editor, generateHTML, generateJSON, getSchema, type JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { DOMParser as PMDOMParser, Fragment, Slice, type Schema } from '@tiptap/pm/model';
import { render, screen } from '@testing-library/react';
import * as fc from 'fast-check';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  canonicalNode,
  CALLOUT_COLORS,
  normalizeDoc,
  NOTE_HIGHLIGHTS,
  NOTE_TEXT_COLORS,
  type NoteDoc,
  type NoteNode,
  WIKI_LINK,
} from '@/domain/noteDoc';
import { initI18n, pl } from '@/i18n';
import { deepMessyDocArb, messyDocArb, noteDocArb } from '@/test/arbitraries';
import { NoteTitlesContext, type NoteTitles } from '../noteTitles';
import { buildExtensions } from './extensions';
import { isPasteTooLong, MAX_PASTE_CHARS, MAX_PASTE_HTML_CHARS, pasteGuardKey } from './pasteGuard';

beforeAll(async () => {
  await initI18n('pl');
});

const titles: Record<string, string> = { n1: 'Nowa' };
const resolveTitle = (id: string): string | undefined => titles[id];
const exportExts = buildExtensions({ mode: 'export', resolveTitle });
const schema = getSchema(exportExts);

/** JSON z HTML (jak `generateJSON`, ale z zachowaniem spacji — test zgodności schematów). */
function parseHtml(html: string, s: Schema = schema): JSONContent {
  const dom = new window.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
  // cast: `toJSON` ProseMirrora zwraca `any`; kształt = JSONContent
  return PMDOMParser.fromSchema(s)
    .parse(dom, { preserveWhitespace: 'full' })
    .toJSON() as JSONContent;
}

/** JSONContent jako wejście `normalizeDoc` (nieznany kształt — normalizacja go sprawdza). */
const asUnknown = (j: JSONContent): unknown => j;

/** Usuwa atrybuty `null` (TipTap zapisuje domyślne `null`, domena ich nie trzyma). */
function dropNulls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(dropNulls);
  if (typeof v === 'object' && v !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== null) out[k] = dropNulls(x);
    if ('attrs' in out && Object.keys(out.attrs ?? {}).length === 0) delete out.attrs;
    return out;
  }
  return v;
}

/** Usuwa atrybuty równe domyślnym ze schematu (brak atrybutu ≡ domyślny). */
function stripDefaults(n: NoteNode): NoteNode {
  const out: NoteNode = { type: n.type };
  const spec = schema.nodes[n.type]?.spec.attrs ?? {};
  const a = withoutDefaults(n.attrs, spec);
  if (a !== undefined) out.attrs = a;
  if (n.text !== undefined) out.text = n.text;
  if (n.marks !== undefined) {
    out.marks = n.marks.map((m) => {
      const ma = withoutDefaults(m.attrs, schema.marks[m.type]?.spec.attrs ?? {});
      return ma === undefined ? { type: m.type } : { type: m.type, attrs: ma };
    });
  }
  if (n.content !== undefined) out.content = n.content.map(stripDefaults);
  return out;
}

function withoutDefaults(
  attrs: Record<string, unknown> | undefined,
  spec: Record<string, { default?: unknown }>,
): Record<string, unknown> | undefined {
  if (attrs === undefined) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (JSON.stringify(spec[k]?.default) !== JSON.stringify(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const comparable = (d: NoteDoc): NoteNode => canonicalNode(stripDefaults(d));

/** Dokument z JSON-u edytora po normalizacji. */
const fromHtml = (html: string): NoteDoc => normalizeDoc(asUnknown(generateJSON(html, exportExts)));

function marksOf(doc: NoteDoc): string[] {
  const out: string[] = [];
  const walk = (n: NoteNode): void => {
    for (const m of n.marks ?? []) out.push(m.type);
    n.content?.forEach(walk);
  };
  walk(doc);
  return out;
}

function typesOf(doc: NoteDoc): string[] {
  const out: string[] = [];
  const walk = (n: NoteNode): void => {
    out.push(n.type);
    n.content?.forEach(walk);
  };
  walk(doc);
  return out;
}

function textOf(doc: NoteDoc): string {
  let s = '';
  const walk = (n: NoteNode): void => {
    s += n.text ?? '';
    n.content?.forEach(walk);
  };
  walk(doc);
  return s;
}

describe('schemat = biała lista normalizeDoc', () => {
  const NODE_ATTRS: Record<string, string[]> = {
    doc: [],
    paragraph: ['textAlign'],
    text: [],
    heading: ['level', 'textAlign'],
    blockquote: [],
    bulletList: [],
    orderedList: ['start', 'type'],
    listItem: [],
    taskList: [],
    taskItem: ['checked'],
    codeBlock: ['language'],
    hardBreak: [],
    horizontalRule: [],
    table: [],
    tableRow: [],
    tableCell: ['colspan', 'colwidth', 'rowspan'],
    tableHeader: ['colspan', 'colwidth', 'rowspan'],
    callout: ['color', 'emoji'],
    [WIKI_LINK]: ['label', 'noteId'],
  };
  const MARK_ATTRS: Record<string, string[]> = {
    bold: [],
    italic: [],
    underline: [],
    strike: [],
    code: [],
    link: ['href'],
    noteColor: ['color'],
    noteHighlight: ['color'],
  };

  it.each(['edit', 'read', 'export'] as const)('tryb %s: węzły, znaczniki i atrybuty', (mode) => {
    const s = getSchema(buildExtensions({ mode, placeholder: 'x' }));
    const nodes = Object.fromEntries(
      Object.entries(s.nodes).map(([k, t]) => [k, Object.keys(t.spec.attrs ?? {}).sort()]),
    );
    const marks = Object.fromEntries(
      Object.entries(s.marks).map(([k, t]) => [k, Object.keys(t.spec.attrs ?? {}).sort()]),
    );
    expect(nodes).toEqual(NODE_ATTRS);
    expect(marks).toEqual(MARK_ATTRS);
  });

  it('dokument z noteDocArb → HTML → JSON edytora: normalizeDoc go nie zmienia, treść ta sama', async () => {
    await fc.assert(
      fc.property(noteDocArb, (d) => {
        const json = parseHtml(generateHTML(d, exportExts));
        const norm = normalizeDoc(asUnknown(json));
        // (a) wszystko, co edytor wyprodukował, przeżywa normalizeDoc bez zmian
        expect(norm).toEqual(dropNulls(json));
        // (b) treść domenowa przeżywa schemat edytora
        expect(comparable(norm)).toEqual(comparable(normalizeDoc(d)));
      }),
      { numRuns: 60 },
    );
  });

  it('każdy znormalizowany dokument (także „brudny” z kopii) jest poprawny dla schematu', async () => {
    await fc.assert(
      fc.property(fc.oneof(messyDocArb, deepMessyDocArb, noteDocArb), (raw) => {
        const doc = schema.nodeFromJSON(normalizeDoc(raw));
        expect(() => {
          doc.check();
        }).not.toThrow();
      }),
      { numRuns: 200 },
    );
  });

  it('nieznany atrybut z kopii zapasowej odpada, znane zostają', () => {
    const raw = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { textAlign: 'center', fontFamily: 'Comic Sans', id: 7 },
          content: [
            {
              type: 'text',
              text: 'A',
              marks: [
                {
                  type: 'link',
                  attrs: { href: 'https://example.org', target: '_self', onclick: 'x' },
                },
              ],
            },
          ],
        },
        {
          type: 'callout',
          attrs: { emoji: '🦄', color: 'neon' },
          content: [{ type: 'paragraph' }],
        },
      ],
    };
    const doc = normalizeDoc(raw);
    expect(() => {
      schema.nodeFromJSON(doc).check();
    }).not.toThrow();
    expect(doc.content[0]?.attrs).toEqual({ textAlign: 'center' });
    expect(doc.content[0]?.content?.[0]?.marks).toEqual([
      { type: 'link', attrs: { href: 'https://example.org' } },
    ]);
    expect(doc.content[1]?.attrs).toEqual({ emoji: '💡', color: 'sage' });
  });
});

describe('wklejka HTML (Ruling 2, 17)', () => {
  it('Word: styl koloru, obrazek i skrypt odpadają, pogrubienie zostaje', () => {
    const doc = fromHtml(
      '<p style="color:#ff0000"><b>A</b><img src="x.png"><script>alert(1)</script></p>',
    );
    expect(doc).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'A', marks: [{ type: 'bold' }] }] },
      ],
    });
  });

  it('Word: style, klasy i <font> odpadają, tekst zostaje; tabela bez wyrównania komórek', () => {
    const doc = fromHtml(
      '<style>p{color:red}</style><p class="MsoNormal" style="font-family:Calibri"><font color="red"><span style="color:#00f;background:yellow">B</span></font></p>' +
        '<table><tr><td align="center" style="text-align:right" colspan="0">C</td></tr></table>',
    );
    expect(textOf(doc)).toBe('BC');
    expect(marksOf(doc)).toEqual([]);
    const cell = doc.content[1]?.content?.[0]?.content?.[0];
    expect(cell?.type).toBe('tableCell');
    expect(cell?.attrs).toEqual({ colspan: 1, rowspan: 1 });
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    '/wzgledny',
    'ftp://example.org',
    '&#106;avascript:alert(1)',
    'java&#9;script:alert(1)',
    'JAVASCRIPT:alert(1)',
    'java\nscript:alert(1)',
  ])('link %s → zwykły tekst', (href) => {
    const doc = fromHtml(`<p><a href="${href}">x</a></p>`);
    expect(textOf(doc)).toBe('x');
    expect(marksOf(doc)).toEqual([]);
  });

  it.each(['https://example.org', 'http://example.org/a?b=1', 'mailto:a@example.org'])(
    'link %s → znacznik link tylko z href',
    (href) => {
      const doc = fromHtml(`<p><a href="${href}" target="_self" class="c" title="t">x</a></p>`);
      expect(doc.content[0]?.content?.[0]?.marks).toEqual([{ type: 'link', attrs: { href } }]);
    },
  );

  it('kolory z palety przez data-color; hex i nieznane klucze odpadają', () => {
    const doc = fromHtml(
      '<p><span data-color="red">a</span><mark data-color="yellow">b</mark><span data-color="#f00">c</span><mark>d</mark><mark data-color="red">e</mark></p>',
    );
    const kids = doc.content[0]?.content ?? [];
    expect(kids[0]).toEqual({
      type: 'text',
      text: 'a',
      marks: [{ type: 'noteColor', attrs: { color: 'red' } }],
    });
    expect(kids[1]).toEqual({
      type: 'text',
      text: 'b',
      marks: [{ type: 'noteHighlight', attrs: { color: 'yellow' } }],
    });
    expect(kids[2]).toEqual({ type: 'text', text: 'cde' });
  });

  it('wikiLink: etykieta z tekstu, render z bieżącym tytułem; niepoprawne id → tekst', () => {
    const doc = fromHtml(
      '<p><span data-note-id="n1">Stara</span> <a data-note-id="">Pusta</a></p>',
    );
    expect(doc.content[0]?.content?.[0]).toEqual({
      type: WIKI_LINK,
      attrs: { noteId: 'n1', label: 'Stara' },
    });
    expect(doc.content[0]?.content?.[1]).toEqual({ type: 'text', text: ' Pusta' });
    const html = generateHTML(doc, exportExts);
    expect(html).toContain('Nowa');
    expect(html).toContain('data-label="Stara"');
    expect(html).not.toContain('>Stara<');
  });

  it('wikiLink do nieznanej/usuniętej notatki w eksporcie → etykieta', () => {
    const html = generateHTML(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: WIKI_LINK, attrs: { noteId: 'gone', label: 'Stara' } }],
          },
        ],
      },
      exportExts,
    );
    expect(html).toContain('>Stara</span>');
  });

  it('tekst [[X]] zostaje tekstem', () => {
    const doc = fromHtml('<p>[[Notatka A]]</p>');
    expect(typesOf(doc)).not.toContain(WIKI_LINK);
    expect(textOf(doc)).toBe('[[Notatka A]]');
  });

  it('callout: emoji poza treścią, zagnieżdżony callout zostaje', () => {
    const doc = fromHtml(
      '<div data-callout data-emoji="⚠️" data-color="sky"><span>⚠️</span><div data-callout-body><p>A</p>' +
        '<div data-callout data-emoji="x" data-color="y"><div data-callout-body><p>B</p></div></div></div></div>',
    );
    expect(doc.content[0]).toEqual({
      type: 'callout',
      attrs: { emoji: '⚠️', color: 'sky' },
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'A' }] },
        {
          type: 'callout',
          attrs: { emoji: '💡', color: 'sage' },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
        },
      ],
    });
  });

  it('nagłówek h4–h6 → akapit; lista numerowana: zły type/start → domyślne', () => {
    const doc = fromHtml('<h5>A</h5><ol type="disc" start="-3"><li><p>B</p></li></ol>');
    expect(doc.content[0]?.type).toBe('paragraph');
    expect(doc.content[1]).toEqual({
      type: 'orderedList',
      attrs: { start: 1 },
      content: [
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
        },
      ],
    });
  });
});

describe('isPasteTooLong', () => {
  const clip = (text: string, html = ''): Pick<DataTransfer, 'getData'> => ({
    getData: (t: string) => (t === 'text/plain' ? text : t === 'text/html' ? html : ''),
  });
  it('granica 100 000 znaków tekstu', () => {
    expect(isPasteTooLong(clip('a'.repeat(MAX_PASTE_CHARS)))).toBe(false);
    expect(isPasteTooLong(clip('a'.repeat(MAX_PASTE_CHARS + 1)))).toBe(true);
  });
  it('rozdmuchany HTML z krótkim tekstem przechodzi (Word)', () => {
    expect(isPasteTooLong(clip('a', 'x'.repeat(MAX_PASTE_HTML_CHARS + 1)))).toBe(false);
  });
  it('sam HTML: limit surowego HTML', () => {
    expect(isPasteTooLong(clip('', 'x'.repeat(MAX_PASTE_HTML_CHARS)))).toBe(false);
    expect(isPasteTooLong(clip('', 'x'.repeat(MAX_PASTE_HTML_CHARS + 1)))).toBe(true);
  });
  it('brak danych', () => {
    expect(isPasteTooLong(null)).toBe(false);
    expect(isPasteTooLong(undefined)).toBe(false);
  });
});

describe('edytor (komendy, filtr wklejania)', () => {
  let editor: Editor | undefined;
  afterEach(() => {
    editor?.destroy();
    editor = undefined;
  });

  const make = (content: JSONContent, onTooLong = vi.fn()): Editor => {
    editor = new Editor({
      element: document.createElement('div'),
      extensions: buildExtensions({ mode: 'edit', onTooLongPaste: onTooLong })
        .filter(
          // NodeView Reacta wymaga <EditorContent>; komendy i wklejanie sprawdzamy bez niego
          (e) => e.name !== WIKI_LINK,
        )
        .concat(buildExtensions({ mode: 'export' }).filter((e) => e.name === WIKI_LINK)),
      content,
    });
    return editor;
  };

  const para = (text: string): JSONContent => ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });

  function paste(e: Editor, data: Record<string, string>, type = 'paste'): void {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(ev, type === 'drop' ? 'dataTransfer' : 'clipboardData', {
      value: {
        getData: (t: string) => data[t] ?? '',
        types: Object.keys(data),
        files: [],
        items: [],
      },
    });
    e.view.dom.dispatchEvent(ev);
  }

  it('za długa wklejka: dokument bez zmian, komunikat, brak kroku historii', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    e.commands.insertContentAt(2, 'B');
    const before = e.getJSON();
    paste(e, { 'text/plain': 'x'.repeat(MAX_PASTE_CHARS + 1) });
    expect(onTooLong).toHaveBeenCalledOnce();
    expect(e.getJSON()).toEqual(before);
    // „Cofnij” cofa ostatnią prawdziwą zmianę (wstawienie B), nie odrzuconą wklejkę
    e.commands.undo();
    expect(e.getText()).toBe('A');
  });

  const longHtml = `<p>${'x'.repeat(MAX_PASTE_CHARS)}</p><p>y</p>`;

  it('sam HTML z tekstem > 100 000 znaków: odrzucony po parsowaniu (etap 2)', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    const before = e.getJSON();
    paste(e, { 'text/html': longHtml });
    expect(onTooLong).toHaveBeenCalledOnce();
    expect(e.getJSON()).toEqual(before);
  });

  it('HTML z krótkim text/plain, ale długim tekstem: odrzucony', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    const before = e.getJSON();
    paste(e, { 'text/plain': 'x', 'text/html': longHtml });
    expect(onTooLong).toHaveBeenCalledOnce();
    expect(e.getJSON()).toEqual(before);
  });

  it('za długie upuszczenie (drop): odrzucone przed parsowaniem', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    const before = e.getJSON();
    paste(e, { 'text/plain': 'x'.repeat(MAX_PASTE_CHARS + 1) }, 'drop');
    expect(onTooLong).toHaveBeenCalledOnce();
    expect(e.getJSON()).toEqual(before);
  });

  it('handlePaste/handleDrop: wycinek z tekstem > limitu odrzucony, w limicie przepuszczony', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    const plugin = pasteGuardKey.get(e.state);
    if (plugin === undefined) throw new Error('brak wtyczki pasteGuard');
    const props = plugin.props;
    const slice = (n: number): Slice =>
      new Slice(
        Fragment.from(e.schema.nodes.paragraph?.create(null, e.schema.text('x'.repeat(n)))),
        0,
        0,
      );
    const ev = new Event('drop', { cancelable: true });
    // cast: DragEvent/ClipboardEvent nie istnieją w jsdom; handler czyta tylko preventDefault
    const drag = ev as DragEvent;
    // cast: jw.
    const clip = ev as ClipboardEvent;
    expect(props.handleDrop?.call(plugin, e.view, drag, slice(MAX_PASTE_CHARS + 1), false)).toBe(
      true,
    );
    expect(props.handlePaste?.call(plugin, e.view, clip, slice(MAX_PASTE_CHARS + 1))).toBe(true);
    expect(onTooLong).toHaveBeenCalledTimes(2);
    expect(props.handleDrop?.call(plugin, e.view, drag, slice(MAX_PASTE_CHARS), false)).toBe(false);
    expect(props.handlePaste?.call(plugin, e.view, clip, slice(MAX_PASTE_CHARS))).toBe(false);
  });

  it('zwykła wklejka HTML przechodzi przez schemat i cofa się jednym krokiem', () => {
    const onTooLong = vi.fn();
    const e = make(para('A'), onTooLong);
    e.commands.setTextSelection(2);
    paste(e, {
      'text/plain': 'B',
      'text/html': '<b style="color:red">B</b><img src="x.png"><a href="javascript:alert(1)">C</a>',
    });
    expect(onTooLong).not.toHaveBeenCalled();
    const doc = normalizeDoc(asUnknown(e.getJSON()));
    expect(textOf(doc)).toBe('ABC');
    expect(typesOf(doc)).not.toContain('image');
    expect(marksOf(doc)).toEqual(['bold']);
    e.commands.undo();
    expect(e.getText()).toBe('A');
  });

  it('kolor i zakreślacz z palety', () => {
    const e = make(para('Abc'));
    e.chain().setTextSelection({ from: 1, to: 2 }).setNoteColor('blue').run();
    e.chain().setTextSelection({ from: 2, to: 3 }).toggleNoteHighlight('pink').run();
    expect(e.getHTML()).toContain('<span data-color="blue" class="note-c-blue">A</span>');
    expect(e.getHTML()).toContain('<mark data-color="pink" class="note-hl-pink">b</mark>');
    e.chain().setTextSelection({ from: 2, to: 3 }).toggleNoteHighlight('pink').run();
    e.chain().setTextSelection({ from: 1, to: 2 }).unsetNoteColor().run();
    expect(marksOf(normalizeDoc(asUnknown(e.getJSON())))).toEqual([]);
  });

  it('callout: wstawienie, zagnieżdżenie, zmiana wewnętrznego, zdjęcie', () => {
    const e = make(para('A'));
    e.chain().setTextSelection(2).setCallout({ emoji: '📌', color: 'clay' }).run();
    e.chain().setTextSelection(3).setCallout().run();
    e.commands.updateCallout({ color: 'sky' });
    let doc = normalizeDoc(asUnknown(e.getJSON()));
    expect(doc.content[0]?.attrs).toEqual({ emoji: '📌', color: 'clay' });
    expect(doc.content[0]?.content?.[0]?.attrs).toEqual({ emoji: '💡', color: 'sky' });
    e.commands.unsetCallout();
    e.commands.unsetCallout();
    doc = normalizeDoc(asUnknown(e.getJSON()));
    expect(typesOf(doc)).not.toContain('callout');
    // TrailingNode dokłada pusty akapit na końcu — treść ta sama
    expect(e.getText().trim()).toBe('A');
  });

  it('insertWikiLink: etykieta przycięta, puste id odrzucone', () => {
    const e = make(para('A'));
    e.commands.setTextSelection(2);
    expect(e.commands.insertWikiLink({ noteId: '', label: 'x' })).toBe(false);
    e.commands.insertWikiLink({ noteId: 'n1', label: 'ą'.repeat(300) });
    const link = normalizeDoc(asUnknown(e.getJSON())).content[0]?.content?.[1];
    expect(link?.type).toBe(WIKI_LINK);
    expect(link?.attrs).toEqual({ noteId: 'n1', label: 'ą'.repeat(200) });
  });
});

describe('WikiLinkView (NodeView)', () => {
  function Host({ doc, titles: t }: { doc: JSONContent; titles: NoteTitles | undefined }) {
    const editor = useEditor({
      extensions: buildExtensions({ mode: 'read' }),
      content: doc,
      editable: false,
      immediatelyRender: true,
    });
    return (
      <MemoryRouter>
        <NoteTitlesContext value={t}>
          <EditorContent editor={editor} />
        </NoteTitlesContext>
      </MemoryRouter>
    );
  }

  const doc: JSONContent = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: WIKI_LINK, attrs: { noteId: 'live', label: 'Stara A' } },
          { type: 'text', text: ' ' },
          { type: WIKI_LINK, attrs: { noteId: 'dead', label: 'Stara B' } },
          { type: 'text', text: ' ' },
          { type: WIKI_LINK, attrs: { noteId: 'self', label: 'Stara C' } },
        ],
      },
    ],
  };

  it('żywy → bieżący tytuł jako link; martwy → etykieta przekreślona z title; nieznany → etykieta', async () => {
    const t: NoteTitles = new Map([
      ['live', { title: 'Notatka A', live: true }],
      ['dead', { title: 'Notatka B', live: false }],
    ]);
    render(<Host doc={doc} titles={t} />);
    const live = await screen.findByRole('link', { name: 'Notatka A' });
    expect(live).toHaveAttribute('href', '/notatki/live');
    const dead = screen.getByTitle(pl.notes.deadLink);
    expect(dead).toHaveTextContent('Stara B');
    expect(dead).toHaveClass('note-link-dead');
    expect(screen.queryByText('Notatka B')).toBeNull();
    // brak wpisu (np. link do siebie, jeśli wołający go nie podał) — nie „martwy”
    expect(screen.getByRole('link', { name: 'Stara C' })).toBeInTheDocument();
  });

  it('tytuły jeszcze się wczytują → etykiety, nic nie jest martwe', async () => {
    render(<Host doc={doc} titles={undefined} />);
    expect(await screen.findByRole('link', { name: 'Stara B' })).toBeInTheDocument();
    expect(screen.queryByTitle(pl.notes.deadLink)).toBeNull();
  });
});

describe('palety w schemacie', () => {
  it('każdy klucz palety daje znacznik/węzeł po wklejce HTML z Rytmu', () => {
    for (const k of NOTE_TEXT_COLORS) {
      expect(marksOf(fromHtml(`<p><span data-color="${k}">a</span></p>`))).toEqual(['noteColor']);
    }
    for (const k of NOTE_HIGHLIGHTS) {
      expect(marksOf(fromHtml(`<p><mark data-color="${k}">a</mark></p>`))).toEqual([
        'noteHighlight',
      ]);
    }
    for (const k of CALLOUT_COLORS) {
      expect(
        fromHtml(`<div data-callout data-color="${k}"><div data-callout-body><p>a</p></div></div>`)
          .content[0]?.attrs,
      ).toEqual({
        emoji: '💡',
        color: k,
      });
    }
  });
});
