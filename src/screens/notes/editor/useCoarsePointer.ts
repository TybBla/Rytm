import { useEffect, useState } from 'react';

function query(win: Window): MediaQueryList | null {
  return typeof win.matchMedia === 'function' ? win.matchMedia('(pointer: coarse)') : null;
}

/** `true` na urządzeniach dotykowych (`pointer: coarse`); brak `matchMedia` → `false`. */
export function useCoarsePointer(win: Window = window): boolean {
  const [coarse, setCoarse] = useState(() => query(win)?.matches ?? false);
  useEffect(() => {
    const mq = query(win);
    if (mq === null) return;
    const update = (): void => {
      setCoarse(mq.matches);
    };
    update();
    mq.addEventListener('change', update);
    return () => {
      mq.removeEventListener('change', update);
    };
  }, [win]);
  return coarse;
}
