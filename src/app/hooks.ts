import { createContext, useContext, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { RytmDB } from '@/data/db';
import type { Repositories } from '@/data/repositories';
import type { FocusSession, Settings } from '@/data/schemas';
import type { FlushHook, FlushRegistry } from './flushRegistry';

export interface DataContextValue {
  db: RytmDB;
  repos: Repositories;
  /** Haki opróżniania wołane przed zamknięciem bazy przy `versionchange` (Ruling 15 etapu 1e). */
  flush: FlushRegistry;
}

export const DataContext = createContext<DataContextValue | undefined>(undefined);

function useData(): DataContextValue {
  const value = useContext(DataContext);
  if (value === undefined) throw new Error('Brak <DataProvider> nad tym komponentem');
  return value;
}

export function useDb(): RytmDB {
  return useData().db;
}

export function useRepos(): Repositories {
  return useData().repos;
}

/** `undefined` do czasu pierwszego odczytu. */
export function useSettings(): Settings | undefined {
  const repos = useRepos();
  return useLiveQuery(() => repos.settings.get(), [repos]);
}

/** Pierwsza sesja `running|paused`: `undefined` = jeszcze wczytuję, `null` = brak aktywnej sesji. */
export function useActiveSession(): FocusSession | null | undefined {
  const repos = useRepos();
  return useLiveQuery(async () => (await repos.sessions.active())[0] ?? null, [repos]);
}

/**
 * Rejestruje hak opróżniania (np. autozapis notatki) na czas montażu; `null` = nic.
 * Hak powinien być stabilny (`useMemo`) — zmiana obiektu to ponowna rejestracja.
 */
export function useRegisterFlush(hook: FlushHook | null): void {
  const registry = useData().flush;
  useEffect(() => {
    if (hook === null) return;
    return registry.register(hook);
  }, [registry, hook]);
}
