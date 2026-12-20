import { useEffect, useState } from 'react';

/** `visualViewport` albo `null` — API bywa nieobecne (starsze przeglądarki, jsdom: `undefined`). */
export function getVisualViewport(win: Window): VisualViewport | null {
  const vv: VisualViewport | null | undefined = win.visualViewport;
  return vv ?? null;
}

/** Odległość (px) dolnej krawędzi widocznego obszaru od dołu okna, zwykle wysokość klawiatury. */
export function readKeyboardInset(win: Window): number {
  const vv = getVisualViewport(win);
  if (vv === null) return 0;
  const inset = Math.round(win.innerHeight - (vv.height + vv.offsetTop));
  return Number.isFinite(inset) ? Math.max(0, inset) : 0;
}

/**
 * Wysokość klawiatury ekranowej: `max(0, innerHeight − (visualViewport.height + offsetTop))`.
 * Brak `visualViewport` → `0`. Odświeża się na `resize`/`scroll` widocznego obszaru oraz przy
 * zmianie orientacji (część przeglądarek nie wysyła wtedy `resize` od razu).
 */
export function useKeyboardInset(win: Window = window): number {
  const [inset, setInset] = useState(() => readKeyboardInset(win));
  useEffect(() => {
    const update = (): void => {
      setInset(readKeyboardInset(win));
    };
    update();
    const vv = getVisualViewport(win);
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    win.addEventListener('orientationchange', update);
    win.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      win.removeEventListener('orientationchange', update);
      win.removeEventListener('resize', update);
    };
  }, [win]);
  return inset;
}
