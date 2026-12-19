import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deepMessyDocArb, messyDocArb, noteDocArb } from '../test/arbitraries';
import {
  docPlainText,
  extractLinkedNoteIds,
  normalizeDoc,
  sameDocContent,
  WIKI_LINK,
  type NoteDoc,
  type NoteNode,
} from './noteDoc';

/**
 * Jak `getJSON` edytora: znaczniki w innej kolejności (rotacja o `seed`), teksty pocięte na
 * sąsiednie kawałki z tymi samymi znacznikami. Treść się nie zmienia.
 */
function perturb(d: NoteDoc, seed: number): NoteDoc {
  let i = seed;
  const go = (n: NoteNode): NoteNode[] => {
    i += 1;
    const out: NoteNode = { ...n };
    if (n.marks !== undefined && n.marks.length > 1) {
      const k = i % n.marks.length;
      out.marks = [...n.marks.slice(k), ...n.marks.slice(0, k)].reverse();
    }
    if (n.content !== undefined) out.content = n.content.flatMap(go);
    const text = n.text;
    if (n.type === 'text' && text !== undefined && text.length >= 2) {
      const at = 1 + (i % (text.length - 1));
      return [
        { ...out, text: text.slice(0, at) },
        { ...out, text: text.slice(at) },
      ];
    }
    return [out];
  };
  return { type: 'doc', content: d.content.flatMap(go) };
}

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

describe('sameDocContent — własności', () => {
  it('dokument równy sobie po przestawieniu znaczników i pocięciu tekstów', async () => {
    await fc.assert(
      fc.property(noteDocArb, fc.nat(), (d, seed) => {
        const messy = perturb(d, seed);
        expect(sameDocContent(normalizeDoc(d), messy)).toBe(true);
        expect(sameDocContent(normalizeDoc(d), normalizeDoc(messy))).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('dopisany tekst zawsze daje różnicę', async () => {
    await fc.assert(
      fc.property(noteDocArb, fc.nat(), (d, seed) => {
        const more: NoteDoc = {
          type: 'doc',
          content: [...d.content, { type: 'paragraph', content: [{ type: 'text', text: 'x' }] }],
        };
        expect(sameDocContent(d, perturb(more, seed))).toBe(false);
      }),
    );
  });
});
