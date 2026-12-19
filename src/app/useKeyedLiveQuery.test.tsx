import { act, renderHook, waitFor } from '@testing-library/react';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { useKeyedLiveQuery } from './useKeyedLiveQuery';

function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve: (v: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('useKeyedLiveQuery', () => {
  it('po zmianie klucza nie oddaje wyniku poprzedniego klucza', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<string>>>();
    const querier = (key: string) => () => {
      const d = deferred<string>();
      pending.set(key, d);
      return d.promise;
    };
    const { result, rerender } = renderHook(({ day }) => useKeyedLiveQuery(day, querier(day), []), {
      initialProps: { day: '2026-12-18' },
    });
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(pending.has('2026-12-18')).toBe(true);
    });
    await act(async () => {
      pending.get('2026-12-18')?.resolve('wczoraj');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current).toBe('wczoraj');
    });

    rerender({ day: '2026-12-19' });
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(pending.has('2026-12-19')).toBe(true);
    });
    await act(async () => {
      pending.get('2026-12-19')?.resolve('dziś');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current).toBe('dziś');
    });
  });

  it('aktualizacja danych przy tym samym kluczu nadal dociera', async () => {
    const db = new Dexie('keyed-live-test');
    db.version(1).stores({ rows: 'id' });
    const rows = db.table<{ id: number }, number>('rows');
    const { result } = renderHook(() => useKeyedLiveQuery('k', () => rows.count(), []));
    await waitFor(() => {
      expect(result.current).toBe(0);
    });
    await act(async () => {
      await rows.add({ id: 1 });
    });
    await waitFor(() => {
      expect(result.current).toBe(1);
    });
    db.close();
  });
});
