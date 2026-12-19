/**
 * Niewidoczny silnik sesji Fokusu, montowany w `AppLayout` (Ruling 6), więc sesja trwa także
 * na innych ekranach. Rekord Dexie jest jedynym stanem (Ruling 1): tyknięcia liczone w pamięci,
 * zapis tylko przy zmianie `status`/`clockSuspect` (`needsPersist`) i przy każdej komendzie.
 *
 * Własność karty (Ruling 2–5) przez `TabCoordinator`:
 * - montaż z sesją `running|paused`: `tryAcquire()` → `true` = blokada była wolna (zamknięta
 *   karta, przeładowanie, awaria) → `recoverSession` → koniec bez pytania albo `deciding`
 *   (UC 3d); `false` → `observer` i `waitForOwnership` do zwolnienia blokady;
 * - bez Web Locks montaż woła `takeOver()` (najnowsza karta wygrywa): `handoff` = żywa karta
 *   oddała → `owner` bez pytania, `stolen` = nikt nie odpowiedział → jak wolna blokada;
 * - „Przejmij tutaj” (`takeOver`) → `recoverSession`, przebazowany stan zapisany, `owner`;
 * - `onLost` (synchronicznie, przed oddaniem blokady) → tylko zmiana roli i wyłączenie
 *   tyknięć/strażnika/Wake Lock; żadnych zapisów. Operacje w toku sprawdzają `lostGen`.
 *
 * Wszystkie operacje na sesji idą przez jedną kolejkę (`run`), więc tyknięcie, komenda
 * i zdarzenie strażnika nigdy nie przeplatają się na tym samym rekordzie. Czas zdarzeń
 * (`at`) jest brany w chwili zdarzenia, nie w chwili wykonania z kolejki.
 */
import { useEffect, useRef } from 'react';
import { useRepos, useActiveSession, useSettings } from '@/app/hooks';
import { formatClock } from '@/app/format';
import { newId } from '@/data/meta';
import type { Repositories } from '@/data/repositories';
import type { FocusSession, Settings } from '@/data/schemas';
import type { Absence, AbsenceEvent } from '@/domain/distraction';
import {
  EXTEND_MS,
  GUARD_IDLE,
  canExtend,
  clipAbsence,
  guardReduce,
  isValidSessionMin,
  needsPersist,
  withLocalPerf,
  type GuardState,
  type PerfMark,
} from '@/domain/focus';
import {
  applyCommand,
  recoverSession,
  remainingMs,
  type SessionCommand,
  type SessionState,
} from '@/domain/session';
import { i18n } from '@/i18n';
import { BREAK_KEY, clearBreak, peekBreak, startBreak as saveBreak } from './breakTimer';
import { getDeviceId } from './deviceId';
import {
  nextFocusSeq,
  registerFocusController,
  setFocusView,
  useFocusStore,
  type FocusController,
  type FocusRole,
} from './store';
import { createTabCoordinator, type TabCoordinator } from './tabCoordinator';

/**
 * Punkt podpięcia powiadomień (Task 6). Wołane najwyżej raz na sesję: tylko przy końcu
 * czasu (nie przy „Skończone”/„Przerywam” ani przy końcu wykrytym po przeładowaniu), gdy
 * karta była ukryta w chwili `endedAt` (Ruling 18; iOS: wykryte dopiero po powrocie, Ruling 21).
 */
export interface Notifier {
  sessionEnded(session: FocusSession): void;
  /** Koniec przerwy (Task 9), gdy karta była ukryta; `tag` zapobiega dublom między kartami. */
  breakEnded?(): void;
}

/** Dźwięk końca (Task 6): `unlock` w geście (Start/Wznów), `play` przy końcu czasu, gdy `soundOn`. */
export interface Chime {
  unlock(): void;
  play(): void;
}

/** Podzbiór `navigator.wakeLock` (Ruling 23). */
export interface WakeLockSentinelLike {
  release(): Promise<void>;
  /** Przeglądarka zwalnia blokadę sama (ukrycie karty, oszczędzanie baterii). */
  addEventListener?(type: 'release', listener: () => void): void;
}

