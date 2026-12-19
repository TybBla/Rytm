import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useFocusActions, useFocusStore } from '@/app/focus/store';
import { useActiveSession, useRepos } from '@/app/hooks';
import { FocusSearchSchema, ROUTES, focusSummaryHref, parseSearch } from '@/app/routes';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import { BreakView } from './focus/BreakView';
import { FocusSessionView } from './focus/FocusSessionView';
import { FocusSummary } from './focus/FocusSummary';
import { FocusSetup } from './focus/FocusSetup';

/**
 * Wybór widoku Fokusu: sesja w toku → widok sesji; trwająca przerwa (bez `?zadanie=`) →
 * przerwa; `?sesja=` zakończonej sesji → podsumowanie; nieznane lub niezakończone `?sesja=`
 * nie blokuje ekranu — zwykły wybór; w pozostałych przypadkach ustawienie sesji.
 * Koniec sesji widziany przez tę kartę (`ended`) przenosi na podsumowanie.
 */
export function FocusScreen() {
  const [params] = useSearchParams();
  const { zadanie, czas, sesja } = parseSearch(FocusSearchSchema, params);
  const active = useActiveSession();
  const repos = useRepos();
  const navigate = useNavigate();
  const ended = useFocusStore((s) => s.ended);
  const breakEndsAt = useFocusStore((s) => s.breakEndsAt);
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
  if (breakEndsAt !== null && zadanie === undefined) return <BreakView endsAt={breakEndsAt} />;
  if (terminal) return <FocusSummary key={summary.id} session={summary} />;
  return (
    <FocusSetup
      {...(zadanie === undefined ? {} : { taskId: zadanie })}
      changeTime={czas === 'zmien'}
    />
  );
}
