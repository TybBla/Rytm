/**
 * Focus session state machine. Time comes from wall-clock timestamps (`now`, epoch ms),
 * never from counting ticks. `now` is the source of truth; `perf` (performance.now())
 * is only used to detect clock jumps within one page lifetime.
 */

import type { FocusSession } from '../data/schemas';

export type SessionStatus = 'running' | 'paused' | 'completed' | 'abandoned';

export interface SessionState {
  status: SessionStatus;
  plannedMs: number;
  accumulatedActiveMs: number;
  /** Epoch ms of the last start/resume; non-null only while running. */
  lastResumeEpoch: number | null;
  /** performance.now() at the last start/resume; non-null only while running. */
  lastResumePerf: number | null;
  startedAt: number;
  endedAt: number | null;
  clockSuspect: boolean;
}

export type SessionCommand =
  | { type: 'pause'; now: number; perf: number }
  | { type: 'resume'; now: number; perf: number }
  | { type: 'extend'; ms: number }
  | { type: 'finish'; now: number; perf: number }
  | { type: 'abandon'; now: number; perf: number }
  | { type: 'tick'; now: number; perf: number };

/** Sessions shorter than this are not counted in statistics. */
export const MIN_COUNTED_MS = 60_000;

/** Pola sesji potrzebne do rozstrzygnięcia, czy sesja się liczy. */
export type CountableSession = Pick<
  FocusSession,
  'status' | 'accumulatedActiveMs' | 'startedAt' | 'deletedAt'
>;

/**
 * Jedyna definicja sesji liczonej (statystyki, dzień aktywny, seria): żywa, zakończona
 * (`completed` lub `abandoned` — decyzja autora z 1d, Ruling 1) i z czasem aktywnym
 * ≥ MIN_COUNTED_MS. Wzrost rośliny to osobna reguła (`plant.ts`: tylko `completed` ≥ 10 min).
 */
export function isCountedSession(s: CountableSession): boolean {
  return (
    s.deletedAt === undefined &&
    (s.status === 'completed' || s.status === 'abandoned') &&
    s.accumulatedActiveMs >= MIN_COUNTED_MS
  );
}
/** Allowed divergence between Δnow and Δperf before the clock is considered suspect. */
export const CLOCK_JUMP_TOLERANCE_MS = 2_000;

export function startSession(plannedMs: number, now: number, perf: number): SessionState {
  return {
    status: 'running',
    plannedMs,
    accumulatedActiveMs: 0,
    lastResumeEpoch: now,
    lastResumePerf: perf,
    startedAt: now,
    endedAt: null,
    clockSuspect: false,
  };
}

const isTerminal = (s: SessionState): boolean =>
  s.status === 'completed' || s.status === 'abandoned';

/** Active time at `now` (capped at plannedMs; a clock earlier than the last resume adds 0). */
export function activeMs(s: SessionState, now: number): number {
  if (s.status !== 'running' || s.lastResumeEpoch === null) return s.accumulatedActiveMs;
  const delta = Math.max(0, now - s.lastResumeEpoch);
  return Math.min(s.plannedMs, s.accumulatedActiveMs + delta);
}

export function remainingMs(s: SessionState, now: number): number {
  return Math.max(0, s.plannedMs - activeMs(s, now));
}

/**
 * Folds elapsed time of a running session into `accumulatedActiveMs` and re-bases the
 * resume marks to (`now`, `perf`). If the planned time is used up, returns the session
 * completed at the moment it actually ended. `perf === null` skips jump detection (after
 * a page reload performance.now() restarts from 0).
 *
 * Credit: wall time Δnow, except when the wall clock moved back relative to the monotonic
 * perf (Δnow < Δperf − tolerance): then Δperf is credited, so a back-jump never loses the
 * unpersisted progress. A forward jump keeps crediting Δnow — device sleep pauses perf,
 * and wall time is the source of truth (spec §7.1). Without perf a negative Δnow adds 0.
 */
