import { describe, expect, it } from 'vitest';
import {
  canExtend,
  clipAbsence,
  countedActiveMin,
  defaultSessionMin,
  EXTEND_MS,
  GUARD_IDLE,
  guardReduce,
  isValidSessionMin,
  MAX_SESSION_MIN,
  MINI_SESSION_MIN,
  needsPersist,
  pickState,
  planVsActual,
  withLocalPerf,
  type GuardState,
  type PerfMark,
} from './focus';
import type { Absence, AbsenceEvent } from './distraction';
import { applyCommand, remainingMs, startSession, type SessionState } from './session';

const START = 1_800_000_000_000;
const MIN = 60_000;

describe('constants', () => {
  it('match the plan', () => {
    expect(MAX_SESSION_MIN).toBe(180);
    expect(MINI_SESSION_MIN).toBe(10);
    expect(EXTEND_MS).toBe(300_000);
  });
});

describe('withLocalPerf', () => {
  const s = startSession(25 * MIN, START, 999);

  it('uses the local perf mark when it belongs to the same resume', () => {
    const mark: PerfMark = { epoch: START, perf: 42 };
    expect(withLocalPerf(s, mark).lastResumePerf).toBe(42);
  });

  it('drops the perf mark from another resume', () => {
    expect(withLocalPerf(s, { epoch: START + 1, perf: 42 }).lastResumePerf).toBeNull();
  });

  it('drops the perf mark when there is none', () => {
    expect(withLocalPerf(s, null).lastResumePerf).toBeNull();
  });
});

describe('pickState', () => {
  it('keeps only the 8 SessionState fields', () => {
    const s = startSession(25 * MIN, START, 0);
    const record = { ...s, id: 'x', distractions: [], deviceId: 'd' };
    const picked = pickState(record);
    expect(Object.keys(picked).sort()).toEqual(
      [
        'accumulatedActiveMs',
        'clockSuspect',
        'endedAt',
        'lastResumeEpoch',
        'lastResumePerf',
        'plannedMs',
        'startedAt',
        'status',
      ].sort(),
    );
    expect(picked).toEqual(s);
  });
});

describe('needsPersist with ticks', () => {
  const mark: PerfMark = { epoch: START, perf: 5_000 };
  const s = withLocalPerf(startSession(25 * MIN, START, 0), mark);

  it('a plain tick is not persisted', () => {
    const next = applyCommand(s, { type: 'tick', now: START + MIN, perf: mark.perf + MIN });
    expect(needsPersist(s, next)).toBe(false);
  });

  it('a forward clock jump marks the session suspect and is persisted', () => {
    const next = applyCommand(s, { type: 'tick', now: START + 10 * MIN, perf: mark.perf + MIN });
    expect(next.clockSuspect).toBe(true);
    expect(needsPersist(s, next)).toBe(true);
  });

  it('a backward clock jump credits perf, never raises the remaining time, is suspect', () => {
    const before = remainingMs(s, START);
    const next = applyCommand(s, { type: 'tick', now: START - 5 * MIN, perf: mark.perf + MIN });
    expect(remainingMs(next, START - 5 * MIN)).toBe(before - MIN);
    expect(next.clockSuspect).toBe(true);
    expect(next.status).toBe('running');
    expect(needsPersist(s, next)).toBe(true);
  });

  it('a jump on an already-suspect session is still persisted (epoch re-based)', () => {
    const suspect = { ...s, clockSuspect: true };
    const back = applyCommand(suspect, {
      type: 'tick',
      now: START + MIN,
      perf: mark.perf + 3 * MIN,
    });
    expect(back.clockSuspect).toBe(true);
    expect(needsPersist(suspect, back)).toBe(true);
    const plain = applyCommand(suspect, { type: 'tick', now: START + MIN, perf: mark.perf + MIN });
    expect(needsPersist(suspect, plain)).toBe(false);
  });

  it('a status change is persisted', () => {
    const next = applyCommand(s, { type: 'pause', now: START + MIN, perf: mark.perf + MIN });
    expect(needsPersist(s, next)).toBe(true);
  });
});

describe('guardReduce', () => {
  it('ends one absence only when visible and focused again', () => {
    const events: AbsenceEvent[] = [
      { kind: 'hidden', at: 0 },
      { kind: 'blur', at: 1000 },
      { kind: 'visible', at: 5000 },
      { kind: 'focus', at: 12000 },
    ];
    let g: GuardState = GUARD_IDLE;
    const ended: (Absence | null)[] = [];
    for (const e of events) {
      const r = guardReduce(g, e);
      g = r.guard;
      ended.push(r.ended);
    }
    expect(ended).toEqual([null, null, null, { at: 0, durationMs: 12000 }]);
    expect(g).toEqual(GUARD_IDLE);
  });

  it('ignores returning events while present', () => {
    expect(guardReduce(GUARD_IDLE, { kind: 'focus', at: 10 })).toEqual({
      guard: GUARD_IDLE,
      ended: null,
    });
  });
});

