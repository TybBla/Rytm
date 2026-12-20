import { useLiveQuery } from 'dexie-react-hooks';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { formatDayMonth, pluralKey } from '@/app/format';
import { useFocusActions } from '@/app/focus/store';
import { useRepos, useSettings } from '@/app/hooks';
import { noteHref, ROUTES } from '@/app/routes';
import { useClock } from '@/app/useClock';
import type { FocusSession, Settings, Task } from '@/data/schemas';
import { toDayKey } from '@/domain/day';
import { suggestionHidden } from '@/domain/estimate';
import { countedActiveMin, planVsActual, type PlanVsActual } from '@/domain/focus';
import { MIN_GROWTH_SESSION_MS } from '@/domain/plant';
import { suggestEstimate, type CompletedEstimate, type Suggestion } from '@/domain/realism';
import { MIN_COUNTED_MS } from '@/domain/session';
import type { Lang } from '@/i18n';
import { NotifyOptIn } from './NotifyOptIn';
import { useBusyAction } from './useBusyAction';

const HISTORY_LIMIT = 10_000;

function toCompleted(history: Task[]): CompletedEstimate[] {
  return history.flatMap((h): CompletedEstimate[] =>
    h.doneAt === undefined
      ? []
      : [
          {
            estimateMin: h.estimateMin,
            actualMin: h.actualMin,
            doneAt: h.doneAt,
            categoryId: h.categoryId,
          },
        ],
  );
}

const PRIMARY =
  'bg-field text-on-field rounded-button h-13 w-full px-4 text-base font-semibold disabled:opacity-50';
const SECONDARY =
  'border-field-deep text-field-deep rounded-button h-13 w-full border-2 px-4 text-base font-semibold disabled:opacity-50';

/**
 * Podsumowanie „plan vs fakt” (`/fokus?sesja=<id>`, Ruling 11–13, 20, 25): na papierze,
 * z nawigacją; jedyna zielona plama to karta wyniku. Wszystko wyliczane z rekordu sesji
 * i zadania, więc przeżywa przeładowanie.
 */
export function FocusSummary({ session }: { session: FocusSession }) {
  const settings = useSettings();
  return settings === undefined ? null : <Summary session={session} settings={settings} />;
}

