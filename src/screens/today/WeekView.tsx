import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  formatDayHeader,
  formatDayMonth,
  formatRelativeDay,
  formatWeekday,
  pluralKey,
} from '@/app/format';
import { useRepos, useSettings } from '@/app/hooks';
import type { Deadline, Task } from '@/data/schemas';
import { addDays, type DayKey } from '@/domain/day';
import { daysBetween, isoWeek } from '@/domain/today';
import type { Lang } from '@/i18n';
import { cn } from '@/lib/utils';
import { DeadlineSheet } from './DeadlineSheet';
import { TaskBlock } from './TaskBlock';
import { TaskSheet } from './TaskSheet';
import { UNDO_MS, useTaskActions } from './useTaskActions';

const NAV =
  'flex size-11 items-center justify-center rounded-pill outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';
const ACTION =
  'text-xs flex min-h-11 items-center px-2 font-semibold text-field-deep underline underline-offset-[3px]';

/** Tydzień ISO (pon–niedz): pasek dni, bloki wybranego dnia, Terminy tygodnia. */
export function WeekView({ today }: { today: DayKey }) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const repos = useRepos();
  const settings = useSettings();
  const actions = useTaskActions();
  const [picked, setPicked] = useState<DayKey | null>(null);
  const selected = picked ?? today;
  const week = isoWeek(selected);
  const first = week[0] ?? selected;
  const last = week[6] ?? selected;

  const [taskSheet, setTaskSheet] = useState<{ open: boolean; task?: Task }>({ open: false });
  const [deadlineSheet, setDeadlineSheet] = useState<{ open: boolean; deadline?: Deadline }>({
    open: false,
  });

  const live = useLiveQuery(async () => {
    const [tasks, deadlines, categories] = await Promise.all([
      repos.tasks.between(first, last),
      repos.deadlines.between(first, last),
      repos.categories.all(),
    ]);
    return { tasks, deadlines, categories };
  }, [repos, first, last]);

  // Przy zmianie tygodnia `useLiveQuery` na chwilę zwraca `undefined`; zachowujemy poprzednie dane,
  // żeby widok się nie odmontował (inaczej fokus spada na body).
  const [kept, setKept] = useState(live);
  if (live !== undefined && live !== kept) setKept(live);
  const data = live ?? kept;
  const moveTomorrow = (x: Task): void => {
    const from = x.plannedFor ?? selected;
    const to = addDays(from, 1);
    actions
      .moveTo(x, to)
      .then(() => {
        toast(t('week.moved'), {
          duration: UNDO_MS,
          action: {
            label: t('today.undo'),
            onClick: () => {
              void (async () => {
                // cofamy tylko, gdy zadanie nadal jest tam, dokąd je przesunęliśmy (nie edytowane/usunięte)
                const cur = await repos.tasks.get(x.id);
                if (cur === undefined || cur.deletedAt !== undefined || cur.plannedFor !== to)
                  return;
                await actions.moveTo(cur, from);
              })().catch(() => {
                toast.error(t('week.moveError'));
              });
            },
          },
        });
      })
      .catch(() => {
        toast.error(t('week.moveError'));
      });
  };

  if (data === undefined || settings === undefined) return null;
  const dayTasks = data.tasks.filter((x) => x.plannedFor === selected);
  const deadlines = [...data.deadlines].sort((a, b) =>
    a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1,
  );
  const view = settings.listView;

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={t('week.prev')}
          className={NAV}
          onClick={() => {
            setPicked(addDays(selected, -7));
          }}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p className="text-base font-medium tabular-nums">
          {formatDayMonth(first, lang)} – {formatDayMonth(last, lang)}
        </p>
        <button
          type="button"
          aria-label={t('week.next')}
          className={NAV}
          onClick={() => {
            setPicked(addDays(selected, 7));
          }}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div
        role="group"
        aria-label={t('week.strip')}
        className="mt-1 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-0.5"
      >
        {week.map((d) => {
          const open = data.tasks.filter((x) => x.plannedFor === d && !x.done).length;
          const isToday = d === today;
          const isSelected = d === selected;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={isSelected}
              {...(isToday ? { 'aria-current': 'date' as const } : {})}
              onClick={() => {
                setPicked(d);
              }}
              className={cn(
                'rounded-button flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 border-2 border-transparent outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                isSelected ? 'bg-field text-on-field' : 'bg-surface text-ink',
                isToday && !isSelected && 'border-field',
              )}
            >
              <span aria-hidden="true" className="text-xs font-medium">
                {formatWeekday(d, lang, 'narrow')}
              </span>
              <span aria-hidden="true" className="text-base font-semibold tabular-nums">
                {Number(d.slice(8))}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-pill',
                  open > 0 ? (isSelected ? 'bg-on-field' : 'bg-field') : 'bg-transparent',
                )}
              />
              <span className="sr-only">
                {formatDayHeader(d, lang)}
                {open > 0 && `, ${t(`week.tasksCount.${pluralKey(lang, open)}`, { n: open })}`}
              </span>
            </button>
          );
        })}
      </div>

      <section className="mt-5" aria-labelledby="week-day">
        <h2 id="week-day" className="font-display text-h2 px-1">
          {formatDayHeader(selected, lang)}
        </h2>
        {dayTasks.length === 0 ? (
          <p className="mt-2 px-1 text-base text-muted">{t('week.emptyDay')}</p>
        ) : (
          <ul
            data-view={view}
            className={
              view === 'timeline'
                ? 'border-axis relative mt-2 ml-3 flex flex-col gap-1 border-l-2 border-dotted'
                : 'mt-2 flex flex-col gap-2'
            }
          >
            {dayTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                category={data.categories.find((c) => c.id === task.categoryId)}
                view={view}
                moveLabel={t('week.moveTomorrow')}
                onToggle={(x) => void actions.toggleDone(x)}
                onOpen={(x) => {
                  setTaskSheet({ open: true, task: x });
                }}
                onMove={moveTomorrow}
              />
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setTaskSheet({ open: true });
          }}
          className="rounded-button mt-2 flex min-h-16 w-full items-center gap-3 border-2 border-dashed border-control px-4 font-semibold text-field-deep"
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-pill bg-field-tint"
          >
            <Plus className="size-5" />
          </span>
          {t('today.addTask')}
        </button>
      </section>

      <section className="mt-6" aria-labelledby="week-deadlines">
        <h2 id="week-deadlines" className="font-display text-h2 px-1">
          {t('week.deadlines')}
        </h2>
        {deadlines.length === 0 ? (
          <p className="mt-1 px-1 text-base text-muted">{t('week.noDeadlines')}</p>
        ) : (
          <ul className="mt-1 flex flex-col">
            {deadlines.map((d) => {
              const diff = daysBetween(today, d.date);
              const past = diff < 0;
              return (
                <li key={d.id} className="border-t border-hairline">
                  <button
                    type="button"
                    onClick={() => {
                      setDeadlineSheet({ open: true, deadline: d });
                    }}
                    className={cn(
                      'text-base flex min-h-11 w-full items-center px-1 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      past && 'text-muted',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="font-medium">{d.title}</span> ·{' '}
                      {formatWeekday(d.date, lang, 'short')},{' '}
                      {past ? t('week.passed') : formatRelativeDay(diff, lang)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setDeadlineSheet({ open: true });
          }}
          className={cn(ACTION, 'mt-1')}
        >
          {t('week.addDeadline')}
        </button>
      </section>

      <TaskSheet
        open={taskSheet.open}
        onOpenChange={(open) => {
          setTaskSheet((s) => ({ ...s, open }));
        }}
        defaultDay={selected}
        {...(taskSheet.task === undefined ? {} : { task: taskSheet.task })}
      />
      <DeadlineSheet
        open={deadlineSheet.open}
        onOpenChange={(open) => {
          setDeadlineSheet((s) => ({ ...s, open }));
        }}
        defaultDay={selected}
        {...(deadlineSheet.deadline === undefined ? {} : { deadline: deadlineSheet.deadline })}
      />
    </div>
  );
}

interface TaskRowProps {
  task: Task;
  category: Parameters<typeof TaskBlock>[0]['category'];
  view: 'blocks' | 'timeline';
  moveLabel: string;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onMove: (task: Task) => void;
}

function TaskRow({ task, category, view, moveLabel, onToggle, onOpen, onMove }: TaskRowProps) {
  return (
    <>
      <TaskBlock task={task} category={category} view={view} onToggle={onToggle} onOpen={onOpen} />
      {!task.done && (
        <li className="-mt-1 flex justify-end">
          <button
            type="button"
            className={ACTION}
            aria-label={`${moveLabel}: ${task.title}`}
            onClick={() => {
              onMove(task);
            }}
          >
            {moveLabel}
          </button>
        </li>
      )}
    </>
  );
}
