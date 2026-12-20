import { describe, expect, it } from 'vitest';
import {
  conflictCopyTitle,
  isPurgeableTombstone,
  mergeRecords,
  TOMBSTONE_TTL_MS,
  type SyncRecord,
} from './sync';

type Task = SyncRecord & { title: string; done: boolean; note?: string };

const base: Task = {
  id: 't1',
  createdAt: 100,
  updatedAt: 100,
  fieldClock: { title: 100, done: 100 },
  title: 'A',
  done: false,
};

describe('mergeRecords', () => {
  it('wyższy zegar wygrywa per pole', () => {
    const a: Task = {
      ...base,
      title: 'Nowy',
      updatedAt: 200,
      fieldClock: { title: 200, done: 100 },
    };
    const b: Task = { ...base, done: true, updatedAt: 300, fieldClock: { title: 100, done: 300 } };
    const m = mergeRecords(a, b);
    expect(m.title).toBe('Nowy');
    expect(m.done).toBe(true);
    expect(m.fieldClock).toEqual({ title: 200, done: 300 });
    expect(m.updatedAt).toBe(300);
  });

  it('remis zegara → większy JSON.stringify', () => {
    const a: Task = { ...base, title: 'b' };
    const b: Task = { ...base, title: 'a' };
    expect(mergeRecords(a, b).title).toBe('b');
    expect(mergeRecords(b, a).title).toBe('b');
  });

  it('brak wpisu w fieldClock = 0; wyczyszczone pole (brak wartości) z nowszym zegarem wygrywa', () => {
    const a: Task = { ...base, note: 'x', fieldClock: { title: 100, done: 100 } };
    const b: Task = { ...base, fieldClock: { title: 100, done: 100, note: 1 } };
    const m = mergeRecords(a, b);
    expect('note' in m).toBe(false);
    expect(m.fieldClock['note']).toBe(1);
  });

  it('deletedAt to zwykłe pole LWW: późniejsza edycja nie wskrzesza rekordu', () => {
    const del: Task = {
      ...base,
      deletedAt: 200,
      updatedAt: 200,
      fieldClock: { ...base.fieldClock, deletedAt: 200 },
    };
    const edit: Task = {
      ...base,
      title: 'Po',
      updatedAt: 300,
      fieldClock: { ...base.fieldClock, title: 300 },
    };
    const m = mergeRecords(del, edit);
    expect(m.deletedAt).toBe(200);
    expect(m.title).toBe('Po');
  });

  it('createdAt = min, updatedAt = max', () => {
    const m = mergeRecords(
      { ...base, createdAt: 50, updatedAt: 60 },
      { ...base, createdAt: 70, updatedAt: 90 },
    );
    expect(m.createdAt).toBe(50);
    expect(m.updatedAt).toBe(90);
  });
});

describe('conflictCopyTitle', () => {
  it('formatuje tytuł kopii', () => {
    expect(conflictCopyTitle('Plan', 'telefon', '20.12.2026')).toBe(
      'Plan (wersja z telefon, 20.12.2026)',
    );
  });
});

describe('isPurgeableTombstone', () => {
  it('tylko tombstone starszy niż 90 dni', () => {
    expect(TOMBSTONE_TTL_MS).toBe(90 * 24 * 3600 * 1000);
    expect(isPurgeableTombstone(base, 1e15)).toBe(false);
    const del = { ...base, deletedAt: 1000 };
    expect(isPurgeableTombstone(del, 1000 + TOMBSTONE_TTL_MS)).toBe(false);
    expect(isPurgeableTombstone(del, 1001 + TOMBSTONE_TTL_MS)).toBe(true);
  });
});
