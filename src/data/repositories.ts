/**
 * Repozytoria: jedyna droga zapisu do bazy. Każda mutacja (rekord + wpis outbox) idzie w JEDNEJ
 * transakcji rw — albo oba zapisy, albo żaden. Rekordy walidowane schematem Zod przed zapisem.
 * Odczyty pomijają tombstone'y (`deletedAt`).
 */
import type { Table } from 'dexie';
import type { z } from 'zod';
import { addDays, type DayKey } from '../domain/day';
import type { RytmDB } from './db';
import { deepEqual, newId, softDelete, touch, type FieldChanges } from './meta';
import {
  CategorySchema,
  DEFAULT_CATEGORIES,
  DEFAULT_CATEGORY_ID,
  DeadlineSchema,
  FocusSessionSchema,
  NoteSchema,
  PLANT_ID,
  PlantStateRecordSchema,
  RecordMetaSchema,
  RESEARCH_ID,
  ResearchStateSchema,
  SETTINGS_ID,
  SettingsSchema,
  SyncOutboxEntrySchema,
  TaskSchema,
  type RecordMeta,
  type Task,
  type SyncedTable,
} from './schemas';

/** Rekord o danym id nie istnieje (lub jest usunięty). */
export class NotFoundError extends Error {
  readonly table: SyncedTable;
  readonly id: string;
  constructor(table: SyncedTable, id: string) {
    super(`Brak rekordu ${table}/${id}`);
    // nie 'NotFoundError': Dexie zamienia błędy o nazwach DOMException na DexieError
    this.name = 'RecordNotFoundError';
    this.table = table;
    this.id = id;
  }
}

/** Singleton już istnieje — `create` go nie nadpisze. */
export class AlreadyExistsError extends Error {
  readonly table: SyncedTable;
  readonly id: string;
  constructor(table: SyncedTable, id: string) {
    super(`Rekord ${table}/${id} już istnieje`);
    this.name = 'RecordAlreadyExistsError';
    this.table = table;
    this.id = id;
  }
}

/** Dane wejściowe `create`: pola encji bez metadanych (pola z `.default()` opcjonalne). */
export type CreateInput<I> = Omit<I, keyof RecordMeta>;

const META_KEYS: ReadonlySet<string> = new Set(Object.keys(RecordMetaSchema.shape));

interface Ctx<T extends RecordMeta, I> {
  db: RytmDB;
  name: SyncedTable;
  table: Table<T, string>;
  schema: z.ZodType<T, I>;
}

const isLive = (r: RecordMeta): boolean => r.deletedAt === undefined;

/** Porównanie po jednostkach kodu (nie `localeCompare` — kolacja zależy od lokalizacji). */
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Porządek planu: `plannedFor`, `plannedStart` ('~' = bez godziny, na końcu), `id`. */
const byPlanned = (a: Task, b: Task): number =>
  cmp(a.plannedFor ?? '', b.plannedFor ?? '') ||
  cmp(a.plannedStart ?? '~', b.plannedStart ?? '~') ||
  cmp(a.id, b.id);

function withoutMeta(input: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([k]) => !META_KEYS.has(k)));
}

async function writeWithOutbox<T extends RecordMeta, I>(
  ctx: Ctx<T, I>,
  rec: T,
  changedFields: string[],
  now: number,
): Promise<void> {
  const entry = SyncOutboxEntrySchema.parse({
    id: newId(),
    table: ctx.name,
    recordId: rec.id,
    changedFields,
    at: now,
  });
  await ctx.table.put(rec);
  await ctx.db.outbox.add(entry);
}

/**
 * Buduje i zapisuje nowy rekord (wywoływać w aktywnej transakcji obejmującej tabelę i outbox).
 * `fieldClock` = `now` dla każdego pola danych rekordu — podanego albo uzupełnionego domyślną
 * wartością schematu (np. `actualMin: 0`), bo i ono powstało w tej chwili.
 */
async function insertIn<T extends RecordMeta, I>(
  ctx: Ctx<T, I>,
  input: object,
  id: string,
  now: number,
): Promise<T> {
  const parsed = ctx.schema.parse({
    ...withoutMeta(input),
    id,
    createdAt: now,
    updatedAt: now,
    fieldClock: {},
  });
  const fields = Object.keys(parsed).filter((k) => !META_KEYS.has(k));
  const rec: T = { ...parsed, fieldClock: Object.fromEntries(fields.map((f) => [f, now])) };
  await writeWithOutbox(ctx, rec, fields, now);
  return rec;
}

