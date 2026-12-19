/**
 * Autozapis notatki (Ruling 10, 11, 16 etapu 1e) — bez React, Dexie i DOM-u; wszystko
 * wstrzykiwane, więc testowalny z pełnymi fałszywymi timerami.
 *
 * - `change()` → `dirty`; zapis 800 ms po ostatniej zmianie (`DEBOUNCE_MS`), ale żadna zmiana
 *   nie czeka dłużej niż `MAX_WAIT_MS` od pierwszej niezapisanej.
 * - Timer w trakcie kompozycji IME (`isComposing()`) nie zapisuje: zapis czeka na
 *   `compositionEnd()` (+ debounce). `flush`/`flushSync` zapisują mimo kompozycji — czytanie
 *   stanu edytora jej nie przerywa.
 * - Zapisy szeregowane: nigdy dwa `persist` naraz; `flush()` w trakcie zapisu kolejkuje jeden
 *   następny (równoległe wywołania dostają tę samą obietnicę). Migawka czytana (`read`) dopiero
 *   w chwili startu zapisu; równa ostatnio zapisanej (`JSON.stringify`) → bez `persist`.
 * - Odrzucenie `persist` (lub wyjątek `read`) → `error`, szkic awaryjny bieżącego stanu (nigdy
 *   nadpisujący nowszego szkicu; pominięty, gdy szkic tej migawki już jest) i ponowienie po
 *   `RETRY_MS` (potem co 10 s).
 * - `flushSync()` (ukrycie karty, `pagehide`, oddanie karty, `versionchange`): przy
 *   niezapisanych zmianach najpierw synchronicznie szkic, potem `void flush()`.
 * - Szkic usuwany (`clearDraft`) tylko po udanym zapisie migawki co najmniej tak nowej jak
 *   ostatni szkic — szkic z nowszą zmianą (doszłą w trakcie zapisu) zostaje.
 * - `dispose()` jak `flushSync`: najpierw synchronicznie szkic (przy niezapisanych zmianach),
 *   potem ostatni zapis; później publiczne `flush`/`flushSync` nic nie robią.
 */
import type { NoteStatus } from '@/data/schemas';
import type { NoteDoc } from '@/domain/noteDoc';

export const DEBOUNCE_MS = 800;
export const MAX_WAIT_MS = 5000;
export const RETRY_MS = [1000, 3000, 10000] as const;
const RETRY_STEADY_MS = 10_000;

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

export interface NoteSnapshot {
  title: string;
  doc: NoteDoc;
  status: NoteStatus;
}

export interface NoteSaver {
  readonly state: SaveState;
  /** Edytor/tytuł/status się zmienił (migawka czytana później, przy zapisie). */
  change(): void;
  /** Koniec kompozycji IME: odłożony zapis rusza po debounce. */
  compositionEnd(): void;
  /** Zapis teraz (szeregowany); rozwiązuje się po zapisie bieżącego stanu (lub porażce). Nigdy nie odrzuca. */
  flush(): Promise<void>;
  /** Szkic awaryjny synchronicznie (gdy są niezapisane zmiany), potem `void flush()`. */
  flushSync(): void;
  /** Baza porównania (montaż, przywrócenie): ta migawka jest w bazie. */
  markSaved(s: NoteSnapshot): void;
  /** Ostatni zapis i zdjęcie timerów; kolejne `change` są ignorowane. Nigdy nie odrzuca. */
  dispose(): Promise<void>;
}

export interface NoteSaverDeps {
  read: () => NoteSnapshot;
  /**
   * Zapis migawki do bazy. **Kontrakt:** rozwiązanie = migawka jest w bazie (saver uznaje ją za
   * zapisaną i usuwa szkic awaryjny). Każdy wynik, który nie jest zapisem — notatka usunięta
   * w innej karcie (`deleted`), brak rekordu (`missing`), błąd — MUSI odrzucić: szkic zostaje,
   * stan `error`, ponowienie wg `RETRY_MS` (wołający może je zakończyć przez `dispose`).
   */
  persist: (s: NoteSnapshot) => Promise<void>;
  isComposing: () => boolean;
  /** Szkic awaryjny; `true` = zapisany. `false`/wyjątek (limit pamięci) = brak szkicu. */
  writeDraft: (s: NoteSnapshot) => boolean;
  clearDraft: () => void;
  onState: (s: SaveState) => void;
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
}

