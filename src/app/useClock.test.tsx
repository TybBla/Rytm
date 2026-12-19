import { act, renderHook } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClock } from './useClock';

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
}

describe('useClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T22:59:30Z')); // 23:59:30 w Warszawie
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('przechodzi przez północ sam, tykając na granicy minuty', () => {
    const { result } = renderHook(() => useClock('Europe/Warsaw'));
    expect(result.current.today).toBe('2026-12-18');
    expect(result.current.nowMin).toBe(23 * 60 + 59);

    act(() => {
      vi.advanceTimersByTime(29_000);
    });
    expect(result.current.today).toBe('2026-12-18');

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.today).toBe('2026-12-19');
    expect(result.current.nowMin).toBe(0);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.nowMin).toBe(1);
  });

  it('po powrocie karty (visibilitychange → visible) czyta czas od nowa', () => {
    const { result } = renderHook(() => useClock('Europe/Warsaw'));
    vi.setSystemTime(new Date('2026-12-19T06:59:30Z')); // +8 h, timery stoją
    expect(result.current.today).toBe('2026-12-18');

    setVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.today).toBe('2026-12-19');
    expect(result.current.nowMin).toBe(7 * 60 + 59);

    // timer przestawiony na nową granicę minuty (za 30 s)
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.nowMin).toBe(8 * 60);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('ukrycie karty nie odświeża, focus okna — tak', () => {
    const { result } = renderHook(() => useClock('Europe/Warsaw'));
    vi.setSystemTime(new Date('2026-12-19T06:59:30Z'));
    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.today).toBe('2026-12-18');

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.today).toBe('2026-12-19');
  });

  it('pageshow z persisted (powrót z bfcache) czyta czas od nowa; bez persisted — nie', () => {
    const pageshow = (persisted: boolean): Event =>
      Object.assign(new Event('pageshow'), { persisted });
    const { result } = renderHook(() => useClock('Europe/Warsaw'));
    vi.setSystemTime(new Date('2026-12-19T01:00:00Z'));
    act(() => {
      window.dispatchEvent(pageshow(false));
    });
    expect(result.current.today).toBe('2026-12-18');
    act(() => {
      window.dispatchEvent(pageshow(true));
    });
    expect(result.current.today).toBe('2026-12-19');
    expect(result.current.nowMin).toBe(2 * 60);
  });

  it('strefa ustawień ≠ strefa procesu', () => {
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
    const { result } = renderHook(() => useClock('Pacific/Auckland'));
    expect(result.current.today).toBe('2026-12-19');
    expect(result.current.nowMin).toBe(60); // 01:00 NZDT
  });

  it('zmiana strefy przelicza od razu', () => {
    const { result, rerender } = renderHook(({ tz }) => useClock(tz), {
      initialProps: { tz: 'Europe/Warsaw' },
    });
    expect(result.current.today).toBe('2026-12-18');
    rerender({ tz: 'Pacific/Auckland' });
    expect(result.current.today).toBe('2026-12-19');
    expect(result.current.nowMin).toBe(11 * 60 + 59);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('cofnięcie zegara systemowego nie daje ujemnego opóźnienia', () => {
    const { result } = renderHook(() => useClock('Europe/Warsaw'));
    vi.setSystemTime(new Date('2026-12-18T20:00:10Z')); // 21:00:10, cofnięte o ~3 h
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.nowMin).toBe(21 * 60);
    act(() => {
      vi.advanceTimersByTime(50_000);
    });
    expect(result.current.nowMin).toBe(21 * 60 + 1);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('StrictMode zostawia dokładnie jeden timer; unmount sprząta wszystko', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
      <StrictMode>{children}</StrictMode>
    );
    const { unmount } = renderHook(() => useClock('Europe/Warsaw'), { wrapper });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    const focusAdds = add.mock.calls.filter(([type]) => type === 'focus').length;
    const focusRemoves = remove.mock.calls.filter(([type]) => type === 'focus').length;
    expect(focusAdds).toBeGreaterThan(0);
    expect(focusRemoves).toBe(focusAdds);
  });
});
