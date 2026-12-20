import { useTranslation } from 'react-i18next';
import { formatMinutes } from '@/app/format';

/** Sugestia krótszej sesji (§7.3 p. 4); bez przycisku zmiany ustawień. */
export function SessionLengthHint({ min }: { min: number | null }) {
  const { t } = useTranslation();
  if (min === null) return null;
  return (
    <p className="text-muted mt-8">{t('stats.sessionHint', { min: formatMinutes(min, t) })}</p>
  );
}
