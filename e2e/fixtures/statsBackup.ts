/**
 * Kopia zapasowa (`schemaVersion` 1) dla e2e Statystyk. „Dziś” = środa 2026-12-16 (Europe/Warsaw).
 * Bieżący tydzień (pon. 14.12): pon. 25 min (ukończona), wt. 2 min (zakończona wcześniej),
 * śr. 20 min (ukończona) = 47 min. Poprzedni tydzień: 3 sesje (30, 25, 15 min). Historia:
 * 5 zadań nauki z r = 1,4 i 2 zadania pracy (za mało na k per kategoria).
 */
export interface StatsBackupOptions {
  today: string;
  /** Dzień badania 1, 2 albo 4: dopisuje rekord `research` zapisany `phaseADay − 1` dni wcześniej. */
  phaseADay?: 1 | 2 | 4;
  /** Roślina w trybie ścisłym z podanym zdrowiem (1 = „Zaniedbana”). */
  strict?: { health: number };
  /** Dopisuje 5 sesji zakończonych wcześniej w poprzednim tygodniu (sugestia długości sesji). */
  earlyAbandons?: boolean;
  /** Tylko sesja ze środy (bieżący tydzień ma dane w jednym dniu). */
  onlyWednesday?: boolean;
}

const DAY_MS = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

function clocks(keys: readonly string[], at: number): Record<string, number> {
  return Object.fromEntries(keys.map((k) => [k, at]));
}

/** Godzina `hour` czasu warszawskiego (zima, UTC+1) w dniu `offset` względem `today`. */
function at(today: string, offset: number, hour: number): number {
  return Date.parse(`${today}T00:00:00Z`) + offset * DAY_MS + (hour - 1) * HOUR;
}

export function buildStatsBackup(opts: StatsBackupOptions): string {
  const t0 = at(opts.today, 0, 10) + 30 * MIN;
  const SESSION_KEYS = [
    'deviceId',
    'status',
    'plannedMs',
    'accumulatedActiveMs',
    'startedAt',
  ] as const;

  const session = (
    id: string,
    offset: number,
    hour: number,
    activeMin: number,
    plannedMin: number,
    status: 'completed' | 'abandoned',
  ) => {
    const startedAt = at(opts.today, offset, hour);
    return {
      id,
      createdAt: startedAt,
      updatedAt: startedAt + activeMin * MIN,
      fieldClock: clocks(SESSION_KEYS, startedAt),
      deviceId: 'device-e2e',
      status,
      plannedMs: plannedMin * MIN,
      accumulatedActiveMs: activeMin * MIN,
      lastResumeEpoch: null,
      lastResumePerf: null,
      startedAt,
      endedAt: startedAt + activeMin * MIN,
      clockSuspect: false,
      distractions: [],
    };
  };

  // today = środa: poniedziałek = −2, wtorek = −1; poprzedni tydzień: −9 (pon.), −8, −7
  const allSessions = [
    session('s-cur-1', -2, 9, 25, 25, 'completed'),
    session('s-cur-2', -1, 9, 2, 25, 'abandoned'),
    session('s-cur-3', 0, 8, 20, 20, 'completed'),
    session('s-prev-1', -8, 9, 30, 30, 'completed'),
    session('s-prev-2', -7, 9, 25, 25, 'completed'),
    session('s-prev-3', -9, 9, 15, 15, 'completed'),
    ...(opts.earlyAbandons === true
      ? [1, 2, 3, 4, 5].map((i) => session(`s-early-${String(i)}`, -6, 8 + i, 5, 25, 'abandoned'))
      : []),
  ];

  const sessions =
    opts.onlyWednesday === true ? allSessions.filter((s) => s.id === 's-cur-3') : allSessions;

  const TASK_KEYS = ['title', 'categoryId', 'estimateMin', 'actualMin', 'done', 'source'] as const;
  const task = (i: number, categoryId: string, actualMin: number, offset: number) => {
    const doneAt = at(opts.today, offset, 12);
    return {
      id: `task-${String(i)}`,
      createdAt: doneAt - HOUR,
      updatedAt: doneAt,
      fieldClock: clocks(TASK_KEYS, doneAt),
      title: `Zadanie ${String(i)}`,
      categoryId,
      estimateMin: 20,
      actualMin,
      done: true,
      doneAt,
      source: 'user',
    };
  };
  const openTask = (i: number, plannedFor: string, plannedStart: string | undefined) => {
    const createdAt = at(opts.today, -1, 20);
    return {
      id: `task-${String(i)}`,
      createdAt,
      updatedAt: createdAt,
      fieldClock: clocks(TASK_KEYS, createdAt),
      title: `Zadanie ${String(i)}`,
      categoryId: 'category-study',
      plannedFor,
      ...(plannedStart === undefined ? {} : { plannedStart }),
      estimateMin: 25,
      actualMin: 0,
      done: false,
      source: 'user',
    };
  };
  const tasks = [
    ...[1, 2, 3, 4, 5].map((i) => task(i, 'category-study', 28, -9 + (i % 3))),
    task(6, 'category-work', 20, -8),
    task(7, 'category-work', 20, -7),
    // otwarte zadania na dziś: ekrany Dziś i Tydzień mają dane (nie wpływają na statystyki)
    openTask(8, opts.today, '16:00'),
    openTask(9, opts.today, undefined),
  ];

  const base = t0 - 200 * DAY_MS;
  const categories = [
    ['category-study', 'study', 'sage', 'book'],
    ['category-work', 'work', 'terracotta', 'briefcase'],
    ['category-reading', 'reading', 'blue', 'book-open'],
  ].map(([id, key, color, icon]) => ({
    id,
    createdAt: base,
    updatedAt: base,
    fieldClock: clocks(['key', 'color', 'icon'], base),
    key,
    color,
    icon,
  }));

  const plant =
    opts.strict === undefined
      ? []
      : [
          {
            id: 'plant',
            createdAt: base,
            updatedAt: base,
            fieldClock: clocks(['growthPoints', 'health', 'strictMode'], base),
            growthPoints: 9,
            health: opts.strict.health,
            strictMode: true,
          },
        ];

  const enrolledAt = opts.phaseADay === undefined ? 0 : t0 - (opts.phaseADay - 1) * DAY_MS;
  const research =
    opts.phaseADay === undefined
      ? []
      : [
          {
            id: 'research',
            createdAt: enrolledAt,
            updatedAt: enrolledAt,
            fieldClock: clocks(['uploadMode', 'enrolledAt', 'consentAt'], enrolledAt),
            uploadMode: 'file',
            enrolledAt,
            consentAt: enrolledAt,
          },
        ];

  return JSON.stringify({
    app: 'rytm',
    schemaVersion: 1,
    exportedAt: t0,
    tables: {
      categories,
      tasks,
      deadlines: [],
      sessions,
      notes: [],
      plant,
      settings: [],
      research,
    },
  });
}
