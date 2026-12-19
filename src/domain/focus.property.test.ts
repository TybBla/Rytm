import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { collapseAbsences, type Absence, type AbsenceEvent } from './distraction';
import { GUARD_IDLE, guardReduce } from './focus';

const eventsArb: fc.Arbitrary<AbsenceEvent[]> = fc
  .array(
    fc.record({
      kind: fc.constantFrom('hidden', 'blur', 'visible', 'focus'),
      gap: fc.integer({ min: 1, max: 60_000 }),
    }),
    { maxLength: 40 },
  )
  .map((steps) => {
    let at = 0;
    return steps.map(({ kind, gap }) => {
      at += gap;
      return { kind, at };
    });
  });

describe('guardReduce properties', () => {
  it('folding guardReduce collects exactly collapseAbsences(events)', async () => {
    await fc.assert(
      fc.property(eventsArb, (events) => {
        let guard = GUARD_IDLE;
        const collected: Absence[] = [];
        for (const e of events) {
          const r = guardReduce(guard, e);
          guard = r.guard;
          if (r.ended !== null) collected.push(r.ended);
        }
        expect(collected).toEqual(collapseAbsences(events));
      }),
    );
  });
});
