import { createContext, useContext, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDb } from '@/app/hooks';

/**
 * Bieżące tytuły celów linków notatki (Ruling 5) — bez TipTapa, więc lista notatek
 * może importować ten moduł bez ciągnięcia edytora do głównego chunka.
 */
export interface NoteTitle {
  title: string;
  /** `false` = notatka usunięta (tombstone) albo nieistniejąca → link „martwy”. */
  live: boolean;
}

export type NoteTitles = ReadonlyMap<string, NoteTitle>;

const EMPTY: NoteTitles = new Map();

/** `undefined` w kontekście = tytuły jeszcze się wczytują (NodeView pokazuje etykietę bez „martwości”). */
export const NoteTitlesContext = createContext<NoteTitles | undefined>(undefined);

export function useNoteTitlesContext(): NoteTitles | undefined {
  return useContext(NoteTitlesContext);
}

/**
 * Tytuły tylko dla `ids` (`bulkGet`, nie cała tabela — autozapis nie przelicza 500 rekordów).
 * `undefined` do czasu pierwszego odczytu. Brakujące id → `{ title: '', live: false }`.
 */
export function useNoteTitles(ids: readonly string[]): NoteTitles | undefined {
  const db = useDb();
  // Klucz zależności niezależny od tożsamości tablicy (wołający zwykle tworzy nową co render).
  const key = useMemo(() => [...new Set(ids)].join('\u0000'), [ids]);
  return useLiveQuery(async () => {
    if (key === '') return EMPTY;
    const unique = key.split('\u0000');
    const recs = await db.notes.bulkGet(unique);
    const out = new Map<string, NoteTitle>();
    unique.forEach((id, i) => {
      const r = recs[i];
      out.set(
        id,
        r === undefined
          ? { title: '', live: false }
          : { title: r.title, live: r.deletedAt === undefined },
      );
    });
    return out;
  }, [db, key]);
}