/** Podzbiór `navigator.wakeLock` (Ruling 23). */
export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface FocusRuntimeDeps {
  /** Wstrzyknięty koordynator nie jest zamykany przy odmontowaniu (tylko `release`). */
  coordinator?: TabCoordinator;
  notifier?: Notifier;
  chime?: Chime;
  /** `performance.now()` — tylko do wykrywania skoków zegara. */
  perf?: () => number;
  /** `null` = brak API. */
  wakeLock?: WakeLockLike | null;
  /** Błędy operacji w tle (zapis tyknięcia, strażnik). Domyślnie `console.error`. */
  onError?: (err: unknown) => void;
  /** Przechowanie przerwy (`breakTimer.ts`). Domyślnie `localStorage`. */
  storage?: StorageLike;
  /** Web Locks do rozstrzygnięcia końca przerwy między kartami; `null` = brak API. */
  locks?: Pick<LockManager, 'request'> | null;
  /** Jak długo zwycięska karta trzyma blokadę końca przerwy (domyślnie 1,5 s). */
  breakLockHoldMs?: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const SECOND_MS = 1000;
/** Blokada końca przerwy (dźwięk i powiadomienie w jednej karcie). */
const BREAK_LOCK = 'rytm-break-end';
/**
 * Zwycięzca trzyma blokadę chwilę po usunięciu wpisu: zapis `localStorage` dociera do innych
 * procesów asynchronicznie, więc przegrany nie może dostać blokady, zanim zobaczy usunięcie.
 */
const BREAK_LOCK_HOLD_MS = 1500;
const ONE_MINUTE_MS = 60_000;
const DEFAULT_GRACE_S = 10;

const NOOP_NOTIFIER: Notifier = { sessionEnded: () => undefined };
const NOOP_CHIME: Chime = { unlock: () => undefined, play: () => undefined };

const isActiveStatus = (s: Pick<SessionState, 'status'>): boolean =>
  s.status === 'running' || s.status === 'paused';
const isTerminal = (s: Pick<SessionState, 'status'>): boolean => !isActiveStatus(s);

type EndKind = 'timeout' | 'command' | 'recovered';
type Announce = 'paused' | 'resumed' | 'oneMinute' | 'ended';

function announceText(key: Announce): string {
  switch (key) {
    case 'paused':
      return i18n.t('focus.announce.paused');
    case 'resumed':
      return i18n.t('focus.announce.resumed');
    case 'oneMinute':
      return i18n.t('focus.announce.oneMinute');
    case 'ended':
      return i18n.t('focus.announce.ended');
  }
}

function defaultWakeLock(): WakeLockLike | null {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator ? navigator.wakeLock : null;
}

function defaultCoordinator(): TabCoordinator {
  return createTabCoordinator({
    locks: typeof navigator !== 'undefined' && 'locks' in navigator ? navigator.locks : undefined,
    openChannel:
      typeof BroadcastChannel === 'undefined'
        ? undefined
        : (name: string) => new BroadcastChannel(name),
    tabId: newId(),
    setTimeout: globalThis.setTimeout.bind(globalThis),
  });
}

/** `localStorage` dostępny leniwie: sam dostęp do globalnej może rzucić (tryb prywatny). */
const lazyStorage: StorageLike = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => {
    localStorage.setItem(k, v);
  },
  removeItem: (k) => {
    localStorage.removeItem(k);
  },
};

const isAbortError = (err: unknown): boolean =>
  err instanceof DOMException && err.name === 'AbortError';

/** Silnik bez Reacta; komponent tylko podaje mu sesję z `useLiveQuery` i ustawienia. */
export class FocusEngine implements FocusController {
  private readonly repos: Repositories;
  private readonly c: TabCoordinator;
  private readonly ownsCoordinator: boolean;
  private readonly notifier: Notifier;
  private readonly chime: Chime;
  private readonly perf: () => number;
  private readonly wakeLock: WakeLockLike | null;
  private readonly onError: (err: unknown) => void;
  private readonly storage: StorageLike;
  private readonly locks: Pick<LockManager, 'request'> | null;
  private readonly breakLockHoldMs: number;

  private role: FocusRole = 'none';
  /** Rekord sesji tej karty (owner/deciding) albo ostatnio widziany (observer). */
  private record: FocusSession | null = null;
  /** perf przy ostatnim wznowieniu zapisanym przez tę stronę (Ruling 1, `withLocalPerf`). */
  private mark: PerfMark | null = null;
  private guard: GuardState = GUARD_IDLE;
  /** Początek bieżącego ukrycia karty (niezależnie od roli) — „ukryta w chwili końca”. */
  private hiddenSince: number | null = null;
  private titleDone = false;
  private minuteAnnounced: string | null = null;
  /** Zwiększany przy każdym `onLost`; operacje w toku porzucają wynik po zmianie. */
  private lostGen = 0;
  private acquiring = false;
  private disposed = false;
  private chain: Promise<unknown> = Promise.resolve();
  private interval: ReturnType<typeof setInterval> | null = null;
  private wake: WakeLockSentinelLike | null = null;
  private wakePending = false;
  private waitCtrl: AbortController | null = null;
  private graceMs = DEFAULT_GRACE_S * SECOND_MS;
  private soundOn = true;
  private originalTitle = '';
  private unsubscribeLost: () => void = () => undefined;
  /** Trwająca przerwa (Ruling 25); źródłem jest storage, to kopia do tyknięć. */
  private breakEndsAt: number | null = null;
  private breakEnding = false;
  /** Trwające trzymania blokady końca przerwy — `dispose()` je kończy. */
  private readonly breakHolds = new Set<() => void>();

  constructor(repos: Repositories, deps: FocusRuntimeDeps = {}) {
    this.repos = repos;
    this.ownsCoordinator = deps.coordinator === undefined;
    this.c = deps.coordinator ?? defaultCoordinator();
    this.notifier = deps.notifier ?? NOOP_NOTIFIER;
    this.chime = deps.chime ?? NOOP_CHIME;
    this.perf = deps.perf ?? (() => performance.now());
    this.wakeLock = deps.wakeLock === undefined ? defaultWakeLock() : deps.wakeLock;
    this.onError =
      deps.onError ??
      ((err: unknown) => {
        console.error(err);
      });
    this.storage = deps.storage ?? lazyStorage;
    this.breakLockHoldMs = deps.breakLockHoldMs ?? BREAK_LOCK_HOLD_MS;
    this.locks =
      deps.locks !== undefined
        ? deps.locks
        : typeof navigator !== 'undefined' && 'locks' in navigator
          ? navigator.locks
          : null;
  }

