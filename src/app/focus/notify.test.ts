import { describe, expect, it, vi } from 'vitest';
import { createChime } from './chime';
import {
  createNotifier,
  isIosBrowserTab,
  notifyAsked,
  requestNotificationPermission,
  type NotifierDeps,
  type NotifyPermission,
} from './notify';

const TEXT = { title: 'Sesja skończona', body: 'Czas na oddech.' };

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
  };
}

function setup(permission: NotifyPermission, withReg = true) {
  const showNotification = vi.fn(() => Promise.resolve());
  const Ctor = vi.fn();
  const deps: NotifierDeps = {
    permission: () => permission,
    // cast: atrapa rejestracji — używana tylko `showNotification`
    getRegistration: () =>
      Promise.resolve(
        withReg ? ({ showNotification } as unknown as ServiceWorkerRegistration) : undefined,
      ),
    // cast: atrapa konstruktora Notification
    NotificationCtor: Ctor as unknown as typeof Notification,
    lang: () => 'pl',
  };
  return { deps, showNotification, Ctor };
}

describe('createNotifier', () => {
  it('granted → showNotification z tagiem sesji, true', async () => {
    const { deps, showNotification } = setup('granted');
    expect(await createNotifier(deps).sessionEnded(TEXT)).toBe(true);
    expect(showNotification).toHaveBeenCalledWith(
      TEXT.title,
      expect.objectContaining({
        tag: 'rytm-session-end',
        body: TEXT.body,
        lang: 'pl',
        icon: '/icons/pwa-192x192.png',
      }),
    );
  });
  it('dwa wywołania → ten sam tag (przeglądarka zastępuje, nie dubluje)', async () => {
    const { deps, showNotification } = setup('granted');
    const n = createNotifier(deps);
    await n.sessionEnded(TEXT);
    await n.sessionEnded(TEXT);
    const tags = showNotification.mock.calls
      .map((c) => (c as unknown[])[1])
      .map((o) => (o as { tag: string }).tag); // cast: odczyt argumentu atrapy
    expect(tags).toEqual(['rytm-session-end', 'rytm-session-end']);
  });
  it('denied → getRegistration nie jest wołane', async () => {
    const { deps } = setup('denied');
    const getRegistration = vi.fn(deps.getRegistration);
    await createNotifier({ ...deps, getRegistration }).sessionEnded(TEXT);
    expect(getRegistration).not.toHaveBeenCalled();
  });
  it('tag przerwy', async () => {
    const { deps, showNotification } = setup('granted');
    await createNotifier(deps).breakEnded(TEXT);
    expect(showNotification).toHaveBeenCalledWith(
      TEXT.title,
      expect.objectContaining({ tag: 'rytm-break-end' }),
    );
  });
  it.each(['default', 'denied', 'unsupported'] as const)('%s → false, nic nie woła', async (p) => {
    const { deps, showNotification, Ctor } = setup(p);
    expect(await createNotifier(deps).sessionEnded(TEXT)).toBe(false);
    expect(showNotification).not.toHaveBeenCalled();
    expect(Ctor).not.toHaveBeenCalled();
  });
  it('brak rejestracji → konstruktor', async () => {
    const { deps, Ctor } = setup('granted', false);
    expect(await createNotifier(deps).sessionEnded(TEXT)).toBe(true);
    expect(Ctor).toHaveBeenCalledOnce();
    expect(Ctor).toHaveBeenCalledWith(
      TEXT.title,
      expect.objectContaining({ tag: 'rytm-session-end' }),
    );
  });
  it('konstruktor rzuca → false bez wyjątku', async () => {
    const { deps, Ctor } = setup('granted', false);
    Ctor.mockImplementation(() => {
      throw new TypeError('Illegal constructor');
    });
    expect(await createNotifier(deps).sessionEnded(TEXT)).toBe(false);
  });
  it('showNotification odrzuca → false', async () => {
    const { deps, showNotification } = setup('granted');
    showNotification.mockRejectedValue(new Error('x'));
    expect(await createNotifier(deps).sessionEnded(TEXT)).toBe(false);
  });
});

