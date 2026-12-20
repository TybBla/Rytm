import { describe, expect, it } from 'vitest';
import {
  CALLOUT_COLORS,
  canonicalNode,
  CALLOUT_EMOJI,
  docPlainText,
  emptyDoc,
  extractLinkedNoteIds,
  isDocEmpty,
  LINK_PROTOCOLS,
  MAX_DOC_DEPTH,
  MAX_LABEL_CHARS,
  normalizeDoc,
  NOTE_HIGHLIGHTS,
  sameDocContent,
  NOTE_TEXT_COLORS,
  TEXT_ALIGNS,
  walkDoc,
  WIKI_LINK,
  type NoteDoc,
  type NoteNode,
} from './noteDoc';

const p = (...content: NoteNode[]): NoteNode =>
  content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
const t = (text: string, marks?: NoteNode['marks']): NoteNode =>
  marks === undefined ? { type: 'text', text } : { type: 'text', text, marks };
const doc = (...content: NoteNode[]): NoteDoc => ({ type: 'doc', content });
const link = (noteId: string, label = 'L'): NoteNode => ({
  type: WIKI_LINK,
  attrs: { noteId, label },
});
const raw = (content: unknown[]): unknown => ({ type: 'doc', content });

describe('stałe', () => {
  it('mają wartości z planu', () => {
    expect(NOTE_TEXT_COLORS).toEqual([
      'gray',
      'brown',
      'red',
      'orange',
      'yellow',
      'green',
      'blue',
      'purple',
    ]);
    expect(NOTE_HIGHLIGHTS).toEqual(['yellow', 'green', 'blue', 'pink', 'orange', 'purple']);
    expect(CALLOUT_COLORS).toEqual(['sage', 'clay', 'sand', 'sky']);
    expect(CALLOUT_EMOJI).toEqual(['💡', '⚠️', '✅', '📌', '❓', '📝']);
    expect(TEXT_ALIGNS).toEqual(['left', 'center', 'right', 'justify']);
    expect(LINK_PROTOCOLS).toEqual(['http:', 'https:', 'mailto:']);
    expect(WIKI_LINK).toBe('wikiLink');
    expect(MAX_LABEL_CHARS).toBe(200);
  });

  it('emptyDoc to jeden pusty akapit', () => {
    expect(emptyDoc()).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(emptyDoc()).not.toBe(emptyDoc());
  });
});

