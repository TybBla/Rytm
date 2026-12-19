import 'fake-indexeddb/auto';
import { act, renderHook, type RenderHookResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { SETTINGS_ID, type FocusSession } from '@/data/schemas';
import { pickState, withLocalPerf } from '@/domain/focus';
import { applyCommand, remainingMs } from '@/domain/session';
import { initI18n, pl } from '@/i18n';
import { ChannelBus, FakeLockCore } from '@/test/fakeTabApis';
import {
  FocusEngine,
  FocusRuntime,
  type Chime,
  type FocusRuntimeDeps,
  type Notifier,
} from './FocusRuntime';
import { resetFocusStore, useFocusActions, useFocusStore, type FocusActions } from './store';
import {
  LOCK_NAME,
  TAKEOVER_TIMEOUT_MS,
  createTabCoordinator,
  type TabCoordinator,
} from './tabCoordinator';

const MIN = 60_000;
// 2026-12-19 10:00 w Warszawie
const T0 = Date.UTC(2026, 11, 19, 9, 0);

let db: RytmDB;
let repos: Repositories;
let core: FakeLockCore;
let bus: ChannelBus;
let n = 0;
let vis: DocumentVisibilityState = 'visible';
/** perf = czas od T0 według (fałszywego) Date + przesunięcie — sterowany ręcznie skok zegara. */
let perfOffset = 0;
const perf = (): number => Date.now() - T0 + perfOffset;
const coordinators: TabCoordinator[] = [];
let view: RenderHookResult<FocusActions, unknown> | null = null;

beforeAll(async () => {
  await initI18n('pl');
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => vis === 'hidden' });
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
  vis = 'visible';
  perfOffset = 0;
  document.title = 'Rytm';
  localStorage.clear();
  resetFocusStore();
  core = new FakeLockCore();
  bus = new ChannelBus();
  db = createDb(`focus-runtime-test-${String(n++)}`);
  await seedDefaults(db, T0, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', graceSeconds: 10, soundOn: true });
  repos = createRepositories(db);
});

afterEach(async () => {
  view?.unmount();
  view = null;
  for (const c of coordinators.splice(0)) c.close();
  db.close();
  await db.delete();
  vi.useRealTimers();
});

const macrotask = (): Promise<void> =>
  new Promise<void>((r) => {
    setTimeout(r, 0);
  });

/** Kolejne zadania makro (prawdziwy setTimeout), każde w osobnym `act`, aż warunek się spełni. */
async function until(cond: () => boolean | Promise<boolean>, label: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (await cond()) return;
    await act(macrotask);
  }
  throw new Error(`Nie doczekano: ${label}`);
}

/** Kilka zadań makro bez warunku (sprawdzenie, że coś się NIE stało). */
async function flush(rounds = 30): Promise<void> {
  for (let i = 0; i < rounds; i++) await act(macrotask);
}

/** `'none'` = przeglądarka bez Web Locks (Ruling 5). */
function tab(tabId: string, locks: LockManager | 'none' = core.client()): TabCoordinator {
  const c = createTabCoordinator({
    locks: locks === 'none' ? undefined : locks,
    openChannel: bus.open,
    tabId,
    setTimeout,
  });
  coordinators.push(c);
  return c;
}

interface FakeSentinel {
  release: Mock<() => Promise<void>>;
  addEventListener: (type: 'release', listener: () => void) => void;
  /** Zwolnienie przez przeglądarkę (zdarzenie `release`). */
  fire: () => void;
}

function fakeWakeLock() {
  const sentinels: FakeSentinel[] = [];
  const request = vi.fn((type: 'screen') => {
    expect(type).toBe('screen');
    const listeners: (() => void)[] = [];
    const s: FakeSentinel = {
      release: vi.fn(() => Promise.resolve()),
      addEventListener: (_type, l) => {
        listeners.push(l);
      },
      fire: () => {
        for (const l of listeners) l();
      },
    };
    sentinels.push(s);
    return Promise.resolve(s);
  });
  return { request, sentinels };
}

async function mount(opts: { coordinator?: TabCoordinator } = {}) {
  const notifier = {
    sessionEnded: vi.fn<Notifier['sessionEnded']>(),
    breakEnded: vi.fn<() => void>(),
  };
  const chime = { play: vi.fn<Chime['play']>(), unlock: vi.fn<Chime['unlock']>() };
  const wake = fakeWakeLock();
  const coordinator = opts.coordinator ?? tab('ME');
  const deps: FocusRuntimeDeps = { coordinator, notifier, chime, perf, wakeLock: wake };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DataProvider db={db}>
      <FocusRuntime deps={deps} />
      {children}
    </DataProvider>
  );
  view = renderHook(() => useFocusActions(), { wrapper });
  const v = view;
  // cast: renderHook przed gotowością DataProvider trzyma null, choć typ mówi FocusActions
  await until(() => (v.result.current as FocusActions | null) !== null, 'DataProvider gotowy');
  await flush(5);
  return { actions: v.result.current, notifier, chime, wake, coordinator };
}

const store = () => useFocusStore.getState();

async function rec(id: string): Promise<FocusSession> {
  const r = await db.sessions.get(id);
  if (r === undefined) throw new Error('brak sesji');
  return r;
}

async function seedSession(startAt: number, plannedMin = 25): Promise<FocusSession> {
  const res = await repos.sessions.start(
    { plannedMs: plannedMin * MIN, deviceId: 'dev-x' },
    startAt,
    777,
  );
  return res.session;
}

