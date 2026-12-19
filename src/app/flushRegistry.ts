/**
 * Haki opróżniania przed zamknięciem bazy (Ruling 15 etapu 1e): `DataProvider` przy
 * `versionchange` woła `sync()` wszystkich (szkic awaryjny), potem czeka na `async()` (zapis do
 * Dexie) najwyżej `timeoutMs` i dopiero wtedy zamyka połączenie. Błąd jednego haka nie
 * zatrzymuje pozostałych.
 */
export interface FlushHook {
  sync(): void;
  async(): Promise<void>;
}

export interface FlushRegistry {
  /** Rejestruje hak; zwraca odrejestrowanie (idempotentne). */
  register(h: FlushHook): () => void;
  /** Liczba zarejestrowanych haków. */
  readonly size: number;
  /** `sync()` wszystkich synchronicznie, potem `async()` z limitem czasu. Nigdy nie odrzuca. */
  flushAll(timeoutMs: number): Promise<void>;
}

export function createFlushRegistry(): FlushRegistry {
  /** Rejestracje jako osobne wpisy — ten sam obiekt dwa razy = dwie rejestracje. */
  const hooks = new Set<{ readonly hook: FlushHook }>();
  return {
    register(hook) {
      const entry = { hook };
      hooks.add(entry);
      return () => {
        hooks.delete(entry);
      };
    },
    get size() {
      return hooks.size;
    },
    async flushAll(timeoutMs) {
      const list = [...hooks].map((e) => e.hook);
      for (const h of list) {
        try {
          h.sync();
        } catch {
          // izolowane — reszta haków musi zdążyć przed zamknięciem bazy
        }
      }
      const all = Promise.allSettled(
        list.map(async (h) => {
          await h.async();
        }),
      );
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      });
      try {
        await Promise.race([all, limit]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
