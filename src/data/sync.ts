/**
 * Warstwa danych pod synchronizację: stan sync, zbieranie outboxu do wysyłki, zapis rekordów
 * z serwera BEZ outboxu (zapis zdalny nie budzi kolejnego push) i porządki lokalne.
 * Kształt wiersza serwera: `{ id, data, field_clock, created_at, updated_at, deleted_at,
 * base_doc_clock? }`; `data` = pola rekordu bez meta i bez `ownerId`.
 */
import type { Table } from 'dexie';
import type { z } from 'zod';
import { isPurgeableTombstone, mergeRecords, type SyncRecord } from '../domain/sync';
import type { RytmDB } from './db';
import { newId } from './meta';
import { seedDefaults } from './repositories';
import {
  CategorySchema,
  DeadlineSchema,
  FocusSessionSchema,
  NoteSchema,
  PlantStateRecordSchema,
  SERVER_TABLES,
  SettingsSchema,
  SYNC_STATE_KEY,
  SYNCED_TABLES,
  SyncStateRecordSchema,
  TaskSchema,
  type RecordMeta,
  type ServerTable,
  type SyncOutboxEntry,
  type SyncStateRecord,
} from './schemas';

export { SERVER_TABLES, type ServerTable, type SyncStateRecord } from './schemas';

/** Wiersz w kształcie serwera (wysyłany do `sync_push`, zwracany przez pull). */
export type ServerRow = {
  id: string;
  data: Record<string, unknown>;
  field_clock: Record<string, number>;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** Tylko `notes`: `fieldClock.doc` ostatnio uzgodniony z serwerem (brak = 0). */
  base_doc_clock?: number;
};

export type PushBatch = { table: ServerTable; rows: ServerRow[] };

const SCHEMAS: Record<ServerTable, z.ZodType<RecordMeta>> = {
  categories: CategorySchema,
  tasks: TaskSchema,
  deadlines: DeadlineSchema,
  sessions: FocusSessionSchema,
  notes: NoteSchema,
  plant: PlantStateRecordSchema,
  settings: SettingsSchema,
};

/** Klucze spoza `data` (serwer je odrzuca). */
const NOT_DATA = new Set(['id', 'createdAt', 'updatedAt', 'deletedAt', 'fieldClock', 'ownerId']);

function table(db: RytmDB, t: ServerTable): Table<RecordMeta, string> {
  // cast: każda tabela serwerowa przechowuje rekordy z RecordMeta (schematy wyżej)
  return db.table(t);
}

const isServerTable = (t: string): t is ServerTable =>
  (SERVER_TABLES as readonly string[]).includes(t);

const emptyState = (): SyncStateRecord => ({ key: SYNC_STATE_KEY, cursors: {}, noteBase: {} });

export async function getSyncState(db: RytmDB): Promise<SyncStateRecord> {
  const raw = await db.syncState.get(SYNC_STATE_KEY);
  const parsed = SyncStateRecordSchema.safeParse(raw);
  return parsed.success ? parsed.data : emptyState();
}

/** Płytkie scalenie `patch` ze stanem (podaj pełne `cursors`/`noteBase`, jeśli je zmieniasz). */
export async function setSyncState(
  db: RytmDB,
  patch: Partial<Omit<SyncStateRecord, 'key'>>,
): Promise<void> {
  await db.transaction('rw', db.syncState, async () => {
    const next = SyncStateRecordSchema.parse({ ...(await getSyncState(db)), ...patch });
    await db.syncState.put(next);
  });
}

/** Rekord klienta → wiersz serwera (bez `ownerId`, meta poza `data`). */
export function toServerRow(rec: RecordMeta & Record<string, unknown>): ServerRow {
  const data = Object.fromEntries(
    Object.entries(rec).filter(([k, v]) => !NOT_DATA.has(k) && v !== undefined),
  );
  return {
    id: rec.id,
    data,
    field_clock: { ...rec.fieldClock },
    created_at: rec.createdAt,
    updated_at: rec.updatedAt,
    deleted_at: rec.deletedAt ?? null,
  };
}

/**
 * Wiersz serwera → rekord klienta zwalidowany schematem tabeli (`undefined` gdy nieprawidłowy).
 * `ownerId` z parametru (serwer go nie zwraca w `data`).
 */
