import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useSettings } from '@/app/hooks';
import { pluralKey } from '@/app/format';
import {
  parseSearch,
  ROUTES,
  statsHref,
  StatsSearchSchema,
  statsWeekFromParam,
} from '@/app/routes';
import { useClock } from '@/app/useClock';
import type { Settings } from '@/data/schemas';
import type { DayKey } from '@/domain/day';
import { plantStage } from '@/domain/plant';
import { weekStart } from '@/domain/stats';
import { EmptyState } from './EmptyState';
import { FocusTotal } from './stats/FocusTotal';
import { langOf } from './stats/lang';
import { SessionLengthHint } from './stats/SessionLengthHint';
import { SessionOutcomes } from './stats/SessionOutcomes';
import { StatsSection } from './stats/StatsSection';
import { useStatsData } from './stats/useStatsData';
import { WeekNav } from './stats/WeekNav';
import { WeeklySummaryText } from './stats/WeeklySummaryText';

export function StatsScreen() {
  const settings = useSettings();
  if (settings === undefined) return null;
  return <StatsView settings={settings} />;
}

function StatsView({ settings }: { settings: Settings }) {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { today } = useClock(settings.timeZone);
  const { tydzien } = parseSearch(StatsSearchSchema, params);
  const week = statsWeekFromParam(tydzien, today);
  const currentWeek = weekStart(today);
  const data = useStatsData(week, settings);

  // Niepoprawny albo przyszły parametr → poprawiony adres (bez nowego wpisu w historii).
  useEffect(() => {
    if (tydzien !== undefined && tydzien !== week) {
      setParams(new URLSearchParams(statsHref(week).split('?')[1]), { replace: true });
    }
  }, [tydzien, week, setParams]);

  if (data === undefined) return null;

  if (!data.hasAnyData) {
    return (
      <EmptyState
        title={t('screens.stats.emptyTitle')}
        body={t('screens.stats.emptyBody')}
        action={{ label: t('stats.startSession'), to: ROUTES.focus }}
      />
    );
  }

  const { stats } = data;
  const lang = langOf(i18n.language);
  const goTo = (next: DayKey): void => {
    setParams(new URLSearchParams(statsHref(next).split('?')[1]));
  };
  const stage = data.plant === undefined ? 1 : plantStage(data.plant);

  return (
    <div className="pb-8">
      <h1 className="font-display text-h1 text-ink">{t('stats.title')}</h1>
      <WeekNav
        week={week}
        earliestWeek={data.earliestWeek}
        currentWeek={currentWeek}
        onChange={goTo}
      />
      <FocusTotal
        totalMin={stats.totalMin}
        days={stats.days}
        isCurrentWeek={week === currentWeek}
      />
      {/* Task 4: WeekBarChart */}
      <SessionOutcomes completed={stats.outcomes.completed} abandoned={stats.outcomes.abandoned} />
      <WeeklySummaryText summary={stats.summary} />
      {data.coefficients !== null && (
        <>
          <StatsSection id="accuracy" title={t('stats.accuracy.title')}>
            {stats.accuracy?.some((a) => a.medianRatio !== null) === true ? null : (
              <p className="text-muted mt-2">{t('stats.accuracy.empty')}</p>
            )}
            {/* Task 4: AccuracyChart */}
          </StatsSection>
          <StatsSection id="realism" title={t('stats.realism.title')}>
            {/* Task 5: lista współczynników */}
          </StatsSection>
        </>
      )}
      <SessionLengthHint min={data.sessionHint} />
      <StatsSection id="plant" title={t('stats.plant.title')}>
        {/* Task 6: PlantPanel */}
        <p className="text-ink mt-2">{t('today.stage', { n: stage })}</p>
        {data.streak.length > 0 && (
          <p className="text-muted">
            {t(`today.streak.${pluralKey(lang, data.streak.length)}`, { n: data.streak.length })}
          </p>
        )}
      </StatsSection>
    </div>
  );
}
