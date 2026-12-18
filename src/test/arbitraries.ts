/** Shared fast-check generators. Later tasks add entity arbitraries here. */
import * as fc from 'fast-check';
import type { CompletedEstimate } from '../domain/realism';
import type { SessionCommand } from '../domain/session';

const MIN = 60_000;

/** Planned session length: 1–120 min, whole minutes. */
export const plannedMsArb: fc.Arbitrary<number> = fc
  .integer({ min: 1, max: 120 })
  .map((m) => m * MIN);

type StepKind = 'pause' | 'resume' | 'extend' | 'finish' | 'abandon' | 'tick';

interface Step {
  kind: StepKind;
  dNow: number;
  dPerf: number;
  ms: number;
}

function stepArb(allowBackwards: boolean): fc.Arbitrary<Step> {
  const small = fc.integer({ min: 0, max: 10 * MIN });
  // Mostly small steps, sometimes a big wall-clock jump (sleep / manual change).
  const dNow = allowBackwards
    ? fc.oneof(small, fc.integer({ min: -3 * 60 * MIN, max: 3 * 60 * MIN }))
    : fc.oneof(small, fc.integer({ min: 0, max: 3 * 60 * MIN }));
  return fc.record({
    kind: fc.constantFrom<StepKind>(
      'tick',
      'tick',
      'tick',
      'pause',
      'resume',
      'extend',
      'finish',
      'abandon',
    ),
    dNow,
    dPerf: small,
    ms: fc.integer({ min: 1, max: 30 }).map((m) => m * MIN),
  });
}

function toCommands(start: number, steps: readonly Step[]): SessionCommand[] {
  let now = start;
  let perf = 0;
  return steps.map((st): SessionCommand => {
    now += st.dNow;
    perf += st.dPerf;
    switch (st.kind) {
      case 'extend':
        return { type: 'extend', ms: st.ms };
      default:
        return { type: st.kind, now, perf };
    }
  });
}

export interface SessionScenario {
  plannedMs: number;
  startNow: number;
  commands: SessionCommand[];
}

/**
 * Random command sequences for a session started at `startNow` with perf 0.
 * Default: `now` and `perf` never decrease (but may diverge — clock jumps forward).
 * With `allowBackwards`, `now` may also move back.
 */
export function sessionScenarioArb(
  opts: { allowBackwards?: boolean } = {},
): fc.Arbitrary<SessionScenario> {
  const allowBackwards = opts.allowBackwards ?? false;
  return fc
    .record({
      plannedMs: plannedMsArb,
      startNow: fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }),
      steps: fc.array(stepArb(allowBackwards), { maxLength: 40 }),
    })
    .map(({ plannedMs, startNow, steps }) => ({
      plannedMs,
      startNow,
      commands: toCommands(startNow, steps),
    }));
}

/** A completed task with an estimate (some invalid: missing/zero estimate, zero actual, wild ratios). */
const completedEstimateFieldsArb = fc.record({
  estimateMin: fc.option(fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 240 })), {
    nil: undefined,
  }),
  actualMin: fc.oneof(fc.constant(0), fc.double({ min: 0.1, max: 1500, noNaN: true })),
  categoryId: fc.option(fc.constantFrom('a', 'b', 'c'), { nil: undefined }),
});

/** History of completed tasks with pairwise distinct `doneAt`. */
export const completedHistoryArb: fc.Arbitrary<CompletedEstimate[]> = fc
  .uniqueArray(fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }), {
    maxLength: 25,
  })
  .chain((times) =>
    fc
      .array(completedEstimateFieldsArb, { minLength: times.length, maxLength: times.length })
      .map((fields) => fields.map((f, i): CompletedEstimate => ({ ...f, doneAt: times[i] ?? 0 }))),
  );
