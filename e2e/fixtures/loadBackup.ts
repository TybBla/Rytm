import { buildNotesBackup } from './notes500.ts';

/**
 * Kopia zapasowa (`schemaVersion` 1) do pomiarów NFR1 w 1f: zadania „Zadanie 0001”… (10 dziennie,
 * ostatni dzień = `today`, 70% ukończonych (dziś 30%) z szacunkiem, 3 kategorie), sesje powiązane z
 * ukończonymi zadaniami (1–60 min, 15% zakończonych wcześniej) i notatki z `buildNotesBackup`.
 * Deterministyczna: generator LCG z ziarnem 1, bez `Math.random`.
 */
export interface LoadBackupOptions {
  tasks: number;
  sessions: number;
  notes: number;
  linksPerNote: number;
  /** Dzień „dziś” w formacie YYYY-MM-DD (dzień w strefie przeglądarki). */
  today: string;
}

const TASKS_PER_DAY = 10;
const DAY_MS = 86_400_000;
const CATEGORY_IDS = ['category-study', 'category-work', 'category-reading'] as const;
const CATEGORY_KEYS = ['study', 'work', 'reading'] as const;
const ESTIMATES = [10, 15, 20, 25, 30, 45, 60] as const;

/** Liczby pseudolosowe w [0, 1): LCG (Numerical Recipes), ziarno 1. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s / 4_294_967_296;
  };
}

function pick<T>(items: readonly T[], r: number): T {
  const item = items[Math.floor(r * items.length)];
  if (item === undefined) throw new Error('pusta lista');
  return item;
}

function dayKeyOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function clocks(keys: readonly string[], at: number): Record<string, number> {
  return Object.fromEntries(keys.map((k) => [k, at]));
}

export function buildLoadBackup(opts: LoadBackupOptions): string {
  const rand = lcg(1);
  const todayMs = Date.parse(`${opts.today}T00:00:00Z`);
  const days = Math.ceil(opts.tasks / TASKS_PER_DAY);

  const categories = CATEGORY_IDS.map((id, i) => ({
    id,
    createdAt: todayMs - 200 * DAY_MS,
    updatedAt: todayMs - 200 * DAY_MS,
    fieldClock: clocks(['key', 'color', 'icon'], todayMs - 200 * DAY_MS),
    key: CATEGORY_KEYS[i],
    color: ['sage', 'terracotta', 'blue'][i],
    icon: ['book', 'briefcase', 'book-open'][i],
  }));

  interface Draft {
    id: string;
    plannedFor: string;
    dayMs: number;
    estimateMin: number;
    categoryId: string;
    done: boolean;
    actualMs: number;
    doneAt: number | undefined;
    title: string;
  }
  const drafts: Draft[] = Array.from({ length: opts.tasks }, (_, i) => {
    const dayIdx = days - 1 - Math.floor(i / TASKS_PER_DAY);
    const dayMs = todayMs - (days - 1 - dayIdx) * DAY_MS;
    const isToday = dayIdx === days - 1;
    // „Dziś”: 30% ukończonych (sesje bieżącego tygodnia także w poniedziałek), reszta otwarta —
    // karta „Teraz” i lista „Następne” mają dane
    const done = rand() < (isToday ? 0.3 : 0.7);
    const hour = 6 + (i % TASKS_PER_DAY);
    return {
      id: `task-${String(i + 1).padStart(4, '0')}`,
      title: `Zadanie ${String(i + 1).padStart(4, '0')}`,
      plannedFor: dayKeyOf(dayMs),
      dayMs,
      estimateMin: pick(ESTIMATES, rand()),
      categoryId: pick(CATEGORY_IDS, rand()),
      done,
      actualMs: 0,
      doneAt: done ? dayMs + hour * 3_600_000 + 1_800_000 : undefined,
    };
  });
  const doneDrafts = drafts.filter((d) => d.done);

  const sessions = Array.from({ length: doneDrafts.length === 0 ? 0 : opts.sessions }, (_, i) => {
    const d = doneDrafts[i % doneDrafts.length];
    if (d === undefined) throw new Error('brak zadania');
    const minutes = 1 + Math.floor(rand() * 60);
    const early = rand() < 0.15;
    const plannedMs = Math.max(minutes, Math.ceil(minutes / (early ? 0.6 : 1))) * 60_000;
    const accumulatedActiveMs = minutes * 60_000;
    const startedAt = d.dayMs + 6 * 3_600_000 + (i % 40) * 1_200_000;
    d.actualMs += accumulatedActiveMs;
    return {
      id: `session-${String(i + 1).padStart(4, '0')}`,
      createdAt: startedAt,
      updatedAt: startedAt + accumulatedActiveMs,
      fieldClock: clocks(
        ['taskId', 'deviceId', 'status', 'plannedMs', 'accumulatedActiveMs', 'startedAt'],
        startedAt,
      ),
      taskId: d.id,
      deviceId: 'device-nfr',
      status: early ? 'abandoned' : 'completed',
      plannedMs,
      accumulatedActiveMs,
      lastResumeEpoch: null,
      lastResumePerf: null,
      startedAt,
      endedAt: startedAt + accumulatedActiveMs,
      clockSuspect: false,
      distractions: [],
    };
  });

  const tasks = drafts.map((d) => {
    const createdAt = d.dayMs;
    const base = {
      id: d.id,
      createdAt,
      updatedAt: d.doneAt ?? createdAt,
      fieldClock: clocks(
        ['title', 'categoryId', 'plannedFor', 'estimateMin', 'actualMin', 'done', 'source'],
        createdAt,
      ),
      title: d.title,
      categoryId: d.categoryId,
      plannedFor: d.plannedFor,
      estimateMin: d.estimateMin,
      actualMin: Math.round((d.actualMs / 60_000) * 10) / 10,
      done: d.done,
      source: 'user',
    };
    return d.doneAt === undefined ? base : { ...base, doneAt: d.doneAt };
  });

  // cast: wynik JSON.parse własnej fixtury `buildNotesBackup` (kształt znany: tables.notes)
  const parsed = JSON.parse(buildNotesBackup(opts.notes, opts.linksPerNote)) as {
    tables: { notes: unknown[] };
  };
  const notes = parsed.tables.notes;

  return JSON.stringify({
    app: 'rytm',
    schemaVersion: 1,
    exportedAt: todayMs,
    tables: {
      categories,
      tasks,
      deadlines: [],
      sessions,
      notes,
      plant: [],
      settings: [],
      research: [],
    },
  });
}
