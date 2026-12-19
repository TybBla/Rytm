import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Task } from '@/data/schemas';
import type { TaskActions } from './useTaskActions';
import type { DayKey } from '@/domain/day';

const ACTION =
  'text-xs flex min-h-11 items-center px-2 font-semibold text-field-deep underline underline-offset-[3px]';

export interface OverdueRowProps {
  tasks: Task[];
  today: DayKey;
  tomorrow: DayKey;
  actions: TaskActions;
}

/** „Do przeniesienia (n): …” — łagodny wiersz bez czerwieni; klik rozwija akcje per zadanie. */
export function OverdueRow({ tasks, today, tomorrow, actions }: OverdueRowProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Task | null>(null);
  if (tasks.length === 0) return null;
  const titles = tasks.map((x) => x.title).join(', ');

  return (
    <div className="mt-2 border-t border-hairline">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
        }}
        className="text-sm flex min-h-11 w-full items-center gap-3 px-1 text-left text-ink"
      >
        <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
        <span className="min-w-0 truncate">{t('today.overdue', { n: tasks.length, titles })}</span>
      </button>
      {open && (
        <ul className="flex flex-col pb-2">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-center gap-x-1 pl-8">
              <span className="text-base min-w-0 flex-1 basis-full font-medium">{task.title}</span>
              <button
                type="button"
                className={ACTION}
                onClick={() => {
                  void actions.moveTo(task, today);
                }}
                aria-label={`${t('today.toToday')}: ${task.title}`}
              >
                {t('today.toToday')}
              </button>
              <button
                type="button"
                className={ACTION}
                onClick={() => {
                  void actions.moveTo(task, tomorrow);
                }}
                aria-label={`${t('today.toTomorrow')}: ${task.title}`}
              >
                {t('today.toTomorrow')}
              </button>
              <button
                type="button"
                className={ACTION}
                onClick={() => {
                  setToDelete(task);
                }}
                aria-label={`${t('today.delete')}: ${task.title}`}
              >
                {t('today.delete')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(o) => {
          if (!o) setToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('today.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('today.deleteConfirmBody', { title: toDelete?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('today.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toDelete !== null) void actions.remove(toDelete);
                setToDelete(null);
              }}
            >
              {t('today.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