function setVisibility(v: DocumentVisibilityState): void {
  vis = v;
  document.dispatchEvent(new Event('visibilitychange'));
}

async function startOwned(actions: FocusActions, plannedMin = 25): Promise<string> {
  let id = '';
  await act(async () => {
    id = await actions.start({ plannedMin });
  });
  return id;
}

describe('FocusRuntime: start i koniec czasu', () => {
  it('start → owner; po 25 min completed z endedAt = start + 25 min, dźwięk raz, bez powiadomienia', async () => {
    const { actions, chime, notifier } = await mount();
    const id = await startOwned(actions);
    expect((await rec(id)).status).toBe('running');
    expect(store().role).toBe('owner');
    expect(store().sessionId).toBe(id);
    expect(chime.unlock).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await until(() => document.title === '24:59 · Rytm', 'tytuł z zegarem');

    act(() => {
      vi.advanceTimersByTime(25 * MIN);
    });
    await until(async () => (await rec(id)).status === 'completed', 'completed');
    const r = await rec(id);
    expect(r.endedAt).toBe(r.startedAt + 1_500_000);
    expect(r.accumulatedActiveMs).toBe(1_500_000);
    await until(() => store().role === 'none', 'rola none');
    expect(chime.play).toHaveBeenCalledTimes(1);
    expect(notifier.sessionEnded).not.toHaveBeenCalled();
    expect(store().ended?.id).toBe(id);
    expect(store().announcement?.text).toBe(pl.focus.announce.ended);
    expect(core.holder(LOCK_NAME)).toBeNull(); // release() po końcu
    expect(document.title).toBe('Rytm');
  });

  it('karta w tle: +40 min bez tyknięć, powrót → completed w chwili końca, jedno powiadomienie', async () => {
    const { actions, notifier } = await mount();
    const id = await startOwned(actions);
    setVisibility('hidden');
    await flush(5);
    vi.setSystemTime(T0 + 40 * MIN);
    setVisibility('visible');
    await until(async () => (await rec(id)).status === 'completed', 'completed');
    await until(() => store().role === 'none', 'rola none');
    const r = await rec(id);
    expect(r.endedAt).toBe(r.startedAt + 25 * MIN);
    expect(r.accumulatedActiveMs).toBe(1_500_000);
    expect(notifier.sessionEnded).toHaveBeenCalledTimes(1);
    // nieobecność przez koniec sesji: przycięta do endedAt, bez pytania
    expect(r.distractions).toEqual([{ at: T0, durationMs: 25 * MIN }]);
    expect(store().pendingDistraction).toBeNull();
  });

  it('koniec przy ukrytej karcie (tyknięcia działają) → tytuł „Sesja zakończona” do powrotu', async () => {
    const { actions, notifier } = await mount();
    const id = await startOwned(actions);
    setVisibility('hidden');
    act(() => {
      vi.advanceTimersByTime(25 * MIN);
    });
    await until(async () => (await rec(id)).status === 'completed', 'completed');
    await until(() => store().role === 'none', 'rola none');
    expect(notifier.sessionEnded).toHaveBeenCalledTimes(1);
    expect(document.title).toBe(pl.focus.titleDone);
    setVisibility('visible');
    await until(() => document.title === 'Rytm', 'tytuł pierwotny');
    expect(notifier.sessionEnded).toHaveBeenCalledTimes(1);
  });

  it('soundOn: false → bez dźwięku', async () => {
    await db.settings.update(SETTINGS_ID, { soundOn: false });
    const { actions, chime } = await mount();
    const id = await startOwned(actions, 1);
    act(() => {
      vi.advanceTimersByTime(MIN + 1000);
    });
    await until(async () => (await rec(id)).status === 'completed', 'completed');
    expect(chime.play).not.toHaveBeenCalled();
  });
});

describe('FocusRuntime: komendy', () => {
  it('pause → „Wstrzymano”, Wake Lock zwolniony; resume → „Wznowiono”, nowy Wake Lock', async () => {
    const { actions, wake } = await mount();
    const id = await startOwned(actions);
    await until(() => wake.request.mock.calls.length === 1, 'wake lock po starcie');
    expect(wake.request).toHaveBeenCalledWith('screen');

    vi.setSystemTime(T0 + 5 * MIN);
    await act(() => actions.pause());
    expect(store().announcement?.text).toBe(pl.focus.announce.paused);
    const paused = await rec(id);
    expect(paused.status).toBe('paused');
    expect(paused.accumulatedActiveMs).toBe(5 * MIN);
    expect(wake.sentinels[0]?.release).toHaveBeenCalledTimes(1);

    vi.setSystemTime(T0 + 9 * MIN);
    await act(() => actions.resume());
    expect(store().announcement?.text).toBe(pl.focus.announce.resumed);
    expect((await rec(id)).status).toBe('running');
    await until(() => wake.request.mock.calls.length === 2, 'wake lock po wznowieniu');
  });

  it('extend zawsze zapisuje (+5 min); finish → completed bez dźwięku', async () => {
    const { actions, chime } = await mount();
    const id = await startOwned(actions);
    await act(() => actions.extend());
    expect((await rec(id)).plannedMs).toBe(30 * MIN);
    vi.setSystemTime(T0 + 3 * MIN);
    await act(() => actions.finish());
    const r = await rec(id);
    expect(r.status).toBe('completed');
    expect(r.endedAt).toBe(T0 + 3 * MIN);
    expect(store().role).toBe('none');
    expect(store().ended?.id).toBe(id);
    expect(chime.play).not.toHaveBeenCalled();
  });

  it('abandon → abandoned', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    vi.setSystemTime(T0 + 2 * MIN);
    await act(() => actions.abandon());
    expect((await rec(id)).status).toBe('abandoned');
  });
});

