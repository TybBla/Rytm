import { useTranslation } from 'react-i18next';
import { useFocusActions } from '@/app/focus/store';
import { useBusyAction } from './useBusyAction';

/**
 * Rola `observer` (Ruling 2): sesja steruje inna karta. Zegar nad panelem jest tylko do odczytu;
 * tu jedynie informacja i „Przejmij tutaj” (gdy jest BroadcastChannel, Ruling 5).
 */
export function ObserverPanel({ canTakeOver }: { canTakeOver: boolean }) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  const { pending, run } = useBusyAction();
  return (
    <section aria-labelledby="focus-observer" className="flex w-full flex-col items-center gap-3">
      <p id="focus-observer" className="text-lg text-center font-semibold">
        {t('focus.observer.text')}
      </p>
      {canTakeOver && (
        <button
          type="button"
          disabled={pending !== null}
          aria-busy={pending !== null}
          onClick={() => {
            run('takeOver', () => actions.takeOver());
          }}
          className="bg-on-field text-ink rounded-button-lg h-13 w-full max-w-xs px-4 text-sm font-semibold disabled:opacity-50"
        >
          {t('focus.observer.takeOver')}
        </button>
      )}
    </section>
  );
}
