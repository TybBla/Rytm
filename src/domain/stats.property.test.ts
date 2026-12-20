import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  STATS_ANCHOR_MS,
  completedEstimateArb,
  dayKeyArb,
  statsSessionArb,
} from '../test/arbitraries';
import { toDayKey } from './day';
import { R_MAX, R_MIN } from './realism';
import { isCountedSession } from './session';
import { buildWeekStats, weekAccuracy, weekStart } from './stats';
import { isoWeek } from './today';

const DAY_MS = 86_400_000;
const ZONES = ['Europe/Warsaw', 'America/New_York', 'Pacific/Auckland', 'UTC'] as const;
const zoneArb = fc.constantFrom(...ZONES);
const offsetArb = fc.integer({ min: -60 * DAY_MS, max: 60 * DAY_MS });

const inputArb = fc.record({
  sessions: fc.array(statsSessionArb, { maxLength: 40 }),
  history: fc.array(completedEstimateArb, { maxLength: 40 }),
  weekOffset: offsetArb,
  nowOffset: offsetArb,
  timeZone: zoneArb,
  hideEstimates: fc.boolean(),
});

type Input = typeof inputArb extends fc.Arbitrary<infer T> ? T : never;

function build(i: Input) {
  const nowMs = STATS_ANCHOR_MS + i.nowOffset;
  return buildWeekStats({
    sessions: i.sessions,
    history: i.history,
    week: toDayKey(STATS_ANCHOR_MS + i.weekOffset, i.timeZone),
    today: toDayKey(nowMs, i.timeZone),
    nowMs,
    timeZone: i.timeZone,
    hideEstimates: i.hideEstimates,
  });
}

describe('buildWeekStats — własności', () => {
  it('słupek każdego dnia i suma = minuty sesji liczonych z dniem startu w tym dniu', async () => {
    await fc.assert(
      fc.property(inputArb, (i) => {
        const s = build(i);
        // wyrocznia niezależna od implementacji: minuty każdego dnia liczone wprost z sesji
        const perDay = s.days.map((day) =>
          i.sessions
            .filter((x) => isCountedSession(x) && toDayKey(x.startedAt, i.timeZone) === day)
            .reduce((a, x) => a + x.accumulatedActiveMs / 60_000, 0),
        );
        expect(s.minutesByDay).toHaveLength(7);
        for (const [idx, m] of s.minutesByDay.entries()) {
          expect(Math.abs(m - (perDay[idx] ?? NaN))).toBeLessThan(1e-9);
        }
        expect(Math.abs(s.totalMin - perDay.reduce((a, b) => a + b, 0))).toBeLessThan(1e-9);
      }),
    );
  });

  it('wartości skończone i ≥ 0; wynik sesji = liczba sesji liczonych w tygodniu', async () => {
    await fc.assert(
      fc.property(inputArb, (i) => {
        const s = build(i);
        for (const m of [...s.minutesByDay, s.totalMin, s.activeDays]) {
          expect(Number.isFinite(m)).toBe(true);
          expect(m).toBeGreaterThanOrEqual(0);
        }
        for (const v of Object.values(s.summary.params)) expect(Number.isFinite(v)).toBe(true);
        const week = new Set(s.days);
        const counted = i.sessions.filter(
          (x) => isCountedSession(x) && week.has(toDayKey(x.startedAt, i.timeZone)),
        ).length;
        expect(s.outcomes.completed + s.outcomes.abandoned).toBe(counted);
        expect(s.activeDays).toBeLessThanOrEqual(7);
      }),
    );
  });

  it('hideEstimates ⇒ bez komunikatu o szacunkach i bez trafności', async () => {
    await fc.assert(
      fc.property(inputArb, (i) => {
        const s = build({ ...i, hideEstimates: true });
        expect(s.summary.key).not.toBe('estimatesImproving');
        expect(s.accuracy).toBeNull();
      }),
    );
  });
});

describe('weekAccuracy — własności', () => {
  it('medianRatio null ⇔ n < 3, inaczej w [0,2; 5]', async () => {
    await fc.assert(
      fc.property(
        fc.array(completedEstimateArb, { maxLength: 60 }),
        fc.array(offsetArb, { minLength: 1, maxLength: 8 }),
        zoneArb,
        (history, offsets, tz) => {
          const starts = offsets.map((o) => weekStart(toDayKey(STATS_ANCHOR_MS + o, tz)));
          for (const a of weekAccuracy(history, starts, tz)) {
            expect(a.medianRatio === null).toBe(a.n < 3);
            if (a.medianRatio !== null) {
              expect(a.medianRatio).toBeGreaterThanOrEqual(R_MIN);
              expect(a.medianRatio).toBeLessThanOrEqual(R_MAX);
            }
          }
        },
      ),
    );
  });
});

describe('weekStart — własności', () => {
  it('idempotentny i równy pierwszemu dniu tygodnia ISO', async () => {
    await fc.assert(
      fc.property(dayKeyArb, (d) => {
        const ws = weekStart(d);
        expect(weekStart(ws)).toBe(ws);
        expect(isoWeek(ws)[0]).toBe(ws);
        expect(isoWeek(d)).toContain(d);
      }),
    );
  });
});