describe('FocusRuntime: przeładowanie i przejęcie', () => {
  it('rekord running od 10 min, blokada wolna → deciding; resume → owner, zostało 15 min', async () => {
    const s = await seedSession(T0 - 10 * MIN);
    const { actions } = await mount();
    await until(() => store().role === 'deciding', 'deciding');
    expect(store().sessionId).toBe(s.id);
    await act(() => actions.pause()); // komenda poza rolą owner → no-op
    expect((await rec(s.id)).status).toBe('running');

    await act(() => actions.resolveRecovery('resume'));
    expect(store().role).toBe('owner');
    const r = await rec(s.id);
    expect(r.status).toBe('running');
    expect(remainingMs(r, Date.now())).toBe(15 * MIN);
    expect(r.lastResumeEpoch).toBe(T0);
  });

  it('rekord paused → deciding; resume → zostaje tyle, ile w chwili pauzy', async () => {
    const s = await seedSession(T0 - 10 * MIN);
    const paused = applyCommand(pickState(s), { type: 'pause', now: T0 - 6 * MIN, perf: 0 });
    await repos.sessions.saveState(s.id, paused, T0 - 6 * MIN, s);
    const { actions } = await mount();
    await until(() => store().role === 'deciding', 'deciding');
    await act(() => actions.resolveRecovery('resume'));
    expect(store().role).toBe('owner');
    const r = await rec(s.id);
    expect(r.status).toBe('running');
    expect(remainingMs(r, Date.now())).toBe(21 * MIN);
  });

  it('resolveRecovery("finish") → completed', async () => {
    const s = await seedSession(T0 - 10 * MIN);
    const { actions } = await mount();
    await until(() => store().role === 'deciding', 'deciding');
    await act(() => actions.resolveRecovery('finish'));
    const r = await rec(s.id);
    expect(r.status).toBe('completed');
    expect(r.accumulatedActiveMs).toBe(10 * MIN);
    expect(store().ended?.id).toBe(s.id);
  });

  it('resolveRecovery("abandon") przed planowanym końcem → abandoned, czas ≥ 1 min liczony', async () => {
    const task = await repos.tasks.create({ title: 'Zadanie A', done: false, source: 'user' }, T0);
    const res = await repos.sessions.start(
      { plannedMs: 25 * MIN, deviceId: 'dev-x', taskId: task.id },
      T0 - 10 * MIN,
      777,
    );
    const { actions } = await mount();
    await until(() => store().role === 'deciding', 'deciding');
    await act(() => actions.resolveRecovery('abandon'));
    const r = await rec(res.session.id);
    expect(r.status).toBe('abandoned');
    expect(r.accumulatedActiveMs).toBe(10 * MIN);
    expect((await repos.tasks.get(task.id))?.actualMin).toBe(10); // Ruling 10
    expect(store().ended?.id).toBe(res.session.id);
    expect(store().role).toBe('none');
  });

  it('resolveRecovery("abandon") z sesją wstrzymaną → abandoned, czas z chwili pauzy', async () => {
    const s = await seedSession(T0 - 10 * MIN);
    const paused = applyCommand(pickState(s), { type: 'pause', now: T0 - 6 * MIN, perf: 0 });
    const p = await repos.sessions.saveState(s.id, paused, T0 - 6 * MIN, s);
    if (p.conflict) throw new Error('konflikt');
    const { actions } = await mount();
    await until(() => store().role === 'deciding', 'deciding');
    await act(() => actions.resolveRecovery('abandon'));
    const r = await rec(s.id);
    expect(r.status).toBe('abandoned');
    expect(r.accumulatedActiveMs).toBe(4 * MIN);
  });

  it('czas minął podczas zamknięcia → completed bez pytania i bez powiadomienia', async () => {
    const s = await seedSession(T0 - 40 * MIN);
    const { notifier, chime } = await mount();
    await until(() => store().ended?.id === s.id, 'lastEndedId');
    const r = await rec(s.id);
    expect(r.status).toBe('completed');
    expect(r.endedAt).toBe(s.startedAt + 25 * MIN);
    expect(store().role).toBe('none');
    expect(notifier.sessionEnded).not.toHaveBeenCalled();
    expect(chime.play).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBeNull();
  });

  it('blokada zajęta → observer; pause bez zmian; takeOver (handoff) → owner bez pytania; onLost → observer', async () => {
    const other = tab('OTHER');
    const otherLost = vi.fn();
    other.onLost(otherLost);
    expect(await other.tryAcquire()).toBe(true);
    const s = await seedSession(T0 - 2 * MIN);
    const { actions } = await mount();
    await until(() => store().role === 'observer', 'observer');
    expect(store().sessionId).toBe(s.id);

    const before = await rec(s.id);
    await act(() => actions.pause());
    expect(await rec(s.id)).toEqual(before);

    await act(() => actions.takeOver());
    await until(() => store().role === 'owner', 'owner');
    expect(otherLost).toHaveBeenCalledTimes(1);
    const r = await rec(s.id);
    expect(r.status).toBe('running');
    expect(r.lastResumeEpoch).toBe(T0); // przebazowany przez recoverSession
    expect(r.accumulatedActiveMs).toBe(2 * MIN);

    const third = tab('THIRD');
    await act(async () => {
      await third.takeOver();
    });
    await until(() => store().role === 'observer', 'observer po onLost');
    expect(store().pendingDistraction).toBeNull();
  });

  it('obserwator czeka na blokadę: właściciel zamknięty → deciding (UC 3d)', async () => {
    const otherLocks = core.client();
    const other = tab('OTHER', otherLocks);
    expect(await other.tryAcquire()).toBe(true);
    await seedSession(T0 - 2 * MIN);
    await mount();
    await until(() => store().role === 'observer', 'observer');
    await until(() => core.queueLength(LOCK_NAME) === 1, 'czeka w kolejce');
    core.crash(otherLocks);
    await until(() => store().role === 'deciding', 'deciding po zamknięciu właściciela');
  });

  it('obserwator: właściciel kończy sesję → rola none, blokada zwolniona, lastEndedId', async () => {
    const other = tab('OTHER');
    expect(await other.tryAcquire()).toBe(true);
    const s = await seedSession(T0 - 2 * MIN);
    await mount();
    await until(() => store().role === 'observer', 'observer');
    const done = applyCommand(pickState(s), { type: 'finish', now: T0, perf: 0 });
    await act(async () => {
      await repos.sessions.end(s.id, done, T0, s);
      other.release();
    });
    await until(() => store().role === 'none', 'rola none');
    await until(() => core.holder(LOCK_NAME) === null, 'blokada wolna');
    expect(store().ended?.id).toBe(s.id);
  });

  it('bez Web Locks: montaż z sesją → takeOver, najnowsza karta wygrywa', async () => {
    const old = tab('OLD', 'none');
    const oldLost = vi.fn();
    old.onLost(oldLost);
    expect(await old.tryAcquire()).toBe(true);
    await seedSession(T0 - 2 * MIN);
    await mount({ coordinator: tab('ME', 'none') });
    await until(() => store().role === 'owner', 'owner bez pytania');
    expect(oldLost).toHaveBeenCalledTimes(1);
  });
});