describe('normalizeDoc — korzeń', () => {
  it.each([null, undefined, 'x', 42, [], { type: 'doc' }, { type: 'paragraph' }, { content: [] }])(
    'niepoprawny korzeń %j → emptyDoc()',
    (input) => {
      expect(normalizeDoc(input)).toEqual(emptyDoc());
    },
  );

  it('dokument bez poprawnych dzieci → emptyDoc()', () => {
    expect(normalizeDoc(raw([1, 'a', null, { type: 'image' }]))).toEqual(emptyDoc());
  });

  it('nigdy nie rzuca — nawet na getterze, który rzuca', () => {
    const evil = {
      type: 'doc',
      get content(): unknown {
        throw new Error('boom');
      },
    };
    expect(normalizeDoc(evil)).toEqual(emptyDoc());
  });

  it('zbyt głębokie zagnieżdżenie spłaszczone do tekstu, bez przepełnienia stosu', () => {
    let node: unknown = { type: 'span', content: [t('dno '), link('a', 'L')] };
    for (let i = 0; i < 10_000; i++) node = { type: 'blockquote', content: [node] };
    const out = normalizeDoc(raw([node]));
    expect(docPlainText(out).trim()).toBe('dno L');
    expect(normalizeDoc(out)).toEqual(out);
    let inline: unknown = { type: 'text', text: 'x' };
    for (let i = 0; i < 10_000; i++) inline = { type: 'span', content: [inline] };
    expect(normalizeDoc(raw([p(), { type: 'paragraph', content: [inline] }]))).toEqual(
      doc(p(), p(t('x'))),
    );
    let code: unknown = { type: 'text', text: 'k' };
    for (let i = 0; i < 10_000; i++) code = { type: 'span', content: [code] };
    expect(normalizeDoc(raw([{ type: 'codeBlock', content: [code] }]))).toEqual(
      doc({ type: 'codeBlock', content: [t('k')] }),
    );
  });

  it('cykl w obiekcie nie zawiesza normalizacji', () => {
    const loop: { type: string; content: unknown[] } = { type: 'blockquote', content: [] };
    loop.content.push(t('o'), loop);
    const out = normalizeDoc(raw([loop]));
    expect(docPlainText(out)).toContain('o');
  });

  it('współdzielony obiekt (ta sama referencja dwa razy) nie ginie', () => {
    const shared = { type: 'hardBreak' };
    const para = p(t('a'));
    expect(
      normalizeDoc(raw([{ type: 'paragraph', content: [shared, t('b'), shared] }, para, para])),
    ).toEqual(doc(p({ type: 'hardBreak' }, t('b'), { type: 'hardBreak' }), p(t('a')), p(t('a'))));
  });

  it('wykładniczo współdzielone poddrzewo kończy się w budżecie pracy', () => {
    let node: unknown = p(t('x'));
    for (let i = 0; i < 40; i++) node = { type: 'blockquote', content: [node, node] };
    const started = performance.now();
    const out = normalizeDoc(raw([node]));
    expect(out.type).toBe('doc');
    expect(performance.now() - started).toBeLessThan(10_000);
    let inline: unknown = t('y');
    for (let i = 0; i < 40; i++) inline = { type: 'span', content: [inline, inline] };
    expect(normalizeDoc(raw([{ type: 'paragraph', content: [inline] }])).type).toBe('doc');
  }, 15_000);

  it('nie myli typów z polami prototypu', () => {
    expect(normalizeDoc(raw([{ type: 'constructor' }, { type: 'toString' }]))).toEqual(emptyDoc());
  });
});

describe('normalizeDoc — biała lista węzłów', () => {
  it('nieznany węzeł bez treści (image) znika', () => {
    expect(normalizeDoc(raw([{ type: 'image', attrs: { src: 'x' } }, p(t('A'))]))).toEqual(
      doc(p(t('A'))),
    );
  });

  it('nieznany blok z treścią — dzieci w miejscu', () => {
    expect(
      normalizeDoc(raw([p(t('A')), { type: 'columns', content: [p(t('B'))] }, p(t('C'))])),
    ).toEqual(doc(p(t('A')), p(t('B')), p(t('C'))));
  });

  it('nieznany inline z tekstem → tekst (ze znacznikami)', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'paragraph',
            content: [t('a '), { type: 'mention', text: '@x', marks: [{ type: 'bold' }] }],
          },
        ]),
      ),
    ).toEqual(doc(p(t('a '), t('@x', [{ type: 'bold' }]))));
  });

  it('inline w kontekście blokowym owinięty w akapit (kolejne razem)', () => {
    expect(
      normalizeDoc(
        raw([t('a'), { type: 'hardBreak' }, t('b'), { type: 'horizontalRule' }, t('c')]),
      ),
    ).toEqual(doc(p(t('a'), { type: 'hardBreak' }, t('b')), { type: 'horizontalRule' }, p(t('c'))));
  });

  it('blok w kontekście inline — spłaszczony do treści', () => {
    expect(normalizeDoc(raw([{ type: 'heading', content: [p(t('x')), t('y')] }]))).toEqual(
      doc({ type: 'heading', content: [t('x'), t('y')] }),
    );
  });

  it('pusty tekst i tekst bez napisu usuwane', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'paragraph',
            content: [t(''), { type: 'text' }, { type: 'text', text: 5 }, t('z')],
          },
        ]),
      ),
    ).toEqual(doc(p(t('z'))));
  });

  it('pusty akapit nie ma pola content', () => {
    expect(normalizeDoc(raw([{ type: 'paragraph', content: [] }]))).toEqual(doc(p()));
  });

  it('elementy-pozycje poza listą i tabelą — przezroczyste', () => {
    expect(
      normalizeDoc(
        raw([
          { type: 'listItem', content: [p(t('a'))] },
          { type: 'tableCell', content: [p(t('b'))] },
          { type: 'doc', content: [p(t('c'))] },
        ]),
      ),
    ).toEqual(doc(p(t('a')), p(t('b')), p(t('c'))));
  });

  it('nieznany węzeł z tekstem w kontekście blokowym → akapit', () => {
    expect(normalizeDoc(raw([{ type: 'emoji', text: '🙂' }]))).toEqual(doc(p(t('🙂'))));
  });
});

