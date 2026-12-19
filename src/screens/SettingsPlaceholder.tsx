import { useTranslation } from 'react-i18next';
import { EmptyState } from './EmptyState';

/** Tymczasowo: Task 6 podmienia na prawdziwy SettingsScreen. */
export function SettingsPlaceholder() {
  const { t } = useTranslation();
  return (
    <EmptyState title={t('screens.settings.emptyTitle')} body={t('screens.settings.emptyBody')} />
  );
}
