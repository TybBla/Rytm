import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sessionScenarioArb, type SessionScenario } from '../test/arbitraries';
import {
  CLOCK_JUMP_TOLERANCE_MS,
  activeMs,
  applyCommand,
  remainingMs,
  startSession,
  type SessionState,
} from './session';

interface Trace {
  states: SessionState[]; // states[0] = start, states[i+1] after commands[i]
  clocks: number[]; // wall-clock "now" at which states[i] is observed
}

function run({ plannedMs, startNow, commands }: SessionScenario): Trace {
  const states = [startSession(plannedMs, startNow, 0)];
  const clocks = [startNow];
  for (const c of commands) {
    const prev = states[states.length - 1];
    if (prev === undefined) throw new Error('unreachable');
    states.push(applyCommand(prev, c));
    clocks.push(c.type === 'extend' ? (clocks[clocks.length - 1] ?? startNow) : c.now);
  }
  return { states, clocks };
}

const isTerminal = (s: SessionState) => s.status === 'completed' || s.status === 'abandoned';

describe('session properties (monotone clocks)', () => {
  it('(a) activeMs never decreases', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb(), (sc) => {
        const { states, clocks } = run(sc);
        let prev = 0;
        states.forEach((s, i) => {
          const a = activeMs(s, clocks[i] ?? 0);
          expect(a).toBeGreaterThanOrEqual(prev);
          prev = a;
        });
      }),
    );
  });

  it('(b) 0 ≤ remainingMs ≤ plannedMs and accumulated ≤ planned', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb(), (sc) => {
        const { states, clocks } = run(sc);
        states.forEach((s, i) => {
          const r = remainingMs(s, clocks[i] ?? 0);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(s.plannedMs);
          expect(s.accumulatedActiveMs).toBeLessThanOrEqual(s.plannedMs);
        });
      }),
    );
  });

  it('(c) time spent paused does not increase activeMs', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb(), fc.integer({ min: 0, max: 10 ** 9 }), (sc, later) => {
        const { states, clocks } = run(sc);
        states.forEach((s, i) => {
          if (s.status !== 'paused') return;
          const now = clocks[i] ?? 0;
          expect(activeMs(s, now + later)).toBe(activeMs(s, now));
          const next = states[i + 1];
          if (next?.status === 'paused' || next?.status === 'running')
            expect(next.accumulatedActiveMs).toBe(s.accumulatedActiveMs);
        });
      }),
    );
  });

  it('(d) terminal states are absorbing', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb(), (sc) => {
        const { states } = run(sc);
        states.forEach((s, i) => {
          const next = states[i + 1];
          if (isTerminal(s) && next !== undefined) expect(next).toBe(s);
        });
      }),
    );
  });

  it('timestamps are consistent with status', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb(), (sc) => {
        for (const s of run(sc).states) {
          const running = s.status === 'running';
          expect(s.lastResumeEpoch !== null).toBe(running);
          expect(s.lastResumePerf !== null).toBe(running);
          expect(s.endedAt !== null).toBe(isTerminal(s));
          if (s.endedAt !== null) expect(s.endedAt).toBeGreaterThanOrEqual(s.startedAt);
          if (s.status === 'completed' && s.accumulatedActiveMs === s.plannedMs) {
            expect(remainingMs(s, s.endedAt ?? 0)).toBe(0);
          }
        }
      }),
    );
  });
});

describe('session properties (clock may move back)', () => {
  it('accumulated never decreases, remaining stays in [0, planned]', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb({ allowBackwards: true }), (sc) => {
        const { states, clocks } = run(sc);
        let prevAcc = 0;
        states.forEach((s, i) => {
          expect(s.accumulatedActiveMs).toBeGreaterThanOrEqual(prevAcc);
          prevAcc = s.accumulatedActiveMs;
          const r = remainingMs(s, clocks[i] ?? 0);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(s.plannedMs);
          if (s.endedAt !== null) expect(s.endedAt).toBeGreaterThanOrEqual(s.startedAt);
        });
      }),
    );
  });

  it('a backwards clock step while running marks the session suspect', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb({ allowBackwards: true }), (sc) => {
        const { states } = run(sc);
        sc.commands.forEach((c, i) => {
          const before = states[i];
          if (before?.status !== 'running' || c.type === 'extend' || c.type === 'resume') return;
          if (before.lastResumeEpoch !== null && c.now < before.lastResumeEpoch) {
            expect(states[i + 1]?.clockSuspect).toBe(true);
          }
        });
      }),
    );
  });

  it('a running tick credits at least Δperf − tolerance (back-jump never loses progress)', async () => {
    await fc.assert(
      fc.property(sessionScenarioArb({ allowBackwards: true }), (sc) => {
        const { states } = run(sc);
        sc.commands.forEach((c, i) => {
          const before = states[i];
          const after = states[i + 1];
          if (c.type !== 'tick' || before?.status !== 'running' || after === undefined) return;
          if (before.lastResumePerf === null) return;
          if (after.status === 'completed') {
            expect(after.accumulatedActiveMs).toBe(after.plannedMs);
            return;
          }
          const dPerf = c.perf - before.lastResumePerf;
          const credited = after.accumulatedActiveMs - before.accumulatedActiveMs;
          expect(credited).toBeGreaterThanOrEqual(Math.max(0, dPerf - CLOCK_JUMP_TOLERANCE_MS));
        });
      }),
    );
  });
});
