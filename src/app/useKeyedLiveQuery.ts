import { useLiveQuery } from 'dexie-react-hooks';

/**
 * `useLiveQuery` z kluczem: przy zmianie `key` (np. dnia po północy) `useLiveQuery`
 * oddaje jeszcze poprzedni wynik, więc ekran mignąłby starymi danymi. Tu wynik
 * z innego klucza jest `undefined` (stan ładowania), dopóki nie nadejdzie bieżący.
 * Zmienne użyte w `querier` muszą trafić do `deps` albo do `key` — hook ich nie śledzi.
 */
export function useKeyedLiveQuery<T>(
  key: string,
  querier: () => Promise<T>,
  deps: readonly unknown[],
): T | undefined {
  const result = useLiveQuery(async () => ({ key, value: await querier() }), [key, ...deps]);
  return result?.key === key ? result.value : undefined;
}
