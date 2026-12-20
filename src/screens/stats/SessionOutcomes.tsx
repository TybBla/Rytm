import { useTranslation } from 'react-i18next';

interface SessionOutcomesProps {
  completed: number;
  abandoned: number;
}

/** Liczniki sesji bez wykresu i bez koloru statusu; zera się nie pokazują (§1, §7.3). */
export function SessionOutcomes({ completed, abandoned }: SessionOutcomesProps) {
  const { t } = useTranslation();
  if (completed === 0 && abandoned === 0) return null;
  return (
    <ul className="text-ink mt-6 flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
      {completed > 0 && <li>{t('stats.outcomes.completed', { n: completed })}</li>}
      {abandoned > 0 && <li>{t('stats.outcomes.endedEarly', { n: abandoned })}</li>}
    </ul>
  );
}
