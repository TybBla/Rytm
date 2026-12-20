import { describe, expect, it } from 'vitest';
import {
  activeMs,
  applyCommand,
  CLOCK_JUMP_TOLERANCE_MS,
  clockJumped,
  isCountedSession,
  MIN_COUNTED_MS,
  recoverSession,
  remainingMs,
  startSession,
  type SessionState,
} from './session';

const MIN = 60_000;
const P25 = 25 * MIN;

describe('constants', () => {
  it('exports thresholds', () => {
    expect(MIN_COUNTED_MS).toBe(60_000);
    expect(CLOCK_JUMP_TOLERANCE_MS).toBe(2_000);
  });
});

describe('startSession', () => {
  it('starts running with nothing accrued', () => {
    expect(startSession(P25, 0, 0)).toEqual({
      status: 'running',
      plannedMs: P25,
      accumulatedActiveMs: 0,
      lastResumeEpoch: 0,
      lastResumePerf: 0,
      startedAt: 0,
      endedAt: null,
      clockSuspect: false,
    });
  });

  it('remainingMs after 1 min of a 25-min session is 24 min', () => {
    const s = startSession(P25, 0, 0);
    expect(remainingMs(s, 60_000)).toBe(24 * MIN);
    expect(activeMs(s, 60_000)).toBe(MIN);
  });

  it('activeMs never exceeds plannedMs and remainingMs never negative', () => {
    const s = startSession(P25, 0, 0);
    expect(activeMs(s, 10 * P25)).toBe(P25);
    expect(remainingMs(s, 10 * P25)).toBe(0);
  });

  it('a wall clock earlier than lastResumeEpoch adds nothing', () => {
    const s = startSession(P25, 1_000_000, 0);
    expect(activeMs(s, 0)).toBe(0);
  });
});

describe('pause / resume', () => {
  it('pause @60s, resume @120s → activeMs(180s) = 120s', () => {
    let s = startSession(P25, 0, 0);
    s = applyCommand(s, { type: 'pause', now: 60_000, perf: 60_000 });
    expect(s.status).toBe('paused');
    expect(s.accumulatedActiveMs).toBe(60_000);
    expect(s.lastResumeEpoch).toBeNull();
    expect(s.lastResumePerf).toBeNull();
    expect(activeMs(s, 120_000)).toBe(60_000);
    s = applyCommand(s, { type: 'resume', now: 120_000, perf: 120_000 });
    expect(s.status).toBe('running');
    expect(activeMs(s, 180_000)).toBe(120_000);
  });

  it('resume while running and pause while paused are no-ops (same object)', () => {
    const r = startSession(P25, 0, 0);
    expect(applyCommand(r, { type: 'resume', now: 5, perf: 5 })).toBe(r);
    const p = applyCommand(r, { type: 'pause', now: 10, perf: 10 });
    expect(applyCommand(p, { type: 'pause', now: 20, perf: 20 })).toBe(p);
  });

  it('tick while paused is a no-op', () => {
    const p = applyCommand(startSession(P25, 0, 0), { type: 'pause', now: 10, perf: 10 });
    expect(applyCommand(p, { type: 'tick', now: 99 * MIN, perf: 99 * MIN })).toBe(p);
  });

  it('pause after the planned time has elapsed completes the session', () => {
    const s = applyCommand(startSession(P25, 0, 0), {
      type: 'pause',
      now: 30 * MIN,
      perf: 30 * MIN,
    });
    expect(s.status).toBe('completed');
    expect(s.endedAt).toBe(P25);
  });
});

