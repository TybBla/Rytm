import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { browserNotifyEnv, markNotifyAsked, notifyAsked, type NotifyEnv } from '@/app/focus/notify';

/**
 * Jednorazowa prośba o powiadomienia (Ruling 20) pod wynikiem ukończonej, liczonej sesji:
 * tylko gdy jeszcze nie pytano i zgoda jest `default`. Systemowe okno wyłącznie w obsłudze
 * kliknięcia „Włącz powiadomienia”; oba przyciski zapisują „zapytano”.
 */
export function NotifyOptIn({ env = browserNotifyEnv }: { env?: NotifyEnv }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(() => !notifyAsked() && env.permission() === 'default');
  if (!show) return null;
  return (
    <section
      aria-labelledby="notify-optin"
      className="rounded-button flex flex-col gap-3 border border-hairline bg-surface p-4"
    >
      <p id="notify-optin" className="text-base flex gap-3 text-pretty text-ink">
        <BellRing aria-hidden="true" className="text-field-deep mt-0.5 size-5 shrink-0" />
        <span>{t('focus.notifyOptIn.text')}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            markNotifyAsked();
            setShow(false);
            void env.request(); // w geście (Ruling 20)
          }}
          className="bg-field text-on-field rounded-button text-sm min-h-11 flex-1 px-4 font-semibold"
        >
          {t('focus.notifyOptIn.enable')}
        </button>
        <button
          type="button"
          onClick={() => {
            markNotifyAsked();
            setShow(false);
          }}
          className="rounded-button text-sm text-field-deep min-h-11 flex-1 px-4 font-semibold underline underline-offset-4"
        >
          {t('focus.notifyOptIn.later')}
        </button>
      </div>
    </section>
  );
}
