import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useFocusActions, useFocusStore } from '@/app/focus/store';
import { useActiveSession, useRepos } from '@/app/hooks';
import { FocusSearchSchema, ROUTES, focusSummaryHref, parseSearch } from '@/app/routes';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import { EmptyState } from './EmptyState';
import { FocusSessionView } from './focus/FocusSessionView';
import { FocusSetup } from './focus/FocusSetup';

/**
 * Wybór widoku Fokusu: sesja w toku → widok sesji; `?sesja=` zakończonej sesji → podsumowanie
 * (Task 9, na razie zastępczy `EmptyState`); nieznane lub niezakończone `?sesja=` nie blokuje
 * ekranu — zwykły wybór; w pozostałych przypadkach ustawienie sesji.
 * Koniec sesji widziany przez tę kartę (`ended`) przenosi na podsumowanie.
 */
export function FocusScreen() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { zadanie, czas, sesja } = parseSearch(FocusSearchSchema, params);
  const active = useActiveSession();
  const repos = useRepos();
  const navigate = useNavigate();
  const ended = useFocusStore((s) => s.ended);
  const actions = useFocusActions();

  const summary = useKeyedLiveQuery(
    sesja ?? '',
    async () => (sesja === undefined ? null : ((await repos.sessions.get(sesja)) ?? null)),
    [repos],
  );
  const terminal =
    summary !== undefined &&
    summary !== null &&
    (summary.status === 'completed' || summary.status === 'abandoned');

  const stale =
    active !== null && active !== undefined && (zadanie !== undefined || czas !== undefined);
  // Po starcie parametry ustawienia nie mają zostać w adresie (powrót do /fokus nie zaznaczy starego zadania).
  useEffect(() => {
    if (stale)
      void navigate(sesja === undefined ? ROUTES.focus : focusSummaryHref(sesja), {
        replace: true,
      });
  }, [stale, sesja, navigate]);

  useEffect(() => {
    if (ended === null) return;
    void navigate(focusSummaryHref(ended.id), { replace: true });
    actions.ackEnded(ended.seq);
  }, [ended, navigate, actions]);

  if (active === undefined || summary === undefined) return null;
  if (active !== null) return <FocusSessionView session={active} />;
  if (terminal) {
    return <EmptyState title={t('screens.focus.emptyTitle')} body={t('screens.focus.emptyBody')} />;
  }
  return (
    <FocusSetup
      {...(zadanie === undefined ? {} : { taskId: zadanie })}
      changeTime={czas === 'zmien'}
    />
  );
}
