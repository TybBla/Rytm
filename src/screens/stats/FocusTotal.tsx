import { useTranslation } from 'react-i18next';
import { formatMinutes, formatWeekRange } from '@/app/format';
import type { DayKey } from '@/domain/day';
import { langOf } from './lang';

interface FocusTotalProps {
  totalMin: number;
  days: readonly DayKey[];
  isCurrentWeek: boolean;
}

/** Duża liczba czasu skupienia; przy sumie zaokrąglonej do 0 nic (nigdy „0 min”, Ruling 12). */
export function FocusTotal({ totalMin, days, isCurrentWeek }: FocusTotalProps) {
  const { t, i18n } = useTranslation();
  const first = days[0];
  const last = days[days.length - 1];
  if (Math.round(totalMin) <= 0 || first === undefined || last === undefined) return null;
  const range = formatWeekRange(first, last, langOf(i18n.language));
  return (
    <div className="mt-6">
      <p className="font-display text-stat text-ink tabular-nums">{formatMinutes(totalMin, t)}</p>
      <p className="text-muted">
        {isCurrentWeek ? t('stats.totalThisWeek') : t('stats.totalWeek', { range })}
      </p>
    </div>
  );
}