describe('FocusRuntime: nieaktualny zapis starego właściciela (kradzież blokady)', () => {
  /**
   * Karta „zamrożona”: bez BroadcastChannel (nie słyszy `takeover`), a jej `onLost` jeszcze nie
   * dotarło (słuchacze nie są wołani) — po wybudzeniu pisze na podstawie starego rekordu.
   */
  function frozenTab(): TabCoordinator {
    const real = createTabCoordinator({
      locks: core.client(),
      openChannel: undefined,
      tabId: 'FROZEN',
      setTimeout,
    });
    coordinators.push(real);
    return { ...real, onLost: () => () => undefined };
  }

  /** Nowa karta kradnie blokadę od razu (czas `TAKEOVER_TIMEOUT_MS` skrócony do 0). */
  async function stealer(): Promise<TabCoordinator> {
    const fast = (cb: () => void, ms?: number) => {
      expect(ms).toBe(TAKEOVER_TIMEOUT_MS);
      return setTimeout(cb, 0);
    };
    const c = createTabCoordinator({
      locks: core.client(),
      openChannel: bus.open,
      tabId: 'NEW',
      // cast: testowy timer o tej samej sygnaturze wywołania co setTimeout (bez __promisify__)
      setTimeout: fast as typeof setTimeout,
    });
    coordinators.push(c);
    let result = '';
    await act(async () => {
      result = await c.takeOver();
    });
    expect(result).toBe('stolen');
    return c;
  }

  it('nowy właściciel wstrzymał; stara karta daje +5 → konflikt, nic nie zapisane, observer', async () => {
    const { actions } = await mount({ coordinator: frozenTab() });
    const id = await startOwned(actions);
    await stealer();
    expect(store().role).toBe('owner'); // stara karta nic nie wie
    vi.setSystemTime(T0 + MIN);
    const cur = await rec(id);
    const paused = applyCommand(withLocalPerf(cur, null), {
      type: 'pause',
      now: T0 + MIN,
      perf: 0,
    });
    await repos.sessions.saveState(id, paused, T0 + MIN, cur);
    const stored = await rec(id);

    await act(() => actions.extend());
    expect(await rec(id)).toEqual(stored);
    expect(store().role).toBe('observer');
  });

  it('nowy właściciel dał +5; stary koniec czasu (plan 25 min) → konflikt, sesja trwa', async () => {
    const { actions, chime } = await mount({ coordinator: frozenTab() });
    const id = await startOwned(actions);
    await stealer();
    const cur = await rec(id);
    await repos.sessions.saveState(id, applyCommand(cur, { type: 'extend', ms: 5 * MIN }), T0, cur);

    act(() => {
      vi.advanceTimersByTime(25 * MIN);
    });
    await until(() => store().role === 'observer', 'observer po konflikcie');
    const r = await rec(id);
    expect(r.status).toBe('running');
    expect(r.plannedMs).toBe(30 * MIN);
    expect(chime.play).not.toHaveBeenCalled();
    expect(store().ended).toBeNull();
  });
});

