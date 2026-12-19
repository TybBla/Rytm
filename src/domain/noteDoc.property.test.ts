import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deepMessyDocArb, messyDocArb, noteDocArb } from '../test/arbitraries';
import { docPlainText, extractLinkedNoteIds, normalizeDoc, WIKI_LINK } from './noteDoc';

describe('normalizeDoc — własności', () => {
  it('jest idempotentna dla dowolnego JSON-a', async () => {
    await fc.assert(
      fc.property(fc.jsonValue(), (x) => {
        const once = normalizeDoc(x);
        expect(normalizeDoc(once)).toStrictEqual(once);
      }),
    );
  });

  it('jest idempotentna dla dowolnego JSON-a owiniętego w korzeń doc', async () => {
    await fc.assert(
      fc.property(fc.array(fc.jsonValue({ maxDepth: 5 }), { maxLength: 5 }), (content) => {
        const once = normalizeDoc({ type: 'doc', content });
        expect(normalizeDoc(once)).toStrictEqual(once);
      }),
    );
  });

  it('jest idempotentna dla „brudnych” dokumentów (złe miejsca, atrybuty, znaczniki)', async () => {
    await fc.assert(
      fc.property(messyDocArb, (x) => {
        const once = normalizeDoc(x);
        expect(normalizeDoc(once)).toStrictEqual(once);
      }),
      { numRuns: 500 },
    );
  });

  it('jest idempotentna dla „brudnych” dokumentów przy granicy głębokości', async () => {
    await fc.assert(
      fc.property(deepMessyDocArb, (x) => {
        const once = normalizeDoc(x);
        expect(normalizeDoc(once)).toStrictEqual(once);
      }),
      { numRuns: 300 },
    );
  });

  it('jest idempotentna dla realistycznych dokumentów', async () => {
    await fc.assert(
      fc.property(noteDocArb, (d) => {
        const once = normalizeDoc(d);
        expect(normalizeDoc(once)).toStrictEqual(once);
      }),
    );
  });

  it('nie zmienia poprawnych dokumentów (generator produkuje tylko poprawne)', async () => {
    await fc.assert(
      fc.property(noteDocArb, (d) => {
        expect(normalizeDoc(d)).toStrictEqual(d);
      }),
    );
  });

  it('zachowuje tekst do wyszukiwania', async () => {
    await fc.assert(
      fc.property(noteDocArb, (d) => {
        expect(docPlainText(normalizeDoc(d))).toBe(docPlainText(d));
      }),
    );
  });

  it('nigdy nie rzuca', async () => {
    await fc.assert(
      fc.property(fc.anything(), (x) => {
        expect(normalizeDoc(x).type).toBe('doc');
        expect(normalizeDoc({ type: 'doc', content: [x] }).type).toBe('doc');
      }),
    );
  });
});

describe('extractLinkedNoteIds — własności', () => {
  it('unikalne, bez własnego id, każde jest celem jakiegoś wikiLink', async () => {
    await fc.assert(
      fc.property(noteDocArb, fc.constantFrom('a', 'b', 'self'), (d, self) => {
        const ids = extractLinkedNoteIds(d, self);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).not.toContain(self);
        const json = JSON.stringify(d);
        for (const id of ids) {
          expect(json).toContain(`"noteId":${JSON.stringify(id)}`);
        }
        if (!json.includes(WIKI_LINK)) expect(ids).toEqual([]);
      }),
    );
  });
});
