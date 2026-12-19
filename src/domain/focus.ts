/**
 * Focus screen logic on top of the session state machine (`session.ts`) and the
 * distraction guard (`distraction.ts`): the persisted record is the only session state,
 * ticks are computed in memory, and the guard is folded event by event.
 */
import type { Task } from '../data/schemas';
import type { Absence, AbsenceEvent } from './distraction';
import { ACCURATE_BAND } from './realism';
import { MIN_COUNTED_MS, clockJumped, type SessionState } from './session';

export const MAX_SESSION_MIN = 180;
export const MINI_SESSION_MIN = 10;
/** "+5 min" button. */
export const EXTEND_MS = 300_000;

/** Tolerance so that a band edge (e.g. 55 / 50 = 1.1) counts as on plan. */
const EPS = 1e-9;

/**
 * performance.now() at a resume, remembered by the page that made it. Valid only for
 * the resume at `epoch`: a perf value from another page (tab) is meaningless here.
 */
export interface PerfMark {
  epoch: number;
  perf: number;
}

/** Attaches this page's perf mark to a stored state; a foreign or missing mark → no jump detection. */
export function withLocalPerf(s: SessionState, mark: PerfMark | null): SessionState {
  const perf = mark !== null && mark.epoch === s.lastResumeEpoch ? mark.perf : null;
  return { ...s, lastResumePerf: perf };
}

/** Only the `SessionState` fields of a larger record (for a repository `update`). */
export function pickState(s: SessionState): SessionState {
  return {
    status: s.status,
    plannedMs: s.plannedMs,
    accumulatedActiveMs: s.accumulatedActiveMs,
    lastResumeEpoch: s.lastResumeEpoch,
    lastResumePerf: s.lastResumePerf,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    clockSuspect: s.clockSuspect,
  };
}

/**
 * Whether a **tick** result must be written: `status` or `clockSuspect` changed, or a clock
 * jump was detected (`clockJumped` — the stored epoch must be re-based, also when the session
 * is already suspect). Explicit commands are always persisted and do not use this.
 */
export function needsPersist(prev: SessionState, next: SessionState): boolean {
  return (
    prev.status !== next.status ||
    prev.clockSuspect !== next.clockSuspect ||
    clockJumped(prev, next)
  );
}

export interface GuardState {
  hidden: boolean;
  blurred: boolean;
  /** Start of the current absence; null while present. */
  since: number | null;
}

export const GUARD_IDLE: GuardState = { hidden: false, blurred: false, since: null };

/**
 * Incremental `collapseAbsences`: an absence starts at the first hidden/blur while present
 * and ends when the page is visible AND focused again. Events must arrive in time order.
 */
export function guardReduce(
  g: GuardState,
  e: AbsenceEvent,
): { guard: GuardState; ended: Absence | null } {
  const hidden = e.kind === 'hidden' ? true : e.kind === 'visible' ? false : g.hidden;
  const blurred = e.kind === 'blur' ? true : e.kind === 'focus' ? false : g.blurred;
  const absent = hidden || blurred;
  if (absent) {
    return { guard: { hidden, blurred, since: g.since ?? e.at }, ended: null };
  }
  const ended = g.since === null ? null : { at: g.since, durationMs: e.at - g.since };
  return { guard: { hidden, blurred, since: null }, ended };
}

/** Clips an absence to the session end; null when it started after the end. */
export function clipAbsence(a: Absence, endedAt: number | null): Absence | null {
  if (endedAt === null) return a;
  if (a.at > endedAt) return null;
  return { at: a.at, durationMs: Math.min(a.durationMs, endedAt - a.at) };
}

/** Minutes added to `task.actualMin`: 0 under `MIN_COUNTED_MS`, otherwise rounded to 0.1 min. */
export function countedActiveMin(activeMs: number): number {
  if (activeMs < MIN_COUNTED_MS) return 0;
  return Math.round(activeMs / 6000) / 10;
}

export type PlanVsActual =
  | { kind: 'noEstimate'; actualMin: number }
  | { kind: 'onPlan' | 'longer' | 'shorter'; plannedMin: number; actualMin: number; ratio: number };

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Compares the task estimate with the task's total actual minutes. `actualMin` in the
 * result is rounded to whole minutes for display; the ratio uses the unrounded value.
 */
export function planVsActual(estimateMin: number | undefined, actualMin: number): PlanVsActual {
  const shown = Math.round(actualMin);
  if (estimateMin === undefined || !(estimateMin > 0)) {
    return { kind: 'noEstimate', actualMin: shown };
  }
  const r = actualMin / estimateMin;
  const kind = Math.abs(r - 1) <= ACCURATE_BAND + EPS ? 'onPlan' : r > 1 ? 'longer' : 'shorter';
  return { kind, plannedMin: estimateMin, actualMin: shown, ratio: round1(r) };
}

const clampMin = (n: number): number => Math.min(MAX_SESSION_MIN, Math.max(1, Math.round(n)));

/** Default session length: the task estimate clamped to [1, 180], else `sessionMin`. */
export function defaultSessionMin(
  task: Pick<Task, 'estimateMin'> | undefined,
  sessionMin: number,
): number {
  const est = task?.estimateMin;
  return est === undefined ? sessionMin : clampMin(est);
}

/** Custom length: whole minutes 1–180. */
export function isValidSessionMin(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= MAX_SESSION_MIN;
}

/** "+5 min" is available for a live session that would stay within 180 min. */
export function canExtend(s: SessionState): boolean {
  if (s.status === 'completed' || s.status === 'abandoned') return false;
  return s.plannedMs + EXTEND_MS <= MAX_SESSION_MIN * 60_000;
}
