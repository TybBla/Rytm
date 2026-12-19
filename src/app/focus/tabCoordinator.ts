/**
 * Koordynacja kart (Ruling 2–5): jedna karta urządzenia jest właścicielem sesji Fokusu —
 * ta, która trzyma blokadę Web Locks `rytm-focus-owner`. Pozostałe są obserwatorami.
 *
 * Protokół (BroadcastChannel `rytm-focus`, wiadomości walidowane Zodem, obce ignorowane):
 * - obserwator chce przejąć → `takeover { from }` i czeka w kolejce blokady;
 * - właściciel słyszy `takeover` od innej karty → woła `onLost`, zwalnia blokadę,
 *   odpowiada `released { to }`; blokadę dostaje czekający (`'handoff'`);
 * - brak blokady po `TAKEOVER_TIMEOUT_MS` (właściciel zamrożony/odrzucony) → `steal: true`
 *   (`'stolen'`); stary właściciel dostaje `AbortError` w swoim `request` → `onLost`.
 *
 * Degradacja (Ruling 5): bez `navigator.locks` karta zawsze jest właścicielem, a przejęcie
 * tylko ogłaszane kanałem (`handoff` po `released`, inaczej `stolen` po czasie); bez
 * BroadcastChannel `canTakeOver === false` (UI nie pokazuje „Przejmij tutaj”), a wywołane
 * mimo to `takeOver` po prostu kradnie po czasie.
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
]);
export type FocusMessage = z.infer<typeof FocusMessageSchema>;

export type TakeOverResult = 'handoff' | 'stolen';

export interface TabCoordinator {
  /** Id tej karty (nie urządzenia) — nadawca `takeover`. */
  readonly tabId: string;
  /**
   * Bierze blokadę, jeśli wolna (`ifAvailable`); `true` = ta karta jest właścicielem.
   * Właściciel dostaje `true` bez ponownego żądania. Błąd API → `false`. Po `close()` → `false`.
   */
  tryAcquire(): Promise<boolean>;
  /**
   * Przejmuje sesję od innej karty: `'handoff'` = żywy właściciel oddał (albo blokada była
   * wolna, albo ta karta już nią była), `'stolen'` = brak oddania w 3 s, blokada skradziona.
   * Równoległe wywołania zwracają tę samą obietnicę. Odrzuca `AbortError` po `close()`.
   */
  takeOver(): Promise<TakeOverResult>;
  /** Dobrowolne oddanie blokady (koniec sesji); bez `onLost`. Bez blokady — nic. */
  release(): void;
  /**
   * Słuchacz utraty własności nie z własnej woli (inna karta przejęła lub ukradła).
   * Wołany synchronicznie, zanim blokada zostanie oddana przy `handoff`. Zwraca odsubskrypcję.
   */
  onLost(cb: () => void): () => void;
  /** `false`, gdy brak BroadcastChannel — UI ukrywa „Przejmij tutaj” (Ruling 5). */
  readonly canTakeOver: boolean;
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
  const schedule = deps.setTimeout;
  const lostListeners = new Set<() => void>();

  let closed = false;
  /** Zwalnia trzymaną blokadę (rozstrzyga obietnicę z callbacku `request`). */
  let hold: { readonly release: () => void } | null = null;
  /** Własność bez Web Locks (Ruling 5). */
  let virtualOwner = false;
  let acquiring: Promise<boolean> | null = null;
  let pending: PendingTakeover | null = null;

  let channel: BroadcastChannel | null = null;
  if (deps.openChannel !== undefined) {
    try {
      channel = deps.openChannel(CHANNEL_NAME);
    } catch {
      channel = null;
    }
  }

  const isOwner = (): boolean => (locks === undefined ? virtualOwner : hold !== null);

  const post = (msg: FocusMessage): void => {
    try {
      channel?.postMessage(msg);
    } catch {
      // kanał zamknięty — przejmujący i tak ukradnie po czasie
    }
  };

  const notifyLost = (): void => {
    for (const cb of [...lostListeners]) cb();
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
        request = lockManager.request(LOCK_NAME, options, (lock) => {
          if (lock === null || closed) {
            resolve(false);
            return undefined;
          }
          return new Promise<void>((release) => {
            token = { release };
            hold = token;
            resolve(true);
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
    const promise = (async (): Promise<TakeOverResult> => {
      post({ type: 'takeover', from: tabId });
      schedule(() => {
        controller.abort();
      }, TAKEOVER_TIMEOUT_MS);
      try {
        // bez `ifAvailable` nie dostaniemy `false`, chyba że karta zamknięta w międzyczasie
        if (await requestHold(lockManager, { signal: controller.signal })) return 'handoff';
      } catch (err) {
        // przerwane przez close() albo inny błąd API → bez kradzieży
        if (closed || !controller.signal.aborted) throw closed ? abortError() : toError(err);
      }
      if (closed) throw abortError();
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
    virtualOwner = false;
    h?.release();
  };

  return {
    tabId,
    canTakeOver: channel !== null,
    tryAcquire,
    takeOver,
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
      release();
      lostListeners.clear();
      channel?.removeEventListener('message', onMessage);
      channel?.close();
      channel = null;
    },
  };
}
