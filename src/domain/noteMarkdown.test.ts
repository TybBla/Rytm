import { describe, expect, it } from 'vitest';
import { isDayKey, type DayKey } from './day';
import { WIKI_LINK, type NoteDoc, type NoteMark, type NoteNode } from './noteDoc';
import {
  docToMarkdown,
  escapeMarkdownText,
  exportFileName,
  unescapeMarkdownText,
} from './noteMarkdown';

const t = (text: string, ...marks: NoteMark[]): NoteNode =>
  marks.length === 0 ? { type: 'text', text } : { type: 'text', text, marks };
const p = (...content: NoteNode[]): NoteNode =>
  content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
const h = (level: number, ...content: NoteNode[]): NoteNode => ({
  type: 'heading',
  attrs: { level },
  content,
});
const doc = (...content: NoteNode[]): NoteDoc => ({ type: 'doc', content });
const m = (type: string, attrs?: Record<string, unknown>): NoteMark =>
  attrs === undefined ? { type } : { type, attrs };
const item = (type: 'listItem' | 'taskItem', content: NoteNode[], checked?: boolean): NoteNode =>
  checked === undefined ? { type, content } : { type, attrs: { checked }, content };
const cell = (type: 'tableCell' | 'tableHeader', text: string): NoteNode => ({
  type,
  content: [p(t(text))],
});
const row = (...cells: NoteNode[]): NoteNode => ({ type: 'tableRow', content: cells });

const none = (): undefined => undefined;
const md = (d: NoteDoc, title = '', resolveTitle: (id: string) => string | undefined = none) =>
  docToMarkdown(d, { title, resolveTitle });

function day(s: string): DayKey {
  if (!isDayKey(s)) throw new Error(`zły dzień: ${s}`);
  return s;
}

describe('escapeMarkdownText / unescapeMarkdownText', () => {
  it('poprzedza znaki specjalne ukośnikiem', () => {
    expect(escapeMarkdownText('a*b_c`d[e]f<g>h#i|j~k\\l')).toBe(
      'a\\*b\\_c\\`d\\[e\\]f\\<g\\>h\\#i\\|j\\~k\\\\l',
    );
  });

  it('escapuje znaczniki list tylko na początku wiersza', () => {
    expect(escapeMarkdownText('- a - b')).toBe('\\- a - b');
    expect(escapeMarkdownText('+ a + b')).toBe('\\+ a + b');
    expect(escapeMarkdownText('12. a 3. b')).toBe('12\\. a 3. b');
    expect(escapeMarkdownText('a\n  - b\n3. c')).toBe('a\n  \\- b\n3\\. c');
  });

  it('jest odwracalne', () => {
    for (const s of ['', 'zwykły tekst', '- \\* 1. #x', 'a\n+ b\n\\\\']) {
      expect(unescapeMarkdownText(escapeMarkdownText(s))).toBe(s);
    }
  });
});

