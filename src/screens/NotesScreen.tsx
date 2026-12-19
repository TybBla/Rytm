import { useTranslation } from 'react-i18next';
import { EmptyState } from './EmptyState';

export function NotesScreen() {
  const { t } = useTranslation();
  return <EmptyState title={t('screens.notes.emptyTitle')} body={t('screens.notes.emptyBody')} />;
}
