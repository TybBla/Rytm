import { useTranslation } from 'react-i18next';
import { EmptyState } from './EmptyState';

export function StatsScreen() {
  const { t } = useTranslation();
  return <EmptyState title={t('screens.stats.emptyTitle')} body={t('screens.stats.emptyBody')} />;
}
