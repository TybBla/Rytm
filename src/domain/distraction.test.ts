import { describe, expect, it } from 'vitest';
import {
  collapseAbsences,
  DEFAULT_GRACE_MS,
  toDistractions,
  type AbsenceEvent,
} from './distraction';

describe('collapseAbsences', () => {
  it('merges overlapping blur+hidden into one absence', () => {
    const events: AbsenceEvent[] = [
      { kind: 'blur', at: 0 },
      { kind: 'hidden', at: 100 },
      { kind: 'visible', at: 15000 },
      { kind: 'focus', at: 15050 },
    ];
    expect(collapseAbsences(events)).toEqual([{ at: 0, durationMs: 15050 }]);
  });

  it('keeps disjoint absences separate', () => {
    const events: AbsenceEvent[] = [
      { kind: 'hidden', at: 0 },
      { kind: 'visible', at: 1000 },
      { kind: 'blur', at: 5000 },
      { kind: 'focus', at: 8000 },
    ];
    expect(collapseAbsences(events)).toEqual([
      { at: 0, durationMs: 1000 },
      { at: 5000, durationMs: 3000 },
    ]);
  });

  it('drops a trailing unfinished absence', () => {
    expect(collapseAbsences([{ kind: 'hidden', at: 0 }])).toEqual([]);
  });

  it('ignores return events without a prior absence and duplicate starts', () => {
    const events: AbsenceEvent[] = [
      { kind: 'focus', at: 0 },
      { kind: 'visible', at: 10 },
      { kind: 'hidden', at: 100 },
      { kind: 'hidden', at: 200 },
      { kind: 'visible', at: 300 },
    ];
    expect(collapseAbsences(events)).toEqual([{ at: 100, durationMs: 200 }]);
  });

  it('sorts unsorted input', () => {
    const events: AbsenceEvent[] = [
      { kind: 'focus', at: 15050 },
      { kind: 'visible', at: 15000 },
      { kind: 'hidden', at: 100 },
      { kind: 'blur', at: 0 },
    ];
    expect(collapseAbsences(events)).toEqual([{ at: 0, durationMs: 15050 }]);
  });

  it('does not mutate input', () => {
    const events: AbsenceEvent[] = [
      { kind: 'visible', at: 5 },
      { kind: 'hidden', at: 1 },
    ];
    collapseAbsences(events);
    expect(events[0]).toEqual({ kind: 'visible', at: 5 });
  });

  it('returns empty for no events', () => {
    expect(collapseAbsences([])).toEqual([]);
  });
});

describe('toDistractions', () => {
  it('default grace is 10 s', () => {
    expect(DEFAULT_GRACE_MS).toBe(10_000);
  });

  it('absence of exactly grace yields nothing', () => {
    expect(toDistractions([{ at: 0, durationMs: 10_000 }], DEFAULT_GRACE_MS)).toEqual([]);
  });

  it('absence of grace + 1 yields one entry without reason', () => {
    expect(toDistractions([{ at: 5, durationMs: 10_001 }], DEFAULT_GRACE_MS)).toEqual([
      { at: 5, durationMs: 10_001 },
    ]);
  });

  it('filters mixed absences', () => {
    const out = toDistractions(
      [
        { at: 0, durationMs: 100 },
        { at: 1000, durationMs: 20_000 },
      ],
      DEFAULT_GRACE_MS,
    );
    expect(out).toEqual([{ at: 1000, durationMs: 20_000 }]);
  });
});
