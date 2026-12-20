/**
 * Wstępne pobranie chunka ekranu Fokus (Ruling 17): po pierwszym renderze, w czasie
 * bezczynności przeglądarki, żeby „Start fokusu” z Dziś nie czekał na sieć. Raz na stronę,
 * nigdy nie rzuca — przy błędzie następna nawigacja i tak pokaże `LazyRouteBoundary`.
 * Pomijane przy `navigator.connection.saveData` (oszczędzanie danych).
 */

/** Ten sam specyfikator co w routerze — Vite daje jeden chunk, przeglądarka jeden moduł. */
export const loadFocusScreen = () => import('@/screens/FocusScreen');

/** Fallback bez `requestIdleCallback` (Safari). */
const IDLE_FALLBACK_MS = 2000;
/** Na wolnym urządzeniu bezczynność może nie nadejść — po tym czasie pobieramy i tak. */
const IDLE_TIMEOUT_MS = 10_000;

export interface PrefetchEnv {
  idle?: (cb: () => void) => void;
  saveData?: boolean;
  load?: () => Promise<unknown>;
}

let started = false;

function defaultIdle(cb: () => void): void {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(cb, { timeout: IDLE_TIMEOUT_MS });
  } else {
    setTimeout(cb, IDLE_FALLBACK_MS);
  }
}

function prefersSaveData(): boolean {
  if (typeof navigator === 'undefined' || !('connection' in navigator)) return false;
  const c: unknown = navigator.connection;
  return typeof c === 'object' && c !== null && 'saveData' in c && c.saveData === true;
}

export function prefetchFocus(env: PrefetchEnv = {}): void {
  if (started) return;
  started = true;
  try {
    if (env.saveData ?? prefersSaveData()) return;
    const load = env.load ?? loadFocusScreen;
    (env.idle ?? defaultIdle)(() => {
      try {
        void load().catch(() => undefined);
      } catch {
        // synchroniczny błąd `load` — też cicho
      }
    });
  } catch {
    // brak API bezczynności/timerów — prefetch to tylko optymalizacja
  }
}
