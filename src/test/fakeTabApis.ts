/**
 * Fałszywe Web Locks i BroadcastChannel do testów (jsdom/node ich nie mają albo nie łączą kart).
 *
 * `FakeLockCore` to „przeglądarka”: wspólny stan blokad dla wielu kart; `core.client()` daje
 * `LockManager` jednej karty. Modeluje tylko tryb `exclusive`: kolejkę FIFO, `ifAvailable`
 * (wolna i pusta kolejka, inaczej callback z `null`), `steal` (obietnica dotychczasowego
 * właściciela odrzucana `AbortError`, nowy dostaje blokadę od razu), `signal` (przerwanie
 * oczekiwania w kolejce → `AbortError`) i zwolnienie po rozstrzygnięciu obietnicy z callbacku.
 * `core.crash(client)` = zamknięcie karty: przeglądarka zwalnia jej blokady bez żadnych zdarzeń.
 *
 * `ChannelBus` łączy kanały o tej samej nazwie; jak prawdziwy BroadcastChannel nie dostarcza
 * wiadomości nadawcy, dostarcza asynchronicznie i nie po `close()`.
 */

const abortError = (): DOMException =>
  new DOMException('The lock request was aborted.', 'AbortError');

interface Pending {
  readonly client: object;
  readonly grant: (lock: Lock) => void;
  readonly fail: (err: unknown) => void;
}

interface Holder {
  readonly client: object;
  readonly fail: (err: unknown) => void;
}

export class FakeLockCore {
  private readonly held = new Map<string, Holder>();
  private readonly queues = new Map<string, Pending[]>();
  private readonly crashed = new Set<object>();

  client(): LockManager {
    return new FakeLocks(this);
  }

  /** Klient trzymający blokadę `name` albo `null`. */
  holder(name: string): object | null {
    return this.held.get(name)?.client ?? null;
  }

  queueLength(name: string): number {
    return this.queues.get(name)?.length ?? 0;
  }

  /** Karta zamknięta/zabita: blokady zwolnione, oczekujące usunięte, obietnice nigdy się nie rozstrzygają. */
  crash(client: LockManager): void {
    this.crashed.add(client);
    for (const [name, queue] of this.queues) {
      this.queues.set(
        name,
        queue.filter((p) => p.client !== client),
      );
    }
    for (const [name, h] of [...this.held]) {
      if (h.client === client) this.releaseAndGrantNext(name, h);
    }
  }

  /** @internal */
  request(
    client: object,
    name: string,
    options: LockOptions,
    run: (lock: Lock | null) => Promise<unknown>,
    settle: { resolve: (v: unknown) => void; reject: (e: unknown) => void },
  ): void {
    if (this.crashed.has(client)) return;
    if (options.signal?.aborted === true) {
      settle.reject(abortError());
      return;
    }
    const queue = this.queues.get(name) ?? [];
    this.queues.set(name, queue);

    const start = (lock: Lock): void => {
      const holder: Holder = { client, fail: settle.reject };
      this.held.set(name, holder);
      run(lock).then(
        (v) => {
          if (this.held.get(name) !== holder) return; // skradziona: obietnica już odrzucona
          this.releaseAndGrantNext(name, holder);
          if (!this.crashed.has(client)) settle.resolve(v);
        },
        (e: unknown) => {
          if (this.held.get(name) !== holder) return;
          this.releaseAndGrantNext(name, holder);
          if (!this.crashed.has(client)) settle.reject(e);
        },
      );
    };

    const lock: Lock = { name, mode: 'exclusive' };

    if (options.steal === true) {
      const current = this.held.get(name);
      if (current !== undefined) {
        this.held.delete(name);
        current.fail(abortError());
      }
      start(lock);
      return;
    }

    if (options.ifAvailable === true) {
      if (this.held.has(name) || queue.length > 0) {
        run(null).then(settle.resolve, settle.reject);
        return;
      }
      start(lock);
      return;
    }

    if (!this.held.has(name) && queue.length === 0) {
      start(lock);
      return;
    }

    const pending: Pending = {
      client,
      grant: start,
      fail: settle.reject,
    };
    queue.push(pending);
    options.signal?.addEventListener('abort', () => {
      const q = this.queues.get(name) ?? [];
      const i = q.indexOf(pending);
      if (i === -1) return; // już przyznana albo usunięta
      q.splice(i, 1);
      pending.fail(abortError());
    });
  }

