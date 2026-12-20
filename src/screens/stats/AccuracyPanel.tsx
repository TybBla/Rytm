import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDayMonth, formatRatio } from '@/app/format';
import type { WeekAccuracy } from '@/domain/stats';
import { ACCURACY_CHART_HEIGHT, AccuracyChart } from './charts/AccuracyChart';
import { EmptyCell } from './EmptyCell';
import { ChartTable } from './ChartTable';
import { langOf } from './lang';
import { useElementWidth } from './useElementWidth';

/** Wykres trafności z tabelą; przy samych `null` zamiast wykresu stoi tekst (Ruling 14). */
export function AccuracyPanel({ points }: { points: readonly WeekAccuracy[] }) {
  const { t, i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const hasData = points.some((p) => p.medianRatio !== null);
  // Div pomiarowy jest zawsze w DOM: hook podpina observer raz, a dane mogą pojawić się później.
  return (
    <div ref={ref} className="mt-2 w-full min-w-0">
      {hasData ? (
        <>
          <div className="overflow-hidden" style={{ height: ACCURACY_CHART_HEIGHT }}>
            <AccuracyChart points={points} width={width} lang={lang} />
          </div>
          <ChartTable
            id="accuracy-table"
            caption={t('stats.chart.accuracyCaption')}
            columns={[t('stats.chart.weekColumn'), t('stats.chart.ratioColumn')]}
            rows={points.map((p) => ({
              label: formatDayMonth(p.weekStart, lang),
              value:
                p.medianRatio === null ? (
                  <EmptyCell dash={t('stats.chart.noPoint')} hidden={t('stats.chart.noData')} />
                ) : (
                  formatRatio(p.medianRatio, lang)
                ),
            }))}
          />
        </>
      ) : (
        <p className="text-muted">{t('stats.accuracy.empty')}</p>
      )}
    </div>
  );
}
