import { useEffect, useState } from 'react';

/**
 * Bieżący czas do odświeżania widoku timera (Ruling 27, Global Constraints: `setInterval` tylko
 * do odświeżania widoku). Tyka co `intervalMs` wyłącznie, gdy `active` i karta jest widoczna;
 * po powrocie karty czyta czas od razu. Stan sesji liczy się zawsze ze znaczników czasu
 * rekordu, więc wartość z tego hooka służy tylko do rysowania.
 */
export function useNow(intervalMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    let id: ReturnType<typeof setInterval> | undefined;
    const tick = (): void => {
      setNow(Date.now());
    };
    const run = (): void => {
      if (id === undefined && document.visibilityState === 'visible') {
        id = setInterval(tick, intervalMs);
      }
    };
    const stop = (): void => {
      clearInterval(id);
      id = undefined;
    };
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        tick();
        run();
      } else {
        stop();
      }
    };
    const onPageShow = (e: PageTransitionEvent): void => {
      if (e.persisted) tick();
    };
    // Pierwszy odczyt w następnym zadaniu (nie synchronicznie w efekcie)
    const first = setTimeout(tick, 0);
    run();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearTimeout(first);
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [intervalMs, active]);

  return now;
}
