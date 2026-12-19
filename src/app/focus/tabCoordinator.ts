/**
 * Koordynacja kart (Ruling 2–5): jedna karta urządzenia jest właścicielem sesji Fokusu —
 * ta, która trzyma blokadę Web Locks `rytm-focus-owner`. Pozostałe są obserwatorami.
 *
 * Protokół (BroadcastChannel `rytm-focus`, wiadomości walidowane Zodem, obce ignorowane):
 * - obserwator chce przejąć → `takeover { from }` i czeka w kolejce blokady;
 * - właściciel słyszy `takeover` od innej karty → woła `onLost`, zwalnia blokadę,
 *   odpowiada `released { to }`; blokadę dostaje czekający (`'handoff'`);
 * - brak blokady po `TAKEOVER_TIMEOUT_MS` (właściciel zamrożony/odrzucony) → `steal: true`
 *   (`'stolen'`); stary właściciel dostaje `AbortError` w swoim `request` → `onLost`;
 * - nowo montowana karta, która nie dostała blokady → `claim { from }` (czeka już w kolejce
 *   przez `waitForOwnership`); odpowiada tylko właściciel oznaczony `setClaimable(true)`
 *   (dostał blokadę, ale osoba jeszcze nie rozstrzygnęła pytania UC 3d) — oddaje jak przy
 *   `takeover`. Przeładowana karta przy drugiej otwartej dostaje więc pytanie z powrotem.
 *
 * Degradacja (Ruling 5): bez `navigator.locks` karta zawsze jest właścicielem, a przejęcie
 * tylko ogłaszane kanałem (`handoff` po `released`, inaczej `stolen` po czasie); bez
 * BroadcastChannel `canTakeOver === false` (UI nie pokazuje „Przejmij tutaj”), a wywołane
 * mimo to `takeOver` po prostu kradnie po czasie.
 *
 * Nazwy blokady i kanału są parametrami (`lockName`/`channelName`, domyślnie Fokusu): ten sam
 * protokół pilnuje jednej karty-pisarza notatki (`rytm-note:<id>`, Ruling 12 etapu 1e).
 *
 * Moduł nie zna sesji: blokadę bierze się tylko przy sesji `running|paused` i zwalnia po jej
 * końcu (Ruling 2), a po zdobyciu (także `'handoff'`) stan czyta się z Dexie przez
 * `recoverSession` (Ruling 3) — to robi wołający (FocusRuntime).
 */
import { z } from 'zod';

export const LOCK_NAME = 'rytm-focus-owner';
export const CHANNEL_NAME = 'rytm-focus';
export const TAKEOVER_TIMEOUT_MS = 3000;

export const FocusMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('takeover'), from: z.string() }),
  z.object({ type: z.literal('released'), to: z.string() }),
  z.object({ type: z.literal('claim'), from: z.string() }),
]);
export type FocusMessage = z.infer<typeof FocusMessageSchema>;

export type TakeOverResult = 'handoff' | 'stolen';

