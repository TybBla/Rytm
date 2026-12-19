import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNow } from './useNow';

const T0 = Date.UTC(2026, 11, 19, 9, 0);
let vis: DocumentVisibilityState = 'visible';
const wait = (ms: number) =>
  act(
    () =>
      new Promise<void>((r) => {
        setTimeout(r, ms);
      }),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vis = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useNow', () => {
  it('aktywny i widoczny: tyka', async () => {
    const { result } = renderHook(() => useNow(20, true));
    expect(result.current).toBe(T0);
    vi.setSystemTime(T0 + 5000);
    await wait(60);
    expect(result.current).toBe(T0 + 5000);
  });

  it('nieaktywny: stoi', async () => {
    const { result } = renderHook(() => useNow(20, false));
    vi.setSystemTime(T0 + 5000);
    await wait(60);
    expect(result.current).toBe(T0);
  });

  it('ukryta karta: bez tyknięć; powrót czyta czas od razu', async () => {
    const { result } = renderHook(() => useNow(20, true));
    await wait(10);
    vis = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    vi.setSystemTime(T0 + 5000);
    await wait(60);
    expect(result.current).toBe(T0);
    vis = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe(T0 + 5000);
  });
});