describe('docToMarkdown', () => {
  it('tytuł, nagłówek i znaczniki (podkreślenie i kolor gubione)', () => {
    const d = doc(
      h(2, t('Plan')),
      p(
        t('a', m('bold')),
        t(' '),
        t('b', m('italic')),
        t(' '),
        t('c', m('strike')),
        t(' '),
        t('d', m('underline')),
        t(' '),
        t('e', m('noteColor', { color: 'red' }), m('noteHighlight', { color: 'yellow' })),
      ),
    );
    expect(md(d, 'Notatka A')).toBe('# Notatka A\n\n## Plan\n\n**a** *b* ~~c~~ d e\n');
  });

  it('pusty tytuł nie daje nagłówka; pusty dokument to jeden znak nowej linii', () => {
    expect(md(doc(p(t('a'))), '  ')).toBe('a\n');
    expect(md(doc(p()))).toBe('\n');
  });

  it('białe znaki wychodzą poza znaczniki, sąsiednie znaczniki się łączą', () => {
    const d = doc(p(t('a '), t(' b', m('bold')), t('c ', m('bold'), m('italic')), t('d')));
    expect(md(d)).toBe('a  **b*c*** d\n');
  });

  it('kod w linii z odwrotnym apostrofem w środku', () => {
    expect(md(doc(p(t('a`b', m('code')))))).toBe('``a`b``\n');
    expect(md(doc(p(t('`x', m('code')))))).toBe('`` `x ``\n');
  });

  it('zagnieżdżona lista zadań', () => {
    const d = doc({
      type: 'taskList',
      content: [
        item(
          'taskItem',
          [p(t('a')), { type: 'taskList', content: [item('taskItem', [p(t('b'))], true)] }],
          false,
        ),
      ],
    });
    expect(md(d)).toBe('- [ ] a\n  - [x] b\n');
  });

  it('lista numerowana od start i punktowana', () => {
    const d = doc(
      {
        type: 'orderedList',
        attrs: { start: 3 },
        content: [item('listItem', [p(t('a'))]), item('listItem', [p(t('b'))])],
      },
      {
        type: 'bulletList',
        content: [item('listItem', [p(t('c')), p(t('d'))]), item('listItem', [p()])],
      },
    );
    expect(md(d)).toBe('3. a\n4. b\n\n- c\n\n  d\n-\n');
  });

  it('callout z dwoma akapitami', () => {
    const d = doc({
      type: 'callout',
      attrs: { emoji: '💡', color: 'sage' },
      content: [p(t('a')), p(t('b'))],
    });
    expect(md(d)).toBe('> 💡 a\n>\n> b\n');
  });

  it('callout zaczynający się listą i cytat', () => {
    const d = doc(
      {
        type: 'callout',
        attrs: { emoji: '⚠️', color: 'clay' },
        content: [{ type: 'bulletList', content: [item('listItem', [p(t('a'))])] }],
      },
      { type: 'blockquote', content: [p(t('b'))] },
    );
    expect(md(d)).toBe('> ⚠️\n>\n> - a\n\n> b\n');
  });

  it('tabela 2×2 z | w komórce', () => {
    const d = doc({
      type: 'table',
      content: [
        row(cell('tableHeader', 'a'), cell('tableHeader', 'b|c')),
        row(cell('tableCell', 'd'), cell('tableCell', 'e')),
      ],
    });
    expect(md(d)).toBe('| a | b\\|c |\n| --- | --- |\n| d | e |\n');
  });

  it('tabela: rozpiętość kolumn, krótsze wiersze, kod i lista w komórce', () => {
    const d = doc({
      type: 'table',
      content: [
        row({ type: 'tableHeader', attrs: { colspan: 2 }, content: [p(t('a'))] }),
        row({
          type: 'tableCell',
          content: [p(t('x|y', m('code')), { type: 'hardBreak' }, t('z'))],
        }),
        row({
          type: 'tableCell',
          content: [{ type: 'bulletList', content: [item('listItem', [p(t('q'))])] }],
        }),
      ],
    });
    expect(md(d)).toBe('| a |  |\n| --- | --- |\n| `x\\|y` z |  |\n| q |  |\n');
  });

  it('blok kodu z ``` w środku dostaje płotek z 4 znaków', () => {
    const d = doc({
      type: 'codeBlock',
      attrs: { language: 'ts' },
      content: [t('a\n```\nb')],
    });
    expect(md(d)).toBe('````ts\na\n```\nb\n````\n');
    expect(md(doc({ type: 'codeBlock' }))).toBe('```\n```\n');
  });

  it('linia pozioma i twarde złamanie', () => {
    expect(md(doc(p(t('a'), { type: 'hardBreak' }, t('b')), { type: 'horizontalRule' }))).toBe(
      'a\\\nb\n\n---\n',
    );
  });

  it('twarde złamanie w nagłówku staje się spacją', () => {
    expect(md(doc(h(1, t('a'), { type: 'hardBreak' }, t('b'))))).toBe('# a b\n');
  });

  it('link do notatki: bieżący tytuł (escapowany) albo etykieta', () => {
    const d = doc(p({ type: WIKI_LINK, attrs: { noteId: 'a', label: 'Stara' } }));
    expect(md(d, '', (id) => (id === 'a' ? 'Nowa]]' : undefined))).toBe('[[Nowa\\]\\]]]\n');
    expect(md(d)).toBe('[[Stara]]\n');
  });

  it('link www z nawiasami w adresie', () => {
    const d = doc(p(t('a', m('link', { href: 'https://example.org/x_(y)' }))));
    expect(md(d)).toBe('[a](https://example.org/x_%28y%29)\n');
  });

  it('tekst wyglądający jak składnia jest escapowany', () => {
    expect(md(doc(p(t('# nie nagłówek'))))).toBe('\\# nie nagłówek\n');
    expect(md(doc(p(t('1. nie lista'))))).toBe('1\\. nie lista\n');
  });

  it('przypadki brzegowe: sąsiednie linki, kod ze spacjami, pusty nagłówek, tytuł wielowierszowy', () => {
    const a = m('link', { href: 'https://example.org/a' });
    const b = m('link', { href: 'mailto:a@example.org' });
    const d = doc(
      p(t('x', a), t('y', b), t(' z ', m('code'))),
      h(3),
      p(t('  ')),
      { type: 'horizontalRule' },
      { type: 'callout', attrs: { emoji: '📌', color: 'sky' }, content: [p()] },
      {
        type: 'table',
        content: [row({ type: 'tableHeader', content: [h(1, t('n', m('bold')))] })],
      },
      p({ type: WIKI_LINK, attrs: { noteId: 'q', label: '  a\nb ' }, marks: [m('italic')] }),
    );
    expect(md(d, 'Tytuł\nA')).toBe(
      '# Tytuł A\n\n[x](https://example.org/a)[y](mailto:a@example.org)`  z  `\n\n---\n\n> 📌\n\n| **n** |\n| --- |\n\n*[[ a b ]]*\n',
    );
  });

  it('normalizuje wejście (nieznane węzły, brak treści)', () => {
    const raw: unknown = { type: 'doc', content: [{ type: 'image' }, t('a')] };
    // cast: test podaje surowy JSON z kopii zapasowej, docToMarkdown go normalizuje
    expect(md(raw as NoteDoc)).toBe('a\n');
  });
});