describe('extend', () => {
  it('adds 5 min to plannedMs while running', () => {
    const s = applyCommand(startSession(P25, 0, 0), { type: 'extend', ms: 5 * MIN });
    expect(s.plannedMs).toBe(30 * MIN);
    expect(s.status).toBe('running');
  });

  it('adds 5 min to plannedMs while paused', () => {
    const p = applyCommand(startSession(P25, 0, 0), { type: 'pause', now: MIN, perf: MIN });
    const s = applyCommand(p, { type: 'extend', ms: 5 * MIN });
    expect(s.plannedMs).toBe(30 * MIN);
    expect(s.status).toBe('paused');
  });

  it('is ignored for completed/abandoned sessions and for non-positive ms', () => {
    const run = startSession(P25, 0, 0);
    const done = applyCommand(run, { type: 'finish', now: MIN, perf: MIN });
    const gone = applyCommand(run, { type: 'abandon', now: MIN, perf: MIN });
    expect(applyCommand(done, { type: 'extend', ms: 5 * MIN })).toBe(done);
    expect(applyCommand(gone, { type: 'extend', ms: 5 * MIN })).toBe(gone);
    expect(applyCommand(run, { type: 'extend', ms: 0 })).toBe(run);
    expect(applyCommand(run, { type: 'extend', ms: -MIN })).toBe(run);
    expect(applyCommand(run, { type: 'extend', ms: Number.NaN })).toBe(run);
  });
});

describe('tick', () => {
  it('before the end keeps running and accrues', () => {
    const s = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: MIN, perf: MIN });
    expect(s.status).toBe('running');
    expect(s.accumulatedActiveMs).toBe(MIN);
    expect(s.clockSuspect).toBe(false);
    expect(remainingMs(s, MIN)).toBe(24 * MIN);
    expect(remainingMs(s, 2 * MIN)).toBe(23 * MIN);
  });

  it('after the planned time → completed, endedAt = moment it actually ended (not now)', () => {
    let s = startSession(P25, 0, 0);
    s = applyCommand(s, { type: 'pause', now: 5 * MIN, perf: 5 * MIN });
    s = applyCommand(s, { type: 'resume', now: 10 * MIN, perf: 10 * MIN });
    // remaining after resume: 20 min → ends at 30 min wall time
    const t = applyCommand(s, { type: 'tick', now: 40 * MIN, perf: 40 * MIN });
    expect(t.status).toBe('completed');
    expect(t.endedAt).toBe(30 * MIN);
    expect(t.accumulatedActiveMs).toBe(P25);
    expect(t.lastResumeEpoch).toBeNull();
    expect(t.lastResumePerf).toBeNull();
    expect(remainingMs(t, 50 * MIN)).toBe(0);
  });

  it('exactly at the end → completed', () => {
    const t = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: P25, perf: P25 });
    expect(t.status).toBe('completed');
    expect(t.endedAt).toBe(P25);
  });

  it('small now/perf drift within tolerance is not suspect', () => {
    const t = applyCommand(startSession(P25, 0, 0), {
      type: 'tick',
      now: MIN,
      perf: MIN - CLOCK_JUMP_TOLERANCE_MS,
    });
    expect(t.clockSuspect).toBe(false);
  });
});