  // ---------- cykl życia ----------

  mount(): void {
    this.originalTitle = document.title;
    this.unsubscribeLost = this.c.onLost(this.handleLost);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('focus', this.onFocus);
    window.addEventListener('pageshow', this.onPageShow);
    window.addEventListener('storage', this.onStorage);
    setFocusView({ canTakeOver: this.c.canTakeOver });
    this.syncBreak();
  }

  dispose(): void {
    if (this.isDisposed()) return;
    this.disposed = true;
    this.stopInterval();
    this.releaseWake();
    this.abortWait();
    for (const end of [...this.breakHolds]) end();
    this.unsubscribeLost();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('focus', this.onFocus);
    window.removeEventListener('pageshow', this.onPageShow);
    window.removeEventListener('storage', this.onStorage);
    if (this.ownsCoordinator) this.c.close();
    else this.c.release();
    document.title = this.originalTitle;
    setFocusView({ role: 'none', sessionId: null, pendingDistraction: null, breakEndsAt: null });
  }

  setSettings(s: Settings | undefined): void {
    this.graceMs = (s?.graceSeconds ?? DEFAULT_GRACE_S) * SECOND_MS;
    this.soundOn = s?.soundOn ?? true;
  }

  /** Wynik `useActiveSession` (`null` = brak sesji `running|paused`). */
  onActive(rec: FocusSession | null): void {
    if (this.isDisposed()) return;
    if (rec === null) {
      this.runSafe(() => this.onNoActive());
      return;
    }
    if (this.roleNow() === 'observer') {
      this.record = rec;
      setFocusView({ sessionId: rec.id });
      this.startWait();
    } else if (this.roleNow() === 'none' && !this.acquiring) {
      void this.acquire();
    }
  }