describe('normalizeDoc — atrybuty', () => {
  it('heading: level 1–3, inny pominięty', () => {
    expect(normalizeDoc(raw([{ type: 'heading', attrs: { level: 5 } }]))).toEqual(
      doc({ type: 'heading' }),
    );
    expect(normalizeDoc(raw([{ type: 'heading', attrs: { level: 2.5 } }]))).toEqual(
      doc({ type: 'heading' }),
    );
    expect(normalizeDoc(raw([{ type: 'heading', attrs: { level: 2 } }]))).toEqual(
      doc({ type: 'heading', attrs: { level: 2 } }),
    );
  });

  it('textAlign z listy zachowany, inny pominięty; nieznane atrybuty odrzucone', () => {
    expect(
      normalizeDoc(raw([{ type: 'paragraph', attrs: { textAlign: 'center', id: 'x' } }])),
    ).toEqual(doc({ type: 'paragraph', attrs: { textAlign: 'center' } }));
    expect(normalizeDoc(raw([{ type: 'paragraph', attrs: { textAlign: 'diagonal' } }]))).toEqual(
      doc(p()),
    );
    expect(
      normalizeDoc(raw([{ type: 'heading', attrs: { level: 1, textAlign: 'right' } }])),
    ).toEqual(doc({ type: 'heading', attrs: { level: 1, textAlign: 'right' } }));
  });

  it('atrybut null lub attrs nie-obiekt → pominięty', () => {
    expect(normalizeDoc(raw([{ type: 'paragraph', attrs: { textAlign: null } }]))).toEqual(
      doc(p()),
    );
    expect(normalizeDoc(raw([{ type: 'paragraph', attrs: 'center' }]))).toEqual(doc(p()));
  });

  it('orderedList: start ≥ 1 całkowite, type z listy', () => {
    const item = { type: 'listItem', content: [p(t('a'))] };
    expect(
      normalizeDoc(raw([{ type: 'orderedList', attrs: { start: 3, type: 'a' }, content: [item] }])),
    ).toEqual(doc({ type: 'orderedList', attrs: { start: 3, type: 'a' }, content: [item] }));
    expect(
      normalizeDoc(raw([{ type: 'orderedList', attrs: { start: 0, type: 'x' }, content: [item] }])),
    ).toEqual(doc({ type: 'orderedList', content: [item] }));
    // '1' (zwykłe 1, 2, 3) = brak typu — postać kanoniczna, jak w schemacie TipTapa
    expect(
      normalizeDoc(raw([{ type: 'orderedList', attrs: { start: 1, type: '1' }, content: [item] }])),
    ).toEqual(doc({ type: 'orderedList', attrs: { start: 1 }, content: [item] }));
  });

  it('taskItem: checked tylko boolean', () => {
    const c = [p(t('a'))];
    expect(
      normalizeDoc(
        raw([
          {
            type: 'taskList',
            content: [
              { type: 'taskItem', attrs: { checked: true }, content: c },
              { type: 'taskItem', attrs: { checked: 'yes' }, content: c },
            ],
          },
        ]),
      ),
    ).toEqual(
      doc({
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: c },
          { type: 'taskItem', content: c },
        ],
      }),
    );
  });

  it('codeBlock: language ≤ 32 znaki, tylko tekst bez znaczników', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'codeBlock',
            attrs: { language: 'ts' },
            content: [
              t('a', [{ type: 'bold' }]),
              { type: 'hardBreak' },
              link('n1', 'L'),
              { type: 'mention', text: '@m' },
              { type: 'span', content: [t('s')] },
              { type: 'wikiLink', attrs: { noteId: 'n2', label: '' } },
            ],
          },
          { type: 'codeBlock', attrs: { language: 'x'.repeat(33) } },
          { type: 'codeBlock', attrs: { language: null } },
        ]),
      ),
    ).toEqual(
      doc(
        {
          type: 'codeBlock',
          attrs: { language: 'ts' },
          content: [t('a'), t('\n'), t('L'), t('@m'), t('s')],
        },
        { type: 'codeBlock' },
        { type: 'codeBlock' },
      ),
    );
  });

  it('callout: emoji i kolor z list, inaczej 💡 / sage; pusta treść → akapit', () => {
    expect(normalizeDoc(raw([{ type: 'callout', attrs: { emoji: '🔥', color: 'red' } }]))).toEqual(
      doc({ type: 'callout', attrs: { emoji: '💡', color: 'sage' }, content: [p()] }),
    );
    expect(
      normalizeDoc(
        raw([{ type: 'callout', attrs: { emoji: '📌', color: 'sky' }, content: [t('x')] }]),
      ),
    ).toEqual(doc({ type: 'callout', attrs: { emoji: '📌', color: 'sky' }, content: [p(t('x'))] }));
  });

  it('blockquote: pusta treść → akapit', () => {
    expect(normalizeDoc(raw([{ type: 'blockquote' }]))).toEqual(
      doc({ type: 'blockquote', content: [p()] }),
    );
  });
});

