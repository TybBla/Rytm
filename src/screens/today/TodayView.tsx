import type { TFunction } from 'i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useClock } from '@/app/useClock';
import { useDb, useRepos } from '@/app/hooks';
import { parseSearch, TodaySearchSchema } from '@/app/routes';
import { addDays } from '@/domain/day';
import { suggestionHidden } from '@/domain/estimate';
import { plantStage, streak } from '@/domain/plant';
import { realismCoefficient, type CompletedEstimate } from '@/domain/realism';
import { activeDays, selectTeraz } from '@/domain/today';
import type { Category, Settings, Task } from '@/data/schemas';
import { EmptyState } from '../EmptyState';
import { NowCard } from './NowCard';
import { TodayHeader, type TodayMode } from './TodayHeader';

const DEFAULT_ESTIMATE_MIN = 25;
const STREAK_LOOKBACK_DAYS = 60;
const HISTORY_LIMIT = 10_000;

function categoryName(c: Category | undefined, t: TFunction) {
  if (c === undefined) return undefined;
  switch (c.key) {
    case 'custom':
      return c.name;
    case 'study':
      return t('categories.study');
    case 'work':
      return t('categories.work');
    case 'reading':
      return t('categories.reading');
  }
}

/** Nagłówek + (Dziś | Tydzień) z danymi z Dexie; „dziś” z `useClock` w strefie ustawień. */
export function TodayView({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const db = useDb();
  const [params, setParams] = useSearchParams();
  const { widok } = parseSearch(TodaySearchSchema, params);
  const { nowMs, nowMin, today } = useClock(settings.timeZone);

  const data = useLiveQuery(async () => {
    const [tasks, categories, research, plant, history, sessions] = await Promise.all([
      repos.tasks.byDay(today),
      repos.categories.all(),
      repos.research.get(),
      repos.plant.get(),
      repos.tasks.completedHistory(HISTORY_LIMIT),
      db.sessions
        .where('startedAt')
        // dzień wcześniej na zapas: granica dnia w `timeZone` różni się od UTC o < 1 doby
        .aboveOrEqual(Date.parse(`${addDays(today, -(STREAK_LOOKBACK_DAYS + 1))}T00:00:00Z`))
        .filter((s) => s.deletedAt === undefined)
        .toArray(),
    ]);
    return { tasks, categories, research, plant, history, sessions };
  }, [repos, db, today]);

  const setMode = (m: TodayMode): void => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('widok', m);
        return next;
      },
      { replace: true },
    );
  };

  const stage = data?.plant === undefined ? 1 : plantStage(data.plant);
  const streakDays =
    data === undefined ? 0 : streak(activeDays(data.sessions, settings.timeZone), today).length;

  return (
    <div>
      <TodayHeader
        mode={widok}
        onModeChange={setMode}
        day={today}
        stage={stage}
        streakDays={streakDays}
      />
      {data === undefined ? null : widok === 'tydzien' ? (
        <EmptyState title={t('today.modeWeek')} body={t('today.emptyBody')} headingLevel={2} />
      ) : (
        <NowSection
          tasks={data.tasks}
          categories={data.categories}
          history={data.history}
          research={data.research}
          stage={stage}
          settings={settings}
          nowMs={nowMs}
          nowMin={nowMin}
        />
      )}
    </div>
  );
}

interface NowSectionProps {
  tasks: Task[];
  categories: Category[];
  history: Task[];
  research: Parameters<typeof suggestionHidden>[0];
  stage: 1 | 2 | 3 | 4 | 5;
  settings: Settings;
  nowMs: number;
  nowMin: number;
}

function NowSection({
  tasks,
  categories,
  history,
  research,
  stage,
  settings,
  nowMs,
  nowMin,
}: NowSectionProps) {
  const { t } = useTranslation();
  const teraz = selectTeraz(tasks, nowMin, DEFAULT_ESTIMATE_MIN);

  if (teraz === null) {
    return (
      <EmptyState
        title={t('today.emptyTitle')}
        body={t('today.emptyBody')}
        headingLevel={2}
        action={{
          label: t('today.add'),
          onClick: () => {
            // Arkusz dodawania — Task 7.
          },
        }}
      />
    );
  }

  const { task } = teraz;
  const category = categories.find((c) => c.id === task.categoryId);
  let suggestionRow: { k: number; min: number } | null = null;
  if (
    !suggestionHidden(research, nowMs, settings.timeZone) &&
    task.suggestedMin !== undefined &&
    task.suggestionDecision !== 'accepted' &&
    task.suggestedMin !== task.estimateMin
  ) {
    const completed = history.flatMap((h): CompletedEstimate[] =>
      h.doneAt === undefined
        ? []
        : [
            {
              estimateMin: h.estimateMin,
              actualMin: h.actualMin,
              doneAt: h.doneAt,
              categoryId: h.categoryId,
            },
          ],
    );
    const coef = realismCoefficient(completed, task.categoryId);
    if (coef !== null) suggestionRow = { k: coef.k, min: task.suggestedMin };
  }

  return (
    <NowCard
      task={task}
      category={categoryName(category, t)}
      stage={stage}
      suggestionRow={suggestionRow}
      onDone={() => {
        // Odhaczanie z cofnięciem — Task 6.
      }}
    />
  );
}
