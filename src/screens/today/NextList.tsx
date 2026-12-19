import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutes, pluralKey } from '@/app/format';
import type { Category, Task } from '@/data/schemas';
import { orderNext, sumEstimates } from '@/domain/today';
import type { Lang } from '@/i18n';
import { AddTaskTile } from './AddTaskTile';
import { taskListClass } from './styles';
import { TaskBlock } from './TaskBlock';

const VISIBLE = 2;

export interface NextListProps {
  /** Wszystkie zadania dnia w kolejności `byDay`. */
  tasks: Task[];
  teraz: Task | null;
  categories: Category[];
  view: 'blocks' | 'timeline';
  nowMin: number;
  defaultMin: number;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onAdd: () => void;
}

export function NextList({
  tasks,
  teraz,
  categories,
  view,
  nowMin,
  defaultMin,
  onToggle,
  onOpen,
  onAdd,
}: NextListProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const [expanded, setExpanded] = useState(false);
  const next = orderNext(tasks, teraz, nowMin);
  // Rozwinięta lista zawiera też zrobione zadania, ale nie powtarza zadania z karty „Teraz”.
  const all = tasks.filter((x) => x.id !== teraz?.id);
  const collapsed = next.slice(0, VISIBLE);
  const shown = expanded ? all : collapsed;
  const canExpand = all.length > collapsed.length;
  const title = t('today.nextTitle');

  return (
    <section className="mt-6" aria-label={title}>
      {next.length > 0 && (
        <div className="flex items-baseline gap-2 px-1">
          <h2 className="font-display text-h2">{title}</h2>
          <span className="text-xs text-muted">
            {t(`today.next.${pluralKey(lang, next.length)}`, { n: next.length })} ·{' '}
            {formatMinutes(sumEstimates(next, defaultMin), t)}
          </span>
        </div>
      )}
      {shown.length > 0 && (
        <ul
          aria-label={title}
          data-view={view}
          className={taskListClass(view)}
        >
          {shown.map((task) => (
            <TaskBlock
              key={task.id}
              task={task}
              category={categories.find((c) => c.id === task.categoryId)}
              view={view}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
      {canExpand && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded((e) => !e);
          }}
          className="text-xs mt-1 flex min-h-11 items-center px-1 font-semibold text-field-deep underline underline-offset-[3px]"
        >
          {expanded ? t('today.showLess') : t('today.showAll')}
        </button>
      )}
      <AddTaskTile onAdd={onAdd} />
    </section>
  );
}