describe('normalizeDoc — listy', () => {
  it('pozycja listy zaczyna się od akapitu; pusta lista znika', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'heading', content: [t('h')] }] },
              { type: 'listItem' },
            ],
          },
          { type: 'bulletList', content: [] },
          { type: 'taskList', content: [{ type: 'image' }] },
        ]),
      ),
    ).toEqual(
      doc({
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [p(), { type: 'heading', content: [t('h')] }] },
          { type: 'listItem', content: [p()] },
        ],
      }),
    );
  });

  it('nie-pozycje w liście owinięte w pozycje; taskItem ↔ listItem przepięte', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'bulletList',
            content: [t('a'), { type: 'taskItem', attrs: { checked: true }, content: [p(t('b'))] }],
          },
          { type: 'taskList', content: [{ type: 'listItem', content: [p(t('c'))] }] },
        ]),
      ),
    ).toEqual(
      doc(
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [p(t('a'))] },
            { type: 'listItem', content: [p(t('b'))] },
          ],
        },
        { type: 'taskList', content: [{ type: 'taskItem', content: [p(t('c'))] }] },
      ),
    );
  });
});

describe('normalizeDoc — tabele', () => {
  const cell = (text: string, attrs?: Record<string, unknown>): NoteNode =>
    attrs === undefined
      ? { type: 'tableCell', content: [p(t(text))] }
      : { type: 'tableCell', attrs, content: [p(t(text))] };

  it('atrybuty komórek: colspan/rowspan ≥ 1, colwidth int[] | null', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  {
                    type: 'tableHeader',
                    attrs: { colspan: 2, rowspan: 1, colwidth: [100, 120] },
                    content: [p(t('h'))],
                  },
                  cell('a', { colspan: 0, rowspan: 1.5, colwidth: [1, 'x'] }),
                  cell('b', { colwidth: null }),
                  { type: 'tableCell' },
                ],
              },
            ],
          },
        ]),
      ),
    ).toEqual(
      doc({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                attrs: { colspan: 2, rowspan: 1, colwidth: [100, 120] },
                content: [p(t('h'))],
              },
              cell('a'),
              cell('b'),
              { type: 'tableCell', content: [p()] },
            ],
          },
        ],
      }),
    );
  });

  it('naprawia strukturę: luźne komórki → wiersz, bloki → wiersz z komórką, puste znikają', () => {
    expect(
      normalizeDoc(
        raw([
          {
            type: 'table',
            content: [
              cell('a'),
              cell('b'),
              p(t('c')),
              { type: 'tableRow', content: [] },
              { type: 'tableRow', content: [t('d'), { type: 'image' }] },
              { type: 'image' },
            ],
          },
          { type: 'table', content: [] },
        ]),
      ),
    ).toEqual(
      doc({
        type: 'table',
        content: [
          { type: 'tableRow', content: [cell('a'), cell('b')] },
          { type: 'tableRow', content: [cell('c')] },
          { type: 'tableRow', content: [cell('d')] },
        ],
      }),
    );
  });

  it('luźne komórki na końcu tabeli też tworzą wiersz', () => {
    expect(normalizeDoc(raw([{ type: 'table', content: [cell('a')] }]))).toEqual(
      doc({ type: 'table', content: [{ type: 'tableRow', content: [cell('a')] }] }),
    );
  });
});

