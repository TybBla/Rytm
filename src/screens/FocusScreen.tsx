import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useActiveSession } from '@/app/hooks';
import { FocusSearchSchema, parseSearch } from '@/app/routes';
import { EmptyState } from './EmptyState';
import { FocusSetup } from './focus/FocusSetup';

/**
 * Wybór widoku Fokusu: aktywna sesja (Task 8) i podsumowanie `?sesja=` (Task 9) mają na razie
 * zastępczy `EmptyState`; w pozostałych przypadkach ekran ustawienia sesji.
 */
export function FocusScreen() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { zadanie, czas, sesja } = parseSearch(FocusSearchSchema, params);
  const active = useActiveSession();
  if (active === undefined) return null;
  if (active !== null || sesja !== undefined) {
    return <EmptyState title={t('screens.focus.emptyTitle')} body={t('screens.focus.emptyBody')} />;
  }
  return (
    <FocusSetup
      {...(zadanie === undefined ? {} : { taskId: zadanie })}
      changeTime={czas === 'zmien'}
    />
  );
}
