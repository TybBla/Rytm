import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { formatClock } from '@/app/format';
import { useFocusActions } from '@/app/focus/store';
import { useRepos } from '@/app/hooks';
import { ROUTES, focusHref } from '@/app/routes';
import { useNow } from '@/app/useNow';
import type { Task } from '@/data/schemas';

const VIEW_TICK_MS = 250;

/**
 * Przerwa po ukończonej sesji (Ruling 25): na papierze, z nawigacją, bez presji. Koniec
 * (dźwięk, powiadomienie w tle) obsługuje `FocusRuntime`; tu tylko widok, „Pomiń przerwę”
 * (ustawienie sesji jak zwykle) i „Start kolejnej sesji” — ustawienie z zadaniem ostatniej
 * sesji (`?zadanie=`), o ile wciąż istnieje i nie jest zrobione; fokus na „Start” daje
 * `FocusSetup` przy montowaniu.
 */
export function BreakView({ endsAt }: { endsAt: number }) {
  const { t } = useTranslation();
  const actions = useFocusActions();
  const repos = useRepos();
  const navigate = useNavigate();
  const nextSession = async (): Promise<void> => {
    let task: Task | undefined;
    try {
      const [last] = await repos.sessions.recent(1);
      task = last?.taskId === undefined ? undefined : await repos.tasks.get(last.taskId);
    } catch {
      task = undefined; // bez zadania — zwykłe ustawienie sesji
    }
    actions.skipBreak();
    void navigate(task === undefined || task.done ? ROUTES.focus : focusHref(task.id), {
      replace: true,
    });
  };
  const now = useNow(VIEW_TICK_MS, true);
  return (
    <div className="mx-auto flex max-w-prose flex-col items-center gap-5 py-6 text-center">
      <h1 className="font-display text-h1 text-ink">{t('focus.break.title')}</h1>
      <p
        role="timer"
        aria-live="off"
        className="font-display font-display-soft text-field-deep text-[length:min(var(--text-timer),21vw)] leading-[1.06] font-medium tracking-[-0.035em] tabular-nums"
      >
        {formatClock(Math.max(0, endsAt - now))}
      </p>
      <p className="text-base text-pretty text-muted">{t('focus.break.hint')}</p>
      <div className="flex w-full flex-col gap-2.5">
        <button
          type="button"
          onClick={() => {
            void nextSession();
          }}
          className="bg-field text-on-field rounded-button h-13 w-full px-4 text-base font-semibold"
        >
          {t('focus.break.nextSession')}
        </button>
        <button
          type="button"
          onClick={() => {
            actions.skipBreak();
          }}
          className="border-field-deep text-field-deep rounded-button h-13 w-full border-2 px-4 text-base font-semibold"
        >
          {t('focus.break.skip')}
        </button>
      </div>
    </div>
  );
}
