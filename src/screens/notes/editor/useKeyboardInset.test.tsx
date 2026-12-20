import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useKeyboardInset } from './useKeyboardInset';

class FakeViewport extends EventTarget {
  height = 844;
  offsetTop = 0;
}

function fakeWindow(vv: FakeViewport | null, innerHeight = 844): Window {
  const target = new EventTarget();
  // cast: atrapa okna tylko z polami czytanymi przez hak
  return Object.assign(target, { innerHeight, visualViewport: vv }) as unknown as Window;
}

describe('useKeyboardInset', () => {
  it('liczy wysokość klawiatury z visualViewport i reaguje na resize', () => {
    const vv = new FakeViewport();
    const win = fakeWindow(vv);
    const { result } = renderHook(() => useKeyboardInset(win));
    expect(result.current).toBe(0);
    act(() => {
      vv.height = 500;
      vv.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(344);
    act(() => {
      vv.offsetTop = 40;
      vv.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(304);
  });

  it('bez visualViewport zwraca 0', () => {
    const { result } = renderHook(() => useKeyboardInset(fakeWindow(null)));
    expect(result.current).toBe(0);
  });

  it('nie schodzi poniżej zera (przybliżenie strony)', () => {
    const vv = new FakeViewport();
    vv.height = 900;
    const { result } = renderHook(() => useKeyboardInset(fakeWindow(vv)));
    expect(result.current).toBe(0);
  });
});