describe('FocusRuntime: pageshow (bfcache)', () => {
  it('właściciel: pageshow persisted → sprawdzenie końca czasu', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    vi.setSystemTime(T0 + 30 * MIN);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await until(async () => (await rec(id)).status === 'completed', 'completed');
    expect((await rec(id)).endedAt).toBe(T0 + 25 * MIN);
  });

  it('obserwator: pageshow persisted → ponowne tryAcquire (tylko persisted)', async () => {
    const other = tab('OTHER');
    expect(await other.tryAcquire()).toBe(true);
    await seedSession(T0 - 2 * MIN);
    const me = tab('ME');
    await mount({ coordinator: me });
    await until(() => store().role === 'observer', 'observer');
    const spy = vi.spyOn(me, 'tryAcquire');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await until(() => spy.mock.calls.length === 1, 'tryAcquire');
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    await flush(5);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('FocusRuntime: skok zegara', () => {
  it('+10 min przy perf +1 s → clockSuspect; cofnięcie o 5 min nie zwiększa pozostałego czasu', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    vi.setSystemTime(T0 + 10 * MIN);
    perfOffset = -(10 * MIN) + 1000; // perf przesunął się o 1 s
    window.dispatchEvent(new Event('focus'));
    await until(async () => (await rec(id)).clockSuspect, 'clockSuspect');
    const afterJump = await rec(id);
    const remBefore = remainingMs(afterJump, Date.now());

    vi.setSystemTime(Date.now() - 5 * MIN);
    perfOffset += 5 * MIN; // perf jest monotoniczny — nie cofa się z zegarem
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await flush();
    const r = await rec(id);
    expect(r.status).toBe('running');
    expect(remainingMs(r, Date.now())).toBeLessThanOrEqual(remBefore);
  });

  it('cofnięcie o 5 min po 10 min tyknięć bez zapisu → postęp zostaje (≥ 10 min)', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    act(() => {
      vi.advanceTimersByTime(10 * MIN);
    });
    await flush(10);
    const plain = await rec(id);
    expect(plain.accumulatedActiveMs).toBe(0); // zwykłe tyknięcia nie są zapisywane
    expect(plain.clockSuspect).toBe(false);
    const remBefore = remainingMs(plain, Date.now());
    expect(remBefore).toBe(15 * MIN);

    vi.setSystemTime(Date.now() - 5 * MIN);
    perfOffset += 5 * MIN;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await until(async () => (await rec(id)).clockSuspect, 'zapis skoku');
    const r = await rec(id);
    expect(r.status).toBe('running');
    expect(r.accumulatedActiveMs).toBeGreaterThanOrEqual(10 * MIN);
    expect(remainingMs(r, Date.now())).toBeLessThanOrEqual(remBefore);
    expect(r.lastResumeEpoch).toBe(Date.now()); // epoka przebazowana w rekordzie

    // mniejsze cofnięcie przy clockSuspect już true → też zapisane, pozostały czas nie rośnie
    act(() => {
      vi.advanceTimersByTime(2 * MIN);
    });
    await flush(10);
    const rem2 = remainingMs(await rec(id), Date.now());
    vi.setSystemTime(Date.now() - 30_000);
    perfOffset += 30_000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await until(async () => (await rec(id)).lastResumeEpoch === Date.now(), 'drugi zapis skoku');
    expect(remainingMs(await rec(id), Date.now())).toBeLessThanOrEqual(rem2);
  });
});

describe('FocusRuntime: drobne', () => {
  it('Wake Lock zwolniony przez przeglądarkę → ponowione przy następnym tyknięciu', async () => {
    const { actions, wake } = await mount();
    await startOwned(actions);
    await until(() => wake.request.mock.calls.length === 1, 'wake lock');
    act(() => {
      wake.sentinels[0]?.fire();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await until(() => wake.request.mock.calls.length === 2, 'ponowione');
  });

  it('start nieudany po tryAcquire → blokada zwolniona, błąd przekazany', async () => {
    const { actions } = await mount();
    await act(async () => {
      await expect(actions.start({ taskId: '', plannedMin: 25 })).rejects.toThrow();
    });
    await until(() => core.holder(LOCK_NAME) === null, 'blokada zwolniona');
    expect(store().role).toBe('none');
  });

  it('ended: nowe seq przy każdym końcu; ackEnded czyści tylko swoje zdarzenie', async () => {
    const { actions } = await mount();
    const a = await startOwned(actions);
    await act(() => actions.finish());
    const first = store().ended;
    expect(first?.id).toBe(a);
    const b = await startOwned(actions);
    await act(() => actions.abandon());
    const second = store().ended;
    expect(second?.id).toBe(b);
    expect(second?.seq).toBeGreaterThan(first?.seq ?? Infinity);
    actions.ackEnded(first?.seq ?? -1);
    expect(store().ended).toEqual(second);
    actions.ackEnded(second?.seq ?? -1);
    expect(store().ended).toBeNull();
  });

  it('ten sam tekst ogłoszenia dwa razy → różne seq', async () => {
    const { actions } = await mount();
    await startOwned(actions);
    await act(() => actions.pause());
    const p1 = store().announcement;
    await act(() => actions.resume());
    await act(() => actions.pause());
    const p2 = store().announcement;
    expect(p2?.text).toBe(p1?.text);
    expect(p2?.seq).toBeGreaterThan(p1?.seq ?? Infinity);
  });

  it('bez Web Locks: obserwator przejmuje przy focusie okna', async () => {
    const old = tab('OLD', 'none');
    expect(await old.tryAcquire()).toBe(true);
    await seedSession(T0 - 2 * MIN);
    await mount({ coordinator: tab('ME', 'none') });
    await until(() => store().role === 'owner', 'owner');
    const other = tab('OTHER', 'none');
    const otherLost = vi.fn();
    other.onLost(otherLost);
    await act(async () => {
      await other.takeOver();
    });
    await until(() => store().role === 'observer', 'observer');
    window.dispatchEvent(new Event('focus'));
    await until(() => store().role === 'owner', 'owner po focusie');
    expect(otherLost).toHaveBeenCalledTimes(1);
  });
});

describe('FocusRuntime: strażnik rozproszeń', () => {
  it('5 s poza kartą → nic; 30 s → rozproszenie i pytanie; odpowiedź zapisuje reason', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);

    vi.setSystemTime(T0 + MIN);
    setVisibility('hidden');
    vi.setSystemTime(T0 + MIN + 5000);
    setVisibility('visible');
    await flush();
    expect((await rec(id)).distractions).toHaveLength(0);
    expect(store().pendingDistraction).toBeNull();

    vi.setSystemTime(T0 + 2 * MIN);
    setVisibility('hidden');
    vi.setSystemTime(T0 + 2 * MIN + 30_000);
    setVisibility('visible');
    await until(async () => (await rec(id)).distractions.length === 1, 'rozproszenie');
    await until(() => store().pendingDistraction !== null, 'pytanie');
    expect(store().pendingDistraction).toEqual({ at: T0 + 2 * MIN, durationMs: 30_000 });

    await act(() => actions.answerDistraction('study'));
    expect((await rec(id)).distractions[0]?.reason).toBe('study');
    expect(store().pendingDistraction).toBeNull();
  });

  it('blur + hidden nakładające się → jedno rozproszenie', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    vi.setSystemTime(T0 + MIN);
    window.dispatchEvent(new Event('blur'));
    vi.setSystemTime(T0 + MIN + 1000);
    setVisibility('hidden');
    vi.setSystemTime(T0 + MIN + 20_000);
    setVisibility('visible');
    vi.setSystemTime(T0 + MIN + 25_000);
    window.dispatchEvent(new Event('focus'));
    await until(async () => (await rec(id)).distractions.length === 1, 'rozproszenie');
    await flush();
    expect((await rec(id)).distractions).toEqual([{ at: T0 + MIN, durationMs: 25_000 }]);
  });

  it('cofnięty zegar w trakcie nieobecności → ujemna długość przycięta do 0, bez rozproszenia', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    vi.setSystemTime(T0 + 5 * MIN);
    setVisibility('hidden');
    vi.setSystemTime(T0 + 4 * MIN);
    setVisibility('visible');
    await flush();
    expect((await rec(id)).distractions).toHaveLength(0);
    expect(store().pendingDistraction).toBeNull();
  });

  it('answerDistraction(null) czyści pytanie bez reason', async () => {
    const { actions } = await mount();
    const id = await startOwned(actions);
    setVisibility('hidden');
    vi.setSystemTime(T0 + 30_000);
    setVisibility('visible');
    await until(() => store().pendingDistraction !== null, 'pytanie');
    await act(() => actions.answerDistraction(null));
    expect(store().pendingDistraction).toBeNull();
    expect((await rec(id)).distractions[0]?.reason).toBeUndefined();
  });
});

