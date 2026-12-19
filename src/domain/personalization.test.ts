import { describe, expect, it } from 'vitest';
import { suggestSessionLength, weeklySummary } from './personalization';

type Rec = Parameters<typeof suggestSessionLength>[0][number];
const MIN = 60_000;
const abandoned = (frac: number): Rec => ({
  status: 'abandoned',
  plannedMs: 25 * MIN,
  accumulatedActiveMs: frac * 25 * MIN,
});
const done: Rec = { status: 'completed', plannedMs: 25 * MIN, accumulatedActiveMs: 25 * MIN };

const mix = (n: number, frac = 0.5): Rec[] => [
  ...Array.from({ length: 10 - n }, () => done),
  ...Array.from({ length: n }, () => abandoned(frac)),
];

describe('suggestSessionLength', () => {
  it('5 of 10 abandoned at 50% → next lower value', () => {
    expect(suggestSessionLength(mix(5), 25)).toBe(20);
  });
  it('4 of 10 → null', () => {
    expect(suggestSessionLength(mix(4), 25)).toBeNull();
  });
  it('current 10 → null', () => {
    expect(suggestSessionLength(mix(10), 10)).toBeNull();
  });
  it('current below 10 → null', () => {
    expect(suggestSessionLength(mix(10), 7)).toBeNull();
  });
  it('abandoned at/after 60% does not count', () => {
    expect(suggestSessionLength(mix(10, 0.6), 25)).toBeNull();
    expect(suggestSessionLength(mix(10, 0.9), 25)).toBeNull();
  });
  it('non-list current value picks largest lower', () => {
    expect(suggestSessionLength(mix(5), 22)).toBe(20);
    expect(suggestSessionLength(mix(5), 60)).toBe(45);
    expect(suggestSessionLength(mix(5), 15)).toBe(10);
  });
  it('uses only the last 10 (oldest→newest)', () => {
    const old = Array.from({ length: 5 }, () => abandoned(0.1));
    expect(
      suggestSessionLength([...old, ...Array.from({ length: 10 }, () => done)], 25),
    ).toBeNull();
    const recent = Array.from({ length: 5 }, () => abandoned(0.1));
    expect(
      suggestSessionLength(
        [
          ...Array.from({ length: 10 }, () => done),
          ...recent,
          ...Array.from({ length: 5 }, () => done),
        ],
        25,
      ),
    ).toBe(20);
  });
  it('ignores sessions shorter than MIN_COUNTED_MS (§7.1)', () => {
    const blip: Rec = { status: 'abandoned', plannedMs: 25 * MIN, accumulatedActiveMs: 59_999 };
    expect(
      suggestSessionLength(
        Array.from({ length: 5 }, () => blip),
        25,
      ),
    ).toBeNull();
    const counted: Rec = { ...blip, accumulatedActiveMs: MIN };
    expect(
      suggestSessionLength(
        Array.from({ length: 5 }, () => counted),
        25,
      ),
    ).toBe(20);
    // blips do not occupy slots in the 10-session window either
    expect(
      suggestSessionLength(
        [
          ...Array.from({ length: 5 }, () => abandoned(0.1)),
          ...Array.from({ length: 10 }, () => blip),
        ],
        25,
      ),
    ).toBe(20);
  });
  it('fewer than 10 records still works when ≥5 qualify', () => {
    expect(
      suggestSessionLength(
        Array.from({ length: 5 }, () => abandoned(0.2)),
        30,
      ),
    ).toBe(25);
    expect(
      suggestSessionLength(
        Array.from({ length: 4 }, () => abandoned(0.2)),
        30,
      ),
    ).toBeNull();
  });
});

const base = {
  focusMinThisWeek: 100,
  focusMinLastWeek: 100,
  activeDays: 3,
  medianAbsLogRatioThisWeek: null,
  medianAbsLogRatioLastWeek: null,
};

describe('weeklySummary', () => {
  it('empty', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 0 })).toEqual({
      key: 'empty',
      params: { focusMin: 0, activeDays: 3 },
    });
  });
  it('estimatesImproving beats other branches', () => {
    const r = weeklySummary({
      ...base,
      focusMinLastWeek: 0,
      medianAbsLogRatioThisWeek: 0.18,
      medianAbsLogRatioLastWeek: 0.2,
    });
    expect(r.key).toBe('estimatesImproving');
  });
  it('estimates drop smaller than 10% is not improving', () => {
    const r = weeklySummary({
      ...base,
      medianAbsLogRatioThisWeek: 0.19,
      medianAbsLogRatioLastWeek: 0.2,
    });
    expect(r.key).toBe('steady');
  });
  it('estimates missing one side → ignored', () => {
    expect(weeklySummary({ ...base, medianAbsLogRatioThisWeek: 0.1 }).key).toBe('steady');
    expect(weeklySummary({ ...base, medianAbsLogRatioLastWeek: 0.2 }).key).toBe('steady');
  });
  it('firstSessions', () => {
    expect(weeklySummary({ ...base, focusMinLastWeek: 0 })).toEqual({
      key: 'firstSessions',
      params: { focusMin: 100, activeDays: 3 },
    });
  });
  it('moreThanLastWeek with deltaPct', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 130 })).toEqual({
      key: 'moreThanLastWeek',
      params: { focusMin: 130, activeDays: 3, deltaPct: 30 },
    });
  });
  it('lessThanLastWeek with absolute deltaPct', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 70 })).toEqual({
      key: 'lessThanLastWeek',
      params: { focusMin: 70, activeDays: 3, deltaPct: 30 },
    });
  });
  it('steady within ±10%', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 105 }).key).toBe('steady');
    expect(weeklySummary({ ...base, focusMinThisWeek: 95 }).key).toBe('steady');
  });
  it('below 0.5 min rounds to 0 → empty, never "0 minut" (§7.3)', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 0.4 })).toEqual({
      key: 'empty',
      params: { focusMin: 0, activeDays: 3 },
    });
    expect(weeklySummary({ ...base, focusMinThisWeek: 0.5 }).params.focusMin).toBe(1);
    expect(weeklySummary({ ...base, focusMinThisWeek: 0.5 }).key).not.toBe('empty');
  });
  it('rounds focusMin', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 104.6 }).params.focusMin).toBe(105);
  });
  it('exactly +10% → moreThanLastWeek', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 110 }).key).toBe('moreThanLastWeek');
  });
  it('exactly -10% → lessThanLastWeek', () => {
    expect(weeklySummary({ ...base, focusMinThisWeek: 90 }).key).toBe('lessThanLastWeek');
  });
  it('empty wins over improving medians', () => {
    const r = weeklySummary({
      ...base,
      focusMinThisWeek: 0,
      medianAbsLogRatioThisWeek: 0.1,
      medianAbsLogRatioLastWeek: 0.5,
    });
    expect(r.key).toBe('empty');
  });
});
