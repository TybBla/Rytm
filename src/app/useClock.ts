import { useEffect, useMemo, useState } from 'react';
import { toDayKey, type DayKey } from '@/domain/day';
import { wallMinutes } from '@/domain/today';

const MINUTE_MS = 60_000;

export interface Clock {
  /** Chwila ostatniego odświeżenia (dokładność do minuty). */
  nowMs: number;
  /** Minuty od północy zegara ściennego w `timeZone`. */
  nowMin: number;
  /** Dzisiejszy dzień w `timeZone`. */
  today: DayKey;
}

/** Ms do następnej pełnej minuty: zawsze w (0, 60 000], także przy cofniętym zegarze. */
function msToNextMinute(nowMs: number): number {
  const intoMinute = ((nowMs % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
  return MINUTE_MS - intoMinute;
}

const sameMinute = (a: number, b: number): boolean =>
  Math.floor(a / MINUTE_MS) === Math.floor(b / MINUTE_MS);

/**
 * Zegar aplikacji: tyka na granicy każdej minuty (więc sam przechodzi przez północ —
 * koniec dnia w każdej strefie jest granicą minuty) i czyta czas od nowa po powrocie
 * karty lub focusie okna (timery w tle są dławione). „Dziś” i godzina liczone w
 * `timeZone` z ustawień, nie w strefie urządzenia; zmiana strefy przelicza od razu.
 */
export function useClock(timeZone: string): Clock {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const refresh = (): void => {
      const now = Date.now();
      // Ta sama minuta → ten sam stan (bez zbędnego renderu przy focusie).
      setNowMs((prev) => (sameMinute(prev, now) ? prev : now));
      clearTimeout(timer);
      timer = setTimeout(refresh, msToNextMinute(now));
    };
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') refresh();
    };

    timer = setTimeout(refresh, msToNextMinute(Date.now()));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', refresh);
    // Powrót z bfcache: strona wraca bez ponownego montowania, a timery stały.
    const onPageShow = (e: PageTransitionEvent): void => {
      if (e.persisted) refresh();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  return useMemo(
    () => ({ nowMs, nowMin: wallMinutes(nowMs, timeZone), today: toDayKey(nowMs, timeZone) }),
    [nowMs, timeZone],
  );
}