describe('exportFileName', () => {
  it('ASCII, myślniki, rozszerzenie', () => {
    expect(exportFileName('Łódź: plan / notatka', 'md', day('2026-12-19'))).toBe(
      'lodz-plan-notatka.md',
    );
  });

  it('zarezerwowane nazwy Windows dostają sufiks (bez względu na wielkość liter)', () => {
    const d = day('2026-12-19');
    for (const t of ['CON', 'prn', 'Aux', 'NUL', 'com1', 'LPT9']) {
      expect(exportFileName(t, 'md', d)).toBe(`${t.toLowerCase()}-notatka.md`);
    }
    expect(exportFileName('console', 'md', d)).toBe('console.md');
    expect(exportFileName('com10', 'md', d)).toBe('com10.md');
  });

  it('pusty tytuł → notatka-<dzień>', () => {
    expect(exportFileName('  ', 'html', day('2026-12-19'))).toBe('notatka-2026-12-19.html');
    expect(exportFileName('???', 'md', day('2026-12-19'))).toBe('notatka-2026-12-19.md');
  });

  it('najwyżej 60 znaków bez myślnika na końcu', () => {
    const name = exportFileName(`${'a'.repeat(59)} b`, 'md', day('2026-12-19'));
    expect(name).toBe(`${'a'.repeat(59)}.md`);
  });
});
