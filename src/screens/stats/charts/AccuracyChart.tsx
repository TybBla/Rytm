import { Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatDayMonth, formatRatio, pluralKey } from '@/app/format';
import { useMotionReduced } from '@/app/motion';
import type { WeekAccuracy } from '@/domain/stats';
import type { Lang } from '@/i18n';

export const ACCURACY_CHART_HEIGHT = 180;
const MIN_DOMAIN = 0.2;
const MAX_DOMAIN = 5;

interface AccuracyChartProps {
  points: readonly WeekAccuracy[];
  width: number;
  lang: Lang;
}

interface Datum {
  label: string;
  ratio: number | null;
  n: number;
}

function isDatum(v: unknown): v is Datum {
  return typeof v === 'object' && v !== null && 'ratio' in v && 'n' in v;
}

/** Mediana r per tydzień na osi logarytmicznej (×2 i ×0,5 równo od planu), pas „trafnie” ±10%. */
export function AccuracyChart({ points, width, lang }: AccuracyChartProps) {
  const { t } = useTranslation();
  const reduced = useMotionReduced();
  if (width <= 0) return null;
  const data: Datum[] = points.map((p) => ({
    label: formatDayMonth(p.weekStart, lang),
    ratio: p.medianRatio,
    n: p.n,
  }));
  const values = data.flatMap((d) => (d.ratio === null ? [] : [d.ratio]));
  const lo = Math.max(MIN_DOMAIN, Math.min(0.5, ...values));
  const hi = Math.min(MAX_DOMAIN, Math.max(2, ...values));
  const ticks = [0.5, 1, 2].filter((v) => v >= lo && v <= hi);

  return (
    <div aria-hidden="true">
      <LineChart
        width={width}
        height={ACCURACY_CHART_HEIGHT}
        data={data}
        accessibilityLayer={false}
        margin={{ top: 12, right: 12, bottom: 4, left: 4 }}
      >
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
          tickMargin={8}
          tick={{ fontSize: 13, fill: 'var(--color-muted)' }}
        />
        <YAxis
          scale="log"
          domain={[lo, hi]}
          ticks={ticks}
          allowDataOverflow
          axisLine={false}
          tickLine={false}
          width={44}
          tickFormatter={(v: number) => formatRatio(v, lang)}
          tick={{ fontSize: 13, fill: 'var(--color-muted)' }}
        />
        <ReferenceArea y1={0.9} y2={1.1} fill="var(--color-field-tint)" fillOpacity={1} />
        <ReferenceLine
          y={1}
          stroke="var(--color-muted)"
          strokeDasharray="6 4"
          label={{
            value: t('stats.chart.plan'),
            position: 'insideTopLeft',
            fontSize: 13,
            fill: 'var(--color-muted)',
          }}
        />
        <Tooltip
          cursor={false}
          isAnimationActive={!reduced}
          content={({ active, payload }) => {
            const item: unknown = active ? payload[0]?.payload : undefined;
            if (!isDatum(item) || item.ratio === null) return null;
            const { ratio, n } = item;
            return (
              <div className="bg-paper text-ink rounded-button border border-current px-2 py-1 text-[13px] tabular-nums">
                {formatRatio(ratio, lang)} · {t(`stats.chart.tasks.${pluralKey(lang, n)}`, { n })}
              </div>
            );
          }}
        />
        <Line
          type="linear"
          dataKey="ratio"
          stroke="var(--color-field-deep)"
          strokeWidth={2}
          connectNulls={false}
          dot={{
            r: 4,
            fill: 'var(--color-field-deep)',
            stroke: 'var(--color-paper)',
            strokeWidth: 2,
          }}
          activeDot={{
            r: 4,
            fill: 'var(--color-field-deep)',
            stroke: 'var(--color-paper)',
            strokeWidth: 2,
          }}
          isAnimationActive={!reduced}
          animationDuration={300}
        />
      </LineChart>
    </div>
  );
}