async function updateIn<T extends RecordMeta, I>(
  ctx: Ctx<T, I>,
  id: string,
  changes: FieldChanges<T>,
  now: number,
): Promise<T> {
  const cur = await ctx.table.get(id);
  if (cur === undefined || !isLive(cur)) throw new NotFoundError(ctx.name, id);
  const keys = Object.keys(changes);
  const metaKey = keys.find((k) => META_KEYS.has(k));
  if (metaKey !== undefined) throw new TypeError(`Pole metadanych ${metaKey} nie jest edytowalne`);
  const touched = touch(cur, changes, now);
  if (touched === cur) return cur;
  const next = ctx.schema.parse(touched);
  const changed = keys.filter(
    (k) =>
      Object.hasOwn(cur, k) !== Object.hasOwn(next, k) ||
      !deepEqual(Reflect.get(cur, k), Reflect.get(next, k)),
  );
  // np. wyczyszczenie pola z wartością domyślną równą poprzedniej — faktycznie bez zmian
  if (changed.length === 0) return cur;
  // zegar tylko dla pól faktycznie zmienionych po normalizacji schematem (np. trim)
  const fieldClock = { ...cur.fieldClock };
  for (const k of changed) fieldClock[k] = now;
  const rec: T = { ...next, fieldClock };
  await writeWithOutbox(ctx, rec, changed, now);
  return rec;
}

async function removeIn<T extends RecordMeta, I>(
  ctx: Ctx<T, I>,
  id: string,
  now: number,
): Promise<T> {
  const cur = await ctx.table.get(id);
  if (cur === undefined) throw new NotFoundError(ctx.name, id);
  const next = softDelete(cur, now);
  if (next === cur) return cur; // już usunięty
  await writeWithOutbox(ctx, next, ['deletedAt'], now);
  return next;
}

function rw<T extends RecordMeta, I, R>(ctx: Ctx<T, I>, fn: () => Promise<R>): Promise<R> {
  return ctx.db.transaction('rw', ctx.table, ctx.db.outbox, fn);
}

/** Repozytorium encji wielorekordowej. */
function entityRepo<T extends RecordMeta, I>(ctx: Ctx<T, I>) {
  return {
    /** Rekord o id (bez usuniętych). */
    async get(id: string): Promise<T | undefined> {
      const r = await ctx.table.get(id);
      return r !== undefined && isLive(r) ? r : undefined;
    },
    /** Wszystkie nieusunięte rekordy (kolejność id = kolejność utworzenia, UUIDv7). */
    all(): Promise<T[]> {
      return ctx.table.filter(isLive).toArray();
    },
    create(input: CreateInput<I>, now: number): Promise<T> {
      return rw(ctx, () => insertIn(ctx, input, newId(), now));
    },
    /** @throws NotFoundError gdy brak rekordu lub jest usunięty. Brak zmian → bez zapisu. */
    update(id: string, changes: FieldChanges<T>, now: number): Promise<T> {
      return rw(ctx, () => updateIn(ctx, id, changes, now));
    },
    /** Tombstone. @throws NotFoundError gdy brak rekordu; ponowne usunięcie — bez zapisu. */
    remove(id: string, now: number): Promise<T> {
      return rw(ctx, () => removeIn(ctx, id, now));
    },
  };
}

/** Repozytorium singletonu o stałym id. */
function singletonRepo<T extends RecordMeta, I>(ctx: Ctx<T, I>, id: string) {
  return {
    async get(): Promise<T | undefined> {
      const r = await ctx.table.get(id);
      return r !== undefined && isLive(r) ? r : undefined;
    },
    /** @throws AlreadyExistsError gdy singleton już istnieje. */
    create(input: CreateInput<I>, now: number): Promise<T> {
      return rw(ctx, async () => {
        if ((await ctx.table.get(id)) !== undefined) throw new AlreadyExistsError(ctx.name, id);
        return insertIn(ctx, input, id, now);
      });
    },
    /** @throws NotFoundError gdy singleton nie istnieje (patrz `seedDefaults`). */
    update(changes: FieldChanges<T>, now: number): Promise<T> {
      return rw(ctx, () => updateIn(ctx, id, changes, now));
    },
  };
}

function contexts(db: RytmDB) {
  return {
    categories: { db, name: 'categories', table: db.categories, schema: CategorySchema },
    tasks: { db, name: 'tasks', table: db.tasks, schema: TaskSchema },
    deadlines: { db, name: 'deadlines', table: db.deadlines, schema: DeadlineSchema },
    sessions: { db, name: 'sessions', table: db.sessions, schema: FocusSessionSchema },
    notes: { db, name: 'notes', table: db.notes, schema: NoteSchema },
    plant: { db, name: 'plant', table: db.plant, schema: PlantStateRecordSchema },
    settings: { db, name: 'settings', table: db.settings, schema: SettingsSchema },
    research: { db, name: 'research', table: db.research, schema: ResearchStateSchema },
  } as const;
}

