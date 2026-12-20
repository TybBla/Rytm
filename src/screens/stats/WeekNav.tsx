import { useTranslation } from 'react-i18next';
import { formatWeekRange } from '@/app/format';
import { addDays, type DayKey } from '@/domain/day';
import { langOf } from './lang';

interface WeekNavProps {
  /** Poniedziałek oglądanego tygodnia. */
  week: DayKey;
  /** Poniedziałek najstarszego tygodnia z danymi; `null` = brak danych. */
  earliestWeek: DayKey | null;
  /** Poniedziałek bieżącego tygodnia. */
  currentWeek: DayKey;
  onChange: (week: DayKey) => void;
}

const BUTTON =
  'text-ink min-h-11 min-w-11 rounded-button px-3 text-[13px] font-medium disabled:text-muted disabled:opacity-60';

function rangeOf(monday: DayKey, lang: 'pl' | 'en'): string {
  return formatWeekRange(monday, addDays(monday, 6), lang);
}

export function WeekNav({ week, earliestWeek, currentWeek, onChange }: WeekNavProps) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const prev = addDays(week, -7);
  const next = addDays(week, 7);
  const prevDisabled = earliestWeek === null || week <= earliestWeek;
  const nextDisabled = week >= currentWeek;
  return (
    <nav aria-label={t('stats.weekNav')} className="mt-2 flex items-center justify-between gap-2">
      <button
        type="button"
        className={BUTTON}
        disabled={prevDisabled}
        aria-label={t('stats.prevWeekLabel', { range: rangeOf(prev, lang) })}
        onClick={() => {
          onChange(prev);
        }}
      >
        {t('stats.prevWeek')}
      </button>
      <span className="text-muted min-w-0 text-center text-[13px] tabular-nums">
        {t('stats.weekLabel', { range: rangeOf(week, lang) })}
      </span>
      <button
        type="button"
        className={BUTTON}
        disabled={nextDisabled}
        aria-label={t('stats.nextWeekLabel', { range: rangeOf(next, lang) })}
        onClick={() => {
          onChange(next);
        }}
      >
        {t('stats.nextWeek')}
      </button>
    </nav>
  );
}
