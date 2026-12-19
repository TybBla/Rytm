import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChannelBus, FakeLockCore } from '@/test/fakeTabApis';
import {
  CHANNEL_NAME,
  FocusMessageSchema,
  LOCK_NAME,
  TAKEOVER_TIMEOUT_MS,
  createTabCoordinator,
  type TabCoordinator,
} from './tabCoordinator';

const flush = () => vi.advanceTimersByTimeAsync(0);

let core: FakeLockCore;
let bus: ChannelBus;
const made: TabCoordinator[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  core = new FakeLockCore();
  bus = new ChannelBus();
});

afterEach(() => {
  for (const c of made.splice(0)) c.close();
  vi.useRealTimers();
});

interface TabOpts {
  locks?: LockManager | undefined;
  openChannel?: ((name: string) => BroadcastChannel) | undefined;
  lockName?: string;
  channelName?: string;
}

/** Karta z własnym klientem blokad i kanałem; `channels` pozwala „zamrozić” kartę (zamknąć jej kanał). */
function tab(tabId: string, opts: TabOpts = {}) {
  const locks = 'locks' in opts ? opts.locks : core.client();
  const channels: BroadcastChannel[] = [];
  const openChannel =
    'openChannel' in opts
      ? opts.openChannel
      : (name: string) => {
          const ch = bus.open(name);
          channels.push(ch);
          return ch;
        };
  const coordinator = createTabCoordinator({
    locks,
    openChannel,
    tabId,
    setTimeout,
    ...(opts.lockName !== undefined && { lockName: opts.lockName }),
    ...(opts.channelName !== undefined && { channelName: opts.channelName }),
  });
  made.push(coordinator);
  const lost = vi.fn();
  coordinator.onLost(lost);
  return { coordinator, lost, locks, channels };
}

describe('FocusMessageSchema', () => {
  it('przyjmuje tylko takeover/released/claim', () => {
    expect(FocusMessageSchema.safeParse({ type: 'takeover', from: 'a' }).success).toBe(true);
    expect(FocusMessageSchema.safeParse({ type: 'claim', from: 'a' }).success).toBe(true);
    expect(FocusMessageSchema.safeParse({ type: 'released', to: 'a' }).success).toBe(true);
    expect(FocusMessageSchema.safeParse({ type: 'xyz' }).success).toBe(false);
    expect(FocusMessageSchema.safeParse('tekst').success).toBe(false);
  });

  it('stałe', () => {
    expect(LOCK_NAME).toBe('rytm-focus-owner');
    expect(CHANNEL_NAME).toBe('rytm-focus');
    expect(TAKEOVER_TIMEOUT_MS).toBe(3000);
  });
});

