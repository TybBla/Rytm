import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutes, pluralKey } from '@/app/format';
import type { Category, Task } from '@/data/schemas';
import { orderNext, sumEstimates } from '@/domain/today';
import type { Lang } from '@/i18n';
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
  const shown = expanded ? tasks : next.slice(0, VISIBLE);
  const canExpand = tasks.length > VISIBLE || (!expanded && next.length > shown.length);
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
          className={
            view === 'timeline'
              ? 'border-axis relative mt-2 ml-3 flex flex-col gap-1 border-l-2 border-dotted'
              : 'mt-2 flex flex-col gap-2'
          }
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
      <button
        type="button"
        onClick={onAdd}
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
  );
}