export interface TabCoordinator {
  /** Id tej karty (nie urządzenia) — nadawca `takeover`. */
  readonly tabId: string;
  /**
   * Bierze blokadę, jeśli wolna (`ifAvailable`); `true` = ta karta jest właścicielem.
   * Właściciel dostaje `true` bez ponownego żądania. Błąd API → `false`. Po `close()` → `false`.
   *
   * **Bez Web Locks** (Ruling 5) zawsze `true`: każda karta jest „właścicielem”. Dlatego Task 5
   * przy montowaniu z istniejącą sesją `running|paused` woła `takeOver()` (nie tylko
   * `tryAcquire`): najnowsza karta wygrywa, a starsze dostają `onLost` przez `takeover` →
   * `released`.
   */
  tryAcquire(): Promise<boolean>;
  /**
   * Przejmuje sesję od innej karty: `'handoff'` = żywy właściciel oddał (albo blokada była
   * wolna, albo ta karta już nią była), `'stolen'` = brak oddania w 3 s, blokada skradziona.
   * Równoległe wywołania zwracają tę samą obietnicę. Odrzuca `AbortError` po `close()`.
   * Najpierw czeka na trwające `tryAcquire`, a przed kradzieżą sprawdza, czy karta nie zdobyła
   * już blokady inną drogą (`waitForOwnership`) — karta nigdy nie kradnie sama od siebie.
   * `close()` w trakcie kradzieży: przyznana blokada jest od razu zwalniana, wynik `AbortError`.
   *
   * **Bez Web Locks** każda karta, która wywoła `tryAcquire`, jest właścicielem; `takeOver`
   * ogłasza przejęcie, wszyscy dotychczasowi „właściciele” wołają `onLost` i odpowiadają
   * `released` (→ `'handoff'`), a bez odpowiedzi w 3 s wynik to `'stolen'`. Task 5 woła
   * `takeOver()` przy montowaniu, gdy sesja istnieje (patrz `tryAcquire`).
   */
  takeOver(): Promise<TakeOverResult>;
  /**
   * Obserwator czeka w kolejce blokady (bez `ifAvailable`), aż właściciel ją zwolni, zamknie
   * kartę albo przeglądarka ją zabije. `true` = ta karta trzyma blokadę (zwykłe trzymanie:
   * kradzież przez inną kartę → `onLost`, `release()` oddaje). Także `true`, gdy karta zdobyła
   * własność inną drogą (`takeOver`/`tryAcquire`) w czasie czekania — wtedy kolejkowane żądanie
   * jest wycofywane. `false` bez trzymania po `signal.abort()` albo `close()`.
   * Bez Web Locks → od razu `true` (karta staje się właścicielem, Ruling 5).
   *
   * Task 5 woła to dla obserwatora, dopóki istnieje sesja `running|paused`; po `true` czyta
   * sesję z Dexie przez `recoverSession` i pokazuje pytanie UC 3d (blokada była wolna = karta
   * zamknięta/awaria, Ruling 3). Gdy sesja się skończy, przerywa czekanie `signal`.
   */
  waitForOwnership(signal: AbortSignal): Promise<boolean>;
  /**
   * Prośba nowo montowanej karty (po nieudanym `tryAcquire`, przy czekającym już
   * `waitForOwnership`): właściciel z `setClaimable(true)` oddaje blokadę (`onLost`,
   * `released`), inni ignorują. Bez kanału albo po `close()` — nic.
   */
  claim(): void;
  /**
   * `true` = ta karta trzyma blokadę „tymczasowo” (pytanie UC 3d nierozstrzygnięte) i odda ją
   * na `claim` innej karty. Domyślnie `false`; nie wpływa na `takeover`.
   */
  setClaimable(claimable: boolean): void;
  /** Dobrowolne oddanie blokady (koniec sesji); bez `onLost`. Bez blokady — nic. */
  release(): void;
  /**
   * Słuchacz utraty własności nie z własnej woli (inna karta przejęła lub ukradła).
   * Wołany synchronicznie, zanim blokada zostanie oddana przy `handoff`. Zwraca odsubskrypcję.
   */
  onLost(cb: () => void): () => void;
  /** `false`, gdy brak BroadcastChannel — UI ukrywa „Przejmij tutaj” (Ruling 5). */
  readonly canTakeOver: boolean;
  /**
   * `true`, gdy własność gwarantuje Web Locks; `false` = degradacja z Ruling 5 (`tryAcquire`
   * zawsze `true`), więc przy montowaniu z istniejącą sesją trzeba wołać `takeOver()`.
   */
  readonly usesLocks: boolean;
  /** Odmontowanie: zwalnia blokadę, zamyka kanał, przerywa trwające `takeOver`. Idempotentne. */
  close(): void;
}

export interface TabCoordinatorDeps {
  /** `navigator.locks` albo `undefined` (brak API). */
  locks: LockManager | undefined;
  /** `(name) => new BroadcastChannel(name)` albo `undefined` (brak API). */
  openChannel: ((name: string) => BroadcastChannel) | undefined;
  tabId: string;
  setTimeout: typeof setTimeout;
  /** Nazwa blokady Web Locks; domyślnie `LOCK_NAME` (Fokus). Notatki: `rytm-note:<id>`. */
  lockName?: string;
  /** Nazwa kanału BroadcastChannel; domyślnie `CHANNEL_NAME` (Fokus). */
  channelName?: string;
  /**
   * Błąd rzucony przez słuchacza `onLost` (izolowany: nie blokuje zwolnienia ani `released`).
   * Domyślnie rzucany ponownie w `queueMicrotask` (trafia do `window.onerror`).
   */
  onError?: (err: unknown) => void;
}

interface PendingTakeover {
  readonly promise: Promise<TakeOverResult>;
  readonly abort: () => void;
  /** Wiadomość `released` do tej karty (znaczenie tylko bez Web Locks). */
  readonly onReleased: () => void;
}

