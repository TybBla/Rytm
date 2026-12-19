import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useRepos } from '@/app/hooks';
import type { DayKey } from '@/domain/day';
import type { Task } from '@/data/schemas';

export const UNDO_MS = 5000;

export interface TaskActions {
  toggleDone(task: Task): Promise<void>;
  /** Przenosi zadanie na dzień `to`; toast z „Cofnij” (5 s) przywraca poprzedni dzień. */
  moveWithUndo(task: Task, to: DayKey): Promise<void>;
  /** Usuwa zadanie; zwraca `true`, gdy się udało (błąd → toast, bez wyjątku). */
  remove(task: Task): Promise<boolean>;
}

// Toast żyje dłużej niż komponent (odmontowanie nie może zgubić cofnięcia), więc id toastów
// per zadanie trzymamy na poziomie modułu.
const toastIds = new Map<string, string | number>();

/**
 * Akcje na zadaniach. Zapis wyłącznie przez repozytoria. Odhaczenie → toast z „Cofnij” na 5 s;
 * cofnięcie działa tylko, gdy zadanie nadal ma to samo `doneAt` (inaczej ktoś je już zmienił).
 */
export function useTaskActions(): TaskActions {
  const repos = useRepos();
  const { t } = useTranslation();
  const inflight = useRef(new Set<string>());

  return useMemo(
    () => ({
      async toggleDone(task) {
        if (inflight.current.has(task.id)) return; // podwójne kliknięcie
        inflight.current.add(task.id);
        try {
          const cur = await repos.tasks.get(task.id);
          if (cur === undefined) return;
          const prev = toastIds.get(task.id);
          if (prev !== undefined) {
            toast.dismiss(prev);
            toastIds.delete(task.id);
          }
          if (cur.done) {
            await repos.tasks.update(task.id, { done: false, doneAt: undefined }, Date.now());
            return;
          }
          const doneAt = Date.now();
          await repos.tasks.update(task.id, { done: true, doneAt }, doneAt);
          const id = toast(t('today.doneToast'), {
            duration: UNDO_MS,
            action: {
              label: t('today.undo'),
              onClick: () => {
                toastIds.delete(task.id);
                void (async () => {
                  const now = await repos.tasks.get(task.id);
                  if (now === undefined || !now.done || now.doneAt !== doneAt) return;
                  await repos.tasks.update(task.id, { done: false, doneAt: undefined }, Date.now());
                })().catch(() => {
                  toast.error(t('today.actionError'));
                });
              },
            },
            onDismiss: () => toastIds.delete(task.id),
            onAutoClose: () => toastIds.delete(task.id),
          });
          toastIds.set(task.id, id);
        } catch {
          toast.error(t('today.actionError'));
        } finally {
          inflight.current.delete(task.id);
        }
      },
      async moveWithUndo(task, to) {
        const from = task.plannedFor;
        try {
          await repos.tasks.update(task.id, { plannedFor: to }, Date.now());
        } catch {
          toast.error(t('today.actionError'));
          return;
        }
        toast(t('today.moved'), {
          duration: UNDO_MS,
          action: {
            label: t('today.undo'),
            onClick: () => {
              void (async () => {
                // cofamy tylko, gdy zadanie nadal jest tam, dokąd je przesunęliśmy (nie edytowane/usunięte)
                const cur = await repos.tasks.get(task.id);
                if (cur === undefined || cur.deletedAt !== undefined || cur.plannedFor !== to)
                  return;
                await repos.tasks.update(task.id, { plannedFor: from }, Date.now());
              })().catch(() => {
                toast.error(t('today.actionError'));
              });
            },
          },
        });
      },
      async remove(task) {
        try {
          await repos.tasks.remove(task.id, Date.now());
          return true;
        } catch {
          toast.error(t('today.actionError'));
          return false;
        }
      },
    }),
    [repos, t],
  );
}
