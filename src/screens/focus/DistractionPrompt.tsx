import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { PendingDistraction } from '@/app/focus/store';
import { nextFocusSeq, setFocusView, useFocusActions, useFocusStore } from '@/app/focus/store';
import { useBusyAction } from './useBusyAction';

const BTN = 'rounded-button-lg min-h-11 px-4 text-base font-semibold disabled:opacity-50';

/**
 * „To było do nauki?” po powrocie (Ruling 17): nieblokująca karta, bez form rodzajowych.
 * „Pomiń” = brak odpowiedzi (`null`); karta znika też sama z końcem sesji (silnik).
 */
export function DistractionPrompt({ pending }: { pending: PendingDistraction }) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  const busy = useBusyAction();
  const n = Math.max(1, Math.round(pending.durationMs / 60_000));
  const text = t('focus.distraction.text', { n });
  // Ruling 30: pytanie ogłasza raz (przy pojawieniu się) uprzejmy region z AppLayout; sekcja
  // z przyciskami nie jest regionem na żywo. Przy odmontowaniu czyścimy własne ogłoszenie, o ile
  // w sklepie nie ma już nowszego (inne `seq`).
  useEffect(() => {
    const mine = { text, seq: nextFocusSeq() };
    setFocusView({ announcement: mine });
    return () => {
      if (useFocusStore.getState().announcement === mine) setFocusView({ announcement: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko przy pojawieniu się karty
  }, []);
  const answer = (reason: 'study' | 'other' | null) => {
    busy.run('answer', () => actions.answerDistraction(reason));
  };
  const disabled = busy.pending !== null;
  return (
    <section
      aria-labelledby="focus-distraction"
      className="rounded-field border-on-field/50 bg-field-blob w-full border p-4"
    >
      <p id="focus-distraction" className="text-base text-pretty">
        {text}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            answer('study');
          }}
          className={`${BTN} bg-on-field text-ink`}
        >
          {t('focus.distraction.yes')}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            answer('other');
          }}
          className={`${BTN} border-on-field border-[1.5px]`}
        >
          {t('focus.distraction.no')}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            answer(null);
          }}
          className={`${BTN} underline underline-offset-4`}
        >
          {t('focus.distraction.skip')}
        </button>
      </div>
    </section>
  );
}