describe('createTabCoordinator', () => {
  it('A tryAcquire → true, B tryAcquire → false', async () => {
    const a = tab('A');
    const b = tab('B');
    expect(await a.coordinator.tryAcquire()).toBe(true);
    expect(await b.coordinator.tryAcquire()).toBe(false);
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    expect(a.coordinator.tabId).toBe('A');
    expect(a.coordinator.canTakeOver).toBe(true);
    expect(a.coordinator.usesLocks).toBe(true);
    expect(tab('C', { locks: undefined }).coordinator.usesLocks).toBe(false);
  });

  it('tryAcquire u właściciela jest idempotentne, równoległe wywołania dają true', async () => {
    const a = tab('A');
    const [x, y] = await Promise.all([a.coordinator.tryAcquire(), a.coordinator.tryAcquire()]);
    expect([x, y]).toEqual([true, true]);
    expect(await a.coordinator.tryAcquire()).toBe(true);
  });

  it('B takeOver → A onLost, B handoff, A tryAcquire false', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    const result = await b.coordinator.takeOver();
    expect(result).toBe('handoff');
    expect(a.lost).toHaveBeenCalledTimes(1);
    expect(b.lost).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBe(b.locks);
    expect(await a.coordinator.tryAcquire()).toBe(false);
    expect(await b.coordinator.tryAcquire()).toBe(true);
  });

  it('onLost woła się przed zwolnieniem blokady', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    let holderDuringLost: object | null = null;
    a.coordinator.onLost(() => {
      holderDuringLost = core.holder(LOCK_NAME);
    });
    await b.coordinator.takeOver();
    expect(holderDuringLost).toBe(a.locks);
  });

  it('wolna blokada → takeOver od razu handoff', async () => {
    const b = tab('B');
    expect(await b.coordinator.takeOver()).toBe('handoff');
    expect(core.holder(LOCK_NAME)).toBe(b.locks);
  });

  it('właściciel woła takeOver → handoff bez zmian', async () => {
    const a = tab('A');
    await a.coordinator.tryAcquire();
    expect(await a.coordinator.takeOver()).toBe('handoff');
    expect(a.lost).not.toHaveBeenCalled();
  });

  it('A nie odpowiada (kanał zamknięty) → po 3 s B stolen, A onLost', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    for (const ch of a.channels) ch.close(); // karta zamrożona: nie słyszy wiadomości
    let result: string | null = null;
    void b.coordinator.takeOver().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS - 1);
    expect(result).toBeNull();
    expect(a.lost).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toBe('stolen');
    expect(a.lost).toHaveBeenCalledTimes(1);
    expect(core.holder(LOCK_NAME)).toBe(b.locks);
    expect(core.queueLength(LOCK_NAME)).toBe(0); // oczekiwanie bez steal przerwane
    expect(await a.coordinator.tryAcquire()).toBe(false);
  });

  it('równoległe takeOver w jednej karcie → ta sama obietnica', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    const p1 = b.coordinator.takeOver();
    const p2 = b.coordinator.takeOver();
    expect(p1).toBe(p2);
    expect(await p1).toBe('handoff');
    expect(a.lost).toHaveBeenCalledTimes(1);
  });

  it('dwa równoczesne przejęcia (B i C) → oba się rozstrzygają, na końcu dokładnie jeden właściciel', async () => {
    const a = tab('A');
    const b = tab('B');
    const c = tab('C');
    await a.coordinator.tryAcquire();
    const results: string[] = [];
    const pb = b.coordinator.takeOver().then((r) => results.push(`B:${r}`));
    const pc = c.coordinator.takeOver().then((r) => results.push(`C:${r}`));
    await flush();
    expect(a.lost).toHaveBeenCalledTimes(1);
    expect(results).toEqual(['B:handoff']);
    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
    await Promise.all([pb, pc]);
    expect(results).toEqual(['B:handoff', 'C:stolen']);
    expect(b.lost).toHaveBeenCalledTimes(1);
    expect(core.holder(LOCK_NAME)).toBe(c.locks);
    expect(core.queueLength(LOCK_NAME)).toBe(0);
  });

  it('utrata przez steal z innej karty → onLost raz; odsubskrybowany słuchacz milczy', async () => {
    const a = tab('A');
    await a.coordinator.tryAcquire();
    const extra = vi.fn();
    const off = a.coordinator.onLost(extra);
    off();
    // obca karta (np. starsza wersja aplikacji) kradnie bez pytania
    void core.client().request(LOCK_NAME, { steal: true }, () => new Promise<void>(() => {}));
    await flush();
    expect(a.lost).toHaveBeenCalledTimes(1);
    expect(extra).not.toHaveBeenCalled();
    expect(await a.coordinator.tryAcquire()).toBe(false);
  });

  it('karta z blokadą zamknięta przez przeglądarkę → blokada wolna dla innej', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    expect(await b.coordinator.tryAcquire()).toBe(false);
    if (a.locks === undefined) throw new Error('locks');
    core.crash(a.locks);
    expect(await b.coordinator.tryAcquire()).toBe(true);
  });

  it('release() oddaje blokadę bez onLost', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    a.coordinator.release();
    await flush();
    expect(a.lost).not.toHaveBeenCalled();
    expect(await b.coordinator.tryAcquire()).toBe(true);
    a.coordinator.release(); // bez blokady: nic
  });

  it('obserwator ignoruje takeover; nikt nie trzyma → takeover bez odpowiedzi nie rzuca', async () => {
    const a = tab('A');
    const b = tab('B');
    expect(await b.coordinator.takeOver()).toBe('handoff');
    expect(a.lost).not.toHaveBeenCalled();
  });

  it('wiadomości spoza schematu → brak wyjątku i reakcji', async () => {
    const a = tab('A');
    await a.coordinator.tryAcquire();
    for (const data of [
      { type: 'xyz' },
      'tekst',
      null,
      42,
      { type: 'takeover' },
      { type: 'takeover', from: 42 },
      { type: 'released' },
    ]) {
      bus.inject(CHANNEL_NAME, data);
    }
    await flush();
    expect(a.lost).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
  });

  it('wiadomość z własnym tabId (echo/duplikat karty) → ignorowana', async () => {
    const a = tab('A');
    await a.coordinator.tryAcquire();
    bus.inject(CHANNEL_NAME, { type: 'takeover', from: 'A' });
    await flush();
    expect(a.lost).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
  });

  it('close() zwalnia blokadę i kanał; zamknięta karta nie reaguje', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    expect(bus.openCount(CHANNEL_NAME)).toBe(2);
    a.coordinator.close();
    await flush();
    expect(bus.openCount(CHANNEL_NAME)).toBe(1);
    expect(a.lost).not.toHaveBeenCalled();
    expect(await b.coordinator.tryAcquire()).toBe(true);
    expect(await a.coordinator.tryAcquire()).toBe(false);
    a.coordinator.close(); // drugi raz: nic
  });

  it('close() w trakcie takeOver → odrzucenie AbortError, bez kradzieży', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    for (const ch of a.channels) ch.close();
    const p = b.coordinator.takeOver();
    await flush();
    b.coordinator.close();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    expect(a.lost).not.toHaveBeenCalled();
    await expect(b.coordinator.takeOver()).rejects.toMatchObject({ name: 'AbortError' });
  });

  describe('waitForOwnership', () => {
    it('właściciel pada → obserwator zostaje właścicielem (zwykłe trzymanie)', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      let result: boolean | null = null;
      void b.coordinator.waitForOwnership(new AbortController().signal).then((r) => (result = r));
      await flush();
      expect(result).toBeNull();
      if (a.locks === undefined) throw new Error('locks');
      core.crash(a.locks);
      await flush();
      expect(result).toBe(true);
      expect(core.holder(LOCK_NAME)).toBe(b.locks);
      expect(await b.coordinator.tryAcquire()).toBe(true);
      // zwykłe trzymanie: przejęcie przez C → onLost w B
      const c = tab('C');
      expect(await c.coordinator.takeOver()).toBe('handoff');
      expect(b.lost).toHaveBeenCalledTimes(1);
    });

    it('claim: właściciel „do oddania” (setClaimable) oddaje czekającej karcie; potem już nie', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      a.coordinator.setClaimable(true);
      const p = b.coordinator.waitForOwnership(new AbortController().signal);
      await flush();
      b.coordinator.claim();
      expect(await p).toBe(true);
      expect(a.lost).toHaveBeenCalledTimes(1);
      expect(core.holder(LOCK_NAME)).toBe(b.locks);
      // A po oddaniu nie jest „do oddania”: jego claim (np. po ponownym montażu) B ignoruje
      const q = a.coordinator.waitForOwnership(new AbortController().signal);
      await flush();
      a.coordinator.claim();
      await flush();
      expect(core.holder(LOCK_NAME)).toBe(b.locks);
      expect(b.lost).not.toHaveBeenCalled();
      b.coordinator.release();
      expect(await q).toBe(true);
    });

    it('claim: zwykły właściciel (bez setClaimable / po setClaimable(false)) ignoruje', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      a.coordinator.setClaimable(true);
      a.coordinator.setClaimable(false);
      void b.coordinator.waitForOwnership(new AbortController().signal);
      await flush();
      b.coordinator.claim();
      await flush();
      expect(a.lost).not.toHaveBeenCalled();
      expect(core.holder(LOCK_NAME)).toBe(a.locks);
      // takeover nadal działa niezależnie od flagi
      expect(await b.coordinator.takeOver()).toBe('handoff');
      expect(a.lost).toHaveBeenCalledTimes(1);
    });

    it('właściciel zamyka kartę → obserwator dostaje blokadę', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      const p = b.coordinator.waitForOwnership(new AbortController().signal);
      a.coordinator.close();
      expect(await p).toBe(true);
      expect(core.holder(LOCK_NAME)).toBe(b.locks);
    });

    it('abort → false, bez trzymania i bez wpisu w kolejce', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      const ctrl = new AbortController();
      const p = b.coordinator.waitForOwnership(ctrl.signal);
      await flush();
      expect(core.queueLength(LOCK_NAME)).toBe(1);
      ctrl.abort();
      expect(await p).toBe(false);
      expect(core.queueLength(LOCK_NAME)).toBe(0);
      a.coordinator.release();
      await flush();
      expect(core.holder(LOCK_NAME)).toBeNull();
      expect(await b.coordinator.waitForOwnership(ctrl.signal)).toBe(false); // już przerwany
    });

    it('close → false, bez trzymania', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      const p = b.coordinator.waitForOwnership(new AbortController().signal);
      await flush();
      b.coordinator.close();
      expect(await p).toBe(false);
      a.coordinator.release();
      await flush();
      expect(core.holder(LOCK_NAME)).toBeNull();
      expect(await b.coordinator.waitForOwnership(new AbortController().signal)).toBe(false);
    });

    it('właściciel → od razu true', async () => {
      const a = tab('A');
      await a.coordinator.tryAcquire();
      expect(await a.coordinator.waitForOwnership(new AbortController().signal)).toBe(true);
    });

    it('brak locks → od razu true', async () => {
      const a = tab('A', { locks: undefined });
      expect(await a.coordinator.waitForOwnership(new AbortController().signal)).toBe(true);
    });

    it('czekanie + takeOver w tej samej karcie → jedno trzymanie, waiter wycofany, bez kradzieży', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      const wait = b.coordinator.waitForOwnership(new AbortController().signal);
      expect(await b.coordinator.takeOver()).toBe('handoff');
      expect(await wait).toBe(true);
      expect(core.queueLength(LOCK_NAME)).toBe(0);
      b.coordinator.release();
      await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
      expect(core.holder(LOCK_NAME)).toBeNull(); // waiter nie przejął po dobrowolnym release
    });

    it('waiter dostaje blokadę w trakcie takeOver → takeOver handoff, bez kradzieży od siebie', async () => {
      const a = tab('A');
      const b = tab('B');
      await a.coordinator.tryAcquire();
      for (const ch of a.channels) ch.close(); // A nie odpowie na takeover
      const wait = b.coordinator.waitForOwnership(new AbortController().signal);
      await flush();
      const take = b.coordinator.takeOver();
      await flush();
      a.coordinator.release(); // A oddaje sama → pierwszy w kolejce (waiter B)
      expect(await wait).toBe(true);
      expect(await take).toBe('handoff');
      await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
      expect(b.lost).not.toHaveBeenCalled();
      expect(core.holder(LOCK_NAME)).toBe(b.locks);
      expect(core.queueLength(LOCK_NAME)).toBe(0);
    });
  });

  it('takeOver czeka na trwające tryAcquire → nigdy nie kradnie od siebie', async () => {
    const a = tab('A');
    const heard = vi.fn();
    const spy = bus.open(CHANNEL_NAME);
    spy.addEventListener('message', heard);
    const acquire = a.coordinator.tryAcquire();
    let result: string | null = null;
    void a.coordinator.takeOver().then((r) => (result = r));
    expect(await acquire).toBe(true);
    await flush();
    expect(result).toBe('handoff'); // od razu, bez kolejkowania za sobą i czekania 3 s
    expect(core.queueLength(LOCK_NAME)).toBe(0);
    expect(heard).not.toHaveBeenCalled(); // bez zbędnego `takeover` do innych kart
    spy.close();
    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
    expect(a.lost).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    expect(core.queueLength(LOCK_NAME)).toBe(0);
  });

  it('close() w trakcie kradzieży → przyznana blokada od razu zwolniona, AbortError', async () => {
    const a = tab('A');
    const b = tab('B');
    await a.coordinator.tryAcquire();
    for (const ch of a.channels) ch.close();
    const p = b.coordinator.takeOver();
    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS - 1);
    // timeout odpala abort → steal; close przed przyznaniem steal (callback asynchroniczny)
    vi.advanceTimersByTime(1);
    b.coordinator.close();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await flush();
    expect(core.holder(LOCK_NAME)).not.toBe(b.locks);
  });

  it('rzucający słuchacz onLost nie blokuje zwolnienia ani released; błąd do onError', async () => {
    const errors: unknown[] = [];
    const a = createTabCoordinator({
      locks: undefined,
      openChannel: bus.open,
      tabId: 'A',
      setTimeout,
      onError: (e) => errors.push(e),
    });
    made.push(a);
    const b = tab('B', { locks: undefined });
    const after = vi.fn();
    a.onLost(() => {
      throw new Error('słuchacz');
    });
    a.onLost(after);
    await a.tryAcquire();
    expect(await b.coordinator.takeOver()).toBe('handoff'); // released dotarło mimo wyjątku
    expect(after).toHaveBeenCalledTimes(1);
    expect(errors).toEqual([new Error('słuchacz')]);

    const c = createTabCoordinator({
      locks: core.client(),
      openChannel: bus.open,
      tabId: 'C',
      setTimeout,
      onError: (e) => errors.push(e),
    });
    made.push(c);
    c.onLost(() => {
      throw new Error('c');
    });
    await c.tryAcquire();
    const d = tab('D');
    expect(await d.coordinator.takeOver()).toBe('handoff'); // blokada zwolniona mimo wyjątku
    expect(errors).toHaveLength(2);
  });

  describe('degradacja (Ruling 5)', () => {
    it('locks: undefined → tryAcquire true w obu kartach', async () => {
      const a = tab('A', { locks: undefined });
      const b = tab('B', { locks: undefined });
      expect(await a.coordinator.tryAcquire()).toBe(true);
      expect(await b.coordinator.tryAcquire()).toBe(true);
    });

    it('locks: undefined → BroadcastChannel nadal ogłasza przejęcie (handoff), A onLost', async () => {
      const a = tab('A', { locks: undefined });
      const b = tab('B', { locks: undefined });
      await a.coordinator.tryAcquire();
      expect(await b.coordinator.takeOver()).toBe('handoff');
      expect(a.lost).toHaveBeenCalledTimes(1);
      expect(await b.coordinator.takeOver()).toBe('handoff'); // już właściciel
    });

    it('locks: undefined, wszystkie karty właścicielami → najnowsza takeOver wygrywa, reszta onLost', async () => {
      const a = tab('A', { locks: undefined });
      const b = tab('B', { locks: undefined });
      expect(await a.coordinator.tryAcquire()).toBe(true);
      expect(await b.coordinator.tryAcquire()).toBe(true);
      const c = tab('C', { locks: undefined });
      const toC = vi.fn();
      const spy = bus.open(CHANNEL_NAME);
      spy.addEventListener('message', (ev: MessageEvent) => {
        toC(ev.data);
      });
      expect(await c.coordinator.takeOver()).toBe('handoff');
      await flush();
      expect(a.lost).toHaveBeenCalledTimes(1);
      expect(b.lost).toHaveBeenCalledTimes(1);
      expect(toC).toHaveBeenCalledWith({ type: 'released', to: 'C' });
      spy.close();
      // A i B są teraz obserwatorami: kolejne takeover ich nie dotyczy
      const d = tab('D', { locks: undefined });
      expect(await d.coordinator.takeOver()).toBe('handoff');
      expect(a.lost).toHaveBeenCalledTimes(1);
      expect(c.lost).toHaveBeenCalledTimes(1);
    });

    it('locks: undefined, brak odpowiedzi → stolen po 3 s', async () => {
      const b = tab('B', { locks: undefined });
      let result: string | null = null;
      void b.coordinator.takeOver().then((r) => (result = r));
      await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS - 1);
      expect(result).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(result).toBe('stolen');
    });

    it('brak BroadcastChannel → canTakeOver false; takeOver i tak kradnie po 3 s', async () => {
      const a = tab('A');
      const b = tab('B', { openChannel: undefined });
      expect(b.coordinator.canTakeOver).toBe(false);
      await a.coordinator.tryAcquire();
      let result: string | null = null;
      void b.coordinator.takeOver().then((r) => (result = r));
      await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);
      expect(result).toBe('stolen');
      expect(a.lost).toHaveBeenCalledTimes(1);
    });

    it('openChannel rzuca → jak brak kanału', () => {
      const b = tab('B', {
        openChannel: () => {
          throw new Error('SecurityError');
        },
      });
      expect(b.coordinator.canTakeOver).toBe(false);
    });

    it('locks.request rzuca/odrzuca → tryAcquire false', async () => {
      const broken: LockManager = {
        query: () => Promise.reject(new Error('x')),
        request: () => Promise.reject(new DOMException('denied', 'SecurityError')),
      };
      const a = tab('A', { locks: broken });
      expect(await a.coordinator.tryAcquire()).toBe(false);
    });
  });
});

