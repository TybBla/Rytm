import type { TFunction } from 'i18next';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutes, formatWeekday } from '@/app/format';
import type { WeekStats } from '@/domain/stats';
import { BAR_CHART_HEIGHT, WeekBarChart } from './charts/WeekBarChart';
import { ChartTable } from './ChartTable';
import { EmptyCell } from './EmptyCell';
import { langOf } from './lang';
import { useElementWidth } from './useElementWidth';

/** Komórka tabeli: minuty albo „—” z ukrytym „brak sesji” (nigdy „0 min”, Ruling 12). */
export function minuteCell(min: number, t: TFunction): ReactNode {
  return Math.round(min) > 0 ? (
    formatMinutes(min, t)
  ) : (
    <EmptyCell dash={t('stats.chart.noPoint')} hidden={t('stats.chart.noSessions')} />
  );
}

/** Słupki minut skupienia z tabelą dla czytników (Ruling 13, 15). */
export function WeekMinutes({ stats }: { stats: WeekStats }) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  return (
    <div className="mt-4">
      <div
        ref={ref}
        className="w-full min-w-0 overflow-hidden"
        style={{ height: BAR_CHART_HEIGHT }}
      >
        <WeekBarChart
          days={stats.days}
          minutesByDay={stats.minutesByDay}
          highlightIndex={stats.highlightIndex}
          width={width}
          lang={lang}
        />
      </div>
      <ChartTable
        id="minutes-table"
        caption={t('stats.chart.focusCaption')}
        columns={[t('stats.chart.dayColumn'), t('stats.chart.focusColumn')]}
        rows={stats.days.map((d, i) => ({
          label: formatWeekday(d, lang, 'short'),
          value: minuteCell(stats.minutesByDay[i] ?? 0, t),
        }))}
      />
    </div>
  );
}
