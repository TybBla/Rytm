/**
 * Kopia zapasowa (FR12): eksport wszystkich tabel synchronizowanych (z tombstone'ami, bez
 * outboxa) do pliku JSON i import „wszystko albo nic” — chroni przed eksmisją danych w Safari.
 */
import type { Table } from 'dexie';
import { z } from 'zod';
import type { RytmDB } from './db';
import { seedDefaults } from './repositories';
import {
  CategorySchema,
  DeadlineSchema,
  FocusSessionSchema,
  NoteSchema,
  PLANT_ID,
  PlantStateRecordSchema,
  RESEARCH_ID,
  ResearchStateSchema,
  SETTINGS_ID,
  SettingsSchema,
  TaskSchema,
  type RecordMeta,
  type SyncedTable,
} from './schemas';

export const BACKUP_APP = 'rytm';
export const BACKUP_SCHEMA_VERSION = 1;

const META_KEYS: ReadonlySet<string> = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'fieldClock',
  'ownerId',
]);

/** Tabela: rekordy o parami różnych id. */
function rows<T extends RecordMeta>(schema: z.ZodType<T>) {
  return z.array(schema).refine((rs) => new Set(rs.map((r) => r.id)).size === rs.length, {
    error: 'Powtórzone id w tabeli',
  });
}

/** Singleton: 0 lub 1 rekord o stałym id. */
function singleton<T extends RecordMeta>(schema: z.ZodType<T>, id: string) {
  return z
    .array(schema)
    .max(1)
    .refine((rs) => rs.every((r) => r.id === id), { error: `Oczekiwano id ${id}` });
}

export const BackupTablesSchema = z.object({
  categories: rows(CategorySchema),
  tasks: rows(TaskSchema),
  deadlines: rows(DeadlineSchema),
  sessions: rows(FocusSessionSchema),
  notes: rows(NoteSchema),
  plant: singleton(PlantStateRecordSchema, PLANT_ID),
  settings: singleton(SettingsSchema, SETTINGS_ID),
  research: singleton(ResearchStateSchema, RESEARCH_ID),
}) satisfies z.ZodType<Record<SyncedTable, unknown>>;
export type BackupTables = z.infer<typeof BackupTablesSchema>;

export const BackupFileSchema = z.object({
  app: z.literal(BACKUP_APP),
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: z.number().nonnegative(),
  tables: BackupTablesSchema,
});
export type BackupFile = z.infer<typeof BackupFileSchema>;

export type ImportError = 'invalid-format' | 'newer-schema' | 'not-rytm';
export type ImportResult =
  { ok: true; counts: Record<SyncedTable, number> } | { ok: false; error: ImportError };

function syncedTables(db: RytmDB) {
  return [
    db.categories,
    db.tasks,
    db.deadlines,
    db.sessions,
    db.notes,
    db.plant,
    db.settings,
    db.research,
  ];
}

/**
 * Migawka bazy w jednej transakcji odczytu. Nie waliduje (eksport ma działać zawsze — także
 * gdy baza zawiera rekord, którego nie przyjąłby obecny schemat; to wykaże dopiero import).
 */
export async function exportBackup(db: RytmDB, now: number): Promise<BackupFile> {
  const tables = await db.transaction('r', syncedTables(db), async (): Promise<BackupTables> => ({
    categories: await db.categories.toArray(),
    tasks: await db.tasks.toArray(),
    deadlines: await db.deadlines.toArray(),
    sessions: await db.sessions.toArray(),
    notes: await db.notes.toArray(),
    plant: await db.plant.toArray(),
    settings: await db.settings.toArray(),
    research: await db.research.toArray(),
  }));
  return { app: BACKUP_APP, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: now, tables };
}

/** Wstępna klasyfikacja przed pełną walidacją: obcy plik i nowsza wersja mają własne błędy. */
function classify(file: unknown): ImportError | undefined {
  if (typeof file !== 'object' || file === null || Array.isArray(file)) return 'invalid-format';
  if (!('app' in file)) return 'invalid-format';
  if (file.app !== BACKUP_APP) return 'not-rytm';
  if (
    'schemaVersion' in file &&
    typeof file.schemaVersion === 'number' &&
    file.schemaVersion > BACKUP_SCHEMA_VERSION
  )
    return 'newer-schema';
  return undefined;
}

/**
 * Kopie sprzed 1b nie mają zegarów nowych pól (np. `listView`, `textScale`): dla każdego pola
 * danych bez wpisu w `fieldClock` przyjmujemy `updatedAt` rekordu.
 */
function withClocks<T extends RecordMeta>(rs: T[]): T[] {
  return rs.map((r) => {
    const fieldClock = { ...r.fieldClock };
    for (const k of Object.keys(r)) {
      if (!META_KEYS.has(k) && fieldClock[k] === undefined) fieldClock[k] = r.updatedAt;
    }
    return { ...r, fieldClock };
  });
}

function normaliseClocks(input: BackupTables): BackupTables {
  return {
    categories: withClocks(input.categories),
    tasks: withClocks(input.tasks),
    deadlines: withClocks(input.deadlines),
    sessions: withClocks(input.sessions),
    notes: withClocks(input.notes),
    plant: withClocks(input.plant),
    settings: withClocks(input.settings),
    research: withClocks(input.research),
  };
}

async function replace<T>(table: Table<T, string>, rs: T[]): Promise<void> {
  await table.clear();
  await table.bulkAdd(rs);
}

/**
 * Zastępuje WSZYSTKIE tabele synchronizowane zawartością pliku i czyści outbox — w jednej
 * transakcji rw. Każdy rekord walidowany przed zapisem; błąd formatu → baza nietknięta.
 * Awaria zapisu (np. brak miejsca) → transakcja wycofana, wyjątek przekazany wyżej.
 */
export async function importBackup(db: RytmDB, file: unknown): Promise<ImportResult> {
  const early = classify(file);
  if (early !== undefined) return { ok: false, error: early };
  const parsed = BackupFileSchema.safeParse(file);
  if (!parsed.success) return { ok: false, error: 'invalid-format' };
  const t = normaliseClocks(parsed.data.tables);

  await db.transaction('rw', [...syncedTables(db), db.outbox], async () => {
    await db.outbox.clear();
    await replace(db.categories, t.categories);
    await replace(db.tasks, t.tasks);
    await replace(db.deadlines, t.deadlines);
    await replace(db.sessions, t.sessions);
    await replace(db.notes, t.notes);
    await replace(db.plant, t.plant);
    await replace(db.settings, t.settings);
    await replace(db.research, t.research);
    // Kopia bez rekordu ustawień/rośliny nie może zostawić bazy bez singletonów.
    const tz = t.settings[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    await seedDefaults(db, Date.now(), tz);
  });

  const counts: Record<SyncedTable, number> = {
    categories: t.categories.length,
    tasks: t.tasks.length,
    deadlines: t.deadlines.length,
    sessions: t.sessions.length,
    notes: t.notes.length,
    plant: t.plant.length,
    settings: t.settings.length,
    research: t.research.length,
  };
  return { ok: true, counts };
}