  // ---------- kolejka ----------

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn);
    this.chain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  private runSafe(fn: () => Promise<void>): void {
    this.run(fn).catch((err: unknown) => {
      if (!this.isDisposed()) this.onError(err);
    });
  }

  /** Metody, nie pola: TS zawęża pola klasy także po `await`, a te zmieniają się w tle. */
  private roleNow(): FocusRole {
    return this.role;
  }

  private isDisposed(): boolean {
    return this.disposed;
  }

  private lost(gen: number): boolean {
    return this.isDisposed() || gen !== this.lostGen;
  }

  // ---------- rola i efekty ----------

  private setRole(role: FocusRole): void {
    this.role = role;
    // nierozstrzygnięte pytanie UC 3d oddajemy nowo montowanej karcie (`claim`, I1)
    this.c.setClaimable(role === 'deciding');
    const sessionId = role === 'none' ? null : (this.record?.id ?? null);
    setFocusView({ role, sessionId });
    this.syncEffects();
  }

  private announce(key: Announce): void {
    setFocusView({ announcement: { text: announceText(key), seq: nextFocusSeq() } });
  }

  private controls(): boolean {
    return this.roleNow() === 'owner' || this.roleNow() === 'deciding';
  }

  private syncEffects(now: number = Date.now()): void {
    if (this.isDisposed()) return;
    const ticking =
      (this.controls() && this.record?.status === 'running') || this.breakEndsAt !== null;
    if (ticking && this.interval === null) {
      this.interval = setInterval(() => {
        this.runSafe(() => this.check());
      }, SECOND_MS);
    } else if (!ticking) {
      this.stopInterval();
    }
    this.syncWakeLock();
    this.updateTitle(now);
  }

  private stopInterval(): void {
    if (this.interval !== null) clearInterval(this.interval);
    this.interval = null;
  }

  private updateTitle(now: number): void {
    if (this.isDisposed()) return;
    const rec = this.record;
    if (this.titleDone) document.title = i18n.t('focus.titleDone');
    else if (this.controls() && rec !== null && isActiveStatus(rec)) {
      document.title = `${formatClock(remainingMs(rec, now))} · Rytm`;
    } else document.title = this.originalTitle;
  }

  private syncWakeLock(): void {
    const api = this.wakeLock;
    const want =
      !this.isDisposed() &&
      this.roleNow() === 'owner' &&
      this.record?.status === 'running' &&
      document.visibilityState === 'visible';
    if (api === null || !want) {
      this.releaseWake();
      return;
    }
    if (this.wake !== null || this.wakePending) return;
    this.wakePending = true;
    let request: Promise<WakeLockSentinelLike>;
    try {
      request = api.request('screen');
    } catch {
      this.wakePending = false;
      return;
    }
    request.then(
      (sentinel) => {
        this.wakePending = false;
        this.wake = sentinel;
        // zwolnienie przez przeglądarkę → zapomnij, następne syncWakeLock (tyknięcie) ponowi
        try {
          sentinel.addEventListener?.('release', () => {
            if (this.wake === sentinel) this.wake = null;
          });
        } catch {
          // brak zdarzeń — ponowienie i tak po powrocie karty
        }
        // stan mógł się zmienić w trakcie żądania (pauza, ukrycie) → zwolnij od razu
        this.syncWakeLock();
      },
      () => {
        this.wakePending = false;
      },
    );
  }

  private releaseWake(): void {
    const s = this.wake;
    this.wake = null;
    if (s === null) return;
    try {
      s.release().catch(() => undefined);
    } catch {
      // brak API / już zwolniony
    }
  }

  // ---------- własność ----------

  /** Montaż (albo pojawienie się sesji) przy roli `none`, a także `pageshow` z bfcache. */
  private async acquire(): Promise<void> {
    if (this.isDisposed() || this.acquiring) return;
    this.acquiring = true;
    const gen = this.lostGen;
    try {
      if (!this.c.usesLocks) {
        let result: 'handoff' | 'stolen';
        try {
          result = await this.c.takeOver();
        } catch (err) {
          if (!isAbortError(err)) throw err;
          return;
        }
        await this.run(() => this.adopt(result === 'handoff' ? 'live' : 'free', gen));
        return;
      }
      const ok = await this.c.tryAcquire();
      if (ok) {
        await this.run(() => this.adopt('free', gen));
        return;
      }
      await this.run(async () => {
        const [cur] = await this.repos.sessions.active();
        if (this.isDisposed() || this.roleNow() !== 'none' || cur === undefined) return;
        this.record = cur;
        this.setRole('observer');
        this.startWait();
        // Przeładowana karta przy drugiej otwartej: blokadę mogła dostać ukryta karta, która
        // jeszcze tylko pyta „Wznów / Zakończ” — prosimy ją o oddanie (żywy właściciel ignoruje).
        // Najpierw czekanie w kolejce (wyżej), potem prośba: oddana blokada trafia do nas.
        this.c.claim();
      });
    } catch (err) {
      if (!this.isDisposed()) this.onError(err);
    } finally {
      this.acquiring = false;
    }
  }

  /** Obserwator czeka w kolejce blokady (tylko z Web Locks — bez nich nie wykryje śmierci właściciela). */
  private startWait(): void {
    if (this.isDisposed() || !this.c.usesLocks || this.waitCtrl !== null) return;
    const ctrl = new AbortController();
    this.waitCtrl = ctrl;
    const gen = this.lostGen;
    this.c.waitForOwnership(ctrl.signal).then(
      (ok) => {
        if (this.waitCtrl === ctrl) this.waitCtrl = null;
        if (!ok || ctrl.signal.aborted || this.isDisposed()) return;
        // Blokada była wolna (właściciel zamknięty/zabity albo skończył sesję) → UC 3d. Od razu
        // „do oddania”: `claim` przeładowanej karty może przyjść, zanim `adopt` ustawi `deciding`.
        if (this.roleNow() === 'observer') this.c.setClaimable(true);
        this.runSafe(() => this.adopt('free', gen));
      },
      (err: unknown) => {
        if (this.waitCtrl === ctrl) this.waitCtrl = null;
        if (!this.isDisposed()) this.onError(err);
      },
    );
  }

  private abortWait(): void {
    this.waitCtrl?.abort();
    this.waitCtrl = null;
  }

  /**
   * Karta ma blokadę: stan z Dexie przez `recoverSession` (perf z innej strony nigdy nie jest
   * używany). `free` = blokada była wolna → pytanie UC 3d; `live` = żywa karta oddała →
   * `running` liczy dalej bez pytania (zapis przebazowanego stanu), `paused` zostaje.
   */
  private async adopt(mode: 'free' | 'live', gen: number): Promise<void> {
    if (this.lost(gen) || (this.roleNow() !== 'none' && this.roleNow() !== 'observer')) return;
    const prevId = this.record?.id ?? null;
    const [cur] = await this.repos.sessions.active();
    if (this.lost(gen)) return;
    this.abortWait();
    if (cur === undefined) {
      // sesja skończyła się w międzyczasie — blokada niepotrzebna (Ruling 2)
      this.c.release();
      await this.noteEndedElsewhere(prevId);
      this.record = null;
      this.setRole('none');
      return;
    }
    this.record = cur;
    this.mark = null;
    const now = Date.now();
    const r = recoverSession(cur, now, this.perf());
    if (!('needsDecision' in r)) {
      await this.finishSession(r, 'recovered', gen);
      return;
    }
    if (mode === 'free') {
      this.setRole('deciding');
      return;
    }
    if (r.state.status === 'running' && !(await this.save(cur, r.state, now, gen))) return;
    this.guard = GUARD_IDLE;
    this.setRole('owner');
  }

  /** Synchronicznie, zanim blokada zostanie oddana: bez zapisów, tylko rola i efekty. */
  private readonly handleLost = (): void => {
    this.lostGen++;
    if (this.isDisposed()) return;
    this.mark = null;
    this.guard = GUARD_IDLE;
    this.stopInterval();
    this.releaseWake();
    setFocusView({ pendingDistraction: null });
    this.setRole(this.record === null ? 'none' : 'observer');
    // ponowne czekanie na blokadę dopiero po oddaniu (kolejka = po bieżącym zadaniu)
    this.runSafe(async () => {
      if (this.roleNow() === 'observer') this.startWait();
      return Promise.resolve();
    });
  };

  private async onNoActive(): Promise<void> {
    if (this.roleNow() === 'none') return;
    // wynik live query mógł się spóźnić względem naszego zapisu — sprawdź bazę
    const [cur] = await this.repos.sessions.active();
    if (this.isDisposed() || cur !== undefined || this.roleNow() === 'none') return;
    const prevId = this.record?.id ?? null;
    if (this.roleNow() === 'observer') await this.noteEndedElsewhere(prevId);
    this.abortWait();
    if (this.controls()) this.c.release();
    this.record = null;
    this.mark = null;
    this.guard = GUARD_IDLE;
    setFocusView({ pendingDistraction: null });
    this.setRole('none');
  }

  /** Sesja zakończona w innej karcie → podsumowanie także tutaj (Review Focus 2). */
  private async noteEndedElsewhere(id: string | null): Promise<void> {
    if (id === null) return;
    const s = await this.repos.sessions.get(id);
    if (s !== undefined && isTerminal(s)) setFocusView({ ended: { id, seq: nextFocusSeq() } });
  }

  // ---------- zapis ----------

  /**
   * Zapis stanu w toku z compare-and-set względem `base` (rekord, na którym oparto `next`).
   * `false`, gdy karta straciła własność albo zapis był w konflikcie (inna karta zapisała).
   */
  private async save(
    base: FocusSession,
    next: SessionState,
    now: number,
    gen: number,
  ): Promise<boolean> {
    const res = await this.repos.sessions.saveState(base.id, next, now, base);
    if (this.lost(gen)) return false;
    if (res.conflict) {
      await this.onConflict(res.current);
      return false;
    }
    const saved = res.session;
    this.record = saved;
    this.mark =
      saved.status === 'running' && next.lastResumeEpoch !== null && next.lastResumePerf !== null
        ? { epoch: next.lastResumeEpoch, perf: next.lastResumePerf }
        : null;
    return true;
  }

  private async finishSession(state: SessionState, kind: EndKind, gen: number): Promise<void> {
    const rec = this.record;
    if (rec === null) return;
    const res = await this.repos.sessions.end(rec.id, state, Date.now(), rec);
    if (this.lost(gen)) return;
    if (res.conflict) {
      await this.onConflict(res.current);
      return;
    }
    await this.concludeEnded(res.session, !res.alreadyEnded && kind === 'timeout');
  }

  /**
   * Zapis odrzucony (compare-and-set): inna karta zapisała sesję po naszym odczycie — np. ta
   * karta była zamrożona, a blokadę ukradziono, zanim dotarło `onLost`, albo tryb bez Web Locks.
   * Traktujemy to jak utratę własności: zakończona → sprzątanie bez efektów, w toku → obserwator.
   */
  private async onConflict(current: FocusSession): Promise<void> {
    if (isTerminal(current)) {
      await this.concludeEnded(current, false);
      return;
    }
    this.record = current;
    this.c.release();
    this.handleLost();
  }

  /** Koniec sesji: nieobecność w toku przycięta do `endedAt`, efekty, zwolnienie blokady. */
  private async concludeEnded(session: FocusSession, effects: boolean): Promise<void> {
    const endedAt = session.endedAt ?? Date.now();
    const hiddenAtEnd =
      document.visibilityState === 'hidden' ||
      (this.hiddenSince !== null && this.hiddenSince <= endedAt);
    this.record = session;
    this.mark = null;
    setFocusView({ pendingDistraction: null });
    const since = this.guard.since;
    this.guard = GUARD_IDLE;
    if (since !== null) await this.recordAbsence({ at: since, durationMs: endedAt - since });
    if (this.isDisposed()) return;
    if (effects) {
      try {
        if (this.soundOn) this.chime.play();
        if (hiddenAtEnd) this.notifier.sessionEnded(session);
      } catch (err) {
        this.onError(err);
      }
      if (document.visibilityState === 'hidden') this.titleDone = true;
    }
    this.announce('ended');
    setFocusView({ ended: { id: session.id, seq: nextFocusSeq() }, pendingDistraction: null });
    this.c.release();
    this.record = null;
    this.setRole('none');
  }

  // ---------- tyknięcie ----------

  private async check(): Promise<void> {
    const rec = this.record;
    const now = Date.now();
    await this.checkBreak(now);
    if (this.isDisposed() || !this.controls() || rec === null || rec.status !== 'running') {
      this.updateTitle(now);
      return;
    }
    const gen = this.lostGen;
    const base = withLocalPerf(rec, this.mark);
    const next = applyCommand(base, { type: 'tick', now, perf: this.perf() });
    if (isTerminal(next)) {
      await this.finishSession(next, 'timeout', gen);
      return;
    }
    if (needsPersist(base, next) && !(await this.save(rec, next, now, gen))) return;
    if (this.roleNow() === 'owner') this.maybeAnnounceMinute(next, now);
    this.syncWakeLock();
    this.updateTitle(now);
  }

  private maybeAnnounceMinute(s: SessionState, now: number): void {
    const id = this.record?.id;
    if (id === undefined) return;
    const key = `${id}:${String(s.plannedMs)}`;
    const left = remainingMs(s, now);
    if (left > 0 && left <= ONE_MINUTE_MS && this.minuteAnnounced !== key) {
      this.minuteAnnounced = key;
      this.announce('oneMinute');
    }
  }

  // ---------- strażnik ----------

  private readonly onVisibility = (): void => {
    const at = Date.now();
    if (document.visibilityState === 'hidden') {
      this.runSafe(async () => {
        this.hiddenSince ??= at;
        await this.foldGuard({ kind: 'hidden', at });
        this.syncEffects();
      });
      return;
    }
    this.runSafe(async () => {
      await this.check(); // najpierw koniec czasu (endedAt przycina nieobecność)
      this.hiddenSince = null;
      this.titleDone = false;
      await this.foldGuard({ kind: 'visible', at });
      this.syncEffects();
    });
    this.claimIfNoLocks();
  };

  private readonly onBlur = (): void => {
    const at = Date.now();
    this.runSafe(() => this.foldGuard({ kind: 'blur', at }));
  };

  private readonly onFocus = (): void => {
    const at = Date.now();
    this.runSafe(async () => {
      await this.check();
      await this.foldGuard({ kind: 'focus', at });
    });
    this.claimIfNoLocks();
  };

  /**
   * Bez Web Locks obserwator nie dowie się o śmierci właściciela, więc sesję przejmuje karta,
   * do której wraca osoba (focus / widoczna): `takeOver()` ogłasza przejęcie, poprzedni
   * „właściciel” oddaje (`handoff`) → `owner` bez pytania.
   */
  private claimIfNoLocks(): void {
    if (this.c.usesLocks || this.roleNow() !== 'observer' || this.record === null) return;
    this.takeOver().catch((err: unknown) => {
      if (!this.isDisposed()) this.onError(err);
    });
  }

  private readonly onPageShow = (e: PageTransitionEvent): void => {
    if (!e.persisted || this.isDisposed()) return;
    if (this.controls()) {
      this.runSafe(() => this.check());
      return;
    }
    // powrót z bfcache: właściciel mógł zniknąć w międzyczasie. Bez Web Locks obserwator
    // nie odbiera sesji sam (takeOver = kradzież od żywej karty) — tylko „Przejmij tutaj”.
    if (this.roleNow() === 'none' || (this.roleNow() === 'observer' && this.c.usesLocks)) {
      void this.acquire();
    }
  };

  /** Strażnik działa tylko u właściciela sesji `running`; zdarzenia składane na żywo, po kolei. */
  private async foldGuard(e: AbsenceEvent): Promise<void> {
    if (this.isDisposed() || this.roleNow() !== 'owner' || this.record?.status !== 'running') {
      this.guard = GUARD_IDLE;
      return;
    }
    const { guard, ended } = guardReduce(this.guard, e);
    this.guard = guard;
    if (ended !== null) await this.recordAbsence(ended);
  }

  /** Jedno rozproszenie na nieobecność; ujemna długość (cofnięty zegar) → 0. */
  private async recordAbsence(a: Absence): Promise<void> {
    const rec = this.record;
    if (rec === null) return;
    const clipped = clipAbsence({ at: a.at, durationMs: Math.max(0, a.durationMs) }, rec.endedAt);
    if (clipped === null || clipped.durationMs <= this.graceMs) return;
    const gen = this.lostGen;
    await this.repos.sessions.addDistraction(rec.id, clipped, Date.now());
    if (this.lost(gen)) return;
    if (
      this.roleNow() === 'owner' &&
      this.record?.id === rec.id &&
      this.record.status === 'running'
    ) {
      setFocusView({ pendingDistraction: clipped });
    }
  }

  // ---------- komendy (FocusActions) ----------

  start(input: { taskId?: string; plannedMin: number }): Promise<string> {
    this.unlockAudio();
    if (!isValidSessionMin(input.plannedMin)) {
      return Promise.reject(
        new RangeError(`Długość sesji poza 1–180: ${String(input.plannedMin)}`),
      );
    }
    return this.run(async () => {
      if (this.isDisposed()) throw new Error('FocusRuntime odmontowany');
      const known = this.record;
      if (this.roleNow() !== 'none' && known !== null) return known.id;
      this.skipBreak();
      const gen = this.lostGen;
      const ok = await this.c.tryAcquire();
      const now = Date.now();
      const perf = this.perf();
      let res: Awaited<ReturnType<Repositories['sessions']['start']>>;
      try {
        res = await this.repos.sessions.start(
          {
            plannedMs: input.plannedMin * ONE_MINUTE_MS,
            deviceId: getDeviceId(lazyStorage),
            ...(input.taskId !== undefined && { taskId: input.taskId }),
          },
          now,
          perf,
        );
      } catch (err) {
        // blokada bez sesji nie może zostać (Ruling 2)
        if (ok && !this.lost(gen)) this.c.release();
        throw err;
      }
      const id = res.session.id;
      if (this.lost(gen) || this.roleNow() !== 'none') return id;
      if (!ok && res.kind === 'started') {
        // Blokadę trzyma chwilowo inna karta bez sesji (np. obserwator, któremu przyznano ją
        // przy końcu poprzedniej sesji) — sesję zaczęła ta karta, więc ją przejmuje (M1).
        // Przejęcie jest bezstratne, a stan i tak idzie przez `recoverSession` (`adopt`).
        this.record = res.session;
        try {
          await this.c.takeOver();
        } catch (err) {
          if (this.lost(gen)) return id;
          // przejęcie nieudane → jak dotąd: obserwator czekający na blokadę
          if (!isAbortError(err)) this.onError(err);
          this.setRole('observer');
          this.startWait();
          return id;
        }
        await this.adopt('live', gen);
        if (this.roleNow() === 'owner') this.titleDone = false;
        return id;
      }
      if (!ok) {
        this.record = res.session;
        this.setRole('observer');
        this.startWait();
        return id;
      }
      if (res.kind === 'existing') {
        await this.adopt('free', gen);
        return id;
      }
      this.record = res.session;
      this.mark = { epoch: now, perf };
      this.guard = GUARD_IDLE;
      this.titleDone = false;
      this.abortWait();
      this.setRole('owner');
      return id;
    });
  }

  pause(): Promise<void> {
    return this.command('pause');
  }
  resume(): Promise<void> {
    this.unlockAudio();
    return this.command('resume');
  }
  extend(): Promise<void> {
    return this.command('extend');
  }
  finish(): Promise<void> {
    return this.command('finish');
  }
  abandon(): Promise<void> {
    return this.command('abandon');
  }

  /** Komendy zawsze zapisują (nie przez `needsPersist`); no-op poza rolą `owner`. */
  private command(type: 'pause' | 'resume' | 'extend' | 'finish' | 'abandon'): Promise<void> {
    return this.run(async () => {
      const rec = this.record;
      if (this.isDisposed() || this.roleNow() !== 'owner' || rec === null || !isActiveStatus(rec))
        return;
      if (type === 'extend' && !canExtend(rec)) return;
      const gen = this.lostGen;
      const now = Date.now();
      const base = withLocalPerf(rec, this.mark);
      const cmd: SessionCommand =
        type === 'extend' ? { type, ms: EXTEND_MS } : { type, now, perf: this.perf() };
      const next = applyCommand(base, cmd);
      if (next === base) return; // przejście niedozwolone
      if (isTerminal(next)) {
        const kind = type === 'finish' || type === 'abandon' ? 'command' : 'timeout';
        await this.finishSession(next, kind, gen);
        return;
      }
      if (!(await this.save(rec, next, now, gen))) return;
      this.guard = GUARD_IDLE;
      if (type === 'pause') this.announce('paused');
      if (type === 'resume') this.announce('resumed');
      this.syncEffects(now);
    });
  }

  async takeOver(): Promise<void> {
    if (this.isDisposed() || this.roleNow() !== 'observer') return;
    const gen = this.lostGen;
    this.abortWait(); // inaczej kolejkowane czekanie wygrałoby jako „wolna blokada”
    try {
      await this.c.takeOver();
    } catch (err) {
      this.startWait();
      if (!isAbortError(err)) throw err;
      return;
    }
    // „Przejmij tutaj” = świadome przejęcie: bez pytania także po kradzieży (Ruling 3)
    await this.run(() => this.adopt('live', gen));
  }

  resolveRecovery(choice: 'resume' | 'finish' | 'abandon'): Promise<void> {
    if (choice === 'resume') this.unlockAudio();
    return this.run(async () => {
      const known = this.record;
      if (this.isDisposed() || this.roleNow() !== 'deciding' || known === null) return;
      const gen = this.lostGen;
      const cur = await this.repos.sessions.get(known.id);
      if (this.lost(gen)) return;
      if (cur === undefined || isTerminal(cur)) {
        if (cur !== undefined) await this.concludeEnded(cur, false);
        else await this.onNoActive();
        return;
      }
      this.record = cur;
      const now = Date.now();
      const perf = this.perf();
      const r = recoverSession(cur, now, perf);
      if (!('needsDecision' in r)) {
        await this.finishSession(r, 'recovered', gen);
        return;
      }
      if (choice !== 'resume') {
        // compare-and-set względem `cur` w `sessions.end` (jak każda komenda)
        await this.finishSession(
          applyCommand(r.state, { type: choice, now, perf }),
          'command',
          gen,
        );
        return;
      }
      const next =
        r.state.status === 'paused'
          ? applyCommand(r.state, { type: 'resume', now, perf })
          : r.state;
      if (!(await this.save(cur, next, now, gen))) return;
      this.guard = GUARD_IDLE;
      this.setRole('owner');
      this.announce('resumed');
    });
  }

  answerDistraction(reason: 'study' | 'other' | null): Promise<void> {
    return this.run(async () => {
      const rec = this.record;
      const pending = useFocusStore.getState().pendingDistraction;
      setFocusView({ pendingDistraction: null });
      if (this.isDisposed() || reason === null || pending === null || rec === null) return;
      await this.repos.sessions.setDistractionReason(rec.id, pending.at, reason, Date.now());
    });
  }

  unlockAudio(): void {
    try {
      this.chime.unlock();
    } catch (err) {
      this.onError(err);
    }
  }

  // ---------- przerwa (Ruling 25) ----------

  startBreak(breakMin: number): void {
    if (this.isDisposed()) return;
    this.unlockAudio(); // gest „Przerwa” — dźwięk końca przerwy zadziała także na iOS
    this.setBreak(saveBreak(this.storage, Date.now(), breakMin));
  }

  skipBreak(): void {
    if (this.isDisposed()) return;
    clearBreak(this.storage);
    this.setBreak(null);
  }

  private setBreak(endsAt: number | null): void {
    this.breakEndsAt = endsAt;
    setFocusView({ breakEndsAt: endsAt });
    this.syncEffects();
  }

  /**
   * Stan przerwy ze storage (montaż, zdarzenie `storage` z innej karty). Przeterminowanego
   * wpisu tu NIE usuwamy — inaczej karta tykająca nie zobaczyłaby końca i nikt by nie
   * zadzwonił; zamiast tego od razu sprawdzamy koniec (pod blokadą).
   */
  private syncBreak(): void {
    if (this.isDisposed()) return;
    const endsAt = peekBreak(this.storage)?.endsAt ?? null;
    if (endsAt !== this.breakEndsAt) this.setBreak(endsAt);
    if (endsAt !== null && Date.now() >= endsAt) this.runSafe(() => this.checkBreak(Date.now()));
  }

  private readonly onStorage = (e: StorageEvent): void => {
    if (e.key === BREAK_KEY || e.key === null) this.syncBreak();
  };

  /**
   * Koniec przerwy: dźwięk i (w tle) powiadomienie najwyżej w jednej karcie. Z Web Locks
   * rozstrzyga `rytm-break-end` z `ifAvailable` (wpis czytany ponownie pod blokadą);
   * karta bez blokady nic nie robi i sprawdzi ponownie przy następnym tyknięciu (wpis
   * zniknie → cicho). Bez Web Locks: dotychczasowe „kto pierwszy usunie wpis”.
   */
  private async checkBreak(now: number): Promise<void> {
    const endsAt = this.breakEndsAt;
    if (this.isDisposed() || endsAt === null || now < endsAt || this.breakEnding) return;
    this.breakEnding = true;
    try {
      if (this.locks === null) {
        this.endBreak(endsAt);
        return;
      }
      const locks = this.locks;
      // Rozstrzyga się po `endBreak` (albo odmowie blokady); samo trzymanie blokady (`holdBreakLock`)
      // trwa dalej poza kolejką, więc `check()`, ścieżka `visible` i Wake Lock nie czekają 1,5 s.
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const settle = (): void => {
          settled = true;
          resolve();
        };
        let request: Promise<unknown>;
        try {
          request = locks.request(BREAK_LOCK, { ifAvailable: true }, (lock) => {
            if (lock === null) {
              settle(); // inna karta kończy przerwę: bez dźwięku i bez usuwania
              return undefined;
            }
            try {
              this.endBreak(endsAt);
            } finally {
              settle();
            }
            return this.holdBreakLock();
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        request.then(
          () => undefined,
          (err: unknown) => {
            if (!settled) reject(err instanceof Error ? err : new Error(String(err)));
            else if (!this.isDisposed()) this.onError(err);
          },
        );
      });
    } finally {
      this.breakEnding = false;
    }
  }

  /**
   * Zwycięzca trzyma `rytm-break-end` jeszcze `breakLockHoldMs` (zapis storage dociera do innych
   * kart asynchronicznie). `dispose()` kończy trzymanie od razu — bez wiszącego timera i blokady.
   */
  private holdBreakLock(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (this.isDisposed()) {
        resolve();
        return;
      }
      const done = (): void => {
        clearTimeout(timer);
        this.breakHolds.delete(done);
        resolve();
      };
      const timer = setTimeout(done, this.breakLockHoldMs);
      this.breakHolds.add(done);
    });
  }

  /** Wewnątrz blokady (albo bez Web Locks): ponowny odczyt wpisu, usunięcie, efekty. */
  private endBreak(endsAt: number): void {
    if (this.isDisposed() || this.breakEndsAt !== endsAt) return;
    const stored = peekBreak(this.storage);
    if (stored !== null && stored.endsAt !== endsAt) {
      this.syncBreak(); // inna karta zaczęła nową przerwę
      return;
    }
    if (stored !== null) clearBreak(this.storage);
    this.setBreak(null);
    if (stored === null) return; // inna karta już zakończyła przerwę
    try {
      if (this.soundOn) this.chime.play();
      if (document.visibilityState === 'hidden') this.notifier.breakEnded?.();
    } catch (err) {
      this.onError(err);
    }
  }
}

/** Montowany raz w `AppLayout`; renderuje `null`. `deps` musi być stabilne (jedna instancja). */
export function FocusRuntime({ deps }: { deps?: FocusRuntimeDeps }) {
  const repos = useRepos();
  const active = useActiveSession();
  const settings = useSettings();
  const engineRef = useRef<FocusEngine | null>(null);
  const activeRef = useRef(active);
  const settingsRef = useRef(settings);

  useEffect(() => {
    const e = new FocusEngine(repos, deps);
    e.mount();
    e.setSettings(settingsRef.current);
    if (activeRef.current !== undefined) e.onActive(activeRef.current);
    engineRef.current = e;
    const unregister = registerFocusController(e);
    return () => {
      unregister();
      e.dispose();
      if (engineRef.current === e) engineRef.current = null;
    };
  }, [repos, deps]);

  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    activeRef.current = active;
    if (active !== undefined) engineRef.current?.onActive(active);
  }, [active]);

  return null;
}
