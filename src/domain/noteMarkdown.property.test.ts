import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { messyDocArb, noteDocArb } from '../test/arbitraries';
import { docPlainText, normalizeDoc, walkDoc, type NoteDoc } from './noteDoc';
import { docToMarkdown, escapeMarkdownText, unescapeMarkdownText } from './noteMarkdown';

const ALWAYS_ESCAPED = new Set(Array.from('`*_[]<>#|~'));
const opts = { title: '', resolveTitle: (): undefined => undefined };

/** Dokumenty z samych akapitów z widocznym tekstem, bez `hardBreak` i bez `\n`. */
const paragraphDocArb: fc.Arbitrary<NoteDoc> = noteDocArb.filter((d) => {
  if (
    !d.content.every(
      (b) => b.type === 'paragraph' && docPlainText({ type: 'doc', content: [b] }).trim() !== '',
    )
  ) {
    return false;
  }
  let ok = true;
  walkDoc(d, (n) => {
    if (n.type === 'hardBreak' || (n.text ?? '').includes('\n')) ok = false;
  });
  return ok;
});

describe('escapeMarkdownText — własności', () => {
  it('unescape odwraca escape', async () => {
    await fc.assert(
      fc.property(fc.string(), (s) => {
        expect(unescapeMarkdownText(escapeMarkdownText(s))).toBe(s);
      }),
    );
  });

  it('unescape odwraca escape dla tekstu ze znakami Markdownu i wierszami', async () => {
    const unit = fc.constantFrom(...Array.from('ab1 \n\\`*_[]<>#|~-+.)'));
    await fc.assert(
      fc.property(fc.string({ unit, maxLength: 30 }), (s) => {
        expect(unescapeMarkdownText(escapeMarkdownText(s))).toBe(s);
      }),
    );
  });

  it('każdy znak specjalny poprzedza nieparzysta liczba ukośników', async () => {
    const unit = fc.oneof(
      fc.constantFrom(...Array.from('\\`*_[]<>#|~ a')),
      fc.string({ maxLength: 1 }),
    );
    await fc.assert(
      fc.property(fc.string({ unit, maxLength: 40 }), (s) => {
        const out = Array.from(escapeMarkdownText(s));
        out.forEach((ch, i) => {
          if (!ALWAYS_ESCAPED.has(ch)) return;
          let slashes = 0;
          for (let j = i - 1; j >= 0 && out[j] === '\\'; j--) slashes++;
          expect(slashes % 2).toBe(1);
        });
      }),
    );
  });
});

describe('docToMarkdown — własności', () => {
  it('akapity → tyle samo bloków rozdzielonych pustym wierszem', async () => {
    await fc.assert(
      fc.property(paragraphDocArb, (d) => {
        const out = docToMarkdown(d, opts);
        expect(out.trimEnd().split('\n\n')).toHaveLength(d.content.length);
      }),
    );
  });

  it('nie zawiera undefined ani [object Object], kończy się jednym \\n', async () => {
    await fc.assert(
      fc.property(noteDocArb, fc.string({ maxLength: 10 }), (d, title) => {
        const out = docToMarkdown(d, {
          title,
          resolveTitle: (id) => (id === 'a' ? 'A' : undefined),
        });
        expect(out).not.toContain('undefined');
        expect(out).not.toContain('[object Object]');
        expect(out.endsWith('\n')).toBe(true);
        expect(out.endsWith('\n\n')).toBe(false);
      }),
    );
  });

  it('wynik nie zależy od normalizacji wejścia', async () => {
    await fc.assert(
      fc.property(fc.oneof(noteDocArb, messyDocArb), (d) => {
        // cast: „brudny” dokument to surowy JSON; docToMarkdown normalizuje wejście sam
        const raw = d as NoteDoc;
        expect(docToMarkdown(normalizeDoc(raw), opts)).toBe(docToMarkdown(raw, opts));
      }),
    );
  });
});