describe('clock jumps', () => {
  it('tick{now:+3h, perf:+60s} on a 25-min session → completed, suspect, active = planned', () => {
    const t = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: 3 * 60 * MIN, perf: MIN });
    expect(t.status).toBe('completed');
    expect(t.clockSuspect).toBe(true);
    expect(t.accumulatedActiveMs).toBe(t.plannedMs);
    expect(t.endedAt).toBe(P25);
  });

  it('forward jump that does not exceed planned still accrues Δnow, marks suspect', () => {
    const t = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: 10 * MIN, perf: MIN });
    expect(t.status).toBe('running');
    expect(t.clockSuspect).toBe(true);
    expect(t.accumulatedActiveMs).toBe(10 * MIN);
  });

  it('clock moved back → credits Δperf (monotonic), remainingMs ≤ plannedMs, suspect', () => {
    const start = 1_000_000_000;
    let s = startSession(P25, start, 0);
    s = applyCommand(s, { type: 'tick', now: start + MIN, perf: MIN });
    const back = start - 60 * MIN;
    const t = applyCommand(s, { type: 'tick', now: back, perf: 2 * MIN });
    expect(t.clockSuspect).toBe(true);
    expect(t.status).toBe('running');
    expect(t.accumulatedActiveMs).toBe(2 * MIN);
    expect(remainingMs(t, back)).toBe(23 * MIN);
    expect(remainingMs(t, back)).toBeLessThanOrEqual(t.plannedMs);
    // accrual continues from the new (earlier) clock
    expect(activeMs(t, back + MIN)).toBe(3 * MIN);
  });

  it('10 min unpersisted, then clock −5 min → progress kept (10 min), remaining does not rise', () => {
    const start = 1_000_000_000;
    const s = startSession(P25, start, 0);
    const before = remainingMs(s, start + 10 * MIN);
    const t = applyCommand(s, { type: 'tick', now: start + 5 * MIN, perf: 10 * MIN });
    expect(t.accumulatedActiveMs).toBe(10 * MIN);
    expect(t.clockSuspect).toBe(true);
    expect(remainingMs(t, start + 5 * MIN)).toBe(before);
  });

  it('back-jump without a local perf mark → no accrual (cannot tell how long), suspect', () => {
    const s: SessionState = { ...startSession(P25, 10 * MIN, 0), lastResumePerf: null };
    const t = applyCommand(s, { type: 'tick', now: 5 * MIN, perf: 99 * MIN });
    expect(t.accumulatedActiveMs).toBe(0);
    expect(t.clockSuspect).toBe(true);
  });

  it('back-jump crediting perf past the plan → completed at the perf moment on the new clock', () => {
    const start = 100 * MIN;
    const s = startSession(P25, start, 0);
    // perf says 30 min passed, wall clock went back to start − 10 min
    const t = applyCommand(s, { type: 'tick', now: start - 10 * MIN, perf: 30 * MIN });
    expect(t.status).toBe('completed');
    expect(t.accumulatedActiveMs).toBe(P25);
    // ended 5 min before "now" (by perf), never before startedAt
    expect(t.endedAt).toBe(start);
    const u = applyCommand(startSession(P25, start, 0), {
      type: 'tick',
      now: start + 20 * MIN,
      perf: 30 * MIN,
    });
    expect(u.endedAt).toBe(start + 15 * MIN);
  });

  it('forward jump keeps crediting wall time (sleep pauses perf)', () => {
    const t = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: 20 * MIN, perf: MIN });
    expect(t.accumulatedActiveMs).toBe(20 * MIN);
  });

  it('clockJumped: only for running → running with perf marks, beyond tolerance', () => {
    const s = startSession(P25, 0, 0);
    const plain = applyCommand(s, { type: 'tick', now: MIN, perf: MIN });
    expect(clockJumped(s, plain)).toBe(false);
    const fwd = applyCommand(s, { type: 'tick', now: 10 * MIN, perf: MIN });
    expect(clockJumped(s, fwd)).toBe(true);
    const back = applyCommand(plain, { type: 'tick', now: 30_000, perf: 2 * MIN });
    expect(clockJumped(plain, back)).toBe(true);
    const paused = applyCommand(s, { type: 'pause', now: MIN, perf: MIN });
    expect(clockJumped(s, paused)).toBe(false);
    expect(clockJumped({ ...s, lastResumePerf: null }, plain)).toBe(false);
  });

  it('suspect flag is sticky', () => {
    let s = applyCommand(startSession(P25, 0, 0), { type: 'tick', now: 10 * MIN, perf: MIN });
    s = applyCommand(s, { type: 'tick', now: 11 * MIN, perf: 2 * MIN });
    expect(s.clockSuspect).toBe(true);
  });

  it('pause with a backwards clock credits Δperf and is suspect', () => {
    const s = applyCommand(startSession(P25, 10 * MIN, 0), {
      type: 'pause',
      now: 5 * MIN,
      perf: MIN,
    });
    expect(s.status).toBe('paused');
    expect(s.accumulatedActiveMs).toBe(MIN);
    expect(s.clockSuspect).toBe(true);
  });
});

