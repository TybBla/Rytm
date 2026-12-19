import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/checkbox';
import { formatMinutes } from '@/app/format';
import type { Category, Task } from '@/data/schemas';
import { cn } from '@/lib/utils';
import { categoryName, categoryStyle } from './categoryName';

export interface TaskBlockProps {
  task: Task;
  category: Category | undefined;
  view: 'blocks' | 'timeline';
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
}

/** Wiersz zadania: biała karta z kolorową plakietką godziny (blocks) albo wpis przy kropkowanej osi (timeline). */
export function TaskBlock({ task, category, view, onToggle, onOpen }: TaskBlockProps) {
  const { t } = useTranslation();
  const style = categoryStyle(category);
  const name = categoryName(category, t);
  const dur = task.estimateMin === undefined ? undefined : formatMinutes(task.estimateMin, t);
  const meta = [name, dur].filter((x): x is string => x !== undefined);

  const checkbox = (
    <Checkbox
      checked={task.done}
      onCheckedChange={() => {
        onToggle(task);
      }}
      aria-label={task.title}
    />
  );

  const body = (
    <button
      type="button"
      onClick={() => {
        onOpen(task);
      }}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {view === 'blocks' ? (
        <span
          className={cn(
            'text-time flex min-h-11 w-[70px] shrink-0 items-center justify-center rounded-[10px_10px_10px_4px] font-semibold tabular-nums',
            task.done || task.plannedStart === undefined
              ? 'bg-sunk text-muted'
              : cn('text-on-field', style.badge),
          )}
        >
          {task.plannedStart ?? (
            <>
              <span aria-hidden="true">·</span>
              <span className="sr-only">{t('today.noTime')}</span>
            </>
          )}
        </span>
      ) : (
        <span
          className={cn(
            'text-time min-w-[5.5ch] shrink-0 font-medium tabular-nums',
            task.done && 'text-muted',
          )}
        >
          {task.plannedStart ?? (
            <>
              <span aria-hidden="true">·</span>
              <span className="sr-only">{t('today.noTime')}</span>
            </>
          )}
        </span>
      )}
      <span className="flex min-w-0 flex-col py-1">
        <span
          className={cn(
            'text-base font-medium text-balance',
            task.done && 'text-muted line-through',
          )}
        >
          {task.title}
        </span>
        {meta.length > 0 && (
          <span className="text-xs">
            {name !== undefined && <span className={cn('font-semibold', style.text)}>{name}</span>}
            {name !== undefined && dur !== undefined && <span className="text-muted"> · </span>}
            {dur !== undefined && <span className="text-muted">{dur}</span>}
          </span>
        )}
      </span>
    </button>
  );

  if (view === 'timeline') {
    return (
      <li className="relative flex items-center gap-1 pl-6">
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-1/2 left-[7px] size-3 -translate-y-1/2 rounded-pill ring-4 ring-paper',
            style.dot,
          )}
        />
        {body}
        {checkbox}
      </li>
    );
  }

  return (
    <li className="rounded-button flex items-center gap-1 border border-hairline bg-surface py-1 pr-1 pl-1.5">
      {body}
      {checkbox}
    </li>
  );
}
