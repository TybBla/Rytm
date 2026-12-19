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
      Promise.resolve(withReg ? ({ showNotification } as unknown as ServiceWorkerRegistration) : undefined),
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
      expect.objectContaining({ tag: 'rytm-session-end', body: TEXT.body, lang: 'pl' }),
    );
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
    expect(await requestNotificationPermission(win, memStorage())).toBe('granted');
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
    expect(isIosBrowserTab(nav({ userAgent: 'Mozilla (iPhone; CPU)', standalone: false }))).toBe(true);
  });
  it('iPhone standalone → false', () => {
    expect(isIosBrowserTab(nav({ userAgent: 'Mozilla (iPhone; CPU)', standalone: true }))).toBe(false);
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
  it('play przed unlock → nic; po unlock → 2 oscylatory', () => {
    const createOscillator = vi.fn(() => ({
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    const resume = vi.fn(() => Promise.resolve());
    class FakeCtx {
      currentTime = 0;
      destination = {};
      createOscillator = createOscillator;
      createGain = () => ({ gain: { value: 0 }, connect: vi.fn() });
      resume = resume;
    }
    const c = createChime(FakeCtx as unknown as typeof AudioContext); // cast: atrapa AudioContext
    c.play();
    expect(createOscillator).not.toHaveBeenCalled();
    c.unlock();
    expect(resume).toHaveBeenCalled();
    c.play();
    expect(createOscillator).toHaveBeenCalledTimes(2);
  });
});