describe('clipAbsence', () => {
  it('clips to the session end', () => {
    expect(clipAbsence({ at: 100, durationMs: 1000 }, 600)).toEqual({ at: 100, durationMs: 500 });
  });

  it('drops an absence that started after the end', () => {
    expect(clipAbsence({ at: 100, durationMs: 1000 }, 50)).toBeNull();
  });

  it('leaves the absence alone while the session has not ended', () => {
    expect(clipAbsence({ at: 100, durationMs: 1000 }, null)).toEqual({ at: 100, durationMs: 1000 });
  });

  it('leaves an absence that ended before the end alone', () => {
    expect(clipAbsence({ at: 100, durationMs: 1000 }, 5000)).toEqual({ at: 100, durationMs: 1000 });
  });
});

describe('countedActiveMin', () => {
  it('ignores sessions under one minute and rounds to 0.1 min', () => {
    expect(countedActiveMin(59_999)).toBe(0);
    expect(countedActiveMin(60_000)).toBe(1);
    expect(countedActiveMin(1_983_000)).toBe(33.1);
  });
});

describe('planVsActual', () => {
  it('longer than plan', () => {
    expect(planVsActual(25, 33)).toEqual({
      kind: 'longer',
      ratio: 1.3,
      plannedMin: 25,
      actualMin: 33,
    });
  });

  it('on plan within 10%', () => {
    expect(planVsActual(50, 52)).toMatchObject({ kind: 'onPlan' });
  });

  it('shorter than plan', () => {
    expect(planVsActual(50, 30)).toMatchObject({ kind: 'shorter', ratio: 0.6 });
  });

  it('counts the 10% band edge as on plan', () => {
    expect(planVsActual(50, 55)).toMatchObject({ kind: 'onPlan', ratio: 1.1 });
    expect(planVsActual(50, 45)).toMatchObject({ kind: 'onPlan', ratio: 0.9 });
  });

  it('no estimate', () => {
    expect(planVsActual(undefined, 12)).toEqual({ kind: 'noEstimate', actualMin: 12 });
  });

  it('rounds actual minutes for display', () => {
    expect(planVsActual(undefined, 12.6)).toEqual({ kind: 'noEstimate', actualMin: 13 });
    expect(planVsActual(25, 33.1)).toMatchObject({ actualMin: 33 });
  });
});

describe('defaultSessionMin', () => {
  it('clamps the estimate to 1–180 and falls back to sessionMin', () => {
    expect(defaultSessionMin({ estimateMin: 240 }, 25)).toBe(180);
    expect(defaultSessionMin({ estimateMin: 0.4 }, 25)).toBe(1);
    expect(defaultSessionMin(undefined, 25)).toBe(25);
    expect(defaultSessionMin({}, 25)).toBe(25);
    expect(defaultSessionMin({ estimateMin: 49.6 }, 25)).toBe(50);
  });
});

describe('isValidSessionMin', () => {
  it('accepts integers 1–180 only', () => {
    expect(isValidSessionMin(1)).toBe(true);
    expect(isValidSessionMin(180)).toBe(true);
    expect(isValidSessionMin(0)).toBe(false);
    expect(isValidSessionMin(181)).toBe(false);
    expect(isValidSessionMin(2.5)).toBe(false);
    expect(isValidSessionMin(Number.NaN)).toBe(false);
  });
});

describe('canExtend', () => {
  const at = (plannedMin: number): SessionState => startSession(plannedMin * MIN, START, 0);

  it('blocks extending past 180 min', () => {
    expect(canExtend(at(176))).toBe(false);
    expect(canExtend(at(175))).toBe(true);
  });

  it('allows a paused session', () => {
    const paused = applyCommand(at(25), { type: 'pause', now: START + MIN, perf: MIN });
    expect(canExtend(paused)).toBe(true);
  });

  it('blocks terminal sessions', () => {
    const done = applyCommand(at(25), { type: 'finish', now: START + MIN, perf: MIN });
    expect(done.status).toBe('completed');
    expect(canExtend(done)).toBe(false);
    const gone = applyCommand(at(25), { type: 'abandon', now: START + MIN, perf: MIN });
    expect(canExtend(gone)).toBe(false);
  });
});