describe('normalizeDoc — znaczniki', () => {
  const marked = (marks: unknown): unknown =>
    raw([{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks }] }]);

  it('link: javascript: odrzucony, https/mailto zachowane, śmieci odrzucone', () => {
    expect(
      normalizeDoc(marked([{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])),
    ).toEqual(doc(p(t('x'))));
    expect(
      normalizeDoc(
        marked([{ type: 'link', attrs: { href: 'https://example.org', target: '_blank' } }]),
      ),
    ).toEqual(doc(p(t('x', [{ type: 'link', attrs: { href: 'https://example.org' } }]))));
    expect(normalizeDoc(marked([{ type: 'link', attrs: { href: 'mailto:a@b.pl' } }]))).toEqual(
      doc(p(t('x', [{ type: 'link', attrs: { href: 'mailto:a@b.pl' } }]))),
    );
    expect(normalizeDoc(marked([{ type: 'link', attrs: { href: 'nie url' } }]))).toEqual(
      doc(p(t('x'))),
    );
    expect(normalizeDoc(marked([{ type: 'link' }]))).toEqual(doc(p(t('x'))));
  });

  it('noteColor/noteHighlight: tylko klucze palety', () => {
    expect(normalizeDoc(marked([{ type: 'noteColor', attrs: { color: '#ff0000' } }]))).toEqual(
      doc(p(t('x'))),
    );
    expect(
      normalizeDoc(
        marked([
          { type: 'noteColor', attrs: { color: 'red' } },
          { type: 'noteHighlight', attrs: { color: 'pink' } },
          { type: 'noteHighlight', attrs: { color: 'red' } },
        ]),
      ),
    ).toEqual(
      doc(
        p(
          t('x', [
            { type: 'noteColor', attrs: { color: 'red' } },
            { type: 'noteHighlight', attrs: { color: 'pink' } },
          ]),
        ),
      ),
    );
  });

  it('nieznane znaczniki (fontFamily) i śmieci odrzucone; proste bez atrybutów; bez duplikatów', () => {
    expect(
      normalizeDoc(
        marked([
          { type: 'fontFamily', attrs: { fontFamily: 'Comic Sans' } },
          'bold',
          null,
          { type: 'bold', attrs: { x: 1 } },
          { type: 'italic' },
          { type: 'underline' },
          { type: 'strike' },
          { type: 'bold' },
        ]),
      ),
    ).toEqual(
      doc(
        p(
          t('x', [{ type: 'bold' }, { type: 'italic' }, { type: 'underline' }, { type: 'strike' }]),
        ),
      ),
    );
    expect(normalizeDoc(marked('bold'))).toEqual(doc(p(t('x'))));
  });

  it('code wyklucza inne znaczniki', () => {
    expect(normalizeDoc(marked([{ type: 'bold' }, { type: 'code' }]))).toEqual(
      doc(p(t('x', [{ type: 'code' }]))),
    );
  });

  it('znaczniki na hardBreak i wikiLink zachowane', () => {
    expect(
      normalizeDoc(
        raw([
          p(
            { type: 'hardBreak', marks: [{ type: 'bold' }] },
            { type: WIKI_LINK, attrs: { noteId: 'a', label: 'A' }, marks: [{ type: 'italic' }] },
          ),
        ]),
      ),
    ).toEqual(
      doc(
        p(
          { type: 'hardBreak', marks: [{ type: 'bold' }] },
          { type: WIKI_LINK, attrs: { noteId: 'a', label: 'A' }, marks: [{ type: 'italic' }] },
        ),
      ),
    );
  });
});

