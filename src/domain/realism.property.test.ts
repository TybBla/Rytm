import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { completedHistoryArb } from '../test/arbitraries';
import { R_MAX, R_MIN, realismCoefficient, roundTo5, suggestEstimate } from './realism';

const categoryArb = fc.option(fc.constantFrom('a', 'b', 'c'), { nil: undefined });

describe('realism properties', () => {
  it('suggestedMin is always a multiple of 5 and ≥ 5', async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 600, noNaN: true }),
        completedHistoryArb,
        categoryArb,
        (estimate, history, cat) => {
          const s = suggestEstimate(estimate, history, cat);
          if (s.kind === 'suggest') {
            expect(s.suggestedMin % 5).toBe(0);
            expect(s.suggestedMin).toBeGreaterThanOrEqual(5);
          }
        },
      ),
    );
  });

  it('roundTo5 always yields a multiple of 5, ≥ 5', async () => {
    await fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), (x) => {
        const r = roundTo5(x);
        expect(r % 5).toBe(0);
        expect(r).toBeGreaterThanOrEqual(5);
      }),
    );
  });

  it('permuting the history (distinct doneAt) does not change k', async () => {
    await fc.assert(
      fc.property(
        completedHistoryArb.chain((h) =>
          fc.tuple(fc.constant(h), fc.shuffledSubarray(h, { minLength: h.length })),
        ),
        categoryArb,
        ([history, permuted], cat) => {
          expect(realismCoefficient(permuted, cat)).toEqual(realismCoefficient(history, cat));
        },
      ),
    );
  });

  it('k is always within [R_MIN, R_MAX]', async () => {
    await fc.assert(
      fc.property(completedHistoryArb, categoryArb, (history, cat) => {
        const r = realismCoefficient(history, cat);
        if (r !== null) {
          expect(r.k).toBeGreaterThanOrEqual(R_MIN);
          expect(r.k).toBeLessThanOrEqual(R_MAX);
          expect(r.n).toBeGreaterThanOrEqual(3);
          expect(r.n).toBeLessThanOrEqual(10);
        }
      }),
    );
  });
});