describe('createTabCoordinator: własne nazwy blokady i kanału', () => {
  const note = (tabId: string, id: string) =>
    tab(tabId, { lockName: 'rytm-note:' + id, channelName: 'rytm-note:' + id });

  it('różne nazwy → niezależne blokady (obie karty właścicielami)', async () => {
    const a = note('A', 'a');
    const b = note('B', 'b');
    expect(await a.coordinator.tryAcquire()).toBe(true);
    expect(await b.coordinator.tryAcquire()).toBe(true);
    expect(core.holder('rytm-note:a')).toBe(a.locks);
    expect(core.holder('rytm-note:b')).toBe(b.locks);
    expect(core.holder(LOCK_NAME)).toBeNull();
  });

  it('ta sama nazwa → druga false; takeOver → handoff, pierwsza onLost', async () => {
    const a = note('A', 'a');
    const b = note('B', 'a');
    expect(await a.coordinator.tryAcquire()).toBe(true);
    expect(await b.coordinator.tryAcquire()).toBe(false);
    expect(await b.coordinator.takeOver()).toBe('handoff');
    expect(a.lost).toHaveBeenCalledTimes(1);
    expect(core.holder('rytm-note:a')).toBe(b.locks);
  });

  it('kanał o własnej nazwie: Fokus nie słyszy wiadomości notatki i odwrotnie', async () => {
    const focusOwner = tab('F');
    const noteOwner = note('A', 'a');
    await focusOwner.coordinator.tryAcquire();
    await noteOwner.coordinator.tryAcquire();
    expect(bus.openCount('rytm-note:a')).toBe(1);
    const other = note('B', 'a');
    expect(await other.coordinator.takeOver()).toBe('handoff');
    await flush();
    expect(noteOwner.lost).toHaveBeenCalledTimes(1);
    expect(focusOwner.lost).not.toHaveBeenCalled();
    expect(core.holder(LOCK_NAME)).toBe(focusOwner.locks);
  });

  it('brak nazw → domyślne nazwy Fokusu', async () => {
    const a = tab('A');
    await a.coordinator.tryAcquire();
    expect(core.holder(LOCK_NAME)).toBe(a.locks);
    expect(bus.openCount(CHANNEL_NAME)).toBe(1);
  });
});

