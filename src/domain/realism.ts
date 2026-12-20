/**
 * Realism coefficient k = median(actual / estimate) over the user's own recent
 * completed tasks, and an estimate suggestion derived from it.
 */
import type { Task } from '../data/schemas';

export interface CompletedEstimate {
  estimateMin: number | undefined;
  actualMin: number;
  doneAt: number;
  categoryId: string | undefined;
}

/** A message the user would see about their estimate. */
export type VisibleSuggestion =
  | { kind: 'accurate'; k: number; scope: 'category' | 'global' }
  | { kind: 'suggest'; k: number; scope: 'category' | 'global'; suggestedMin: number };

/**
 * `research-phase-a`: nothing is shown, but the suggestion is still computed (spec §7.2,
 * logged in the background, e.g. `suggestedMin` in the research export); `hidden` is null
 * when there was not enough data.
 */
export type Suggestion =
  | { kind: 'none'; reason: 'insufficient-data' }
  | { kind: 'none'; reason: 'research-phase-a'; hidden: VisibleSuggestion | null }
  | VisibleSuggestion;

/** Most recent valid tasks taken into account. */
export const WINDOW = 10;
/** Minimum valid tasks needed to compute k in a scope. */
export const MIN_SAMPLES = 3;
/** Ratios outside [R_MIN, R_MAX] are treated as outliers and dropped. */
export const R_MIN = 0.2;
export const R_MAX = 5;
/** |k − 1| ≤ ACCURATE_BAND → the user's estimates are accurate. */
export const ACCURATE_BAND = 0.1;

/** Tolerance so that a band edge (e.g. k = 1.1 from 11/10) counts as accurate. */
const EPS = 1e-9;

/** |r − 1| ≤ ACCURATE_BAND (with EPS at the band edges) → on plan. */
export function isAccurateRatio(r: number): boolean {
  return Math.abs(r - 1) <= ACCURATE_BAND + EPS;
}

/** Median of `values` (sorts a copy); empty → null. */
export function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? Number.NaN;
  if (sorted.length % 2 === 1) return hi;
  const lo = sorted[mid - 1] ?? Number.NaN;
  return (lo + hi) / 2;
}

/**
 * r = actual / estimate, or null when the task is not a valid sample: missing, non-finite
 * or ≤ 0 estimate, non-finite or ≤ 0 actual, or r outside [R_MIN, R_MAX].
 */
export function ratioOf(t: CompletedEstimate): number | null {
  const e = t.estimateMin;
  if (e === undefined || !Number.isFinite(e) || e <= 0) return null;
  if (!Number.isFinite(t.actualMin) || t.actualMin <= 0) return null;
  const r = t.actualMin / e;
  return r < R_MIN || r > R_MAX ? null : r;
}

/** Live, done tasks with `doneAt` as realism samples (validity is checked by `ratioOf`). */
export function toCompletedEstimates(tasks: readonly Task[]): CompletedEstimate[] {
  return tasks.flatMap((t): CompletedEstimate[] =>
    !t.done || t.doneAt === undefined || t.deletedAt !== undefined
      ? []
      : [
          {
            estimateMin: t.estimateMin,
            actualMin: t.actualMin,
            doneAt: t.doneAt,
            categoryId: t.categoryId,
          },
        ],
  );
}

/** Valid ratios, newest first (stable on equal doneAt), at most WINDOW. */
export function recentRatios(history: readonly CompletedEstimate[]): number[] {
  const valid: { r: number; doneAt: number }[] = [];
  for (const t of history) {
    const r = ratioOf(t);
    if (r !== null) valid.push({ r, doneAt: t.doneAt });
  }
  // Array.prototype.sort is stable, so ties keep input order.
  valid.sort((a, b) => b.doneAt - a.doneAt);
  return valid.slice(0, WINDOW).map((v) => v.r);
}

/** k (median of the recent valid ratios; null below MIN_SAMPLES) and the sample count n. */
export function sampleCoefficient(history: readonly CompletedEstimate[]): {
  k: number | null;
  n: number;
} {
  const ratios = recentRatios(history);
  return { k: ratios.length < MIN_SAMPLES ? null : medianOf(ratios), n: ratios.length };
}

function coefficientOf(history: readonly CompletedEstimate[]): { k: number; n: number } | null {
  const { k, n } = sampleCoefficient(history);
  return k === null ? null : { k, n };
}

/**
 * k for the given category if it has ≥ MIN_SAMPLES valid tasks, otherwise
 * global (all categories); null if neither has enough data.
 */
export function realismCoefficient(
  history: readonly CompletedEstimate[],
  categoryId: string | undefined,
): { k: number; scope: 'category' | 'global'; n: number } | null {
  if (categoryId !== undefined) {
    const cat = coefficientOf(history.filter((t) => t.categoryId === categoryId));
    if (cat !== null) return { ...cat, scope: 'category' };
  }
  const global = coefficientOf(history);
  return global === null ? null : { ...global, scope: 'global' };
}

/** Round half up to the nearest multiple of 5, never below 5. */
export function roundTo5(min: number): number {
  return Math.max(5, Math.floor(min / 5 + 0.5) * 5);
}

export function suggestEstimate(
  estimateMin: number,
  history: readonly CompletedEstimate[],
  categoryId: string | undefined,
  opts: { hidden?: boolean } = {},
): Suggestion {
  const s = computeSuggestion(estimateMin, history, categoryId);
  if (opts.hidden === true) return { kind: 'none', reason: 'research-phase-a', hidden: s };
  return s ?? { kind: 'none', reason: 'insufficient-data' };
}

function computeSuggestion(
  estimateMin: number,
  history: readonly CompletedEstimate[],
  categoryId: string | undefined,
): VisibleSuggestion | null {
  if (!Number.isFinite(estimateMin) || estimateMin <= 0) return null;
  const c = realismCoefficient(history, categoryId);
  if (c === null) return null;
  if (isAccurateRatio(c.k)) {
    return { kind: 'accurate', k: c.k, scope: c.scope };
  }
  return { kind: 'suggest', k: c.k, scope: c.scope, suggestedMin: roundTo5(estimateMin * c.k) };
}
