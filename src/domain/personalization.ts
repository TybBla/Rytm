import { MIN_COUNTED_MS, type SessionState } from './session';

const LENGTHS = [10, 15, 20, 25, 30, 45, 60] as const;
const WINDOW = 10;
const MIN_ABANDONED = 5;
const EARLY_FRACTION = 0.6;

/**
 * Suggests a shorter session when ≥5 of the last 10 counted sessions (oldest→newest input;
 * sessions with < MIN_COUNTED_MS active time are ignored) were abandoned before 60% of the
 * plan. Returns the next lower standard length, or null.
 */
export function suggestSessionLength(
  recent: readonly Pick<SessionState, 'status' | 'plannedMs' | 'accumulatedActiveMs'>[],
  currentMin: number,
): number | null {
  const early = recent
    .filter((s) => s.accumulatedActiveMs >= MIN_COUNTED_MS) // §7.1: < 1 min nie liczy się
    .slice(-WINDOW)
    .filter(
      (s) => s.status === 'abandoned' && s.accumulatedActiveMs < EARLY_FRACTION * s.plannedMs,
    );
  if (early.length < MIN_ABANDONED) return null;
  const lower = LENGTHS.filter((l) => l < currentMin);
  return lower.length > 0 ? (lower[lower.length - 1] ?? null) : null;
}

export type WeeklySummaryKey =
  | 'empty'
  | 'firstSessions'
  | 'steady'
  | 'moreThanLastWeek'
  | 'lessThanLastWeek'
  | 'estimatesImproving';

export interface WeeklySummary {
  key: WeeklySummaryKey;
  params: Record<string, number>;
}

export function weeklySummary(input: {
  focusMinThisWeek: number;
  focusMinLastWeek: number;
  activeDays: number;
  medianAbsLogRatioThisWeek: number | null;
  medianAbsLogRatioLastWeek: number | null;
}): WeeklySummary {
  const { focusMinThisWeek: cur, focusMinLastWeek: prev, activeDays } = input;
  const focusMin = Math.round(cur);
  const params: Record<string, number> = { focusMin, activeDays };
  // decyzja po zaokrągleniu: 0 < cur < 0,5 dałoby „0 minut" (zakazane w §7.3)
  if (focusMin === 0) return { key: 'empty', params };
  const mThis = input.medianAbsLogRatioThisWeek;
  const mLast = input.medianAbsLogRatioLastWeek;
  if (mThis !== null && mLast !== null && mThis * 10 <= mLast * 9) {
    return { key: 'estimatesImproving', params };
  }
  if (prev === 0) return { key: 'firstSessions', params };
  const deltaPct = Math.round(Math.abs((cur - prev) / prev) * 100);
  if (cur * 10 >= prev * 11) return { key: 'moreThanLastWeek', params: { ...params, deltaPct } };
  if (cur * 10 <= prev * 9) return { key: 'lessThanLastWeek', params: { ...params, deltaPct } };
  return { key: 'steady', params };
}
