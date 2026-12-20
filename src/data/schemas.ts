/**
 * Schematy Zod — jedyne źródło typów encji (spec §6). Typy wyprowadzane przez `z.infer`.
 * Pola opcjonalne używają `exactOptional()`, zgodnie z `exactOptionalPropertyTypes`.
 */
import { z } from 'zod';
import { isDayKey, type DayKey } from '../domain/day';
import { MAX_HEALTH, MIN_HEALTH } from '../domain/plant';

// ---------- Prymitywy ----------

/** Chwila w epoch ms: ≥ 0 (z.number() w v4 odrzuca ±Infinity i NaN). */
const EpochMs = z.number().nonnegative();
/** Czas trwania / liczba minut: skończona, ≥ 0. */
const NonNegative = z.number().nonnegative();
/** Szacunek (minuty): skończony, > 0. */
const PositiveMin = z.number().positive();
const Id = z.string().min(1);

export const DayKeySchema = z.custom<DayKey>((v) => typeof v === 'string' && isDayKey(v), {
  error: 'Oczekiwano istniejącej daty YYYY-MM-DD',
});

/** `HH:mm`, 00:00–23:59. */
export const TimeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Oczekiwano HH:mm');

// ---------- Metadane rekordu ----------

export const RecordMetaSchema = z.object({
  id: Id,
  createdAt: EpochMs,
  updatedAt: EpochMs,
  deletedAt: EpochMs.exactOptional(),
  /** Znacznik czasu ostatniej zmiany każdego pola (LWW per pole). */
  fieldClock: z.record(z.string(), EpochMs),
  ownerId: Id.exactOptional(),
});
export type RecordMeta = z.infer<typeof RecordMetaSchema>;

// ---------- Kategoria ----------

export const CATEGORY_KEYS = ['study', 'work', 'reading', 'custom'] as const;
export const CategoryKeySchema = z.enum(CATEGORY_KEYS);
export type CategoryKey = z.infer<typeof CategoryKeySchema>;

export const CategorySchema = RecordMetaSchema.extend({
  /** Domyślne kategorie mają nazwę z i18n; `custom` — nazwę użytkownika. */
  key: CategoryKeySchema,
  name: z.string().trim().min(1).max(40).exactOptional(),
  color: z.string().min(1),
  icon: z.string().min(1),
}).refine((c) => (c.key === 'custom' ? c.name !== undefined : c.name === undefined), {
  error: 'Nazwa wymagana tylko (i zawsze) dla kategorii custom',
  path: ['name'],
});
export type Category = z.infer<typeof CategorySchema>;

/** Kategorie domyślne (bez nazw — nazwy przez i18n). */
export const DEFAULT_CATEGORIES = [
  { key: 'study', color: 'sage', icon: 'book' },
  { key: 'work', color: 'terracotta', icon: 'briefcase' },
  { key: 'reading', color: 'blue', icon: 'book-open' },
] as const satisfies readonly Pick<Category, 'key' | 'color' | 'icon'>[];

/**
 * Stałe id kategorii domyślnych: dwa urządzenia seedujące offline tworzą TEN SAM rekord
 * (sync LWW po id scala je zamiast duplikować), a usunięta domyślna pozostaje tombstone'em.
 */
export const DEFAULT_CATEGORY_ID = {
  study: 'category-study',
  work: 'category-work',
  reading: 'category-reading',
} as const satisfies Record<(typeof DEFAULT_CATEGORIES)[number]['key'], string>;

// ---------- Zadanie ----------

export const SourceSchema = z.enum(['user', 'ai']);

export const TaskStepSchema = z.object({
  id: Id,
  text: z.string(),
  done: z.boolean(),
  source: SourceSchema,
});
export type TaskStep = z.infer<typeof TaskStepSchema>;

export const SuggestionDecisionSchema = z.enum(['accepted', 'rejected', 'none']);

export const TaskSchema = RecordMetaSchema.extend({
  title: z.string(),
  firstStep: z.string().exactOptional(),
  categoryId: Id.exactOptional(),
  plannedFor: DayKeySchema.exactOptional(),
  plannedStart: TimeOfDaySchema.exactOptional(),
  /** Pierwszy szacunek użytkownika (przed sugestią). */
  estimateInitialMin: PositiveMin.exactOptional(),
  /** Szacunek końcowy (po decyzji). */
  estimateMin: PositiveMin.exactOptional(),
  suggestedMin: PositiveMin.exactOptional(),
  suggestionDecision: SuggestionDecisionSchema.exactOptional(),
  actualMin: NonNegative.default(0),
  done: z.boolean(),
  doneAt: EpochMs.exactOptional(),
  steps: z.array(TaskStepSchema).exactOptional(),
  source: SourceSchema,
});
export type Task = z.infer<typeof TaskSchema>;

// ---------- Termin ----------

export const DeadlineSchema = RecordMetaSchema.extend({
  title: z.string(),
  date: DayKeySchema,
  categoryId: Id.exactOptional(),
});
export type Deadline = z.infer<typeof DeadlineSchema>;

// ---------- Sesja skupienia ----------

export const DistractionSchema = z.object({
  at: EpochMs,
  durationMs: NonNegative,
  reason: z.enum(['study', 'other']).exactOptional(),
});

export const SessionStatusSchema = z.enum(['running', 'paused', 'completed', 'abandoned']);

