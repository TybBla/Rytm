import { describe, expect, it } from 'vitest';
import type { Task } from '../data/schemas';
import {
  ACCURATE_BAND,
  MIN_SAMPLES,
  R_MAX,
  R_MIN,
  WINDOW,
  isAccurateRatio,
  medianOf,
  ratioOf,
  realismCoefficient,
  recentRatios,
  toCompletedEstimates,
  roundTo5,
  suggestEstimate,
  type CompletedEstimate,
} from './realism';

/** Task with ratio r = actual / estimate (estimate fixed at 10 min). */
function task(r: number, doneAt: number, categoryId?: string): CompletedEstimate {
  return { estimateMin: 10, actualMin: 10 * r, doneAt, categoryId };
}

describe('constants', () => {
  it('match the spec', () => {
    expect([WINDOW, MIN_SAMPLES, R_MIN, R_MAX, ACCURATE_BAND]).toEqual([10, 3, 0.2, 5, 0.1]);
  });
});

describe('realismCoefficient', () => {
  it('returns null with fewer than 3 valid tasks', () => {
    expect(realismCoefficient([task(1.2, 1), task(1.4, 2)], undefined)).toBeNull();
    expect(realismCoefficient([], undefined)).toBeNull();
  });

  it('takes the median of ratios (odd count)', () => {
    const r = realismCoefficient([task(1.6, 1), task(1.2, 2), task(1.4, 3)], undefined);
    expect(r?.k).toBeCloseTo(1.4, 10);
    expect(r?.scope).toBe('global');
    expect(r?.n).toBe(3);
  });

  it('averages the two middle ratios (even count)', () => {
    const r = realismCoefficient([task(1, 1), task(2, 2), task(3, 3), task(4, 4)], undefined);
    expect(r?.k).toBeCloseTo(2.5, 10);
  });

  it('rejects ratios outside [0.2, 5] (6 and 0.1)', () => {
    const h = [task(1.2, 1), task(1.4, 2), task(6, 3), task(0.1, 4)];
    expect(realismCoefficient(h, undefined)).toBeNull();
    const r = realismCoefficient([...h, task(1.6, 5)], undefined);
    expect(r?.n).toBe(3);
    expect(r?.k).toBeCloseTo(1.4, 10);
  });

  it('keeps ratios exactly at the bounds', () => {
    const r = realismCoefficient([task(0.2, 1), task(5, 2), task(5, 3)], undefined);
    expect(r?.k).toBe(5);
    expect(r?.n).toBe(3);
  });

  it('skips tasks with estimate 0/undefined or actual 0', () => {
    const h: CompletedEstimate[] = [
      task(1.2, 1),
      task(1.4, 2),
      { estimateMin: 0, actualMin: 10, doneAt: 3, categoryId: undefined },
      { estimateMin: undefined, actualMin: 10, doneAt: 4, categoryId: undefined },
      { estimateMin: 10, actualMin: 0, doneAt: 5, categoryId: undefined },
      { estimateMin: Number.NaN, actualMin: 10, doneAt: 6, categoryId: undefined },
      { estimateMin: 10, actualMin: Number.POSITIVE_INFINITY, doneAt: 7, categoryId: undefined },
    ];
    expect(realismCoefficient(h, undefined)).toBeNull();
  });

  it('uses only the 10 most recent tasks by doneAt', () => {
    // 5 newest r=1, 5 next r=2, 2 oldest r=3 (input order shuffled by reverse()).
    const h = [
      task(3, 1),
      task(3, 2),
      ...[3, 4, 5, 6, 7].map((t) => task(2, t)),
      ...[8, 9, 10, 11, 12].map((t) => task(1, t)),
    ];
    // newest 10: five 1s, five 2s → median 1.5; all 12 would give 2.
    const r = realismCoefficient(h.reverse(), undefined);
    expect(r?.n).toBe(10);
    expect(r?.k).toBeCloseTo(1.5, 10);
  });

  it('applies the window after filtering out invalid tasks', () => {
    const h = [
      ...[1, 2, 3].map((t) => task(2, t)),
      ...[4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((t) => ({
        estimateMin: 0,
        actualMin: 10,
        doneAt: t,
        categoryId: undefined,
      })),
    ];
    expect(realismCoefficient(h, undefined)).toEqual({ k: 2, scope: 'global', n: 3 });
  });

  it('uses the category when it has at least 3 tasks', () => {
    const h = [
      task(2, 1, 'a'),
      task(2, 2, 'a'),
      task(2, 3, 'a'),
      task(1, 4, 'b'),
      task(1, 5, 'b'),
      task(1, 6),
    ];
    expect(realismCoefficient(h, 'a')).toEqual({ k: 2, scope: 'category', n: 3 });
  });

  it('falls back to global when the category has 2 and global has 5', () => {
    const h = [task(2, 1, 'a'), task(2, 2, 'a'), task(1, 3, 'b'), task(1, 4, 'b'), task(1, 5)];
    expect(realismCoefficient(h, 'a')).toEqual({ k: 1, scope: 'global', n: 5 });
  });

  it('goes straight to global when categoryId is undefined', () => {
    const h = [task(2, 1, 'a'), task(2, 2, 'a'), task(2, 3, 'a')];
    expect(realismCoefficient(h, undefined)).toEqual({ k: 2, scope: 'global', n: 3 });
  });
});

describe('suggestEstimate', () => {
  const three = [task(1.2, 1), task(1.4, 2), task(1.6, 3)];

  it('2 tasks → none/insufficient-data', () => {
    expect(suggestEstimate(30, [task(1.2, 1), task(1.4, 2)], undefined)).toEqual({
      kind: 'none',
      reason: 'insufficient-data',
    });
  });

  it('k = 1.4, estimate 30 → suggest 40 (42 rounded)', () => {
    const s = suggestEstimate(30, three, undefined);
    expect(s.kind).toBe('suggest');
    if (s.kind !== 'suggest') return;
    expect(s.k).toBeCloseTo(1.4, 10);
    expect(s.scope).toBe('global');
    expect(s.suggestedMin).toBe(40);
  });

  it('k = 1.08 → accurate', () => {
    const s = suggestEstimate(30, [task(1.08, 1), task(1.08, 2), task(1.08, 3)], 'x');
    expect(s.kind).toBe('accurate');
    if (s.kind !== 'accurate') return;
    expect(s.k).toBeCloseTo(1.08, 10);
    expect(s.scope).toBe('global');
  });

  it('k = 1.11 → suggest', () => {
    const s = suggestEstimate(30, [task(1.11, 1), task(1.11, 2), task(1.11, 3)], undefined);
    expect(s.kind).toBe('suggest');
  });

  it('k exactly at the band edge (1.1 and 0.9) → accurate', () => {
    const at = (r: number) => [
      { estimateMin: 10, actualMin: 10 * r, doneAt: 1, categoryId: undefined },
      { estimateMin: 10, actualMin: 10 * r, doneAt: 2, categoryId: undefined },
      { estimateMin: 10, actualMin: 10 * r, doneAt: 3, categoryId: undefined },
    ];
    expect(suggestEstimate(30, at(1.1), undefined).kind).toBe('accurate');
    expect(suggestEstimate(30, at(0.9), undefined).kind).toBe('accurate');
  });

  it('category scope propagates to the suggestion', () => {
    const h = [task(2, 1, 'a'), task(2, 2, 'a'), task(2, 3, 'a')];
    expect(suggestEstimate(25, h, 'a')).toEqual({
      kind: 'suggest',
      k: 2,
      scope: 'category',
      suggestedMin: 50,
    });
  });

  it('hidden: true → none/research-phase-a, carrying the computed suggestion (§7.2)', () => {
    const visible = suggestEstimate(30, three, undefined, { hidden: false });
    expect(visible.kind).toBe('suggest');
    expect(suggestEstimate(30, three, undefined, { hidden: true })).toEqual({
      kind: 'none',
      reason: 'research-phase-a',
      hidden: visible,
    });
  });

  it('hidden: true keeps an accurate verdict in the background', () => {
    const h = [task(1.05, 1), task(1.05, 2), task(1.05, 3)];
    expect(suggestEstimate(30, h, undefined, { hidden: true })).toEqual({
      kind: 'none',
      reason: 'research-phase-a',
      hidden: { kind: 'accurate', k: 1.05, scope: 'global' },
    });
  });

  it('hidden: true with insufficient data or bad estimate → hidden: null', () => {
    expect(suggestEstimate(30, [task(2, 1)], undefined, { hidden: true })).toEqual({
      kind: 'none',
      reason: 'research-phase-a',
      hidden: null,
    });
    expect(suggestEstimate(0, three, undefined, { hidden: true })).toEqual({
      kind: 'none',
      reason: 'research-phase-a',
      hidden: null,
    });
  });

  it('estimate ≤ 0 or non-finite → none/insufficient-data', () => {
    for (const e of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(suggestEstimate(e, three, undefined)).toEqual({
        kind: 'none',
        reason: 'insufficient-data',
      });
    }
  });

  it('never suggests less than 5', () => {
    const h = [task(0.2, 1), task(0.2, 2), task(0.2, 3)];
    const s = suggestEstimate(1, h, undefined);
    expect(s).toEqual({ kind: 'suggest', k: 0.2, scope: 'global', suggestedMin: 5 });
  });
});

describe('roundTo5', () => {
  it('rounds half up to a multiple of 5, minimum 5', () => {
    expect(roundTo5(2)).toBe(5);
    expect(roundTo5(42.5)).toBe(45);
    expect(roundTo5(42.4)).toBe(40);
    expect(roundTo5(0)).toBe(5);
    expect(roundTo5(-10)).toBe(5);
    expect(roundTo5(50)).toBe(50);
    expect(roundTo5(7.5)).toBe(10);
  });
});

describe('ratioOf', () => {
  it('r = actual / estimate w zakresie [0,2; 5], wartości graniczne zostają', () => {
    expect(ratioOf(task(1.4, 1))).toBeCloseTo(1.4, 12);
    expect(ratioOf(task(R_MIN, 1))).toBeCloseTo(R_MIN, 12);
    expect(ratioOf(task(R_MAX, 1))).toBe(R_MAX);
  });

  it('null dla r poza zakresem, braku szacunku i zerowego czasu', () => {
    expect(ratioOf(task(6, 1))).toBeNull();
    expect(ratioOf(task(0.1, 1))).toBeNull();
    expect(
      ratioOf({ estimateMin: undefined, actualMin: 10, doneAt: 1, categoryId: undefined }),
    ).toBeNull();
    expect(ratioOf({ estimateMin: 0, actualMin: 10, doneAt: 1, categoryId: undefined })).toBeNull();
    expect(
      ratioOf({ estimateMin: Number.NaN, actualMin: 10, doneAt: 1, categoryId: undefined }),
    ).toBeNull();
    expect(ratioOf({ estimateMin: 10, actualMin: 0, doneAt: 1, categoryId: undefined })).toBeNull();
    expect(
      ratioOf({
        estimateMin: 10,
        actualMin: Number.POSITIVE_INFINITY,
        doneAt: 1,
        categoryId: undefined,
      }),
    ).toBeNull();
  });
});

describe('medianOf', () => {
  it('pusta → null, nieparzysta i parzysta liczba, wejście bez zmian', () => {
    expect(medianOf([])).toBeNull();
    const xs = [3, 1, 2];
    expect(medianOf(xs)).toBe(2);
    expect(xs).toEqual([3, 1, 2]);
    expect(medianOf([4, 1, 3, 2])).toBe(2.5);
  });

  it('zgodna z realismCoefficient', () => {
    const h = [1.3, 0.7, 2, 1.1, 0.9].map((r, i) => task(r, i));
    expect(realismCoefficient(h, undefined)?.k).toBe(medianOf(recentRatios(h)));
  });
});

describe('isAccurateRatio', () => {
  it('krawędzie pasa 0,9 i 1,1 są trafne', () => {
    expect(isAccurateRatio(11 / 10)).toBe(true);
    expect(isAccurateRatio(9 / 10)).toBe(true);
    expect(isAccurateRatio(1.11)).toBe(false);
    expect(isAccurateRatio(0.89)).toBe(false);
  });
});

describe('toCompletedEstimates', () => {
  const bare: Task = {
    id: 't',
    createdAt: 0,
    updatedAt: 0,
    fieldClock: {},
    title: 'Zadanie A',
    actualMin: 12,
    done: true,
    source: 'user',
  };
  const base: Task = { ...bare, doneAt: 100, estimateMin: 10, categoryId: 'category-study' };

  it('przepisuje pola zrobionego zadania', () => {
    expect(toCompletedEstimates([base])).toEqual([
      { estimateMin: 10, actualMin: 12, doneAt: 100, categoryId: 'category-study' },
    ]);
  });

  it('pomija niezrobione, bez doneAt i usunięte', () => {
    const noDoneAt: Task = { ...bare, estimateMin: 10 };
    expect(
      toCompletedEstimates([{ ...base, done: false }, noDoneAt, { ...base, deletedAt: 5 }]),
    ).toEqual([]);
  });

  it('zadanie bez szacunku i kategorii zostaje (ratioOf je odrzuci)', () => {
    expect(toCompletedEstimates([{ ...bare, doneAt: 100 }])).toEqual([
      { estimateMin: undefined, actualMin: 12, doneAt: 100, categoryId: undefined },
    ]);
  });
});