function Summary({ session, settings }: { session: FocusSession; settings: Settings }) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'pl';
  const repos = useRepos();
  const actions = useFocusActions();
  const navigate = useNavigate();
  const { nowMs } = useClock(settings.timeZone);
  const { pending, run } = useBusyAction();

  const data = useLiveQuery(async () => {
    const [task, history, research, fresh] = await Promise.all([
      session.taskId === undefined ? undefined : repos.tasks.get(session.taskId),
      repos.tasks.completedHistory(HISTORY_LIMIT),
      repos.research.get(),
      repos.sessions.get(session.id),
    ]);
    const note = fresh?.noteId === undefined ? undefined : await repos.notes.get(fresh.noteId);
    return {
      task: task?.deletedAt === undefined ? task : undefined,
      history,
      research,
      // usunięta notatka = brak: „Notatka z tej sesji” utworzy nową (forSession)
      noteId: note?.deletedAt === undefined ? note?.id : undefined,
    };
  }, [repos, session.id, session.taskId]);
  if (data === undefined) return null;

  const { task } = data;
  const completed = session.status === 'completed';
  const counted = session.accumulatedActiveMs >= MIN_COUNTED_MS;
  const abandoned = session.status === 'abandoned' && counted;
  // Ruling 13: w fazie A badania ukryte jest wszystko o szacunkach (liczby zostają)
  const hidden = suggestionHidden(data.research, nowMs, settings.timeZone);
  const pva: PlanVsActual | null =
    task === undefined ? null : planVsActual(task.estimateMin, task.actualMin);
  const suggestion: Suggestion | null =
    hidden || task?.estimateMin === undefined
      ? null
      : suggestEstimate(task.estimateMin, toCompleted(data.history), task.categoryId);
  const ratioFmt = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const distractions = session.distractions.length;
  const plantGrew = completed && session.accumulatedActiveMs >= MIN_GROWTH_SESSION_MS;
  const focusMin = Math.round(countedActiveMin(session.accumulatedActiveMs));

  const goHome = (): void => {
    void navigate(ROUTES.today);
  };

  /** Jedna notatka na sesję: istniejąca żywa → otwiera; inaczej tworzy (idempotentnie). */
  const openNote = (): void => {
    run('note', async () => {
      const now = Date.now();
      const date = `${formatDayMonth(toDayKey(session.startedAt, settings.timeZone), lang)}, ${new Intl.DateTimeFormat(
        lang,
        { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: settings.timeZone },
      ).format(session.startedAt)}`;
      const title = task?.title.trim() || t('notes.fromSession', { date });
      const { note } = await repos.notes.forSession(session.id, title, now);
      void navigate(noteHref(note.id));
    });
  };
  const noteButton = (
    <button
      type="button"
      className={SECONDARY}
      disabled={pending !== null}
      aria-busy={pending === 'note'}
      onClick={openNote}
    >
      {data.noteId === undefined ? t('focus.summary.note') : t('focus.summary.openNote')}
    </button>
  );

  return (
    <div className="mx-auto flex max-w-prose flex-col gap-5 py-6">
      <header className="flex flex-col items-center text-center">
        <span
          aria-hidden="true"
          className="bg-field-tint text-field-deep flex size-16 items-center justify-center rounded-full"
        >
          <Check className="size-8" strokeWidth={2.25} />
        </span>
        <h1 className="font-display text-h1 mt-4 text-balance text-ink">
          {abandoned ? t('focus.summary.abandoned') : t('focus.summary.done')}
        </h1>
        {task !== undefined && (
          <p className="text-lg mt-1.5 text-balance break-words text-muted">{task.title}</p>
        )}
      </header>

      {!counted ? (
        <>
          <p className="text-lg text-center text-pretty text-ink">{t('focus.summary.tooShort')}</p>
          <button type="button" className={PRIMARY} onClick={goHome}>
            {t('focus.summary.backToPlan')}
          </button>
          {noteButton}
        </>
      ) : (
        <>
          <section
            aria-label={t('focus.summary.done')}
            className="bg-field text-on-field rounded-[24px_24px_24px_10px] px-5 py-5"
          >
            {pva !== null && pva.kind !== 'noEstimate' ? (
              <PlanBars pva={pva} soFar={task?.done !== true} />
            ) : (
              <p className="text-lg font-semibold tabular-nums">
                {t('focus.summary.focusOnly', { n: focusMin })}
              </p>
            )}
            {pva !== null && pva.kind !== 'noEstimate' && !hidden && (
              <p className="text-lg border-on-field/30 mt-4 border-t pt-4 text-pretty">
                {pva.kind === 'longer' &&
                  t('focus.summary.longer', { ratio: ratioFmt.format(pva.ratio) })}
                {pva.kind === 'shorter' &&
                  t('focus.summary.shorter', { ratio: ratioFmt.format(pva.ratio) })}
                {pva.kind === 'onPlan' && t('focus.summary.onPlan')}
                {suggestion?.kind === 'suggest' && (
                  <> {t('focus.summary.suggestion', { n: suggestion.suggestedMin })}</>
                )}
                {suggestion?.kind === 'accurate' && <> {t('focus.summary.accurate')}</>}
              </p>
            )}
          </section>

          {suggestion?.kind === 'suggest' && (
            <p className="text-sm text-pretty text-muted">{t('focus.summary.suggestionWhy')}</p>
          )}

          {(distractions > 0 || plantGrew) && (
            <ul className="text-base flex flex-col gap-1 text-ink">
              {distractions > 0 && (
                <li>
                  {t(`focus.summary.distractions.${pluralKey(lang, distractions)}`, {
                    n: distractions,
                  })}
                </li>
              )}
              {plantGrew && <li>{t('focus.summary.plantGrew')}</li>}
            </ul>
          )}

          {completed && <NotifyOptIn />}

          <div className="flex flex-col gap-2.5">
            <button type="button" className={PRIMARY} onClick={goHome}>
              {t('focus.summary.next')}
            </button>
            {task !== undefined && !task.done && (
              <button
                type="button"
                className={SECONDARY}
                disabled={pending !== null}
                aria-busy={pending === 'done'}
                onClick={() => {
                  run('done', async () => {
                    const doneAt = Date.now();
                    await repos.tasks.update(task.id, { done: true, doneAt }, doneAt);
                  });
                }}
              >
                {t('focus.summary.markDone')}
              </button>
            )}
            {noteButton}
            {completed && (
              <button
                type="button"
                className={SECONDARY}
                onClick={() => {
                  // gest: odblokowuje dźwięk końca przerwy (Ruling 26)
                  actions.startBreak(settings.breakMin);
                  void navigate(ROUTES.focus, { replace: true });
                }}
              >
                {t('focus.summary.break', { n: settings.breakMin })}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** „Zaplanowano / Faktycznie” z paskami (makieta PlanFakt); dłuższy pasek = pełna szerokość. */
function PlanBars({
  pva,
  soFar,
}: {
  pva: Extract<PlanVsActual, { plannedMin: number }>;
  soFar: boolean;
}) {
  const { t } = useTranslation();
  const max = Math.max(pva.plannedMin, pva.actualMin, 1);
  const rows = [
    { key: 'planned', label: t('focus.summary.planned'), min: pva.plannedMin, strong: false },
    {
      key: 'actual',
      label: soFar
        ? `${t('focus.summary.actual')} · ${t('focus.summary.soFar')}`
        : t('focus.summary.actual'),
      min: pva.actualMin,
      strong: true,
    },
  ];
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => (
        <li key={r.key} data-row={r.key}>
          <div className="text-lg flex flex-wrap items-baseline justify-between gap-x-3">
            <span>{r.label}</span>
            <span className="font-semibold tabular-nums">{t('units.min', { n: r.min })}</span>
          </div>
          <div aria-hidden="true" className="bg-on-field/25 rounded-pill mt-2 h-3">
            <div
              className={`rounded-pill h-3 ${r.strong ? 'bg-on-field' : 'bg-on-field/60'}`}
              style={{ width: `${String(Math.round((r.min / max) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
