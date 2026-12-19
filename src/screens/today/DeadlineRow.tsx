import { Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatRelativeDay } from '@/app/format';
import { ROUTES } from '@/app/routes';
import type { Deadline } from '@/data/schemas';
import { daysBetween } from '@/domain/today';
import type { DayKey } from '@/domain/day';
import type { Lang } from '@/i18n';

export interface DeadlineRowProps {
  deadline: Deadline | undefined;
  today: DayKey;
}

/** „Termin: Tytuł — za 3 dni”, link do widoku Tydzień. */
export function DeadlineRow({ deadline, today }: DeadlineRowProps) {
  const { t, i18n } = useTranslation();
  if (deadline === undefined) return null;
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const when = formatRelativeDay(daysBetween(today, deadline.date), lang);
  return (
    <Link
      to={`${ROUTES.today}?widok=tydzien`}
      className="text-sm flex min-h-11 items-center gap-3 border-t border-hairline px-1"
    >
      <Flag aria-hidden="true" className="size-4 shrink-0 text-clay" />
      <span className="min-w-0 truncate">
        {t('today.deadline', { title: deadline.title })}{' '}
        <span className="font-semibold text-clay-text">{when}</span>
      </span>
    </Link>
  );
}