describe('finish / abandon', () => {
  it('finish while running → completed at now with accrued time', () => {
    const s = applyCommand(startSession(P25, 0, 0), {
      type: 'finish',
      now: 10 * MIN,
      perf: 10 * MIN,
    });
    expect(s.status).toBe('completed');
    expect(s.endedAt).toBe(10 * MIN);
    expect(s.accumulatedActiveMs).toBe(10 * MIN);
    expect(s.lastResumeEpoch).toBeNull();
  });

  it('finish while paused → completed, active unchanged', () => {
    let s = applyCommand(startSession(P25, 0, 0), { type: 'pause', now: 3 * MIN, perf: 3 * MIN });
    s = applyCommand(s, { type: 'finish', now: 20 * MIN, perf: 20 * MIN });
    expect(s.status).toBe('completed');
    expect(s.endedAt).toBe(20 * MIN);
    expect(s.accumulatedActiveMs).toBe(3 * MIN);
  });

  it('abandon while running → abandoned', () => {
    const s = applyCommand(startSession(P25, 0, 0), {
      type: 'abandon',
      now: 4 * MIN,
      perf: 4 * MIN,
    });
    expect(s.status).toBe('abandoned');
    expect(s.endedAt).toBe(4 * MIN);
    expect(s.accumulatedActiveMs).toBe(4 * MIN);
  });

  it('abandon while paused → abandoned', () => {
    let s = applyCommand(startSession(P25, 0, 0), { type: 'pause', now: 4 * MIN, perf: 4 * MIN });
    s = applyCommand(s, { type: 'abandon', now: 6 * MIN, perf: 6 * MIN });
    expect(s.status).toBe('abandoned');
    expect(s.endedAt).toBe(6 * MIN);
    expect(s.accumulatedActiveMs).toBe(4 * MIN);
  });

  it('abandon after the planned time already elapsed → completed (it really ended)', () => {
    const s = applyCommand(startSession(P25, 0, 0), {
      type: 'abandon',
      now: 40 * MIN,
      perf: 40 * MIN,
    });
    expect(s.status).toBe('completed');
    expect(s.endedAt).toBe(P25);
  });

  it('expiry after a backwards clock never ends before startedAt (tick)', () => {
    let s = startSession(P25, 100 * MIN, 0);
    s = applyCommand(s, { type: 'tick', now: 0, perf: 1_000 });
    s = applyCommand(s, { type: 'tick', now: 30 * MIN, perf: 2_000 });
    expect(s.status).toBe('completed');
    expect(s.clockSuspect).toBe(true);
    expect(s.endedAt).toBe(100 * MIN);
  });

  it('expiry after a backwards clock never ends before startedAt (recoverSession)', () => {
    let s = startSession(P25, 100 * MIN, 0);
    s = applyCommand(s, { type: 'tick', now: 0, perf: 1_000 });
    const r = recoverSession(s, 30 * MIN, 5);
    if ('needsDecision' in r) throw new Error('expected completed');
    expect(r.status).toBe('completed');
    expect(r.endedAt).toBe(100 * MIN);
  });

  it('endedAt never precedes startedAt, even with a backwards clock', () => {
    const s = applyCommand(startSession(P25, 10 * MIN, 0), {
      type: 'finish',
      now: 2 * MIN,
      perf: MIN,
    });
    expect(s.endedAt).toBe(10 * MIN);
    expect(s.clockSuspect).toBe(true);
  });

  it('terminal states ignore every command (same object)', () => {
    const done = applyCommand(startSession(P25, 0, 0), { type: 'finish', now: MIN, perf: MIN });
    const gone = applyCommand(startSession(P25, 0, 0), { type: 'abandon', now: MIN, perf: MIN });
    for (const s of [done, gone]) {
      expect(applyCommand(s, { type: 'pause', now: 2 * MIN, perf: 2 * MIN })).toBe(s);
      expect(applyCommand(s, { type: 'resume', now: 2 * MIN, perf: 2 * MIN })).toBe(s);
      expect(applyCommand(s, { type: 'tick', now: 2 * MIN, perf: 2 * MIN })).toBe(s);
      expect(applyCommand(s, { type: 'finish', now: 2 * MIN, perf: 2 * MIN })).toBe(s);
      expect(applyCommand(s, { type: 'abandon', now: 2 * MIN, perf: 2 * MIN })).toBe(s);
    }
  });
});