type Timer = ReturnType<typeof setTimeout>;

export function createNoteSaver(deps: NoteSaverDeps): NoteSaver {
  let state: SaveState = 'saved';
  let disposed = false;
  /** Licznik zmian; migawka „z chwili `seq`” obejmuje wszystkie zmiany do niej. */
  let seq = 0;
  /** `seq`, do którego wszystko jest w bazie. */
  let savedSeq = 0;
  let lastSavedKey: string | null = null;
  /** Ostatni szkic: klucz migawki i `seq` z chwili zapisu; `null` = brak naszego szkicu. */
  let draft: { key: string; seq: number } | null = null;

  let debounceTimer: Timer | undefined;
  let maxWaitTimer: Timer | undefined;
  let retryTimer: Timer | undefined;
  let retryCount = 0;
  /** Timer odpalił w trakcie kompozycji — zapis czeka na `compositionEnd`. */
  let deferredByComposition = false;

  let running: Promise<void> | null = null;
  let queued: Promise<void> | null = null;
  /** Pokolenie bazy porównania: `markSaved` w trakcie zapisu unieważnia jego księgowanie. */
  let generation = 0;
  let disposing: Promise<void> | null = null;

  const setState = (s: SaveState): void => {
    if (state === s) return;
    state = s;
    try {
      deps.onState(s);
    } catch {
      // słuchacz UI nie może zablokować kolejki zapisów (odrzucona `queued`)
    }
  };

  const stopDebounce = (): void => {
    if (debounceTimer !== undefined) deps.clearTimeout(debounceTimer);
    debounceTimer = undefined;
  };
  const stopMaxWait = (): void => {
    if (maxWaitTimer !== undefined) deps.clearTimeout(maxWaitTimer);
    maxWaitTimer = undefined;
  };
  const stopRetry = (): void => {
    if (retryTimer !== undefined) deps.clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const clearSaveTimers = (): void => {
    stopDebounce();
    stopMaxWait();
    deferredByComposition = false;
  };

  const clearAllTimers = (): void => {
    clearSaveTimers();
    stopRetry();
  };

  const hasUnsaved = (): boolean => seq !== savedSeq || state === 'error' || state === 'saving';

  const onTimer = (): void => {
    stopDebounce();
    stopMaxWait();
    if (disposed) return;
    if (deps.isComposing()) {
      deferredByComposition = true;
      return;
    }
    void flushNow();
  };

  const scheduleDebounce = (): void => {
    stopDebounce();
    debounceTimer = deps.setTimeout(onTimer, DEBOUNCE_MS);
  };

  const writeDraftOf = (snap: NoteSnapshot, key: string, atSeq: number): void => {
    if (draft?.key === key) {
      draft = { key, seq: Math.max(draft.seq, atSeq) };
      return;
    }
    try {
      // tylko udany zapis jest zapamiętany — po porażce (limit) następna okazja spróbuje znowu
      if (deps.writeDraft(snap)) draft = { key, seq: atSeq };
    } catch {
      // szkic to zabezpieczenie — jego błąd (limit pamięci) nie może zatrzymać zapisu
    }
  };

  /**
   * Szkic po nieudanym zapisie migawki z chwili `atSeq`: nigdy nie nadpisuje nowszego szkicu
   * (np. z `flushSync` w trakcie zapisu). Szkic z bieżącego stanu edytora, gdy się da.
   */
  const draftAfterFailure = (snap: NoteSnapshot, key: string, atSeq: number): void => {
    const now = seq;
    if (draft !== null && draft.seq >= now) return;
    try {
      const cur = deps.read();
      writeDraftOf(cur, JSON.stringify(cur), now);
      return;
    } catch {
      // edytor niedostępny — zostaje migawka z chwili zapisu
    }
    if (draft === null || draft.seq < atSeq) writeDraftOf(snap, key, atSeq);
  };

  const scheduleRetry = (): void => {
    stopRetry();
    if (disposed) return;
    const delay = RETRY_MS[retryCount] ?? RETRY_STEADY_MS;
    retryCount += 1;
    retryTimer = deps.setTimeout(() => {
      retryTimer = undefined;
      void flushNow();
    }, delay);
  };

  const saveOnce = async (): Promise<void> => {
    const atSeq = seq;
    const myGen = generation;
    let snap: NoteSnapshot;
    let key: string;
    try {
      snap = deps.read();
      key = JSON.stringify(snap);
    } catch {
      setState('error');
      scheduleRetry();
      return;
    }
    if (key !== lastSavedKey) {
      setState('saving');
      let failed = false;
      try {
        await deps.persist(snap);
      } catch {
        failed = true;
      }
      // `markSaved` w trakcie: baza porównania jest nowsza — wynik tego zapisu nieistotny
      if (myGen !== generation) return;
      if (failed) {
        setState('error');
        draftAfterFailure(snap, key, atSeq);
        scheduleRetry();
        return;
      }
      lastSavedKey = key;
    }
    savedSeq = Math.max(savedSeq, atSeq);
    retryCount = 0;
    stopRetry();
    if (draft !== null && draft.seq <= atSeq) {
      draft = null;
      try {
        deps.clearDraft();
      } catch {
        // zostaje stary szkic — przy otwarciu `resolveDraft` go rozstrzygnie
      }
    }
    setState(seq === atSeq ? 'saved' : 'dirty');
  };

  const start = (): Promise<void> => {
    const p = saveOnce().finally(() => {
      if (running === p) running = null;
    });
    running = p;
    return p;
  };

  /** Szkic bieżącego stanu synchronicznie, gdy są niezapisane zmiany (wyjątki połykane). */
  const draftNowIfUnsaved = (): void => {
    if (!hasUnsaved()) return;
    try {
      const snap = deps.read();
      const key = JSON.stringify(snap);
      if (key !== lastSavedKey || state === 'error') writeDraftOf(snap, key, seq);
    } catch {
      // edytor niedostępny — `flush` ustawi `error`
    }
  };

  /** Zapis teraz (szeregowany) — wewnętrznie także po `dispose` (ostatni zapis). */
  function flushNow(): Promise<void> {
    clearSaveTimers();
    if (queued !== null) return queued;
    if (running === null) return start();
    const q = running.then(() => {
      queued = null;
      return start();
    });
    queued = q;
    return q;
  }

  return {
    get state() {
      return state;
    },
    change() {
      if (disposed) return;
      seq += 1;
      if (state === 'saved') setState('dirty');
      scheduleDebounce();
      maxWaitTimer ??= deps.setTimeout(onTimer, MAX_WAIT_MS);
    },
    compositionEnd() {
      if (disposed || !deferredByComposition) return;
      deferredByComposition = false;
      scheduleDebounce();
    },
    flush() {
      return disposed ? Promise.resolve() : flushNow();
    },
    flushSync() {
      if (disposed) return;
      draftNowIfUnsaved();
      void flushNow();
    },
    markSaved(s) {
      generation += 1;
      lastSavedKey = JSON.stringify(s);
      savedSeq = seq;
      retryCount = 0;
      clearAllTimers();
      setState('saved');
    },
    dispose() {
      // kolejne wywołania czekają na ten sam ostatni zapis
      if (disposing !== null) return disposing;
      // odmontowanie to wyzwalacz szkicu (Ruling 11): karta może zginąć przed końcem zapisu
      draftNowIfUnsaved();
      disposed = true;
      disposing = (async () => {
        try {
          await flushNow();
          // zapis kolejkowany w trakcie (np. `flushSync` z `pagehide`)
          while (queued !== null || running !== null) await (queued ?? running);
        } finally {
          clearAllTimers();
        }
      })();
      return disposing;
    },
  };
}

/** Docelowy obiekt `document` (tylko to, czego potrzebujemy). */
export type VisibilitySource = EventTarget & { readonly visibilityState: DocumentVisibilityState };

/**
 * `visibilitychange→hidden` i `pagehide` → `saver.flushSync()` (Ruling 11): szkic synchronicznie,
 * bo zapis IndexedDB w `pagehide` nie ma gwarancji ukończenia. Zwraca odpięcie.
 */
export function bindPageLifecycle(
  saver: Pick<NoteSaver, 'flushSync'>,
  win: EventTarget,
  doc: VisibilitySource,
): () => void {
  const onVisibility = (): void => {
    if (doc.visibilityState === 'hidden') saver.flushSync();
  };
  const onPageHide = (): void => {
    saver.flushSync();
  };
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onPageHide);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onPageHide);
  };
}
