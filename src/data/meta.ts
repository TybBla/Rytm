/** Metadane rekordów synchronizowanych: identyfikatory, zegary pól, tombstone. */
import { uuidv7 } from 'uuidv7';
import type { RecordMeta } from './schemas';

/** UUID v7 — sortowalny czasowo (monotoniczny także w tej samej milisekundzie). */
export function newId(): string {
  return uuidv7();
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Równość strukturalna danych JSON-owych (kolejność kluczy bez znaczenia). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

/** Zmiany pól rekordu; `undefined` czyści pole opcjonalne (to też zmiana z zegarem). */
export type FieldChanges<T extends RecordMeta> = {
  [K in keyof Omit<T, keyof RecordMeta>]?: T[K] | undefined;
};

/**
 * Nanosi `changes` na rekord. `fieldClock[pole] = now` i `updatedAt = now` tylko dla pól
 * faktycznie zmienionych; gdy nic się nie zmieniło — zwraca ten sam obiekt.
 * `undefined` dla pola obecnego w rekordzie usuwa klucz (zmiana); dla nieobecnego — nic.
 */
export function touch<T extends RecordMeta>(rec: T, changes: FieldChanges<T>, now: number): T {
  const current: Record<string, unknown> = rec;
  const sets: [string, unknown][] = [];
  const clears: string[] = [];
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined) {
      if (Object.hasOwn(rec, k)) clears.push(k);
    } else if (!deepEqual(current[k], v)) {
      sets.push([k, v]);
    }
  }
  if (sets.length === 0 && clears.length === 0) return rec;
  const fieldClock = { ...rec.fieldClock };
  const next: T = { ...rec, updatedAt: now, fieldClock };
  for (const [k, v] of sets) {
    Reflect.set(next, k, v);
    fieldClock[k] = now;
  }
  for (const k of clears) {
    Reflect.deleteProperty(next, k);
    fieldClock[k] = now;
  }
  return next;
}

/** Tombstone: ustawia `deletedAt` (i jego zegar). Ponowne usunięcie nic nie zmienia. */
export function softDelete<T extends RecordMeta>(rec: T, now: number): T {
  if (rec.deletedAt !== undefined) return rec;
  return {
    ...rec,
    deletedAt: now,
    updatedAt: now,
    fieldClock: { ...rec.fieldClock, deletedAt: now },
  };
}
