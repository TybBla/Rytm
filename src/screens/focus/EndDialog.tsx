import { useTranslation } from 'react-i18next';
import { useFocusActions } from '@/app/focus/store';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { MIN_COUNTED_MS } from '@/domain/session';
import { useBusyAction } from './useBusyAction';

export interface EndDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Czas aktywny w chwili otwarcia (dopisek o nieliczeniu sesji < 1 min). */
  activeMs: number;
  /** Domyślnie `actions.finish/abandon` (właściciel); pytanie UC 3d podaje `resolveRecovery`. */
  onFinish?: () => Promise<void>;
  onAbandon?: () => Promise<void>;
}

/**
 * „Zakończ” przed czasem (Ruling 16): „Skończone” (`completed`), „Przerywam” (`abandoned`),
 * „Wróć”. Dialog zostaje otwarty, dopóki komenda trwa; po końcu sesji widok i tak znika.
 */
export function EndDialog({ open, onOpenChange, activeMs, onFinish, onAbandon }: EndDialogProps) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  const finish = onFinish ?? (() => actions.finish());
  const abandon = onAbandon ?? (() => actions.abandon());
  const { pending, run } = useBusyAction();
  const tooShort = activeMs < MIN_COUNTED_MS;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('focus.end.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('focus.end.body')}</AlertDialogDescription>
          {tooShort && <p className="text-base text-ink">{t('focus.end.tooShort')}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-wrap">
          <AlertDialogCancel className="min-h-11" disabled={pending !== null}>
            {t('focus.end.back')}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={pending !== null}
            aria-busy={pending === 'abandon'}
            onClick={() => {
              run('abandon', abandon);
            }}
          >
            {t('focus.end.abandon')}
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={pending !== null}
            aria-busy={pending === 'finish'}
            onClick={() => {
              run('finish', finish);
            }}
          >
            {t('focus.end.done')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
