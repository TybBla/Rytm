import { useTranslation } from 'react-i18next';
import { EmptyState } from './EmptyState';

export function FocusScreen() {
  const { t } = useTranslation();
  return <EmptyState title={t('screens.focus.emptyTitle')} body={t('screens.focus.emptyBody')} />;
}
