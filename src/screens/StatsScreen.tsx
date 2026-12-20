import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useSettings } from '@/app/hooks';
import { pluralKey } from '@/app/format';
import { parseSearch, ROUTES, StatsSearchSchema, statsWeekFromParam } from '@/app/routes';
import { useClock } from '@/app/useClock';
import type { Settings } from '@/data/schemas';
import type { DayKey } from '@/domain/day';
import { plantStage } from '@/domain/plant';
import { weekStart } from '@/domain/stats';
import { EmptyState } from './EmptyState';
import { AccuracyPanel } from './stats/AccuracyPanel';
import { FocusTotal } from './stats/FocusTotal';
import { CoefficientList } from './stats/CoefficientList';
import { langOf } from './stats/lang';
import { SessionLengthHint } from './stats/SessionLengthHint';
import { SessionOutcomes } from './stats/SessionOutcomes';
import { StatsSection } from './stats/StatsSection';
import { useStatsData, type StatsData } from './stats/useStatsData';
import { WeekMinutes } from './stats/WeekMinutes';
import { WeekNav } from './stats/WeekNav';
import { WeeklySummaryText } from './stats/WeeklySummaryText';

export function StatsScreen() {
  const settings = useSettings();
  if (settings === undefined) return null;
  return <StatsView settings={settings} />;
}

function StatsView({ settings }: { settings: Settings }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { today } = useClock(settings.timeZone);
  const { tydzien } = parseSearch(StatsSearchSchema, params);
  const week = statsWeekFromParam(tydzien, today);
  const currentWeek = weekStart(today);
  const data = useStatsData(week, settings);

  // Niepoprawny albo przyszły parametr → poprawiony adres (bez nowego wpisu w historii).
  useEffect(() => {
    if (tydzien !== undefined && tydzien !== week) {
      setParams(new URLSearchParams({ tydzien: week }), { replace: true });
    }
  }, [tydzien, week, setParams]);

  // Ostatnie znane dane: przy zmianie klucza zapytania (tydzień, północ, strefa) dane są
  // chwilowo `undefined`, a nawigacja ma zostać na miejscu (fokus, brak mrugania).
  const [last, setLast] = useState<StatsData | undefined>(undefined);
  if (data !== undefined && data !== last) setLast(data);

  if (data !== undefined && !data.hasAnyData) {
    return (
      <EmptyState
        title={t('screens.stats.emptyTitle')}
        body={t('screens.stats.emptyBody')}
        action={{ label: t('stats.startSession'), to: ROUTES.focus }}
      />
    );
  }

  const goTo = (next: DayKey): void => {
    setParams(new URLSearchParams({ tydzien: next }));
  };

  return (
    <div className="pb-8">
      <h1 className="font-display text-h1 text-ink">{t('stats.title')}</h1>
      <WeekNav
        week={week}
        earliestWeek={(data ?? last)?.earliestWeek ?? null}
        currentWeek={currentWeek}
        onChange={goTo}
      />
      {data !== undefined && <StatsBody data={data} week={week} currentWeek={currentWeek} />}
    </div>
  );
}

function StatsBody({
  data,
  week,
  currentWeek,
}: {
  data: StatsData;
  week: DayKey;
  currentWeek: DayKey;
}) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const { stats } = data;
  const stage = data.plant === undefined ? 1 : plantStage(data.plant);
  return (
    <>
      <FocusTotal
        totalMin={stats.totalMin}
        days={stats.days}
        isCurrentWeek={week === currentWeek}
      />
      <WeekMinutes stats={stats} />
      <SessionOutcomes completed={stats.outcomes.completed} abandoned={stats.outcomes.abandoned} />
      <WeeklySummaryText summary={stats.summary} />
      {data.coefficients !== null && (
        <>
          <StatsSection id="accuracy" title={t('stats.accuracy.title')}>
            {stats.accuracy !== null && <AccuracyPanel points={stats.accuracy} />}
          </StatsSection>
          {data.coefficients.some((r) => r.scope === 'category' || r.n > 0) && (
            <StatsSection id="realism" title={t('stats.realism.title')}>
              <CoefficientList rows={data.coefficients} categories={data.categories} lang={lang} />
            </StatsSection>
          )}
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
    </>
  );
}
