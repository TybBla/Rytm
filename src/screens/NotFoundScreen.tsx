import { useTranslation } from 'react-i18next';
import { ROUTES } from '@/app/routes';
import { EmptyState } from './EmptyState';

export function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('screens.notFound.emptyTitle')}
      body={t('screens.notFound.emptyBody')}
      action={{ label: t('screens.notFound.emptyAction'), to: ROUTES.today }}
    />
  );
}