describe('FakeLockCore', () => {
  it('ifAvailable → null, gdy trzymana; zwolnienie przyznaje następnej w kolejce (FIFO)', async () => {
    const l1 = core.client();
    const l2 = core.client();
    const l3 = core.client();
    let release1 = () => {};
    void l1.request(LOCK_NAME, () => new Promise<void>((r) => (release1 = r)));
    await flush();
    expect(await l2.request(LOCK_NAME, { ifAvailable: true }, (lock) => lock)).toBeNull();
    const order: string[] = [];
    void l2.request(LOCK_NAME, () => void order.push('l2'));
    void l3.request(LOCK_NAME, () => void order.push('l3'));
    release1();
    await flush();
    expect(order).toEqual(['l2', 'l3']);
    expect(core.holder(LOCK_NAME)).toBeNull();
  });

  it('steal odrzuca obietnicę dotychczasowego właściciela AbortError', async () => {
    const l1 = core.client();
    const l2 = core.client();
    const p1 = l1.request(LOCK_NAME, () => new Promise<void>(() => {}));
    await flush();
    void l2.request(LOCK_NAME, { steal: true }, () => new Promise<void>(() => {}));
    await expect(p1).rejects.toMatchObject({ name: 'AbortError' });
    expect(core.holder(LOCK_NAME)).toBe(l2);
    const snap = await l2.query();
    expect(snap.held).toHaveLength(1);
  });

  it('signal przerywa oczekiwanie w kolejce; złe kombinacje opcji odrzucane', async () => {
    const l1 = core.client();
    const l2 = core.client();
    void l1.request(LOCK_NAME, () => new Promise<void>(() => {}));
    await flush();
    const ctrl = new AbortController();
    const p2 = l2.request(LOCK_NAME, { signal: ctrl.signal }, () => 'x');
    ctrl.abort();
    await expect(p2).rejects.toMatchObject({ name: 'AbortError' });
    expect(core.queueLength(LOCK_NAME)).toBe(0);
    await expect(
      l2.request(LOCK_NAME, { steal: true, signal: ctrl.signal }, () => 1),
    ).rejects.toMatchObject({ name: 'NotSupportedError' });
    await expect(
      l2.request(LOCK_NAME, { ifAvailable: true, signal: new AbortController().signal }, () => 1),
    ).rejects.toMatchObject({ name: 'NotSupportedError' });
    await expect(l2.request(LOCK_NAME, { signal: ctrl.signal }, () => 1)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('kanał nie dostarcza nadawcy ani po close()', async () => {
    const c1 = bus.open(CHANNEL_NAME);
    const c2 = bus.open(CHANNEL_NAME);
    const got1 = vi.fn();
    const got2 = vi.fn();
    c1.addEventListener('message', got1);
    c2.onmessage = got2;
    c1.postMessage('x');
    await flush();
    expect(got1).not.toHaveBeenCalled();
    expect(got2).toHaveBeenCalledTimes(1);
    c2.close();
    c1.postMessage('y');
    await flush();
    expect(got2).toHaveBeenCalledTimes(1);
    c1.close();
    expect(() => {
      c1.postMessage('z');
    }).toThrow();
  });
});