describe('requestNotificationPermission', () => {
  it('requestPermission rzuca → denied i asked', async () => {
    const storage = memStorage();
    const win = {
      Notification: {
        permission: 'default' as const,
        requestPermission: () => Promise.reject(new Error('x')),
      },
    };
    expect(await requestNotificationPermission(win, storage)).toBe('denied');
    expect(notifyAsked(storage)).toBe(true);
  });
  it('zwraca wynik zgody', async () => {
    const win = {
      Notification: {
        permission: 'default' as const,
        requestPermission: () => Promise.resolve('granted' as const),
      },
    };
    const storage = memStorage();
    expect(await requestNotificationPermission(win, storage)).toBe('granted');
    expect(notifyAsked(storage)).toBe(true);
  });
  it('brak Notification → unsupported, bez znacznika', async () => {
    const storage = memStorage();
    expect(await requestNotificationPermission({}, storage)).toBe('unsupported');
    expect(notifyAsked(storage)).toBe(false);
  });
  it('storage rzuca → połknięte', () => {
    const bad = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
    };
    expect(notifyAsked(bad)).toBe(false);
  });
});

describe('isIosBrowserTab', () => {
  const nav = (o: Partial<Navigator> & { standalone?: boolean }): Navigator => {
    const base = { userAgent: '', platform: '', maxTouchPoints: 0, ...o };
    // cast: atrapa nawigatora — tylko pola czytane przez isIosBrowserTab
    return base as Navigator;
  };
  it('iPhone w karcie → true', () => {
    expect(isIosBrowserTab(nav({ userAgent: 'Mozilla (iPhone; CPU)', standalone: false }))).toBe(
      true,
    );
  });
  it('iPhone standalone → false', () => {
    expect(isIosBrowserTab(nav({ userAgent: 'Mozilla (iPhone; CPU)', standalone: true }))).toBe(
      false,
    );
  });
  it('iPadOS jako MacIntel z dotykiem → true', () => {
    expect(isIosBrowserTab(nav({ platform: 'MacIntel', maxTouchPoints: 5 }))).toBe(true);
  });
  it('Android → false', () => {
    expect(isIosBrowserTab(nav({ userAgent: 'Mozilla (Linux; Android 14)' }))).toBe(false);
  });
});

describe('createChime', () => {
  it('bez AudioContext: bez wyjątku', () => {
    const c = createChime(undefined);
    expect(() => {
      c.unlock();
      c.play();
    }).not.toThrow();
  });
  function fakeCtx(initialState: string) {
    const createOscillator = vi.fn(() => ({
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    const bufferStart = vi.fn();
    const created: FakeCtx[] = [];
    class FakeCtx {
      currentTime = 0;
      destination = {};
      state = initialState;
      createOscillator = createOscillator;
      createGain = () => ({ gain: { value: 0 }, connect: vi.fn() });
      createBuffer = vi.fn(() => ({}));
      createBufferSource = () => ({ buffer: null, connect: vi.fn(), start: bufferStart });
      resume = vi.fn(() => {
        this.state = 'running';
        return Promise.resolve();
      });
      constructor() {
        created.push(this);
      }
    }
    // cast: atrapa AudioContext
    return {
      Ctor: FakeCtx as unknown as typeof AudioContext,
      createOscillator,
      bufferStart,
      created,
    };
  }

  it('play przed unlock → nic; po unlock → 2 oscylatory i cichy bufor', () => {
    const { Ctor, createOscillator, bufferStart, created } = fakeCtx('running');
    const c = createChime(Ctor);
    c.play();
    expect(createOscillator).not.toHaveBeenCalled();
    c.unlock();
    expect(created[0]?.resume).toHaveBeenCalled();
    expect(bufferStart).toHaveBeenCalledOnce();
    c.play();
    expect(createOscillator).toHaveBeenCalledTimes(2);
  });
  it.each(['suspended', 'interrupted'])('stan %s → resume, potem granie', async (st) => {
    const { Ctor, createOscillator, created } = fakeCtx('running');
    const c = createChime(Ctor);
    c.unlock();
    const ctx = created[0];
    if (ctx === undefined) throw new Error('brak ctx');
    ctx.state = st;
    ctx.resume.mockClear();
    c.play();
    expect(ctx.resume).toHaveBeenCalledOnce();
    expect(createOscillator).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(createOscillator).toHaveBeenCalledTimes(2);
    });
  });
});