export function fromServerRow(
  t: ServerTable,
  row: unknown,
  ownerId: string | undefined,
): RecordMeta | undefined {
  if (typeof row !== 'object' || row === null) return undefined;
  const r = row as Record<string, unknown>; // cast: obiekt, pola sprawdza Zod niżej
  const data = r['data'];
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  if (Object.keys(data).some((k) => NOT_DATA.has(k))) return undefined;
  const deleted = r['deleted_at'];
  const parsed = SCHEMAS[t].safeParse({
    ...data,
    id: r['id'],
    createdAt: r['created_at'],
    updatedAt: r['updated_at'],
    ...(deleted !== null && deleted !== undefined && { deletedAt: deleted }),
    fieldClock: r['field_clock'],
    ...(ownerId !== undefined && { ownerId }),
  });
  return parsed.success ? parsed.data : undefined;
}

/**
 * Unikalne rekordy z outboxu (najstarsze wpisy najpierw, maks. `limit` rekordów) w aktualnym
 * stanie tabeli, jako wiersze serwera; `entryIds` = wszystkie wpisy tych rekordów (oraz wpisy
 * rekordów, których już nie ma). Wpisy `research` są od razu kasowane (nie synchronizujemy).
 */
export async function collectPush(
  db: RytmDB,
  limit = 200,
): Promise<{ entryIds: string[]; batches: PushBatch[] }> {
  return db.transaction(
    'rw',
    [db.outbox, db.syncState, ...SERVER_TABLES.map((t) => db.table(t))],
    async () => {
      const entries: SyncOutboxEntry[] = await db.outbox.orderBy('at').toArray();
      const drop = entries.filter((e) => !isServerTable(e.table)).map((e) => e.id);
      if (drop.length > 0) await db.outbox.bulkDelete(drop);
      const state = await getSyncState(db);
      const chosen = new Map<string, string[]>(); // `${table}\u0000${id}` → id wpisów
      for (const e of entries) {
        if (!isServerTable(e.table)) continue;
        const key = `${e.table}\u0000${e.recordId}`;
        const ids = chosen.get(key);
        if (ids !== undefined) ids.push(e.id);
        else if (chosen.size < limit) chosen.set(key, [e.id]);
      }
      const entryIds: string[] = [];
      const byTable = new Map<ServerTable, ServerRow[]>();
      for (const [key, ids] of chosen) {
        entryIds.push(...ids);
        const [t, id] = key.split('\u0000') as [ServerTable, string]; // cast: klucz zbudowany wyżej
        const rec = await table(db, t).get(id);
        if (rec === undefined) continue; // rekord usunięty na stałe — wpis tylko do skasowania
        const row = toServerRow(rec);
        if (t === 'notes') row.base_doc_clock = state.noteBase[id] ?? 0;
        const rows = byTable.get(t) ?? [];
        rows.push(row);
        byTable.set(t, rows);
      }
      const batches = SERVER_TABLES.flatMap((t) => {
        const rows = byTable.get(t);
        return rows === undefined ? [] : [{ table: t, rows }];
      });
      return { entryIds, batches };
    },
  );
}

/** Potwierdzenie push: kasuje TYLKO podane wpisy (nowsze zostają) i zapisuje bazy notatek. */
export async function ackPush(
  db: RytmDB,
  entryIds: string[],
  pushedNotes: { id: string; docClock: number }[],
): Promise<void> {
  await db.transaction('rw', db.outbox, db.syncState, async () => {
    await db.outbox.bulkDelete(entryIds);
    if (pushedNotes.length === 0) return;
    const state = await getSyncState(db);
    const noteBase = { ...state.noteBase };
    for (const n of pushedNotes) noteBase[n.id] = Math.max(noteBase[n.id] ?? 0, n.docClock);
    await db.syncState.put({ ...state, noteBase });
  });
}

/**
 * Zapis strony pull: walidacja Zod (nieprawidłowe pomijane i liczone), `mergeRecords(local,
 * remote)`, `ownerId` = `syncState.ownerId`, zapis bez outboxu, jedna transakcja.
 * Notatki: `noteBase[id] = max(noteBase[id], remote.fieldClock.doc)` (nigdy nie maleje).
 * Scalenie łamiące schemat → zapisany rekord serwera, liczony w `repaired` (także w `applied`).
 */
