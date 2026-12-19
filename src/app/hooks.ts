import { createContext, useContext } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { RytmDB } from '@/data/db';
import type { Repositories } from '@/data/repositories';
import type { FocusSession, Settings } from '@/data/schemas';

export interface DataContextValue {
  db: RytmDB;
  repos: Repositories;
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
