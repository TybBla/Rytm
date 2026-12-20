/**
 * Scalanie rekordów synchronizowanych: LWW per pole (`fieldClock`).
 * Ta sama reguła działa na serwerze w `sync_push` (Postgres) — serwer rozstrzyga wyścigi,
 * klient używa jej do scalania stron pull z lokalnymi zmianami.
 */

/** Tombstony (`deletedAt`) żyją 90 dni, potem są czyszczone (serwer i klient po sync). */
export const TOMBSTONE_TTL_MS = 90 * 24 * 3600 * 1000;

export type SyncRecord = {
  id: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  fieldClock: Record<string, number>;
  [k: string]: unknown;
};

/** Pola meta scalane osobnymi regułami; `deletedAt` jest zwykłym polem LWW. */
const META = new Set(['id', 'createdAt', 'updatedAt', 'fieldClock']);

/**
 * Klucz remisu: `JSON.stringify` wartości, brak wartości = ''. Serwer porównuje
 * `coalesce(value::text, '')` z `collate "C"`. Dla skalarów (liczby całkowite, tekst, bool)
 * wynik jest ten sam; dla obiektów `jsonb::text` sortuje klucze i dodaje spacje, więc rzadki
 * remis może wypaść inaczej — wtedy wygrywa wersja serwera i klient dostaje ją w pull.
 */
function tieKey(v: unknown): string {
  return v === undefined ? '' : JSON.stringify(v);
}

/** `a` wygrywa pole `k`? Wyższy zegar; remis → leksykograficznie większy `tieKey`. */
function aWins(a: SyncRecord, b: SyncRecord, k: string): boolean {
  const ca = a.fieldClock[k] ?? 0;
  const cb = b.fieldClock[k] ?? 0;
  if (ca !== cb) return ca > cb;
  return tieKey(a[k]) >= tieKey(b[k]);
}

/**
 * Scala dwie wersje tego samego rekordu (to samo `id`). Przemienne, łączne, idempotentne.
 * Pole bez wpisu w `fieldClock` ma zegar 0; wartość `undefined` po wygranej usuwa klucz.
 */
export function mergeRecords<T extends SyncRecord>(a: T, b: T): T {
  const fieldClock: Record<string, number> = { ...a.fieldClock };
  for (const [k, c] of Object.entries(b.fieldClock)) {
    fieldClock[k] = Math.max(fieldClock[k] ?? 0, c);
  }
  const out: Record<string, unknown> = {
    id: a.id,
    createdAt: Math.min(a.createdAt, b.createdAt),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    fieldClock,
  };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (META.has(k)) continue;
    const v = aWins(a, b, k) ? a[k] : b[k];
    if (v !== undefined) out[k] = v;
  }
  // Wynik ma pola obu wejść tego samego typu T, każde z jednego z nich.
  return out as T;
}

/** Tytuł kopii konfliktowej notatki. */
export function conflictCopyTitle(title: string, device: string, dateText: string): string {
  return `${title} (wersja z ${device}, ${dateText})`;
}

/** Tombstone starszy niż `TOMBSTONE_TTL_MS` — można usunąć na stałe. */
export function isPurgeableTombstone(rec: SyncRecord, now: number): boolean {
  return rec.deletedAt !== undefined && now - rec.deletedAt > TOMBSTONE_TTL_MS;
}