describe('FocusRuntime: przerwa (Ruling 25)', () => {
  it('startBreak → breakEndsAt, unlock w geście; po 5 min dźwięk raz, przerwa usunięta', async () => {
    const { actions, chime, notifier } = await mount();
    act(() => {
      actions.startBreak(5);
    });
    expect(chime.unlock).toHaveBeenCalledTimes(1);
    expect(store().breakEndsAt).toBe(T0 + 5 * MIN);
    expect(localStorage.getItem('rytm.break')).toBe(JSON.stringify({ endsAt: T0 + 5 * MIN }));
    act(() => {
      vi.advanceTimersByTime(5 * MIN - 1000);
    });
    await flush(5);
    expect(chime.play).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    await until(() => store().breakEndsAt === null, 'koniec przerwy');
    expect(chime.play).toHaveBeenCalledTimes(1);
    expect(notifier.breakEnded).not.toHaveBeenCalled(); // karta widoczna
    expect(localStorage.getItem('rytm.break')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    await flush(5);
    expect(chime.play).toHaveBeenCalledTimes(1);
  });

  it('koniec przerwy przy ukrytej karcie → jedno powiadomienie', async () => {
    const { actions, notifier } = await mount();
    act(() => {
      actions.startBreak(5);
    });
    setVisibility('hidden');
    act(() => {
      vi.advanceTimersByTime(5 * MIN + 1000);
    });
    await until(() => store().breakEndsAt === null, 'koniec przerwy');
    expect(notifier.breakEnded).toHaveBeenCalledTimes(1);
  });

  it('przerwa w storage przy montażu (przeładowanie) → podjęta; skipBreak → bez dźwięku', async () => {
    localStorage.setItem('rytm.break', JSON.stringify({ endsAt: T0 + 3 * MIN }));
    const { actions, chime } = await mount();
    expect(store().breakEndsAt).toBe(T0 + 3 * MIN);
    act(() => {
      actions.skipBreak();
    });
    expect(store().breakEndsAt).toBeNull();
    expect(localStorage.getItem('rytm.break')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(4 * MIN);
    });
    await flush(5);
    expect(chime.play).not.toHaveBeenCalled();
  });

  it('inna karta usunęła przerwę przed końcem → tutaj bez dźwięku', async () => {
    const { actions, chime } = await mount();
    act(() => {
      actions.startBreak(5);
    });
    localStorage.removeItem('rytm.break'); // bez zdarzenia storage (ta sama karta w jsdom)
    act(() => {
      vi.advanceTimersByTime(5 * MIN + 1000);
    });
    await until(() => store().breakEndsAt === null, 'koniec przerwy');
    expect(chime.play).not.toHaveBeenCalled();
  });

  it('start sesji kończy przerwę', async () => {
    const { actions } = await mount();
    act(() => {
      actions.startBreak(5);
    });
    await startOwned(actions);
    expect(store().breakEndsAt).toBeNull();
    expect(localStorage.getItem('rytm.break')).toBeNull();
  });
});

