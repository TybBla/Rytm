import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { docToMarkdown } from '@/domain/noteMarkdown';
import type { NoteDoc } from '@/domain/noteDoc';
import { initI18n } from '@/i18n';
import { downloadText } from './download';
import { buildNoteHtml, readPalette } from './exportHtml';

beforeAll(async () => {
  await initI18n('pl');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const para = (...content: NoteDoc['content']): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content }],
});
const text = (t: string, marks?: { type: string; attrs?: Record<string, unknown> }[]) => ({
  type: 'text',
  text: t,
  ...(marks !== undefined && { marks }),
});
const build = (
  title: string,
  doc: unknown,
  palette: Record<string, string> = {},
  resolveTitle: (id: string) => string | undefined = () => undefined,
) => buildNoteHtml({ title, doc }, { lang: 'pl', resolveTitle, palette });

describe('buildNoteHtml', () => {
  it('tytuł jest escapowany w <title> i <h1>', () => {
    const html = build('<b>Tytuł</b> & "x"', para(text('A')));
    expect(html).toContain('<title>&lt;b&gt;Tytuł&lt;/b&gt; &amp; "x"</title>');
    expect(html).toContain('<h1>&lt;b&gt;Tytuł&lt;/b&gt; &amp; "x"</h1>');
    expect(html).not.toContain('<b>');
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<meta charset="utf-8">');
  });

  it('tytuł z </title><script> nie wychodzi z elementu', () => {
    const html = build('</title><script>alert(1)</script>', para(text('A')));
    expect(html).not.toContain('<script');
  });

  it('pusty tytuł → „Bez tytułu” w <title>, brak <h1>; pusta notatka działa', () => {
    const html = build('  ', { type: 'doc', content: [] });
    expect(html).toContain('<title>Bez tytułu</title>');
    expect(html).not.toContain('<h1');
  });

  it('skrypt i javascript: znikają', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            text('<script>alert(1)</script>'),
            text('klik', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
            text('ok', [{ type: 'link', attrs: { href: 'https://example.org/' } }]),
          ],
        },
      ],
    };
    const html = build('A', doc);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).not.toMatch(/\son\w+=/i);
    expect(html).toContain('href="https://example.org/"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('kolor tekstu → klasa i reguła z palety; niebezpieczna wartość pomija regułę', () => {
    const doc = para(text('R', [{ type: 'noteColor', attrs: { color: 'red' } }]));
    const ok = build('A', doc, { 'note-red': '#a3342b' });
    expect(ok).toContain('class="note-c-red"');
    expect(ok).toContain('.note-c-red{color:#a3342b}');
    for (const bad of ['red}body{display:none', 'red<x', 'red;background:url(x)']) {
      const html = build('A', doc, { 'note-red': bad });
      expect(html).not.toContain('.note-c-red{');
    }
  });

  it('zakreślacz i callout dostają reguły tła', () => {
    const doc: NoteDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [text('Z', [{ type: 'noteHighlight', attrs: { color: 'yellow' } }])],
        },
        {
          type: 'callout',
          attrs: { emoji: '💡', color: 'sage' },
          content: [{ type: 'paragraph', content: [text('C')] }],
        },
      ],
    };
    const html = build('A', doc, { 'note-hl-yellow': '#f7e3a1', 'callout-sage': '#e2e9da' });
    expect(html).toContain('<mark');
    expect(html).toContain('.note-hl-yellow{background:#f7e3a1}');
    expect(html).toContain('.note-callout-sage{background:#e2e9da}');
    expect(html).toContain('💡');
    expect(html).not.toContain('contenteditable');
  });

  it('tabela, lista zadań i blok kodu', () => {
    const doc: NoteDoc = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [text('H')] }],
                },
              ],
            },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [{ type: 'paragraph', content: [text('T')] }],
            },
          ],
        },
        { type: 'codeBlock', content: [text('a < b')] },
      ],
    };
    const html = build('A', doc);
    expect(html).toContain('<table');
    expect(html).toContain('<th');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('<pre><code>a &lt; b</code></pre>');
  });

  it('wikiLink: żywy → bieżący tytuł bez href; martwy → przekreślona etykieta', () => {
    const doc = para({ type: 'wikiLink', attrs: { noteId: 'n1', label: 'Stara' } }, text(' '), {
      type: 'wikiLink',
      attrs: { noteId: 'n2', label: 'Usunięta' },
    });
    const html = build('A', doc, {}, (id) => (id === 'n1' ? 'Nowa' : undefined));
    expect(html).toContain('<span class="note-link">Nowa</span>');
    expect(html).toContain('<span class="note-link note-link-dead">Usunięta</span>');
    expect(html).not.toContain('data-note-id');
    expect(html).not.toContain('/notatki/');
  });

  it('nieznany/uszkodzony dokument nie rzuca', () => {
    expect(() => build('A', { foo: 1 })).not.toThrow();
    expect(() => build('A', null)).not.toThrow();
  });
});

describe('readPalette', () => {
  it('czyta zmienne --color-* z podanego elementu', () => {
    const el = document.createElement('div');
    el.style.setProperty('--color-note-red', ' #a3342b ');
    document.body.append(el);
    expect(readPalette(el)['note-red']).toBe('#a3342b');
    el.remove();
  });
});

describe('downloadText', () => {
  it('Blob text/markdown z treścią, kotwica z download, revoke po czasie', async () => {
    vi.useFakeTimers();
    let blob: Blob | undefined;
    const create = vi.fn((b: Blob) => {
      blob = b;
      return 'blob:x';
    });
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('notatka-a.md');
      expect(this.href).toBe('blob:x');
    });
    const md = docToMarkdown(para(text('Treść')), {
      title: 'Notatka A',
      resolveTitle: () => undefined,
    });
    downloadText('notatka-a.md', 'text/markdown', md);
    expect(click).toHaveBeenCalledOnce();
    expect(blob?.type).toBe('text/markdown');
    expect(await blob?.text()).toMatch(/^# Notatka A/);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revoke).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});