export async function applyRemote(
  db: RytmDB,
  t: ServerTable,
  rows: unknown[],
): Promise<{ applied: number; invalid: number; repaired: number }> {
  const tbl = table(db, t);
  return db.transaction('rw', tbl, db.syncState, async () => {
    const state = await getSyncState(db);
    const noteBase = { ...state.noteBase };
    let applied = 0;
    let invalid = 0;
    let repaired = 0;
    for (const row of rows) {
      const remote = fromServerRow(t, row, state.ownerId);
      if (remote === undefined) {
        invalid++;
        continue;
      }
      const local = await tbl.get(remote.id);
      // cast: RecordMeta spełnia kształt SyncRecord (fieldClock, createdAt, updatedAt)
      const merged =
        local === undefined
          ? remote
          : (mergeRecords(local as SyncRecord, remote as SyncRecord) as RecordMeta);
      const checked = SCHEMAS[t].safeParse(merged);
      // mieszanka pól dwóch poprawnych wersji może złamać refine (np. kategoria key/name) —
      // wtedy wygrywa cała wersja serwera (źródło prawdy)
      if (!checked.success) repaired++;
      const out: RecordMeta = { ...(checked.success ? checked.data : remote) };
      if (state.ownerId !== undefined) out.ownerId = state.ownerId;
      await tbl.put(out);
      const docClock = remote.fieldClock['doc'];
      if (t === 'notes' && docClock !== undefined) {
        noteBase[remote.id] = Math.max(noteBase[remote.id] ?? 0, docClock);
      }
      applied++;
    }
    if (t === 'notes') await db.syncState.put({ ...state, noteBase });
    return { applied, invalid, repaired };
  });
}

/** Wpis outbox dla każdego rekordu tabel serwerowych (pierwsze logowanie / upload). */
export async function enqueueAll(db: RytmDB, now: number): Promise<number> {
  return db.transaction('rw', [db.outbox, ...SERVER_TABLES.map((t) => db.table(t))], async () => {
    let n = 0;
    for (const t of SERVER_TABLES) {
      const recs = await table(db, t).toArray();
      const entries: SyncOutboxEntry[] = recs.map((r) => {
        const fields = Object.keys(r.fieldClock);
        return {
          id: newId(),
          table: t,
          recordId: r.id,
          changedFields: fields.length > 0 ? fields : ['id'],
          at: now,
        };
      });
      await db.outbox.bulkAdd(entries);
      n += entries.length;
    }
    return n;
  });
}

/**
 * Usuwa lokalnie tombstony starsze niż 90 dni. Wołać po udanym sync. Pomija rekordy, które
 * mają jeszcze wpis w outboxie (usunięcie nie dotarło na serwer). Zwraca liczbę usuniętych.
 */
export async function purgeLocalTombstones(db: RytmDB, now: number): Promise<number> {
  return db.transaction('rw', [db.outbox, ...SERVER_TABLES.map((t) => db.table(t))], async () => {
    const key = (t: string, id: string) => `${t}\u0000${id}`;
    const pending = new Set((await db.outbox.toArray()).map((e) => key(e.table, e.recordId)));
    let n = 0;
    for (const t of SERVER_TABLES) {
      const ids = (await table(db, t).toArray())
        .filter((r) => isPurgeableTombstone(r, now) && !pending.has(key(t, r.id)))
        .map((r) => r.id);
      await table(db, t).bulkDelete(ids);
      n += ids.length;
    }
    return n;
  });
}

/**
 * Czyści wszystkie tabele (także `research`, outbox i `syncState`), potem `seedDefaults`
 * ze strefą z dotychczasowych ustawień (albo `Intl`).
 */
export async function wipeLocal(db: RytmDB, now: number): Promise<void> {
  const prev = await db.settings.get('settings');
  const timeZone = prev?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const all = [...SYNCED_TABLES.map((t) => db.table(t)), db.outbox, db.syncState];
  await db.transaction('rw', all, async () => {
    for (const tbl of all) await tbl.clear();
  });
  await seedDefaults(db, now, timeZone);
}