describe('FocusRuntime: koniec przerwy w wielu kartach (Web Locks)', () => {
  const engines: FocusEngine[] = [];
  afterEach(() => {
    for (const e of engines.splice(0)) e.dispose();
  });

  /**
   * `localStorage` widziany przez jedną kartę: zapis od razu lokalnie, do innych kart dociera
   * w następnym zadaniu makro (jak między procesami Chromium).
   */
  const views: Map<string, string>[] = [];
  afterEach(() => {
    views.length = 0;
  });
  function laggyStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
    const mine = new Map<string, string>();
    for (const [k, v] of Object.entries(localStorage)) mine.set(k, String(v));
    views.push(mine);
    const propagate = (apply: (m: Map<string, string>) => void) => {
      apply(mine);
      setTimeout(() => {
        for (const v of views) if (v !== mine) apply(v);
      }, 0);
    };
    return {
      getItem: (k) => mine.get(k) ?? null,
      setItem: (k, v) => {
        localStorage.setItem(k, v);
        propagate((m) => m.set(k, v));
      },
      removeItem: (k) => {
        localStorage.removeItem(k);
        propagate((m) => m.delete(k));
      },
    };
  }

  /** Silnik „karty” ze wspólnym FakeLockCore (bez Reacta; interwał z fałszywych timerów). */
  function engineTab(id: string, opts: { laggy?: boolean } = {}) {
    const chime = { play: vi.fn<Chime['play']>(), unlock: vi.fn<Chime['unlock']>() };
    const notifier = {
      sessionEnded: vi.fn<Notifier['sessionEnded']>(),
      breakEnded: vi.fn<() => void>(),
    };
    const locks = core.client();
    const e = new FocusEngine(repos, {
      coordinator: tab(id, locks),
      chime,
      notifier,
      perf,
      wakeLock: null,
      locks,
      breakLockHoldMs: 30,
      ...(opts.laggy === true && { storage: laggyStorage() }),
    });
    e.mount();
    engines.push(e);
    return { e, chime, notifier };
  }

  const plays = (...tabs: { chime: { play: Mock } }[]) =>
    tabs.reduce((n, x) => n + x.chime.play.mock.calls.length, 0);

  it('dwie karty w tle tykają w tej samej chwili → jeden dźwięk i jedno powiadomienie', async () => {
    const a = engineTab('A', { laggy: true });
    a.e.startBreak(5);
    await flush(2); // zapis dociera do innych kart
    const b = engineTab('B', { laggy: true }); // podejmuje przerwę ze storage
    expect(localStorage.getItem('rytm.break')).not.toBeNull();
    setVisibility('hidden');
    act(() => {
      vi.advanceTimersByTime(5 * MIN + 1000);
    });
    await until(() => localStorage.getItem('rytm.break') === null, 'wpis usunięty');
    await flush(10);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    await flush(10);
    expect(plays(a, b)).toBe(1);
    expect(a.notifier.breakEnded.mock.calls.length + b.notifier.breakEnded.mock.calls.length).toBe(
      1,
    );
    expect(store().breakEndsAt).toBeNull();
  });

  it('karta bez blokady nie dzwoni i nie usuwa wpisu; po zwolnieniu blokady — jeden dźwięk', async () => {
    let release: () => void = () => undefined;
    const other = core.client();
    void other.request(
      'rytm-break-end',
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const a = engineTab('A');
    a.e.startBreak(5);
    act(() => {
      vi.advanceTimersByTime(5 * MIN + 2000);
    });
    await flush(10);
    expect(a.chime.play).not.toHaveBeenCalled();
    expect(localStorage.getItem('rytm.break')).not.toBeNull();
    release();
    await flush(5);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await until(() => localStorage.getItem('rytm.break') === null, 'wpis usunięty');
    expect(a.chime.play).toHaveBeenCalledTimes(1);
  });

  it('karta montowana po endsAt, nikt inny nie tyka → sama kończy przerwę: dźwięk raz, wpis usunięty', async () => {
    localStorage.setItem('rytm.break', JSON.stringify({ endsAt: T0 - 1000 }));
    const a = engineTab('A');
    await until(() => localStorage.getItem('rytm.break') === null, 'wpis usunięty');
    expect(a.chime.play).toHaveBeenCalledTimes(1);
    expect(store().breakEndsAt).toBeNull();
  });

  it('karta montowana tuż po endsAt obok tykającej → dokładnie jeden dźwięk (wpis nie znika przy montażu)', async () => {
    const a = engineTab('A');
    a.e.startBreak(5);
    vi.setSystemTime(T0 + 5 * MIN + 100); // przed następnym tyknięciem karty A
    const b = engineTab('B');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    await until(() => localStorage.getItem('rytm.break') === null, 'wpis usunięty');
    await flush(10);
    expect(plays(a, b)).toBe(1);
  });
});

