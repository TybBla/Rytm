import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Szerokość elementu w pełnych pikselach (ResizeObserver). `0` przed pierwszym pomiarem
 * albo bez ResizeObserver — wykresy wtedy się nie renderują (Ruling 16).
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}
