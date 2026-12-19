import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFocusActions } from '@/app/focus/store';
import type { FocusSession } from '@/data/schemas';
import { activeMs, remainingMs } from '@/domain/session';
import { EndDialog } from './EndDialog';
import { useBusyAction } from './useBusyAction';

/**
 * Pytanie UC 3d (rola `deciding`, Ruling 3): sesja po przeładowaniu / zamkniętej karcie.
 * „Wznów” odblokowuje dźwięk (gest, Ruling 26 — robi to `resolveRecovery`). „Zakończ” przed
 * planowanym końcem otwiera ten sam `EndDialog` co sesja (Ruling 16: „Skończone”/„Przerywam”);
 * po planowanym końcu sesja kończy się jako `completed`.
 */
export function RecoveryPrompt({ session }: { session: FocusSession }) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  const { pending, run } = useBusyAction();
  const [endOpen, setEndOpen] = useState(false);
  const [openedActiveMs, setOpenedActiveMs] = useState(0);
  return (
    <section aria-labelledby="focus-recovery" className="flex w-full flex-col items-center gap-3">
      <p id="focus-recovery" className="text-lg text-center font-semibold text-pretty">
        {session.status === 'paused' ? t('focus.recovery.paused') : t('focus.recovery.running')}
      </p>
      <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={pending !== null}
          aria-busy={pending === 'resume'}
          onClick={() => {
            run('resume', () => actions.resolveRecovery('resume'));
          }}
          className="bg-on-field text-ink rounded-button-lg h-13 min-w-32 flex-1 px-4 text-sm font-semibold disabled:opacity-50"
        >
          {t('focus.recovery.resume')}
        </button>
        <button
          type="button"
          disabled={pending !== null}
          aria-busy={pending === 'finish'}
          onClick={() => {
            const now = Date.now();
            if (remainingMs(session, now) > 0) {
              setOpenedActiveMs(activeMs(session, now));
              setEndOpen(true);
              return;
            }
            run('finish', () => actions.resolveRecovery('finish'));
          }}
          className="text-sm h-13 px-4 font-semibold underline underline-offset-4 disabled:opacity-50"
        >
          {t('focus.recovery.end')}
        </button>
      </div>
      <EndDialog
        open={endOpen}
        onOpenChange={setEndOpen}
        activeMs={openedActiveMs}
        onFinish={() => actions.resolveRecovery('finish')}
        onAbandon={() => actions.resolveRecovery('abandon')}
      />
    </section>
  );
}
