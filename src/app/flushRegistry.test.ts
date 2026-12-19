import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFlushRegistry } from './flushRegistry';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createFlushRegistry', () => {
  it('sync wszystkich przed async któregokolwiek', async () => {
    const order: string[] = [];
    const r = createFlushRegistry();
    for (const name of ['a', 'b']) {
      r.register({
        sync: () => order.push('sync:' + name),
        async: () => {
          order.push('async:' + name);
          return Promise.resolve();
        },
      });
    }
    await r.flushAll(1000);
    expect(order).toEqual(['sync:a', 'sync:b', 'async:a', 'async:b']);
  });

  it('sync wołane synchronicznie w chwili flushAll', () => {
    const r = createFlushRegistry();
    const sync = vi.fn();
    r.register({ sync, async: () => Promise.resolve() });
    void r.flushAll(1000);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('wiszące async → flushAll rozwiązuje się po limicie i nie zostawia timera', async () => {
    const r = createFlushRegistry();
    r.register({ sync: () => undefined, async: () => new Promise<void>(() => undefined) });
    let done = false;
    void r.flushAll(1000).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('szybkie async → bez czekania na limit, timer zdjęty', async () => {
    const r = createFlushRegistry();
    r.register({ sync: () => undefined, async: () => Promise.resolve() });
    let done = false;
    void r.flushAll(1000).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('wyjątek w sync lub async jednego haka nie blokuje pozostałych', async () => {
    const r = createFlushRegistry();
    const sync = vi.fn();
    const async = vi.fn(() => Promise.resolve());
    r.register({
      sync: () => {
        throw new Error('sync');
      },
      async: () => {
        throw new Error('async');
      },
    });
    r.register({ sync, async });
    r.register({ sync: () => undefined, async: () => Promise.reject(new Error('odrzucone')) });
    await expect(r.flushAll(1000)).resolves.toBeUndefined();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(async).toHaveBeenCalledTimes(1);
  });

  it('odrejestrowanie → hak nie jest wołany; size liczy haki', async () => {
    const r = createFlushRegistry();
    const sync = vi.fn();
    const off = r.register({ sync, async: () => Promise.resolve() });
    expect(r.size).toBe(1);
    off();
    off();
    expect(r.size).toBe(0);
    await r.flushAll(1000);
    expect(sync).not.toHaveBeenCalled();
  });

  it('ten sam obiekt zarejestrowany dwa razy → dwie rejestracje, osobne odrejestrowanie', async () => {
    const r = createFlushRegistry();
    const sync = vi.fn();
    const hook = { sync, async: () => Promise.resolve() };
    const off1 = r.register(hook);
    r.register(hook);
    off1();
    await r.flushAll(1000);
    expect(sync).toHaveBeenCalledTimes(1);
  });
});
