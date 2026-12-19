/**
 * Repozytoria: jedyna droga zapisu do bazy. Każda mutacja (rekord + wpis outbox) idzie w JEDNEJ
 * transakcji rw — albo oba zapisy, albo żaden. Rekordy walidowane schematem Zod przed zapisem.
 * Odczyty pomijają tombstone'y (`deletedAt`).
 */
import type { Table } from 'dexie';
import type { z } from 'zod';
import { addDays, type DayKey } from '../domain/day';
import { countedActiveMin, pickState } from '../domain/focus';
import {
  emptyDoc,
  extractLinkedNoteIds,
  isDocEmpty,
  normalizeDoc,
  type NoteDoc,
  type NoteNode,
} from '../domain/noteDoc';
import { onSessionEnded } from '../domain/plant';
import { startSession, type SessionState } from '../domain/session';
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
  type FocusSession,
  type Note,
  type NoteStatus,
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

const isTerminal = (s: Pick<SessionState, 'status'>): boolean =>
  s.status === 'completed' || s.status === 'abandoned';

/**
 * Compare-and-set zapisu sesji: pola zapisanego rekordu, na których wołający oparł nowy stan.
 * Każda komenda i każdy zapis tyknięcia zmienia co najmniej jedno z nich (`status`,
 * `plannedMs`, `lastResumeEpoch`, `accumulatedActiveMs`), więc zapis innej karty w
 * międzyczasie zawsze daje konflikt. Wybrane pola zamiast `updatedAt`, bo `updatedAt`
 * pochodzi z zegara ściennego (może się cofnąć i zderzyć w tej samej ms).
 */
export type SessionExpected = Pick<
  SessionState,
  'status' | 'plannedMs' | 'lastResumeEpoch' | 'accumulatedActiveMs'
>;

/** Zapisany rekord różni się od oczekiwanego — nic nie zapisano (także outbox). */
export interface SessionConflict {
  conflict: true;
  current: FocusSession;
}

const matchesExpected = (cur: FocusSession, e: SessionExpected): boolean =>
  cur.status === e.status &&
  cur.plannedMs === e.plannedMs &&
  cur.lastResumeEpoch === e.lastResumeEpoch &&
  cur.accumulatedActiveMs === e.accumulatedActiveMs;

/** Wynik `sessions.end` (bez konfliktu). */
export interface SessionEndResult {
  conflict: false;
  session: FocusSession;
  /** Rekord był już zakończony (inna karta, podwójne kliknięcie) — nic nie zapisano. */
  alreadyEnded: boolean;
  /** Sesja ≥ `MIN_COUNTED_MS`: dodano `actualMin` i uwzględniono roślinę. */
  counted: boolean;
  /** Roślina dostała punkt wzrostu. */
  plantGrew: boolean;
}

/** Dane nowej notatki (`linkedNoteIds` zawsze liczone z `doc`). */
export interface NoteCreateInput {
  id?: string;
  title: string;
  doc?: NoteDoc;
  status?: NoteStatus;
}

/** Zmiany `notes.update` — bez treści (`doc`, `linkedNoteIds`), patrz `saveContent`. */
export type NoteFieldChanges = Omit<FieldChanges<Note>, 'doc' | 'linkedNoteIds'>;

const CONTENT_KEYS = ['doc', 'linkedNoteIds'] as const;

/** Baza zapisu edytora: `fieldClock.doc` wersji, na której oparto zmianę (`null` = szkic). */
export interface NoteBase {
  docClock: number | null;
}

/** Zmiana z edytora: tylko pola zmienione od ostatniej migawki. */
export interface NoteChange {
  title?: string;
  doc?: NoteDoc;
  status?: NoteStatus;
}

/** Wynik `notes.saveContent`; `note.fieldClock.doc` to nowa baza wołającego. */
export type NoteSaveResult =
  | { kind: 'saved'; note: Note }
  | { kind: 'savedWithCopy'; note: Note; copy: Note }
  | { kind: 'deleted'; note: Note }
  | { kind: 'missing' };

