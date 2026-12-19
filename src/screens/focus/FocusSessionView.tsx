import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { formatClock } from '@/app/format';
import { useFocusActions, useFocusStore } from '@/app/focus/store';
import { useRepos, useSettings } from '@/app/hooks';
import { useKeyedLiveQuery } from '@/app/useKeyedLiveQuery';
import { useNow } from '@/app/useNow';
import type { FocusSession, Settings } from '@/data/schemas';
import { canExtend } from '@/domain/focus';
import { plantStage } from '@/domain/plant';
import { activeMs, remainingMs } from '@/domain/session';
import { addMinutesToTime, wallMinutes } from '@/domain/today';
import { categoryName } from '@/screens/today/categoryName';
import { DistractionPrompt } from './DistractionPrompt';
import { EndDialog } from './EndDialog';
import { ObserverPanel } from './ObserverPanel';
import { RecoveryPrompt } from './RecoveryPrompt';
import { TimerRing } from './TimerRing';
import { useBusyAction } from './useBusyAction';

const VIEW_TICK_MS = 250;
const MIN_MS = 60_000;

const pad2 = (n: number): string => String(n).padStart(2, '0');
/** Godzina zegara ściennego `HH:mm` w strefie ustawień. */
function wallTime(epochMs: number, timeZone: string): string {
  const m = wallMinutes(epochMs, timeZone);
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/** Pełnoekranowa sesja Fokusu (Ruling 24, 27); sterowanie tylko dla roli `owner`. */
export function FocusSessionView({ session }: { session: FocusSession }) {
  const settings = useSettings();
  return settings === undefined ? null : <SessionScreen session={session} settings={settings} />;
}

function SessionScreen({ session, settings }: { session: FocusSession; settings: Settings }) {
  const { t } = useTranslation();
  const repos = useRepos();
  const actions = useFocusActions();
  const { role, pendingDistraction, announcement, canTakeOver } = useFocusStore(
    useShallow((s) => ({
      role: s.role,
      pendingDistraction: s.pendingDistraction,
      announcement: s.announcement,
      canTakeOver: s.canTakeOver,
    })),
  );
  const running = session.status === 'running';
  const now = useNow(VIEW_TICK_MS, running);
  const [endOpen, setEndOpen] = useState(false);
  const { pending, run } = useBusyAction();

  const data = useKeyedLiveQuery(
    session.taskId ?? '',
    async () => {
      const [task, plant] = await Promise.all([
        session.taskId === undefined ? undefined : repos.tasks.get(session.taskId),
        repos.plant.get(),
      ]);
      const category =
        task?.categoryId === undefined ? undefined : await repos.categories.get(task.categoryId);
      return { task, plant, category };
    },
    [repos],
  );

  const task = data?.task;
  const active = activeMs(session, now);
  const remaining = remainingMs(session, now);
  const tz = settings.timeZone;
  const from = wallTime(session.startedAt, tz);
  const to = addMinutesToTime(from, Math.round(session.plannedMs / MIN_MS));
  // Ruling 22: obietnica musi być prawdziwa — przewidywany koniec przy obecnym tempie
  const quietUntil = wallTime(now + remaining, tz);
  const stage = data?.plant === undefined ? 1 : plantStage(data.plant);
  const category = categoryName(data?.category, t);
  const owner = role === 'owner';
  const disabled = pending !== null;

  return (
    <div className="bg-field text-on-field flex min-h-dvh flex-col px-6 pt-[26px] pb-[calc(22px+env(safe-area-inset-bottom))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center text-center">
        <p
          aria-label={t('focus.session.crumbLabel')}
          className="text-xs flex flex-wrap items-center justify-center gap-x-2 font-semibold tabular-nums"
        >
          <span>{t('focus.session.crumb')}</span>
          {category !== undefined && (
            <>
              <span aria-hidden="true" className="opacity-70">
                /
              </span>
              <span>{category}</span>
            </>
          )}
          <span aria-hidden="true" className="opacity-70">
            /
          </span>
          <span className="font-medium">{`${from}–${to}`}</span>
        </p>
        <h1 className="font-display font-display-soft text-title mt-2.5 font-medium text-balance break-words">
          {task?.title ?? t('focus.session.noTask')}
        </h1>

        <div className="mt-3.5 flex w-full justify-center">
          <TimerRing
            progress={session.plannedMs > 0 ? active / session.plannedMs : 0}
            stage={stage}
            calm={settings.calmView}
          />
        </div>

        <div className="-mt-1.5 flex flex-col items-center">
          {session.status === 'paused' && (
            <p className="text-sm rounded-pill border-on-field/60 mb-1 border px-3 py-0.5 font-semibold">
              {t('focus.session.paused')}
            </p>
          )}
          <p
            role="timer"
            aria-live="off"
            className="font-display font-display-soft text-[length:min(var(--text-timer),21vw)] leading-[1.06] font-medium tracking-[-0.035em] tabular-nums"
          >
            {formatClock(remaining)}
          </p>
          <p className="text-xs font-medium tabular-nums">
            {t('focus.session.of', { total: formatClock(session.plannedMs) })}
          </p>
        </div>

        <p className="text-2xs mt-3.5 text-pretty">
          {t('focus.session.stage', { n: stage })} · {t('focus.session.growHint')}
        </p>

        {task?.firstStep !== undefined && (
          <dl className="border-on-field/30 text-sm mt-4 w-full border-t pt-3.5 text-balance break-words">
            <dt className="inline font-semibold">{t('focus.session.firstStep')}</dt>{' '}
            <dd className="inline">{task.firstStep}</dd>
          </dl>
        )}

        {owner && pendingDistraction !== null && (
          <div className="mt-4 w-full text-left">
            <DistractionPrompt pending={pendingDistraction} />
          </div>
        )}

        <div className="mt-auto w-full pt-6">
          {owner && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={disabled}
                aria-busy={pending === 'toggle'}
                onClick={() => {
                  if (running) {
                    run('toggle', () => actions.pause());
                  } else {
                    actions.unlockAudio();
                    run('toggle', () => actions.resume());
                  }
                }}
                className="bg-on-field text-ink rounded-button-lg text-sm flex h-13 min-w-28 flex-1 items-center justify-center gap-2 px-3 font-semibold disabled:opacity-50"
              >
                {running ? (
                  <Pause aria-hidden="true" className="text-field size-3.5 fill-current" />
                ) : (
                  <Play aria-hidden="true" className="text-field size-3.5 fill-current" />
                )}
                {running ? t('focus.session.pause') : t('focus.session.resume')}
              </button>
              <button
                type="button"
                disabled={disabled || !canExtend(session)}
                aria-busy={pending === 'extend'}
                onClick={() => {
                  run('extend', () => actions.extend());
                }}
                className="border-on-field/70 rounded-button-lg text-sm h-13 min-w-28 flex-1 border-[1.5px] px-3 font-semibold tabular-nums disabled:opacity-50"
              >
                {t('focus.session.extend')}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setEndOpen(true);
                }}
                className="text-sm h-13 min-w-24 flex-1 px-3 font-semibold underline decoration-1 underline-offset-4 disabled:opacity-50"
              >
                {t('focus.session.end')}
              </button>
            </div>
          )}
          {role === 'observer' && <ObserverPanel canTakeOver={canTakeOver} />}
          {role === 'deciding' && <RecoveryPrompt status={session.status} />}
          {owner && running && (
            <p className="text-2xs mt-3.5 tabular-nums">
              {t('focus.session.quiet', { time: quietUntil })}
            </p>
          )}
        </div>
      </div>

      <div aria-live="polite" className="sr-only">
        {announcement !== null && <span key={announcement.seq}>{announcement.text}</span>}
      </div>

      {owner && <EndDialog open={endOpen} onOpenChange={setEndOpen} activeMs={active} />}
    </div>
  );
}
