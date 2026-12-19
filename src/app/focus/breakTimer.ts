/**
 * Przerwa po ukończonej sesji (Ruling 25): nie jest `FocusSession`, nie jest liczona ani
 * logowana — tylko `localStorage['rytm.break'] = { endsAt }`, żeby przeżyła przeładowanie
 * i była widoczna w innych kartach (zdarzenie `storage`). Błędy storage są ciche.
 */
import { z } from 'zod';

export const BREAK_KEY = 'rytm.break';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const BreakSchema = z.object({ endsAt: z.number() });

/** Zapisuje przerwę `breakMin` minut od `now`; zwraca `endsAt`. */
export function startBreak(storage: StorageLike, now: number, breakMin: number): number {
  const endsAt = now + Math.max(1, Math.round(breakMin)) * 60_000;
  try {
    storage.setItem(BREAK_KEY, JSON.stringify({ endsAt }));
  } catch {
    // tryb prywatny / pełny storage — przerwa trwa tylko w pamięci tej karty
  }
  return endsAt;
}

/** Trwająca przerwa albo `null`; przeterminowana lub uszkodzona → `null` i usunięcie. */
export function readBreak(storage: StorageLike, now: number): { endsAt: number } | null {
  let raw: string | null;
  try {
    raw = storage.getItem(BREAK_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const r = BreakSchema.safeParse(parsed);
  if (!r.success || r.data.endsAt <= now) {
    clearBreak(storage);
    return null;
  }
  return { endsAt: r.data.endsAt };
}

export function clearBreak(storage: StorageLike): void {
  try {
    storage.removeItem(BREAK_KEY);
  } catch {
    // brak storage — nic do usunięcia
  }
}