/** `SessionState` (domena) + identyfikacja i rozproszenia. */
export const FocusSessionSchema = RecordMetaSchema.extend({
  taskId: Id.exactOptional(),
  deviceId: Id,
  status: SessionStatusSchema,
  plannedMs: NonNegative,
  accumulatedActiveMs: NonNegative,
  lastResumeEpoch: EpochMs.nullable(),
  /** performance.now() — znaczenie tylko w obrębie jednej strony. */
  lastResumePerf: z.number().nullable(),
  startedAt: EpochMs,
  endedAt: EpochMs.nullable(),
  clockSuspect: z.boolean(),
  distractions: z.array(DistractionSchema),
  noteId: Id.exactOptional(),
});
export type FocusSession = z.infer<typeof FocusSessionSchema>;

// ---------- Notatka ----------

export const NoteStatusSchema = z.enum(['seedling', 'shrub', 'tree']);
export type NoteStatus = z.infer<typeof NoteStatusSchema>;

/** Dokument TipTap — tu tylko korzeń; pełny schemat w etapie 1e. */
export const NoteDocSchema = z.looseObject({
  type: z.literal('doc'),
  content: z.array(z.unknown()).exactOptional(),
});

export const NoteSchema = RecordMetaSchema.extend({
  title: z.string(),
  doc: NoteDocSchema,
  status: NoteStatusSchema,
  linkedNoteIds: z.array(Id),
});
export type Note = z.infer<typeof NoteSchema>;

// ---------- Roślina ----------

/** Stałe id singletonu rośliny. */
export const PLANT_ID = 'plant';

export const PlantStateRecordSchema = RecordMetaSchema.extend({
  growthPoints: z.number().int().nonnegative(),
  health: z.number().int().min(MIN_HEALTH).max(MAX_HEALTH),
  strictMode: z.boolean(),
});
export type PlantStateRecord = z.infer<typeof PlantStateRecordSchema>;

// ---------- Ustawienia ----------

function isValidTimeZone(tz: string): boolean {
  if (tz === '' || /^[+-]/.test(tz)) return false; // przesunięcia to nie strefy IANA
  if (
    typeof Intl.supportedValuesOf === 'function' &&
    Intl.supportedValuesOf('timeZone').includes(tz)
  )
    return true;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const SETTINGS_ID = 'settings';

export const LIST_VIEWS = ['blocks', 'timeline'] as const;
export type ListView = (typeof LIST_VIEWS)[number];
export const TEXT_SCALES = ['normal', 'large', 'xlarge'] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export const SettingsSchema = RecordMetaSchema.extend({
  id: z.literal(SETTINGS_ID),
  language: z.enum(['pl', 'en', 'system']).default('system'),
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  calmView: z.boolean().default(false),
  listView: z.enum(LIST_VIEWS).default('blocks'),
  textScale: z.enum(TEXT_SCALES).default('normal'),
  sessionMin: PositiveMin.default(25),
  breakMin: PositiveMin.default(5),
  graceSeconds: NonNegative.default(10),
  soundOn: z.boolean().default(true),
  aiEnabled: z.boolean().default(false),
  timeZone: z.string().refine(isValidTimeZone, { error: 'Nieznana strefa czasowa' }),
});
export type Settings = z.infer<typeof SettingsSchema>;

// ---------- Stan badania ----------

export const RESEARCH_ID = 'research';

export const ResearchStateSchema = RecordMetaSchema.extend({
  id: z.literal(RESEARCH_ID),
  studyCode: z.string().min(1).exactOptional(),
  enrolledAt: EpochMs.exactOptional(),
  consentAt: EpochMs.exactOptional(),
  uploadMode: z.enum(['auto', 'file']),
  participantToken: z.string().min(1).exactOptional(),
  surveyCompletedAt: EpochMs.exactOptional(),
});
export type ResearchState = z.infer<typeof ResearchStateSchema>;

// ---------- Synchronizacja (outbox) ----------

/** Tabele synchronizowane (wszystko poza `outbox`); kolejność = kolejność w kopii zapasowej. */
export const SYNCED_TABLES = [
  'categories',
  'tasks',
  'deadlines',
  'sessions',
  'notes',
  'plant',
  'settings',
  'research',
] as const;
export const SyncedTableSchema = z.enum(SYNCED_TABLES);
export type SyncedTable = z.infer<typeof SyncedTableSchema>;

/** Wpis kolejki zmian do wysłania (etap sync): które pola którego rekordu zmieniły się kiedy. */
export const SyncOutboxEntrySchema = z.object({
  id: Id,
  table: SyncedTableSchema,
  recordId: Id,
  changedFields: z.array(z.string().min(1)).min(1),
  at: EpochMs,
});
export type SyncOutboxEntry = z.infer<typeof SyncOutboxEntrySchema>;

// ---------- Stan synchronizacji (lokalny, nie synchronizowany) ----------

/** Tabele na serwerze (etap 2): wszystkie synchronizowane poza `research`. */
export const SERVER_TABLES = [
  'categories',
  'tasks',
  'deadlines',
  'sessions',
  'notes',
  'plant',
  'settings',
] as const satisfies readonly SyncedTable[];
export const ServerTableSchema = z.enum(SERVER_TABLES);
export type ServerTable = z.infer<typeof ServerTableSchema>;

export const SYNC_STATE_KEY = 'state';

/** `noteBase[id]` = `fieldClock.doc` ostatnio uzgodniony z serwerem (baza kopii konfliktu). */
export const SyncStateRecordSchema = z.object({
  key: z.literal(SYNC_STATE_KEY),
  ownerId: Id.exactOptional(),
  cursors: z.partialRecord(ServerTableSchema, z.number().nonnegative()),
  lastSyncAt: EpochMs.exactOptional(),
  noteBase: z.record(z.string(), z.number().nonnegative()),
});
export type SyncStateRecord = z.infer<typeof SyncStateRecordSchema>;
