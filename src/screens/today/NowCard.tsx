import { Clock, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatMinutes } from '@/app/format';
import { ROUTES, focusHref } from '@/app/routes';
import type { FocusSession, Task } from '@/data/schemas';
import { addMinutesToTime } from '@/domain/today';
import { PlantRing, type PlantStage } from './PlantRing';

export interface NowCardProps {
  task: Task;
  /** Nazwa kategorii do okruszka (już przetłumaczona), jeśli zadanie ją ma. */
  category: string | undefined;
  /** Etap rośliny rysowanej w rogu karty. */
  stage: PlantStage;
  suggestionRow: { k: number; min: number } | null;
  onDone: () => void;
  /** Sesja w toku (`running|paused`): link prowadzi do niej zamiast do ustawienia nowej. */
  activeSession: FocusSession | null;
}

/** Zakres „09:30–10:20 · 50 min”, samo „09:30” (brak szacunku) albo — bez godziny — czas trwania. */
function timedText(task: Task, dur: string | undefined): string | undefined {
  if (task.plannedStart === undefined) return undefined;
  const est = task.estimateMin;
  if (est === undefined) return task.plannedStart;
  return `${task.plannedStart}–${addMinutesToTime(task.plannedStart, est)} · ${dur ?? ''}`;
}

export function NowCard({
  task,
  category,
  stage,
  suggestionRow,
  onDone,
  activeSession,
}: NowCardProps) {
  const { t, i18n } = useTranslation();
  const ownSession = activeSession !== null && activeSession.taskId === task.id;
  const dur = task.estimateMin === undefined ? undefined : formatMinutes(task.estimateMin, t);
  const when = timedText(task, dur);
  // Bez godziny: czas trwania dołączony do kategorii („Nauka · 50 min”).
  const untimedDur = task.plannedStart === undefined ? dur : undefined;
  const kText =
    suggestionRow === null
      ? ''
      : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(suggestionRow.k);

  return (
    <section
      aria-label={t('today.teraz')}
      className="bg-field text-on-field relative mt-2 rounded-[30px_30px_30px_10px] px-5 py-4"
    >
      <div className="absolute top-11 right-[18px]">
        <PlantRing stage={stage} size="card" />
      </div>
      <div className="relative">
        <p className="text-sm flex flex-wrap items-center gap-x-2 font-semibold tabular-nums">
          <span className="font-display text-lg font-medium italic">{t('today.teraz')}</span>
          {category !== undefined && (
            <>
              <span aria-hidden="true" className="opacity-70">
                /
              </span>
              <span>
                {category}
                {untimedDur !== undefined && <span className="font-medium"> · {untimedDur}</span>}
              </span>
            </>
          )}
          {category === undefined && untimedDur !== undefined && (
            <>
              <span aria-hidden="true" className="opacity-70">
                /
              </span>
              <span className="font-medium">{untimedDur}</span>
            </>
          )}
          {when !== undefined && (
            <>
              <span aria-hidden="true" className="opacity-70">
                /
              </span>
              <span className="font-medium">{when}</span>
            </>
          )}
        </p>
        <h2 className="font-display text-title mt-2 max-w-[250px] text-balance">{task.title}</h2>
        {(task.firstStep !== undefined || suggestionRow !== null) && (
          <dl className="border-on-field/30 text-base mt-3 grid grid-cols-[70px_1fr] gap-x-3.5 gap-y-2.5 border-t pt-3">
            {task.firstStep !== undefined && (
              <>
                <dt className="text-xs font-semibold">{t('today.firstStep')}</dt>
                <dd className="text-pretty">{task.firstStep}</dd>
              </>
            )}
            {suggestionRow !== null && (
              <>
                <dt className="text-xs font-semibold">{t('today.suggestion')}</dt>
                <dd className="text-pretty">
                  {t('today.suggestionText', {
                    k: kText,
                    min: t('units.min', { n: suggestionRow.min }),
                  })}
                </dd>
              </>
            )}
          </dl>
        )}
        <div className="mt-3 flex items-center gap-1.5">
          <Link
            to={activeSession === null ? focusHref(task.id) : ROUTES.focus}
            className="bg-on-field text-ink rounded-[18px_18px_18px_7px] flex h-14 flex-1 items-center justify-center gap-2.5 text-lg font-semibold"
          >
            <Play aria-hidden="true" className="text-field size-4 fill-current" />
            {ownSession ? t('today.backToSession') : t('today.startFocus')}
          </Link>
          {activeSession === null && (
            <Link
              to={focusHref(task.id, { changeTime: true })}
              className="text-xs flex h-11 flex-none items-center gap-1 px-1.5 font-semibold underline underline-offset-[3px]"
            >
              <Clock aria-hidden="true" className="size-4" />
              {t('today.changeTime')}
            </Link>
          )}
        </div>
        <button
          type="button"
          onClick={onDone}
          className="text-xs mt-1 flex h-11 items-center px-1.5 font-semibold underline underline-offset-[3px]"
        >
          {t('today.done')}
        </button>
      </div>
    </section>
  );
}
