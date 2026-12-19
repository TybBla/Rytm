import { useTranslation } from 'react-i18next';
import { ROUTES } from '@/app/routes';
import { EmptyState } from './EmptyState';

export function TodayScreen() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('screens.today.emptyTitle')}
      body={t('screens.today.emptyBody')}
      action={{ label: t('screens.today.emptyAction'), to: ROUTES.settings }}
    />
  );
}