  private releaseAndGrantNext(name: string, holder: Holder): void {
    if (this.held.get(name) !== holder) return;
    this.held.delete(name);
    const next = this.queues.get(name)?.shift();
    if (next !== undefined) next.grant({ name, mode: 'exclusive' });
  }

  /** @internal */
  snapshot(): LockManagerSnapshot {
    return {
      held: [...this.held.keys()].map((name) => ({ name, mode: 'exclusive' })),
      pending: [...this.queues].flatMap(([name, q]) =>
        q.map((): LockInfo => ({ name, mode: 'exclusive' })),
      ),
    };
  }
}

class FakeLocks implements LockManager {
  private readonly core: FakeLockCore;

  constructor(core: FakeLockCore) {
    this.core = core;
  }

  query(): Promise<LockManagerSnapshot> {
    return Promise.resolve(this.core.snapshot());
  }

  request<T>(name: string, callback: LockGrantedCallback<T>): Promise<Awaited<T>>;
  request<T>(
    name: string,
    options: LockOptions,
    callback: LockGrantedCallback<T>,
  ): Promise<Awaited<T>>;
  request<T>(
    name: string,
    optionsOrCallback: LockOptions | LockGrantedCallback<T>,
    maybeCallback?: LockGrantedCallback<T>,
  ): Promise<Awaited<T>> {
    const options = typeof optionsOrCallback === 'function' ? {} : optionsOrCallback;
    const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
    if (callback === undefined) return Promise.reject(new TypeError('callback required'));
    if (options.steal === true && (options.ifAvailable === true || options.signal !== undefined)) {
      return Promise.reject(new DOMException('steal with ifAvailable/signal', 'NotSupportedError'));
    }
    if (options.ifAvailable === true && options.signal !== undefined) {
      return Promise.reject(new DOMException('ifAvailable with signal', 'NotSupportedError'));
    }
    return new Promise<Awaited<T>>((resolve, reject) => {
      this.core.request(
        this,
        name,
        options,
        // Callback wołany asynchronicznie, jak w przeglądarce.
        (lock) => Promise.resolve().then(() => callback(lock)),
        {
          resolve: (v) => {
            // cast: wartość pochodzi z `callback` typu T po `await` — to dokładnie Awaited<T>
            resolve(v as Awaited<T>);
          },
          reject,
        },
      );
    });
  }
}

export class ChannelBus {
  private readonly channels = new Set<FakeChannel>();

  readonly open = (name: string): BroadcastChannel => {
    const ch = new FakeChannel(name, this);
    this.channels.add(ch);
    return ch;
  };

  /** Liczba otwartych kanałów o nazwie `name`. */
  openCount(name: string): number {
    return [...this.channels].filter((c) => c.name === name).length;
  }

  /** Wiadomość „z zewnątrz” (inna, obca karta) do wszystkich kanałów `name`. */
  inject(name: string, data: unknown): void {
    this.deliver(null, name, data);
  }

  /** @internal */
  deliver(from: FakeChannel | null, name: string, data: unknown): void {
    for (const ch of this.channels) {
      if (ch === from || ch.name !== name) continue;
      queueMicrotask(() => {
        ch.receive(data);
      });
    }
  }

  /** @internal */
  remove(ch: FakeChannel): void {
    this.channels.delete(ch);
  }
}

class FakeChannel extends EventTarget implements BroadcastChannel {
  onmessage: ((this: BroadcastChannel, ev: MessageEvent) => unknown) | null = null;
  onmessageerror: ((this: BroadcastChannel, ev: MessageEvent) => unknown) | null = null;
  private closed = false;

  readonly name: string;
  private readonly bus: ChannelBus;

  constructor(name: string, bus: ChannelBus) {
    super();
    this.name = name;
    this.bus = bus;
  }

  postMessage(message: unknown): void {
    if (this.closed) throw new DOMException('Channel is closed', 'InvalidStateError');
    this.bus.deliver(this, this.name, message);
  }

  close(): void {
    this.closed = true;
    this.bus.remove(this);
  }

  /** @internal */
  receive(data: unknown): void {
    if (this.closed) return;
    const ev = new MessageEvent('message', { data });
    this.onmessage?.call(this, ev);
    this.dispatchEvent(ev);
  }
}
