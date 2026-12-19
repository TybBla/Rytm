import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useClock } from '@/app/useClock';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import { useActiveSession, useDb, useRepos } from '@/app/hooks';
import { parseSearch, TodaySearchSchema } from '@/app/routes';
import { addDays } from '@/domain/day';
import { suggestionHidden } from '@/domain/estimate';
import { plantStage, streak } from '@/domain/plant';
import { realismCoefficient, type CompletedEstimate } from '@/domain/realism';
import { activeDays, selectTeraz } from '@/domain/today';
import type { DayKey } from '@/domain/day';
import type { Category, Deadline, Settings, Task } from '@/data/schemas';
import { EmptyState } from '../EmptyState';
import { categoryName } from './categoryName';
import { DeadlineRow } from './DeadlineRow';
import { NextList } from './NextList';
import { NowCard } from './NowCard';
import { OverdueRow } from './OverdueRow';
import { useTaskActions } from './useTaskActions';
import { TaskSheet } from './TaskSheet';
import { WeekView } from './WeekView';
import { TodayHeader, type TodayMode } from './TodayHeader';

const DEFAULT_ESTIMATE_MIN = 25;
const STREAK_LOOKBACK_DAYS = 60;
const HISTORY_LIMIT = 10_000;
const DEADLINE_HORIZON_DAYS = 14;

/** Nagłówek + (Dziś | Tydzień) z danymi z Dexie; „dziś” z `useClock` w strefie ustawień. */
export function TodayView({ settings }: { settings: Settings }) {
  const repos = useRepos();
  const db = useDb();
  const [params, setParams] = useSearchParams();
  const { widok } = parseSearch(TodaySearchSchema, params);
  const { nowMs, nowMin, today } = useClock(settings.timeZone);

  const data = useKeyedLiveQuery(today, async () => {
    const [tasks, overdue, deadline, categories, research, plant, history, sessions] =
      await Promise.all([
        repos.tasks.byDay(today),
        repos.tasks.overdue(today),
        repos.deadlines.nearest(today, DEADLINE_HORIZON_DAYS),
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
    return { tasks, overdue, deadline, categories, research, plant, history, sessions };
  }, [repos, db]);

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

  const [sheet, setSheet] = useState<{ open: boolean; task?: Task }>({ open: false });
  const openAdd = (): void => {
    setSheet({ open: true });
  };
  const openTask = (task: Task): void => {
    setSheet({ open: true, task });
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
        <WeekView today={today} />
      ) : (
        <NowSection
          tasks={data.tasks}
          overdue={data.overdue}
          deadline={data.deadline}
          today={today}
          categories={data.categories}
          history={data.history}
          research={data.research}
          stage={stage}
          settings={settings}
          nowMs={nowMs}
          nowMin={nowMin}
          onAdd={openAdd}
          onOpen={openTask}
        />
      )}
      <TaskSheet
        open={sheet.open}
        onOpenChange={(open) => {
          setSheet((s) => ({ ...s, open }));
        }}
        defaultDay={today}
        {...(sheet.task === undefined ? {} : { task: sheet.task })}
      />
    </div>
  );
}

interface NowSectionProps {
  tasks: Task[];
  overdue: Task[];
  deadline: Deadline | undefined;
  today: DayKey;
  categories: Category[];
  history: Task[];
  research: Parameters<typeof suggestionHidden>[0];
  stage: 1 | 2 | 3 | 4 | 5;
  settings: Settings;
  nowMs: number;
  nowMin: number;
  onAdd: () => void;
  onOpen: (task: Task) => void;
}

function NowSection({
  tasks,
  overdue,
  deadline,
  today,
  categories,
  history,
  research,
  stage,
  settings,
  nowMs,
  nowMin,
  onAdd: openAdd,
  onOpen: openTask,
}: NowSectionProps) {
  const { t } = useTranslation();
  const actions = useTaskActions();
  const activeSession = useActiveSession();
  const teraz = selectTeraz(tasks, nowMin, DEFAULT_ESTIMATE_MIN);
  const footer = (
    <>
      <OverdueRow tasks={overdue} today={today} tomorrow={addDays(today, 1)} actions={actions} />
      <DeadlineRow deadline={deadline} today={today} />
    </>
  );

  if (teraz === null) {
    const allDone = tasks.length > 0;
    return (
      <>
        <EmptyState
          title={allDone ? t('today.allDoneTitle') : t('today.emptyTitle')}
          body={allDone ? t('today.allDoneBody') : t('today.emptyBody')}
          headingLevel={2}
          action={{ label: t('today.add'), onClick: openAdd }}
        />
        {tasks.length > 0 && (
          <NextList
            tasks={tasks}
            teraz={null}
            categories={categories}
            view={settings.listView}
            nowMin={nowMin}
            defaultMin={DEFAULT_ESTIMATE_MIN}
            onToggle={(task) => void actions.toggleDone(task)}
            onOpen={openTask}
            onAdd={openAdd}
          />
        )}
        {footer}
      </>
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
    <>
      <NowCard
        task={task}
        category={categoryName(category, t)}
        stage={stage}
        suggestionRow={suggestionRow}
        onDone={() => void actions.toggleDone(task)}
        activeSession={activeSession ?? null}
      />
      <NextList
        tasks={tasks}
        teraz={task}
        categories={categories}
        view={settings.listView}
        nowMin={nowMin}
        defaultMin={DEFAULT_ESTIMATE_MIN}
        onToggle={(x) => void actions.toggleDone(x)}
        onOpen={openTask}
        onAdd={openAdd}
      />
      {footer}
    </>
  );
}
