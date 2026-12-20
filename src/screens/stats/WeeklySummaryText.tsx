import { useTranslation } from 'react-i18next';
import { formatMinutes } from '@/app/format';
import type { WeeklySummary } from '@/domain/personalization';

/** Podsumowanie tygodnia z szablonów (Ruling 9); zwykły akapit, bez `role="status"`. */
export function WeeklySummaryText({ summary }: { summary: WeeklySummary }) {
  const { t } = useTranslation();
  const { focusMin = 0, activeDays = 0, deltaPct = 0 } = summary.params;
  return (
    <p className="font-display text-ink mt-6 text-lg italic">
      {t(`stats.summary.${summary.key}`, {
        focus: formatMinutes(focusMin, t),
        activeDays,
        deltaPct,
      })}
    </p>
  );
}