function settle(s: SessionState, now: number, perf: number | null): SessionState {
  if (s.lastResumeEpoch === null) return s; // only called for running sessions
  const dNow = now - s.lastResumeEpoch;
  let suspect = s.clockSuspect || dNow < 0;
  let add = dNow;
  if (perf !== null && s.lastResumePerf !== null) {
    const dPerf = perf - s.lastResumePerf;
    if (Math.abs(dNow - dPerf) > CLOCK_JUMP_TOLERANCE_MS) suspect = true;
    if (dNow < dPerf - CLOCK_JUMP_TOLERANCE_MS) add = dPerf;
  }
  add = Math.max(0, add);
  const left = s.plannedMs - s.accumulatedActiveMs;
  if (add >= left) {
    return {
      ...s,
      status: 'completed',
      accumulatedActiveMs: s.plannedMs,
      lastResumeEpoch: null,
      lastResumePerf: null,
      // the moment the planned time ran out, on the current clock (= lastResumeEpoch + left
      // when wall time was credited)
      endedAt: Math.max(s.startedAt, now - (add - Math.max(0, left))),
      clockSuspect: suspect,
    };
  }
  return {
    ...s,
    accumulatedActiveMs: s.accumulatedActiveMs + add,
    lastResumeEpoch: now,
    lastResumePerf: perf,
    clockSuspect: suspect,
  };
}

/**
 * True when the step from `prev` to `next` (both running, both with perf marks) saw a clock
 * jump: the re-based epoch moved differently from perf. Such a tick must be persisted so the
 * stored epoch is re-based (otherwise a later reader would credit the jumped wall time).
 */
export function clockJumped(prev: SessionState, next: SessionState): boolean {
  if (
    prev.status !== 'running' ||
    next.status !== 'running' ||
    prev.lastResumeEpoch === null ||
    prev.lastResumePerf === null ||
    next.lastResumeEpoch === null ||
    next.lastResumePerf === null
  ) {
    return false;
  }
  const dNow = next.lastResumeEpoch - prev.lastResumeEpoch;
  const dPerf = next.lastResumePerf - prev.lastResumePerf;
  return Math.abs(dNow - dPerf) > CLOCK_JUMP_TOLERANCE_MS;
}

function end(s: SessionState, status: 'completed' | 'abandoned', now: number): SessionState {
  return {
    ...s,
    status,
    lastResumeEpoch: null,
    lastResumePerf: null,
    endedAt: Math.max(now, s.startedAt),
  };
}

/** Pure transition. Disallowed transitions return the same object. */
export function applyCommand(s: SessionState, c: SessionCommand): SessionState {
  if (isTerminal(s)) return s;

  if (c.type === 'extend') {
    if (!Number.isFinite(c.ms) || c.ms <= 0) return s;
    return { ...s, plannedMs: s.plannedMs + c.ms };
  }

  if (s.status === 'paused') {
    switch (c.type) {
      case 'resume':
        return { ...s, status: 'running', lastResumeEpoch: c.now, lastResumePerf: c.perf };
      case 'finish':
        return end(s, 'completed', c.now);
      case 'abandon':
        return end(s, 'abandoned', c.now);
      default:
        return s; // pause, tick
    }
  }

  // running
  if (c.type === 'resume') return s;
  const settled = settle(s, c.now, c.perf);
  if (settled.status === 'completed') return settled; // the planned time already ran out
  switch (c.type) {
    case 'tick':
      return settled;
    case 'pause':
      return { ...settled, status: 'paused', lastResumeEpoch: null, lastResumePerf: null };
    case 'finish':
      return end(settled, 'completed', c.now);
    case 'abandon':
      return end(settled, 'abandoned', c.now);
  }
}

/**
 * Restores a persisted session after a reload. A running session that has run out is
 * completed; otherwise the user must decide (UC 3d). `perf` is the new page's
 * performance.now(), used to re-base jump detection.
 */
export function recoverSession(
  s: SessionState,
  now: number,
  perf: number,
): SessionState | { needsDecision: true; state: SessionState } {
  if (isTerminal(s)) return s;
  if (s.status === 'paused') return { needsDecision: true, state: s };
  const settled = settle(s, now, null);
  if (settled.status === 'completed') return settled;
  return { needsDecision: true, state: { ...settled, lastResumePerf: perf } };
}
