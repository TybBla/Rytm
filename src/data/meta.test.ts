import { describe, expect, it } from 'vitest';
import { deepEqual, newId, softDelete, touch } from './meta';
import { DayKeySchema, TaskSchema, type Task } from './schemas';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function task(): Task {
  return {
    id: newId(),
    createdAt: 1_000,
    updatedAt: 1_000,
    fieldClock: { title: 1_000 },
    title: 'A',
    actualMin: 0,
    done: false,
    source: 'user',
    steps: [{ id: 's1', text: 'k', done: false, source: 'user' }],
  };
}

describe('newId', () => {
  it('zwraca UUID v7, różne i sortowalne czasowo', async () => {
    const a = newId();
    await new Promise((r) => setTimeout(r, 2));
    const b = newId();
    expect(a).toMatch(UUID_V7);
    expect(b).toMatch(UUID_V7);
    expect(a).not.toBe(b);
    expect([b, a].sort()).toEqual([a, b]);
  });

  it('kolejne id w tej samej milisekundzie też rosną', () => {
    const ids = Array.from({ length: 50 }, () => newId());
    expect(new Set(ids).size).toBe(50);
    expect([...ids].sort()).toEqual(ids);
  });
});

describe('touch', () => {
  it('ta sama wartość pola nie zmienia fieldClock ani updatedAt (zwraca ten sam obiekt)', () => {
    const t = task();
    const r = touch(t, { title: 'A' }, 5_000);
    expect(r).toBe(t);
    expect(r.fieldClock).toEqual({ title: 1_000 });
    expect(r.updatedAt).toBe(1_000);
  });

  it('strukturalnie równa tablica nie liczy się jako zmiana', () => {
    const t = task();
    const r = touch(t, { steps: [{ id: 's1', text: 'k', done: false, source: 'user' }] }, 5_000);
    expect(r).toBe(t);
  });

  it('obiekty o innej kolejności kluczy są równe', () => {
    const t = task();
    const r = touch(t, { steps: [{ source: 'user', done: false, text: 'k', id: 's1' }] }, 5_000);
    expect(r).toBe(t);
  });

  it('zmienione pola dostają zegar = now, reszta bez zmian; oryginał nietknięty', () => {
    const t = task();
    const r = touch(t, { title: 'B', done: false, estimateMin: 25 }, 5_000);
    expect(r).not.toBe(t);
    expect(r.title).toBe('B');
    expect(r.estimateMin).toBe(25);
    expect(r.updatedAt).toBe(5_000);
    expect(r.fieldClock).toEqual({ title: 5_000, estimateMin: 5_000 });
    expect(t.title).toBe('A');
    expect(t.fieldClock).toEqual({ title: 1_000 });
    expect(t.updatedAt).toBe(1_000);
  });

  it('zmiana elementu tablicy liczy się jako zmiana', () => {
    const t = task();
    const r = touch(t, { steps: [{ id: 's1', text: 'k', done: true, source: 'user' }] }, 5_000);
    expect(r.fieldClock.steps).toBe(5_000);
    expect(r.steps?.[0]?.done).toBe(true);
  });

  it('undefined dla istniejącego pola czyści je: klucz usunięty, zegar podbity, schemat przechodzi', () => {
    const t: Task = {
      ...task(),
      categoryId: 'cat-1',
      plannedFor: DayKeySchema.parse('2026-12-18'),
    };
    const r = touch(t, { categoryId: undefined, plannedFor: undefined }, 5_000);
    expect(r).not.toBe(t);
    expect(Object.hasOwn(r, 'categoryId')).toBe(false);
    expect(Object.hasOwn(r, 'plannedFor')).toBe(false);
    expect(r.fieldClock).toEqual({ title: 1_000, categoryId: 5_000, plannedFor: 5_000 });
    expect(r.updatedAt).toBe(5_000);
    expect(t.categoryId).toBe('cat-1');
    expect(TaskSchema.safeParse(r).success).toBe(true);
  });

  it('undefined dla nieobecnego pola to brak zmiany (ten sam obiekt)', () => {
    const t = task();
    expect(touch(t, { categoryId: undefined }, 5_000)).toBe(t);
  });

  it('zmiana i wyczyszczenie w jednym wywołaniu', () => {
    const t: Task = { ...task(), firstStep: 'x' };
    const r = touch(t, { title: 'B', firstStep: undefined }, 5_000);
    expect(r.title).toBe('B');
    expect('firstStep' in r).toBe(false);
    expect(r.fieldClock).toEqual({ title: 5_000, firstStep: 5_000 });
  });
});

describe('softDelete', () => {
  it('ustawia deletedAt, fieldClock.deletedAt i updatedAt', () => {
    const t = task();
    const r = softDelete(t, 7_000);
    expect(r.deletedAt).toBe(7_000);
    expect(r.fieldClock.deletedAt).toBe(7_000);
    expect(r.fieldClock.title).toBe(1_000);
    expect(r.updatedAt).toBe(7_000);
    expect(t.deletedAt).toBeUndefined();
  });

  it('ponowne usunięcie nie przesuwa znacznika', () => {
    const once = softDelete(task(), 7_000);
    expect(softDelete(once, 9_000)).toBe(once);
  });
});

describe('deepEqual', () => {
  it.each([
    [1, 1, true],
    [Number.NaN, Number.NaN, true],
    [[1, [2]], [1, [2]], true],
    [{ a: { b: 1 } }, { a: { b: 1 } }, true],
    [[1], [1, 2], false],
    [{ a: 1 }, { a: 1, b: 2 }, false],
    [{ a: 1, b: undefined }, { a: 1, c: undefined }, false],
    [[1], { 0: 1 }, false],
    [null, {}, false],
    ['1', 1, false],
  ])('%j vs %j → %s', (a, b, eq) => {
    expect(deepEqual(a, b)).toBe(eq);
  });
});