describe('normalizeDoc — wikiLink', () => {
  it('brak noteId → tekst etykiety (ze znacznikami)', () => {
    expect(
      normalizeDoc(
        raw([
          p(
            { type: WIKI_LINK, attrs: { noteId: '', label: 'X' }, marks: [{ type: 'bold' }] },
            { type: WIKI_LINK, attrs: { label: 'Y' } },
            { type: WIKI_LINK, attrs: { noteId: 'x'.repeat(65), label: 'Z' } },
            { type: WIKI_LINK },
          ),
        ]),
      ),
    ).toEqual(doc(p(t('X', [{ type: 'bold' }]), t('Y'), t('Z'))));
  });

  it('etykieta przycięta do 200 znaków; brak etykiety → pusta', () => {
    const out = normalizeDoc(
      raw([p({ type: WIKI_LINK, attrs: { noteId: 'a', label: 'ą'.repeat(300) } }), p(link('b'))]),
    );
    expect(out).toEqual(doc(p(link('a', 'ą'.repeat(MAX_LABEL_CHARS))), p(link('b'))));
    expect(normalizeDoc(raw([p({ type: WIKI_LINK, attrs: { noteId: 'a', label: 7 } })]))).toEqual(
      doc(p(link('a', ''))),
    );
  });

  it('przycięcie nie rozcina emoji (pary surogatów)', () => {
    const out = normalizeDoc(
      raw([p({ type: WIKI_LINK, attrs: { noteId: 'a', label: 'a' + '🌱'.repeat(250) } })]),
    );
    const label = out.content[0]?.content?.[0]?.attrs?.label;
    expect(label).toBe('a' + '🌱'.repeat(MAX_LABEL_CHARS - 1));
  });
});

describe('extractLinkedNoteIds', () => {
  it('unikalne id w kolejności dokumentu, bez własnego (także w tabeli i calloutcie)', () => {
    const d = doc(
      p(t('x'), link('a')),
      {
        type: 'table',
        content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p(link('b'))] }] }],
      },
      {
        type: 'callout',
        attrs: { emoji: '💡', color: 'sage' },
        content: [p(link('a'), link('self'))],
      },
    );
    expect(extractLinkedNoteIds(d, 'self')).toEqual(['a', 'b']);
  });

  it('pomija wikiLink bez poprawnego noteId', () => {
    const d = doc(p({ type: WIKI_LINK, attrs: { noteId: 3 } }, { type: WIKI_LINK }));
    expect(extractLinkedNoteIds(d, 'self')).toEqual([]);
  });
});