describe('FocusRuntime: wiele kart — claim, start przy cudzej blokadzie, przerwa bez czekania', () => {
  const engines: FocusEngine[] = [];
  afterEach(() => {
    for (const e of engines.splice(0)) e.dispose();
  });

  /** Silnik „karty” bez Reacta: `onActive` wołane ręcznie (jak `useActiveSession`). */
  function engineTab(id: string, extra: Partial<FocusRuntimeDeps> = {}) {
    const locks = core.client();
    const c = tab(id, locks);
    const chime = { play: vi.fn<Chime['play']>(), unlock: vi.fn<Chime['unlock']>() };
    const e = new FocusEngine(repos, {
      coordinator: c,
      perf,
      wakeLock: null,
      locks,
      chime,
      ...extra,
    });
    e.mount();
    engines.push(e);
    return { e, c, locks, chime };
  }

  it('przeładowanie właściciela przy drugiej karcie → pytanie w przeładowanej karcie (claim), ukryta oddaje', async () => {
    const a = engineTab('A');
    let id = '';
    await act(async () => {
      id = await a.e.start({ plannedMin: 25 });
    });
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    const b = engineTab('B');
    b.e.onActive(await rec(id));
    await until(() => core.queueLength(LOCK_NAME) === 1, 'B czeka w kolejce');

    // przeładowanie A: strona znika, przeglądarka oddaje blokadę → FIFO daje ją B
    a.e.dispose();
    a.c.close();
    core.crash(a.locks);
    await until(() => core.holder(LOCK_NAME) === b.locks, 'B dostała blokadę');
    await until(() => store().role === 'deciding', 'B pyta (w tle)');

    // przeładowana A montuje się na nowo: blokada zajęta → observer + claim → B oddaje
    const a2 = engineTab('A2');
    a2.e.onActive(await rec(id));
    await until(() => core.holder(LOCK_NAME) === a2.locks, 'A2 dostała blokadę');
    await until(() => store().role === 'deciding', 'A2 pyta');
    await until(() => core.queueLength(LOCK_NAME) === 1, 'B znów czeka jako obserwator');

    vi.setSystemTime(T0 + 2 * MIN);
    await act(() => b.e.resolveRecovery('resume')); // B nie pyta już — no-op
    expect((await rec(id)).lastResumeEpoch).toBe(T0);
    await act(() => a2.e.resolveRecovery('resume'));
    await until(() => store().role === 'owner', 'A2 owner');
    const r = await rec(id);
    expect(r.status).toBe('running');
    expect(r.lastResumeEpoch).toBe(T0 + 2 * MIN); // przebazowane przez recoverSession
    expect(r.accumulatedActiveMs).toBe(2 * MIN);
  });

  it('nowa karta obok żywego właściciela → claim ignorowany, zostaje obserwatorem', async () => {
    const a = engineTab('A');
    let id = '';
    await act(async () => {
      id = await a.e.start({ plannedMin: 25 });
    });
    const lost = vi.fn();
    a.c.onLost(lost);
    const b = engineTab('B');
    b.e.onActive(await rec(id));
    await until(() => core.queueLength(LOCK_NAME) === 1, 'B czeka w kolejce');
    await flush(10);
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    expect(lost).not.toHaveBeenCalled();
    expect(store().role).toBe('observer');
  });

  it('start przy blokadzie chwilowo trzymanej przez kartę bez sesji → ta karta właścicielem (M1)', async () => {
    const otherLocks = core.client();
    const other = tab('OTHER', otherLocks);
    const otherLost = vi.fn();
    other.onLost(otherLost);
    expect(await other.tryAcquire()).toBe(true);
    const me = engineTab('ME');
    let id = '';
    await act(async () => {
      id = await me.e.start({ plannedMin: 25 });
    });
    await until(() => store().role === 'owner', 'owner');
    expect(core.holder(LOCK_NAME)).toBe(me.locks);
    expect(otherLost).toHaveBeenCalledTimes(1);
    expect(store().sessionId).toBe(id);
    expect((await rec(id)).status).toBe('running');
  });

  it('koniec przerwy nie wstrzymuje kolejki na czas trzymania blokady; dispose ją zwalnia (M5)', async () => {
    const me = engineTab('ME', { breakLockHoldMs: 60_000 });
    me.e.startBreak(5);
    act(() => {
      vi.advanceTimersByTime(5 * MIN + 1000);
    });
    await until(() => me.chime.play.mock.calls.length === 1, 'dźwięk końca przerwy');
    expect(core.holder('rytm-break-end')).toBe(me.locks); // trzymanie trwa w tle
    let id = '';
    await act(async () => {
      id = await me.e.start({ plannedMin: 25 }); // kolejka nie czeka 60 s
    });
    expect((await rec(id)).status).toBe('running');
    me.e.dispose();
    await until(() => core.holder('rytm-break-end') === null, 'blokada przerwy zwolniona');
  });
});

describe('FocusRuntime: sprzątanie', () => {
  it('unmount → brak timerów, tytuł pierwotny, blokada zwolniona', async () => {
    const { actions } = await mount();
    await startOwned(actions);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    view?.unmount();
    view = null;
    expect(vi.getTimerCount()).toBe(0);
    expect(document.title).toBe('Rytm');
    await until(() => core.holder(LOCK_NAME) === null, 'blokada zwolniona');
    expect(store().role).toBe('none');
  });
});