const abortError = (): DOMException => new DOMException('Coordinator closed', 'AbortError');
const toError = (err: unknown): Error => (err instanceof Error ? err : new Error(String(err)));

export function createTabCoordinator(deps: TabCoordinatorDeps): TabCoordinator {
  const { locks, tabId } = deps;
  const lockName = deps.lockName ?? LOCK_NAME;
  const channelName = deps.channelName ?? CHANNEL_NAME;
  const schedule = deps.setTimeout;
  const lostListeners = new Set<() => void>();
  const reportError =
    deps.onError ??
    ((err: unknown) => {
      queueMicrotask(() => {
        throw err;
      });
    });
  /** Wołane, gdy karta zdobyła blokadę dowolną drogą — kończy inne oczekujące żądania. */
  const gainedListeners = new Set<() => void>();
  /** Kontrolery oczekujących `waitForOwnership` — przerywane w `close()`. */
  const waiters = new Set<AbortController>();

  let closed = false;
  /** Zwalnia trzymaną blokadę (rozstrzyga obietnicę z callbacku `request`). */
  let hold: { readonly release: () => void } | null = null;
  /** Własność bez Web Locks (Ruling 5). */
  let virtualOwner = false;
  let acquiring: Promise<boolean> | null = null;
  let pending: PendingTakeover | null = null;
  let claimable = false;

  let channel: BroadcastChannel | null = null;
  if (deps.openChannel !== undefined) {
    try {
      channel = deps.openChannel(channelName);
    } catch {
      channel = null;
    }
  }

  /** Funkcja, nie zmienna: TS zawęża `closed` w funkcjach async mimo zmian po `await`. */
  const isClosed = (): boolean => closed;
  const isOwner = (): boolean => (locks === undefined ? virtualOwner : hold !== null);

  const post = (msg: FocusMessage): void => {
    try {
      channel?.postMessage(msg);
    } catch {
      // kanał zamknięty — przejmujący i tak ukradnie po czasie
    }
  };

  const notifyLost = (): void => {
    for (const cb of [...lostListeners]) {
      try {
        cb();
      } catch (err) {
        reportError(err);
      }
    }
  };

  const notifyGained = (): void => {
    for (const cb of [...gainedListeners]) cb();
  };

  /**
   * Żąda blokady i trzyma ją do `release`. `true` = przyznana, `false` = zajęta (`ifAvailable`)
   * albo karta zamknięta w międzyczasie; odrzuca, gdy żądanie przerwano przed przyznaniem.
   * Odrzucenie po przyznaniu (steal z innej karty) → `onLost`.
   */
  const requestHold = (lockManager: LockManager, options: LockOptions): Promise<boolean> =>
    new Promise<boolean>((resolve, reject) => {
      let token: { readonly release: () => void } | null = null;
      let request: Promise<unknown>;
      try {
        request = lockManager.request(lockName, options, (lock) => {
          if (lock === null || closed) {
            resolve(false);
            return undefined;
          }
          return new Promise<void>((release) => {
            token = { release };
            hold = token;
            resolve(true);
            notifyGained();
          });
        });
      } catch (err) {
        reject(toError(err));
        return;
      }
      request.then(
        () => undefined,
        (err: unknown) => {
          if (token === null) {
            reject(toError(err));
            return;
          }
          if (hold === token) {
            hold = null;
            notifyLost();
          }
        },
      );
    });

  const yieldTo = (to: string): void => {
    const h = hold;
    hold = null;
    claimable = false;
    virtualOwner = false;
    notifyLost();
    h?.release();
    post({ type: 'released', to });
  };

  const onMessage = (ev: MessageEvent): void => {
    if (closed) return;
    const parsed = FocusMessageSchema.safeParse(ev.data);
    if (!parsed.success) return;
    const msg = parsed.data;
    if (msg.type === 'takeover') {
      if (msg.from === tabId || !isOwner()) return;
      yieldTo(msg.from);
    } else if (msg.type === 'claim') {
      if (msg.from === tabId || !isOwner() || !claimable) return;
      yieldTo(msg.from);
    } else if (msg.to === tabId) {
      pending?.onReleased();
    }
  };
  channel?.addEventListener('message', onMessage);

  const tryAcquire = (): Promise<boolean> => {
    if (closed) return Promise.resolve(false);
    if (isOwner()) return Promise.resolve(true);
    if (locks === undefined) {
      virtualOwner = true;
      return Promise.resolve(true);
    }
    acquiring ??= requestHold(locks, { ifAvailable: true })
      .catch(() => false)
      .finally(() => {
        acquiring = null;
      });
    return acquiring;
  };

  const takeOverWithLocks = (lockManager: LockManager): PendingTakeover => {
    const controller = new AbortController();
    // własność zdobyta inną drogą (waitForOwnership) → wycofaj kolejkowane żądanie
    const onGained = (): void => {
      controller.abort();
    };
    const promise = (async (): Promise<TakeOverResult> => {
      // trwające tryAcquire mogło już dać blokadę — nie kolejkuj się za samym sobą
      if (acquiring !== null) await acquiring;
      if (closed) throw abortError();
      if (isOwner()) return 'handoff';
      gainedListeners.add(onGained);
      post({ type: 'takeover', from: tabId });
      schedule(() => {
        controller.abort();
      }, TAKEOVER_TIMEOUT_MS);
      try {
        // bez `ifAvailable` nie dostaniemy `false`, chyba że karta zamknięta w międzyczasie
        if (await requestHold(lockManager, { signal: controller.signal })) return 'handoff';
      } catch (err) {
        // przerwane przez close() albo inny błąd API → bez kradzieży
        if (isClosed() || !controller.signal.aborted) {
          throw isClosed() ? abortError() : toError(err);
        }
      } finally {
        gainedListeners.delete(onGained);
      }
      if (isClosed()) throw abortError();
      if (isOwner()) return 'handoff'; // zdobyta przez waitForOwnership — nie kradnij od siebie
      // close() w trakcie kradzieży: callback widzi `closed`, oddaje blokadę od razu → false
      if (await requestHold(lockManager, { steal: true })) return 'stolen';
      throw abortError();
    })();
    return {
      promise,
      abort: () => {
        controller.abort();
      },
      onReleased: () => undefined,
    };
  };

  const waitForOwnership = async (signal: AbortSignal): Promise<boolean> => {
    if (closed || signal.aborted) return false;
    if (isOwner()) return true;
    if (locks === undefined) {
      virtualOwner = true;
      return true;
    }
    const controller = new AbortController();
    const onAbort = (): void => {
      controller.abort();
    };
    const state = { gained: false };
    const onGained = (): void => {
      state.gained = true;
      controller.abort();
    };
    signal.addEventListener('abort', onAbort);
    waiters.add(controller);
    gainedListeners.add(onGained);
    try {
      return await requestHold(locks, { signal: controller.signal });
    } catch {
      return state.gained && !isClosed() && isOwner();
    } finally {
      signal.removeEventListener('abort', onAbort);
      waiters.delete(controller);
      gainedListeners.delete(onGained);
    }
  };

  const takeOverWithoutLocks = (): PendingTakeover => {
    let settle: (r: TakeOverResult | null) => void = () => undefined;
    const promise = new Promise<TakeOverResult>((resolve, reject) => {
      let done = false;
      settle = (r) => {
        if (done) return;
        done = true;
        if (r === null) {
          reject(abortError());
          return;
        }
        virtualOwner = true;
        resolve(r);
      };
    });
    post({ type: 'takeover', from: tabId });
    schedule(() => {
      settle('stolen');
    }, TAKEOVER_TIMEOUT_MS);
    return {
      promise,
      abort: () => {
        settle(null);
      },
      onReleased: () => {
        settle('handoff');
      },
    };
  };

  const takeOver = (): Promise<TakeOverResult> => {
    if (closed) return Promise.reject(abortError());
    if (pending !== null) return pending.promise;
    if (isOwner()) return Promise.resolve('handoff');
    const p = locks === undefined ? takeOverWithoutLocks() : takeOverWithLocks(locks);
    pending = p;
    const clear = (): void => {
      if (pending === p) pending = null;
    };
    p.promise.then(clear, clear);
    return p.promise;
  };

  const release = (): void => {
    const h = hold;
    hold = null;
    claimable = false;
    virtualOwner = false;
    h?.release();
  };

  return {
    tabId,
    canTakeOver: channel !== null,
    usesLocks: locks !== undefined,
    tryAcquire,
    takeOver,
    claim() {
      if (!closed) post({ type: 'claim', from: tabId });
    },
    setClaimable(v) {
      claimable = v;
    },
    waitForOwnership,
    release,
    onLost(cb) {
      lostListeners.add(cb);
      return () => {
        lostListeners.delete(cb);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      pending?.abort();
      for (const w of [...waiters]) w.abort();
      release();
      lostListeners.clear();
      channel?.removeEventListener('message', onMessage);
      channel?.close();
      channel = null;
    },
  };
}