export function createRepositories(db: RytmDB) {
  const c = contexts(db);
  const tasks = entityRepo(c.tasks);
  const sessions = entityRepo(c.sessions);
  const notes = entityRepo(c.notes);
  const deadlines = entityRepo(c.deadlines);
  return {
    categories: entityRepo(c.categories),
    tasks: {
      ...tasks,
      /** Zadania zaplanowane na dzień, po `plannedStart` (bez godziny — na końcu), potem id. */
      async byDay(day: DayKey) {
        const list = await db.tasks.where('plannedFor').equals(day).filter(isLive).toArray();
        // '~' > każda cyfra w porównaniu po jednostkach kodu → zadania bez godziny na końcu
        return list.sort(
          (a, b) => cmp(a.plannedStart ?? '~', b.plannedStart ?? '~') || cmp(a.id, b.id),
        );
      },
      /** Niezrobione zadania zaplanowane przed `today`: po dniu, godzinie (bez godziny na końcu), id. */
      async overdue(today: DayKey) {
        const list = await db.tasks
          .where('plannedFor')
          .below(today)
          .filter((t) => isLive(t) && !t.done)
          .toArray();
        return list.sort(byPlanned);
      },
      /** Zadania zaplanowane w przedziale dni [from, to] włącznie (także zrobione), ten sam porządek. */
      async between(from: DayKey, to: DayKey) {
        const list = await db.tasks
          .where('plannedFor')
          .between(from, to, true, true)
          .filter(isLive)
          .toArray();
        return list.sort(byPlanned);
      },
      /** Ukończone zadania z `doneAt`, od najnowszych (wejście dla współczynnika realizmu). */
      completedHistory(limit: number) {
        return db.tasks
          .orderBy('doneAt')
          .reverse()
          .filter((t) => t.done && isLive(t))
          .limit(limit)
          .toArray();
      },
    },
    deadlines: {
      ...deadlines,
      /** Terminy w przedziale dni [from, to] włącznie, po dacie. */
      between(from: DayKey, to: DayKey) {
        return db.deadlines.where('date').between(from, to, true, true).filter(isLive).toArray();
      },
      /** Najbliższy termin w [from, from + horizonDays]: po dacie, potem id. */
      async nearest(from: DayKey, horizonDays: number) {
        const list = await db.deadlines
          .where('date')
          .between(from, addDays(from, horizonDays), true, true)
          .filter(isLive)
          .toArray();
        return list.sort((a, b) => cmp(a.date, b.date) || cmp(a.id, b.id))[0];
      },
    },
    sessions: {
      ...sessions,
      /** Sesje w toku: `running` lub `paused`. */
      active() {
        return db.sessions.where('status').anyOf('running', 'paused').filter(isLive).toArray();
      },
    },
    notes: {
      ...notes,
      /** Notatki linkujące do `noteId` (indeks multiEntry `*linkedNoteIds`). */
      backlinks(noteId: string) {
        return db.notes.where('linkedNoteIds').equals(noteId).distinct().filter(isLive).toArray();
      },
    },
    plant: singletonRepo(c.plant, PLANT_ID),
    settings: singletonRepo(c.settings, SETTINGS_ID),
    research: singletonRepo(c.research, RESEARCH_ID),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

/**
 * Dane startowe, idempotentnie, w jednej transakcji (z wpisami outbox):
 * - 3 kategorie domyślne o stałych id (`DEFAULT_CATEGORY_ID`) — każda tylko gdy rekordu o tym
 *   id nie ma wcale (także usuniętego: skasowana kategoria domyślna nie wraca),
 * - ustawienia z `timeZone` (strefa IANA urządzenia, np. z `Intl`) — gdy brak,
 * - roślina `{ growthPoints: 0, health: 3, strictMode: false }` — gdy brak.
 */
export async function seedDefaults(db: RytmDB, now: number, timeZone: string): Promise<void> {
  const c = contexts(db);
  await db.transaction('rw', [db.categories, db.settings, db.plant, db.outbox], async () => {
    for (const def of DEFAULT_CATEGORIES) {
      const id = DEFAULT_CATEGORY_ID[def.key];
      // get() widzi też tombstone — usunięta kategoria domyślna nie wraca
      if ((await db.categories.get(id)) === undefined) {
        await insertIn(c.categories, def, id, now);
      }
    }
    if ((await db.settings.get(SETTINGS_ID)) === undefined) {
      await insertIn(c.settings, { timeZone }, SETTINGS_ID, now);
    }
    if ((await db.plant.get(PLANT_ID)) === undefined) {
      await insertIn(c.plant, { growthPoints: 0, health: 3, strictMode: false }, PLANT_ID, now);
    }
  });
}