/** `NoteDoc` jako pole rekordu (schemat `NoteDocSchema` jest luźnym obiektem z indeksem). */
const storedDoc = (d: NoteDoc): Note['doc'] => ({ ...d });

/** Klucz porównania niezależny od kolejności kluczy obiektu. */
function stableKey(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableKey).join(',')}]`;
  if (typeof v === 'object' && v !== null) {
    const entries = Object.entries(v).sort(([a], [b]) => cmp(a, b));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stableKey(x)}`).join(',')}}`;
  }
  return v === undefined ? 'undefined' : JSON.stringify(v);
}

/**
 * Postać kanoniczna do porównań treści: znaczniki posortowane, sąsiednie teksty o tych samych
 * znacznikach sklejone. `normalizeDoc` zachowuje kolejność wejścia, a ProseMirror (`getJSON`)
 * sortuje znaczniki po randze schematu i może zwrócić niescalone teksty — bez tego każda
 * taka różnica dawałaby zbędny zapis, a przy nieaktualnej bazie zbędną kopię.
 */
function canonicalNode(n: NoteNode): NoteNode {
  const out: NoteNode = { ...n };
  if (n.marks !== undefined) {
    out.marks = [...n.marks].sort((a, b) => cmp(stableKey(a), stableKey(b)));
  }
  if (n.content !== undefined) {
    const kids: NoteNode[] = [];
    for (const k of n.content.map(canonicalNode)) {
      const prev = kids.at(-1);
      if (
        prev?.type === 'text' &&
        k.type === 'text' &&
        stableKey(prev.marks ?? []) === stableKey(k.marks ?? [])
      ) {
        kids[kids.length - 1] = { ...prev, text: (prev.text ?? '') + (k.text ?? '') };
      } else {
        kids.push(k);
      }
    }
    out.content = kids;
  }
  return out;
}

/** Ta sama treść dokumentów znormalizowanych (patrz `canonicalNode`). */
function sameDocContent(a: NoteDoc, b: NoteDoc): boolean {
  return deepEqual(canonicalNode(a), canonicalNode(b));
}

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
  const backlinks = (noteId: string): Promise<Note[]> =>
    db.notes.where('linkedNoteIds').equals(noteId).distinct().filter(isLive).toArray();
  /** Wstawia notatkę (w aktywnej transakcji z `notes` i `outbox`). */
  const insertNote = async (input: NoteCreateInput, now: number): Promise<Note> => {
    const id = input.id ?? newId();
    if ((await db.notes.get(id)) !== undefined) throw new AlreadyExistsError('notes', id);
    const doc = input.doc === undefined ? emptyDoc() : normalizeDoc(input.doc);
    const rec = {
      title: input.title,
      doc,
      status: input.status ?? 'seedling',
      linkedNoteIds: extractLinkedNoteIds(doc, id),
    };
    return insertIn(c.notes, rec, id, now);
  };
  const active = (): Promise<FocusSession[]> =>
    db.sessions.where('status').anyOf('running', 'paused').filter(isLive).toArray();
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
      active,
      /**
       * Start sesji (Ruling 7): w jednej transakcji — gdy jest już sesja w toku, zwraca ją
       * (`existing`, pierwsza) zamiast tworzyć drugą. Transakcje rw na `sessions` są
       * szeregowane, więc dwie karty nie utworzą dwóch sesji.
       */
      start(
        input: { taskId?: string; plannedMs: number; deviceId: string },
        now: number,
        perf: number,
      ): Promise<{ kind: 'started' | 'existing'; session: FocusSession }> {
        return rw(c.sessions, async () => {
          const [cur] = await active();
          if (cur !== undefined) return { kind: 'existing', session: cur };
          const rec = {
            ...startSession(input.plannedMs, now, perf),
            deviceId: input.deviceId,
            distractions: [],
            ...(input.taskId !== undefined && { taskId: input.taskId }),
          };
          return { kind: 'started', session: await insertIn(c.sessions, rec, newId(), now) };
        });
      },
      /**
       * Zapis stanu sesji w toku (pauza, wznowienie, +5, skok zegara) z compare-and-set:
       * zapisany rekord ≠ `expected` (inna karta zapisała, sesja już zakończona) → nic nie
       * zapisuje i zwraca `{ conflict: true, current }`. Zakończonej nigdy nie wskrzesza.
       * @throws TypeError dla stanu terminalnego — koniec tylko przez `end` (actualMin, roślina).
       * @throws NotFoundError gdy brak sesji.
       */
      async saveState(
        id: string,
        state: SessionState,
        now: number,
        expected: SessionExpected,
      ): Promise<{ conflict: false; session: FocusSession } | SessionConflict> {
        if (isTerminal(state)) throw new TypeError('Stan terminalny zapisuje sessions.end');
        return rw(c.sessions, async () => {
          const cur = await db.sessions.get(id);
          if (cur === undefined || !isLive(cur)) throw new NotFoundError('sessions', id);
          if (isTerminal(cur) || !matchesExpected(cur, expected)) {
            return { conflict: true, current: cur };
          }
          return {
            conflict: false,
            session: await updateIn(c.sessions, id, pickState(state), now),
          };
        });
      },
      /**
       * Koniec sesji (Ruling 9, 10) w jednej transakcji z zadaniem, rośliną i outboxem.
       * Idempotentny: zapisany rekord już terminalny → `alreadyEnded`, nic nie zapisuje
       * (niezależnie od `expected`). W toku, ale ≠ `expected` (np. inna karta dała +5 albo
       * pauzę) → `{ conflict: true, current }`, nic nie zapisane.
       * Sesja ≥ 1 min: `task.actualMin += min` (żywe zadanie, 0,1 min) i `onSessionEnded`.
       * @throws TypeError gdy `state` nie jest `completed|abandoned`; NotFoundError gdy brak sesji.
       */
      async end(
        id: string,
        state: SessionState,
        now: number,
        expected: SessionExpected,
      ): Promise<SessionEndResult | SessionConflict> {
        const status = state.status;
        if (status !== 'completed' && status !== 'abandoned') {
          throw new TypeError(`sessions.end wymaga stanu terminalnego, jest: ${status}`);
        }
        return db.transaction(
          'rw',
          [db.sessions, db.tasks, db.plant, db.outbox],
          async (): Promise<SessionEndResult | SessionConflict> => {
            const cur = await db.sessions.get(id);
            if (cur === undefined || !isLive(cur)) throw new NotFoundError('sessions', id);
            if (isTerminal(cur)) {
              return {
                conflict: false,
                session: cur,
                alreadyEnded: true,
                counted: false,
                plantGrew: false,
              };
            }
            if (!matchesExpected(cur, expected)) return { conflict: true, current: cur };
            const session = await updateIn(c.sessions, id, pickState(state), now);
            const min = countedActiveMin(state.accumulatedActiveMs);
            if (min <= 0) {
              return {
                conflict: false,
                session,
                alreadyEnded: false,
                counted: false,
                plantGrew: false,
              };
            }

            if (session.taskId !== undefined) {
              const task = await db.tasks.get(session.taskId);
              if (task !== undefined && isLive(task)) {
                const actualMin = Math.round((task.actualMin + min) * 10) / 10;
                await updateIn(c.tasks, task.id, { actualMin }, now);
              }
            }
            let plantGrew = false;
            const plant = await db.plant.get(PLANT_ID);
            if (plant !== undefined && isLive(plant)) {
              const next = onSessionEnded(plant, { status, activeMs: state.accumulatedActiveMs });
              plantGrew = next.growthPoints > plant.growthPoints;
              // updateIn bez zmian nie zapisuje (i nie dopisuje outboxu)
              await updateIn(
                c.plant,
                PLANT_ID,
                { growthPoints: next.growthPoints, health: next.health },
                now,
              );
            }
            return { conflict: false, session, alreadyEnded: false, counted: true, plantGrew };
          },
        );
      },
      /** Dopisuje rozproszenie (także do zakończonej sesji — nieobecność przycięta do końca). */
      addDistraction(
        id: string,
        d: { at: number; durationMs: number },
        now: number,
      ): Promise<void> {
        return rw(c.sessions, async () => {
          const cur = await db.sessions.get(id);
          if (cur === undefined || !isLive(cur)) throw new NotFoundError('sessions', id);
          const entry = { at: d.at, durationMs: d.durationMs };
          await updateIn(c.sessions, id, { distractions: [...cur.distractions, entry] }, now);
        });
      },
      /** Odpowiedź na „To było do nauki?” dla rozproszenia o `at`; brak wpisu → bez zmian. */
      setDistractionReason(
        id: string,
        at: number,
        reason: 'study' | 'other',
        now: number,
      ): Promise<void> {
        return rw(c.sessions, async () => {
          const cur = await db.sessions.get(id);
          if (cur === undefined || !isLive(cur)) throw new NotFoundError('sessions', id);
          if (!cur.distractions.some((d) => d.at === at)) return;
          const distractions = cur.distractions.map((d) => (d.at === at ? { ...d, reason } : d));
          await updateIn(c.sessions, id, { distractions }, now);
        });
      },
      /** `limit` ostatnich zakończonych sesji, od najstarszej (wejście `suggestSessionLength`). */
      async recent(limit: number): Promise<FocusSession[]> {
        const list = await db.sessions
          .orderBy('startedAt')
          .reverse()
          .filter((s) => isLive(s) && isTerminal(s))
          .limit(limit)
          .toArray();
        return list.reverse();
      },
    },
    notes: {
      ...notes,
      /** Notatki linkujące do `noteId` (indeks multiEntry `*linkedNoteIds`). */
      backlinks,
      /**
       * Nowa notatka: `doc` znormalizowany (domyślnie pusty), `status` domyślnie `seedling`,
       * `linkedNoteIds` wyliczone z dokumentu (bez siebie). Opcjonalne `id` (szkic, Ruling 9).
       * @throws AlreadyExistsError gdy rekord o `id` istnieje (także usunięty).
       */
      create(input: NoteCreateInput, now: number): Promise<Note> {
        return rw(c.notes, () => insertNote(input, now));
      },
      /**
       * Zmiana pól bez treści (`title`, `status`). Treść tylko przez `saveContent`/`create`.
       * @throws TypeError gdy `changes` zawiera `doc` lub `linkedNoteIds` (Ruling 6).
       */
      async update(id: string, changes: NoteFieldChanges, now: number): Promise<Note> {
        for (const k of CONTENT_KEYS) {
          if (Object.hasOwn(changes, k)) {
            throw new TypeError(`notes.update nie zmienia ${k} — użyj notes.saveContent`);
          }
        }
        return notes.update(id, changes, now);
      },
      /**
       * Zapis z edytora w jednej transakcji (`notes`, `outbox`). Compare-and-set na
       * `fieldClock.doc`: inna wersja treści zapisana od `base` → ta wersja trafia do nowej
       * notatki (kopia konfliktowa), a w miejscu zostaje zapisywana teraz (Ruling 13, §8).
       * `title`/`status` bez kopii (LWW per pole). Treść porównywana po `normalizeDoc`.
       */
      saveContent(
        id: string,
        change: NoteChange,
        base: NoteBase,
        now: number,
        opts: { createIfMissing: boolean; copyTitle: (title: string) => string },
      ): Promise<NoteSaveResult> {
        const doc = change.doc === undefined ? undefined : normalizeDoc(change.doc);
        return rw(c.notes, async (): Promise<NoteSaveResult> => {
          const cur = await db.notes.get(id);
          if (cur === undefined) {
            if (!opts.createIfMissing) return { kind: 'missing' };
            const input: NoteCreateInput = {
              id,
              title: change.title ?? '',
              ...(doc !== undefined && { doc }),
              ...(change.status !== undefined && { status: change.status }),
            };
            return { kind: 'saved', note: await insertNote(input, now) };
          }
          if (!isLive(cur)) return { kind: 'deleted', note: cur };

          const curDoc = normalizeDoc(cur.doc);
          const docChanged = doc !== undefined && !sameDocContent(doc, curDoc);
          const changes: FieldChanges<Note> = {
            ...(change.title !== undefined && { title: change.title }),
            ...(change.status !== undefined && { status: change.status }),
            ...(docChanged && {
              doc: storedDoc(doc),
              linkedNoteIds: extractLinkedNoteIds(doc, id),
            }),
          };
          const prevClock = cur.fieldClock['doc'];
          // zegar treści ściśle rośnie (ta sama ms, cofnięty zegar) — inaczej CAS innej karty
          // z bazą równą nowemu zegarowi przepuściłby nadpisanie bez kopii
          const at = docChanged && prevClock !== undefined ? Math.max(now, prevClock + 1) : now;
          if (!docChanged || prevClock === base.docClock) {
            return { kind: 'saved', note: await updateIn(c.notes, id, changes, at) };
          }
          const copy = await insertNote(
            { title: opts.copyTitle(cur.title), doc: curDoc, status: cur.status },
            now,
          );
          const note = await updateIn(c.notes, id, changes, at);
          return { kind: 'savedWithCopy', note, copy };
        });
      },
      /**
       * Cofnięcie usunięcia: bez `deletedAt`, `fieldClock.deletedAt = updatedAt = now`, wpis
       * outbox `['deletedAt']`. Żywa → bez zmian. @throws NotFoundError gdy brak rekordu.
       */
      restore(id: string, now: number): Promise<Note> {
        return rw(c.notes, async () => {
          const cur = await db.notes.get(id);
          if (cur === undefined) throw new NotFoundError('notes', id);
          if (isLive(cur)) return cur;
          const next: Note = {
            ...cur,
            updatedAt: now,
            fieldClock: { ...cur.fieldClock, deletedAt: now },
          };
          Reflect.deleteProperty(next, 'deletedAt');
          const rec = NoteSchema.parse(next);
          await writeWithOutbox(c.notes, rec, ['deletedAt'], now);
          return rec;
        });
      },
      /**
       * Usuwa (tombstone) notatkę bez tytułu, bez treści i bez backlinków — porzucony szkic
       * (Ruling 9). @returns `true`, gdy usunięto.
       */
      removeIfEmpty(id: string, now: number): Promise<boolean> {
        return rw(c.notes, async () => {
          const cur = await db.notes.get(id);
          if (cur === undefined || !isLive(cur)) return false;
          if (cur.title.trim() !== '' || !isDocEmpty(normalizeDoc(cur.doc))) return false;
          if ((await backlinks(id)).length > 0) return false;
          await removeIn(c.notes, id, now);
          return true;
        });
      },
      /**
       * Jedna notatka na sesję (Ruling 28): `session.noteId` wskazuje żywą notatkę → ta;
       * inaczej nowa notatka o `title` i `noteId` w sesji — w jednej transakcji.
       * @throws NotFoundError gdy brak sesji.
       */
      forSession(
        sessionId: string,
        title: string,
        now: number,
      ): Promise<{ note: Note; created: boolean }> {
        return db.transaction('rw', [db.sessions, db.notes, db.outbox], async () => {
          const session = await db.sessions.get(sessionId);
          if (session === undefined || !isLive(session)) {
            throw new NotFoundError('sessions', sessionId);
          }
          if (session.noteId !== undefined) {
            const existing = await db.notes.get(session.noteId);
            if (existing !== undefined && isLive(existing)) {
              return { note: existing, created: false };
            }
          }
          const note = await insertNote({ title }, now);
          await updateIn(c.sessions, sessionId, { noteId: note.id }, now);
          return { note, created: true };
        });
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
