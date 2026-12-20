import { useMemo } from 'react';
import { useDb, useRepos } from '@/app/hooks';
import { useClock } from '@/app/useClock';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import type { Category, PlantStateRecord, Settings } from '@/data/schemas';
import { addDays, dayRange, toDayKey, type DayKey } from '@/domain/day';
import { suggestionHidden } from '@/domain/estimate';
import { suggestSessionLength } from '@/domain/personalization';
import { streak } from '@/domain/plant';
import { toCompletedEstimates } from '@/domain/realism';
import {
  ACCURACY_WEEKS,
  buildWeekStats,
  coefficientRows,
  isCountedSession,
  weekStart,
  type CoefficientRow,
  type WeekStats,
} from '@/domain/stats';
import { activeDays, streakWindowStartMs } from '@/domain/today';

const HISTORY_LIMIT = 10_000;
const RECENT_SESSIONS = 10;
const MS_PER_DAY = 86_400_000;

export interface StatsData {
  stats: WeekStats;
  /** `null` w fazie A badania (Ruling 10). */
  coefficients: CoefficientRow[] | null;
  categories: Category[];
  plant: PlantStateRecord | undefined;
  streak: { length: number; repairUsedThisWeek: boolean };
  sessionHint: number | null;
  /** Poniedziałek tygodnia najstarszej sesji liczonej albo ukończonego zadania. */
  earliestWeek: DayKey | null;
  hasAnyData: boolean;
}

/**
 * Dane ekranu Statystyki dla tygodnia `week`. Zapytanie jest kluczowane `week|today|timeZone`;
 * liczby wylicza czysta `buildWeekStats` po stronie renderu (z `nowMs` zegara), więc odcinek
 * porównania z poprzednim tygodniem odświeża się co minutę bez ponownego czytania bazy.
 */
export function useStatsData(week: DayKey, settings: Settings): StatsData | undefined {
  const repos = useRepos();
  const db = useDb();
  const { timeZone } = settings;
  const { nowMs, today } = useClock(timeZone);
  const monday = weekStart(week);

  const raw = useKeyedLiveQuery(
    `${monday}|${today}|${timeZone}`,
    async () => {
      // 8 tygodni trafności + poprzedni do porównania; dzień zapasu po obu stronach
      // (granica dnia w `timeZone` różni się od UTC o < 1 doby).
      const from = dayRange(addDays(monday, -ACCURACY_WEEKS * 7), timeZone).startMs - MS_PER_DAY;
      const to = dayRange(addDays(monday, 7), timeZone).startMs + MS_PER_DAY;
      const [
        sessions,
        streakSessions,
        history,
        categories,
        research,
        plant,
        recent,
        firstSession,
        firstDone,
      ] = await Promise.all([
        db.sessions
          .where('startedAt')
          .between(from, to, true, false)
          .filter((s) => s.deletedAt === undefined)
          .toArray(),
        db.sessions
          .where('startedAt')
          .aboveOrEqual(streakWindowStartMs(today))
          .filter((s) => s.deletedAt === undefined)
          .toArray(),
        repos.tasks.completedHistory(HISTORY_LIMIT),
        repos.categories.all(),
        repos.research.get(),
        repos.plant.get(),
        repos.sessions.recent(RECENT_SESSIONS),
        db.sessions.orderBy('startedAt').filter(isCountedSession).first(),
        db.tasks
          .orderBy('doneAt')
          .filter((t) => t.done && t.deletedAt === undefined)
          .first(),
      ]);
      const earliestMs = [firstSession?.startedAt, firstDone?.doneAt].reduce<number | undefined>(
        (min, v) => (v === undefined || (min !== undefined && min <= v) ? min : v),
        undefined,
      );
      return {
        sessions,
        streakSessions,
        history,
        categories,
        research,
        plant,
        recent,
        earliestMs,
      };
    },
    [repos, db, monday, today, timeZone],
  );

  return useMemo((): StatsData | undefined => {
    if (raw === undefined) return undefined;
    const hideEstimates = suggestionHidden(raw.research, nowMs, timeZone);
    const completed = toCompletedEstimates(raw.history);
    const stats = buildWeekStats({
      sessions: raw.sessions,
      history: completed,
      week: monday,
      today,
      nowMs,
      timeZone,
      hideEstimates,
    });
    return {
      stats,
      coefficients: hideEstimates
        ? null
        : coefficientRows(
            completed,
            raw.categories.map((c) => c.id),
          ),
      categories: raw.categories,
      plant: raw.plant,
      streak: streak(activeDays(raw.streakSessions, timeZone), today),
      sessionHint: suggestSessionLength(raw.recent, settings.sessionMin),
      earliestWeek:
        raw.earliestMs === undefined ? null : weekStart(toDayKey(raw.earliestMs, timeZone)),
      hasAnyData: raw.earliestMs !== undefined,
    };
  }, [raw, nowMs, timeZone, monday, today, settings.sessionMin]);
}
