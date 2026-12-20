/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type PrefetchModule = typeof import('./prefetch');

// flaga „raz na stronę” jest w module — każdy test dostaje świeży moduł
let mod: PrefetchModule;
beforeEach(async () => {
  vi.resetModules();
  mod = await import('./prefetch');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('prefetchFocus', () => {
  it('dwa wywołania → jedno zaplanowanie i jedno pobranie', () => {
    const idle = vi.fn((cb: () => void) => {
      cb();
    });
    const load = vi.fn(() => Promise.resolve());
    mod.prefetchFocus({ idle, load, saveData: false });
    mod.prefetchFocus({ idle, load, saveData: false });
    expect(idle).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('pobranie dopiero w callbacku bezczynności', () => {
    const pending: (() => void)[] = [];
    const load = vi.fn(() => Promise.resolve());
    mod.prefetchFocus({
      idle: (cb) => {
        pending.push(cb);
      },
      load,
      saveData: false,
    });
    expect(load).not.toHaveBeenCalled();
    expect(pending).toHaveLength(1);
    for (const cb of pending) cb();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('saveData: true → bez planowania i bez pobrania', () => {
    const idle = vi.fn((cb: () => void) => {
      cb();
    });
    const load = vi.fn(() => Promise.resolve());
    mod.prefetchFocus({ idle, load, saveData: true });
    expect(idle).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it('odrzucone pobranie → bez nieobsłużonego odrzucenia', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      mod.prefetchFocus({
        idle: (cb) => {
          cb();
        },
        load: () => Promise.reject(new Error('chunk')),
        saveData: false,
      });
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('błąd synchroniczny w load → bez wyjątku', () => {
    expect(() => {
      mod.prefetchFocus({
        idle: (cb) => {
          cb();
        },
        load: () => {
          throw new Error('sync');
        },
        saveData: false,
      });
    }).not.toThrow();
  });

  it('bez requestIdleCallback → fallback setTimeout', () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('requestIdleCallback', undefined);
      const load = vi.fn(() => Promise.resolve());
      mod.prefetchFocus({ load, saveData: false });
      expect(load).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2000);
      expect(load).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('z requestIdleCallback → planuje z limitem czasu', () => {
    const ric = vi.fn();
    vi.stubGlobal('requestIdleCallback', ric);
    try {
      mod.prefetchFocus({ load: () => Promise.resolve(), saveData: false });
      expect(ric).toHaveBeenCalledWith(expect.any(Function), { timeout: 10_000 });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