describe('docPlainText', () => {
  it('wikiLink → bieżący tytuł z resolvera, inaczej etykieta', () => {
    const d = doc(p(t('Zob. '), link('a', 'Stara')));
    const withResolver = docPlainText(d, (id) => (id === 'a' ? 'Nowa' : undefined));
    expect(withResolver).toContain('Nowa');
    expect(withResolver).not.toContain('Stara');
    expect(docPlainText(d)).toBe('Zob. Stara');
    expect(docPlainText(d, () => undefined)).toBe('Zob. Stara');
  });

  it('bloki rozdzielone \\n, komórki spacją, hardBreak → \\n', () => {
    const d = doc(
      { type: 'heading', attrs: { level: 1 }, content: [t('Notatka A')] },
      p(t('a'), { type: 'hardBreak' }, t('b')),
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [p(t('x'))] },
          { type: 'listItem', content: [p(t('y'))] },
        ],
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              { type: 'tableHeader', content: [p(t('k1'))] },
              { type: 'tableHeader', content: [p(t('k2'))] },
            ],
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [p(t('w1'))] },
              { type: 'tableCell', content: [p(t('w2'))] },
            ],
          },
        ],
      },
      { type: 'horizontalRule' },
      { type: 'codeBlock', content: [t('kod')] },
      { type: WIKI_LINK, attrs: { noteId: 'z' } },
    );
    expect(docPlainText(d)).toBe('Notatka A\na\nb\nx\ny\nk1 k2\nw1 w2\n\nkod\n');
  });
});

describe('isDocEmpty', () => {
  it('pusty dokument i akapit ze spacjami → true', () => {
    expect(isDocEmpty(emptyDoc())).toBe(true);
    expect(isDocEmpty(doc(p(t('   ')), p()))).toBe(true);
  });

  it('sam horizontalRule, wikiLink lub tabela → false', () => {
    expect(isDocEmpty(doc({ type: 'horizontalRule' }))).toBe(false);
    expect(isDocEmpty(doc(p({ type: WIKI_LINK, attrs: { noteId: 'a', label: '' } })))).toBe(false);
    expect(
      isDocEmpty(
        doc({
          type: 'table',
          content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p()] }] }],
        }),
      ),
    ).toBe(false);
  });

  it('tekst → false', () => {
    expect(isDocEmpty(doc(p(t('a'))))).toBe(false);
  });
});

describe('walkDoc', () => {
  it('odwiedza wszystkie węzły pre-order, od korzenia', () => {
    const seen: string[] = [];
    walkDoc(doc(p(t('a')), { type: 'blockquote', content: [p()] }), (n) => seen.push(n.type));
    expect(seen).toEqual(['doc', 'paragraph', 'text', 'blockquote', 'paragraph']);
  });
});

describe('normalizeDoc — granica głębokości', () => {
  /** `n` zagnieżdżonych cytatów wokół `inner`. */
  const nest = (n: number, inner: unknown[]): unknown => {
    let content = inner;
    for (let i = 0; i < n; i++) content = [{ type: 'blockquote', content }];
    return { type: 'doc', content };
  };
  const depths = Array.from({ length: 10 }, (_, i) => MAX_DOC_DEPTH - 6 + i);

  const shapes: Record<string, unknown[]> = {
    'inline bezpośrednio w bloku': [t('x'), link('a')],
    'nie-pozycja w liście': [{ type: 'bulletList', content: [p(t('x'), link('a'))] }],
    'nie-wiersz w tabeli': [{ type: 'table', content: [p(t('x'), link('a'))] }],
    'nie-komórka w wierszu': [
      { type: 'table', content: [{ type: 'tableRow', content: [p(t('x'), link('a'))] }] },
    ],
    'luźna komórka w tabeli': [
      { type: 'table', content: [{ type: 'tableCell', content: [p(t('x'), link('a'))] }] },
    ],
    'przezroczysty nieznany węzeł': [{ type: 'columns', content: [p(t('x'), link('a'))] }],
  };

  for (const [name, inner] of Object.entries(shapes)) {
    it.each(depths)(`${name}: idempotentna i bez utraty treści przy głębokości %i`, (n) => {
      const once = normalizeDoc(nest(n, inner));
      expect(normalizeDoc(once)).toStrictEqual(once);
      expect(docPlainText(once)).toContain('x');
      expect(extractLinkedNoteIds(once, 'self')).toEqual(['a']);
    });
  }

  it.each(depths)('poprawny dokument: wikiLink przeżywa głębokie zagnieżdżenie (%i)', (n) => {
    const leaf = p(t('Notatka A '), link('a'), { type: 'hardBreak' }, link('b'));
    const inList = {
      type: 'bulletList',
      content: [{ type: 'listItem', content: [leaf] }],
    };
    const inTable = {
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [leaf] }] }],
    };
    for (const inner of [leaf, inList, inTable]) {
      const once = normalizeDoc(nest(n, [inner]));
      expect(extractLinkedNoteIds(once, 'self')).toEqual(['a', 'b']);
      expect(normalizeDoc(once)).toStrictEqual(once);
    }
  });
});

