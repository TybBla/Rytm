import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFocusActions, useFocusStore } from '@/app/focus/store';
import { useSettings } from '@/app/hooks';
import { ROUTES, focusSummaryHref } from '@/app/routes';
import { useClock } from '@/app/useClock';
import type { FocusSession } from '@/data/schemas';
import { remainingMs } from '@/domain/session';

const BAR =
  'bg-field text-on-field rounded-button mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5';
const LINK =
  'text-sm flex min-h-11 items-center font-semibold underline decoration-1 underline-offset-4';

/**
 * Pasek poza `/fokus` (Ruling 6, 24): sesja trwa także przy zajrzeniu na inne ekrany.
 * Po końcu sesji widzianym przez tę kartę (`ended`) — link do podsumowania.
 */
export function ActiveSessionBanner({ session }: { session: FocusSession | null | undefined }) {
  const settings = useSettings();
  const ended = useFocusStore((s) => s.ended);
  if (session === undefined || settings === undefined) return null;
  if (session !== null) return <RunningBanner session={session} timeZone={settings.timeZone} />;
  if (ended === null) return null;
  return <EndedBanner id={ended.id} seq={ended.seq} />;
}

function RunningBanner({ session, timeZone }: { session: FocusSession; timeZone: string }) {
  const { t } = useTranslation();
  const { nowMs } = useClock(timeZone);
  const n = Math.ceil(remainingMs(session, nowMs) / 60_000);
  return (
    <div className={BAR}>
      <p className="text-sm font-semibold tabular-nums">
        {session.status === 'paused'
          ? t('focus.banner.paused')
          : t('focus.banner.running', { n })}
      </p>
      <Link to={ROUTES.focus} className={LINK}>
        {t('focus.banner.back')}
      </Link>
    </div>
  );
}

function EndedBanner({ id, seq }: { id: string; seq: number }) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  return (
    <div className={BAR}>
      <p className="text-sm font-semibold">{t('focus.banner.ended')}</p>
      <Link
        to={focusSummaryHref(id)}
        onClick={() => {
          actions.ackEnded(seq);
        }}
        className={LINK}
      >
        {t('focus.banner.summary')}
      </Link>
    </div>
  );
}
