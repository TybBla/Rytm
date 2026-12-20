import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { mergeRecords, type SyncRecord } from './sync';

const FIELDS = ['title', 'done', 'meta', 'deletedAt'] as const;
const DATA_FIELDS = ['title', 'done', 'meta'] as const;
const clock = fc.integer({ min: 0, max: 3 });
const value = fc.oneof(
  fc.constantFrom('a', 'b'),
  fc.boolean(),
  fc.integer({ min: 0, max: 2 }),
  fc.record({ x: fc.integer({ min: 0, max: 1 }) }),
);

/** Mały zakres zegarów i wartości, żeby często trafiać remisy. */
const recordArb: fc.Arbitrary<SyncRecord> = fc
  .record({
    createdAt: fc.integer({ min: 0, max: 5 }),
    updatedAt: fc.integer({ min: 0, max: 5 }),
    clocks: fc.dictionary(fc.constantFrom(...FIELDS), clock),
    values: fc.dictionary(fc.constantFrom(...DATA_FIELDS), value),
    deletedAt: fc.option(fc.integer({ min: 0, max: 2 }), { nil: undefined }),
  })
  .map(({ createdAt, updatedAt, clocks, values, deletedAt }) => ({
    ...values,
    ...(deletedAt === undefined ? {} : { deletedAt }),
    id: 'r',
    createdAt,
    updatedAt,
    fieldClock: clocks,
  }));

describe('mergeRecords — własności', () => {
  it('przemienność', async () => {
    await fc.assert(
      fc.property(recordArb, recordArb, (a, b) => {
        expect(mergeRecords(a, b)).toEqual(mergeRecords(b, a));
      }),
    );
  });

  it('łączność', async () => {
    await fc.assert(
      fc.property(recordArb, recordArb, recordArb, (a, b, c) => {
        expect(mergeRecords(mergeRecords(a, b), c)).toEqual(mergeRecords(a, mergeRecords(b, c)));
      }),
    );
  });

  it('idempotencja', async () => {
    await fc.assert(
      fc.property(recordArb, (a) => {
        expect(mergeRecords(a, a)).toEqual(a);
      }),
    );
  });
});