describe('normalizeDoc — noteId z samych spacji', () => {
  it('wikiLink z noteId z białych znaków → tekst etykiety', () => {
    expect(
      normalizeDoc(raw([p({ type: WIKI_LINK, attrs: { noteId: '  \t', label: 'X' } })])),
    ).toEqual(doc(p(t('X'))));
  });

  it('extractLinkedNoteIds pomija noteId z białych znaków', () => {
    expect(extractLinkedNoteIds(doc(p(link(' '), link('a'))), 'self')).toEqual(['a']);
  });
});

describe('sameDocContent / canonicalNode', () => {
  const bold = { type: 'bold' };
  const italic = { type: 'italic' };
  const blue = { type: 'noteColor', attrs: { color: 'blue' } };

  it('kolejność znaczników bez znaczenia', () => {
    expect(sameDocContent(doc(p(t('a', [bold, italic]))), doc(p(t('a', [italic, bold]))))).toBe(
      true,
    );
  });

  it('sąsiednie teksty o tych samych znacznikach sklejane (także w innej kolejności znaczników)', () => {
    expect(
      sameDocContent(
        doc(p(t('ab', [bold, blue]))),
        doc(p(t('a', [blue, bold]), t('b', [bold, blue]))),
      ),
    ).toBe(true);
    expect(sameDocContent(doc(p(t('ab'))), doc(p(t('a'), t('b'))))).toBe(true);
  });

  it('kolejność kluczy atrybutów bez znaczenia', () => {
    const a: NoteNode = { type: 'heading', attrs: { level: 2, textAlign: 'center' } };
    const b: NoteNode = { type: 'heading', attrs: { textAlign: 'center', level: 2 } };
    expect(sameDocContent(doc(a), doc(b))).toBe(true);
  });

  it('różna treść, znaczniki, atrybuty lub granica tekstów o różnych znacznikach → false', () => {
    expect(sameDocContent(doc(p(t('a'))), doc(p(t('b'))))).toBe(false);
    expect(sameDocContent(doc(p(t('a', [bold]))), doc(p(t('a'))))).toBe(false);
    const red = { type: 'noteColor', attrs: { color: 'red' } };
    expect(sameDocContent(doc(p(t('a', [blue]))), doc(p(t('a', [red]))))).toBe(false);
    expect(sameDocContent(doc(p(t('a', [bold]), t('b'))), doc(p(t('a'), t('b', [bold]))))).toBe(
      false,
    );
    expect(sameDocContent(doc(p(t('a')), p(t('b'))), doc(p(t('ab'))))).toBe(false);
    expect(sameDocContent(doc(p(t('a'), link('n1'))), doc(p(t('a'), link('n2'))))).toBe(false);
  });

  it('canonicalNode nie skleja tekstów rozdzielonych innym węzłem i nie mutuje wejścia', () => {
    const input = doc(p(t('a'), link('n1'), t('b'), t('c')));
    const copy = structuredClone(input);
    expect(canonicalNode(input)).toEqual(doc(p(t('a'), link('n1'), t('bc'))));
    expect(input).toEqual(copy);
  });
});