describe('recoverSession', () => {
  it('running and time already over → completed at the real end', () => {
    const s = startSession(P25, 0, 0);
    const r = recoverSession(s, 60 * MIN, 5);
    expect('needsDecision' in r).toBe(false);
    const st = r as SessionState; // cast: narrowed by the assertion above
    expect(st.status).toBe('completed');
    expect(st.endedAt).toBe(P25);
    expect(st.accumulatedActiveMs).toBe(P25);
  });

  it('running and time not over → needsDecision with perf re-based (UC 3d)', () => {
    const s = startSession(P25, 0, 123_456);
    const r = recoverSession(s, 10 * MIN, 50);
    expect(r).toEqual({
      needsDecision: true,
      state: {
        ...s,
        accumulatedActiveMs: 10 * MIN,
        lastResumeEpoch: 10 * MIN,
        lastResumePerf: 50,
      },
    });
    // after re-basing, normal ticks are not falsely flagged as a jump
    if (!('needsDecision' in r)) throw new Error('expected decision');
    const t = applyCommand(r.state, { type: 'tick', now: 11 * MIN, perf: 50 + MIN });
    expect(t.clockSuspect).toBe(false);
    expect(t.accumulatedActiveMs).toBe(11 * MIN);
  });

  it('running with a backwards clock → needsDecision, suspect, nothing accrued', () => {
    const s = startSession(P25, 10 * MIN, 0);
    const r = recoverSession(s, 5 * MIN, 7);
    if (!('needsDecision' in r)) throw new Error('expected decision');
    expect(r.state.clockSuspect).toBe(true);
    expect(r.state.accumulatedActiveMs).toBe(0);
    expect(r.state.lastResumeEpoch).toBe(5 * MIN);
    expect(r.state.lastResumePerf).toBe(7);
  });

  it('paused → needsDecision with the state unchanged', () => {
    const p = applyCommand(startSession(P25, 0, 0), { type: 'pause', now: MIN, perf: MIN });
    expect(recoverSession(p, 99 * MIN, 3)).toEqual({ needsDecision: true, state: p });
  });

  it('terminal states are returned as-is', () => {
    const done = applyCommand(startSession(P25, 0, 0), { type: 'finish', now: MIN, perf: MIN });
    expect(recoverSession(done, 99 * MIN, 3)).toBe(done);
  });
});

describe('isCountedSession', () => {
  const base = { startedAt: 0, accumulatedActiveMs: MIN };
  it('liczy ukończone i zakończone wcześniej od 1 min', () => {
    expect(isCountedSession({ ...base, status: 'completed' })).toBe(true);
    expect(isCountedSession({ ...base, status: 'abandoned' })).toBe(true);
  });
  it('pomija < 1 min, trwające, wstrzymane i usunięte', () => {
    expect(isCountedSession({ ...base, status: 'completed', accumulatedActiveMs: MIN - 1 })).toBe(
      false,
    );
    expect(isCountedSession({ ...base, status: 'running' })).toBe(false);
    expect(isCountedSession({ ...base, status: 'paused' })).toBe(false);
    expect(isCountedSession({ ...base, status: 'completed', deletedAt: 5 })).toBe(false);
  });
});
