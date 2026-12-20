import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDayMonth, formatRatio } from '@/app/format';
import type { WeekAccuracy } from '@/domain/stats';
import { ACCURACY_CHART_HEIGHT, AccuracyChart } from './charts/AccuracyChart';
import { ChartTable } from './ChartTable';
import { langOf } from './lang';
import { useElementWidth } from './useElementWidth';

/** Wykres trafności z tabelą; przy samych `null` zamiast wykresu stoi tekst (Ruling 14). */
export function AccuracyPanel({ points }: { points: readonly WeekAccuracy[] }) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  if (!points.some((p) => p.medianRatio !== null)) {
    return <p className="text-muted mt-2">{t('stats.accuracy.empty')}</p>;
  }
  return (
    <div className="mt-2">
      <div
        ref={ref}
        className="w-full min-w-0 overflow-hidden"
        style={{ height: ACCURACY_CHART_HEIGHT }}
      >
        <AccuracyChart points={points} width={width} lang={lang} />
      </div>
      <ChartTable
        id="accuracy-table"
        caption={t('stats.chart.accuracyCaption')}
        columns={[t('stats.chart.weekColumn'), t('stats.chart.ratioColumn')]}
        rows={points.map((p) => ({
          label: formatDayMonth(p.weekStart, lang),
          value:
            p.medianRatio === null ? t('stats.chart.noPoint') : formatRatio(p.medianRatio, lang),
        }))}
      />
    </div>
  );
}
