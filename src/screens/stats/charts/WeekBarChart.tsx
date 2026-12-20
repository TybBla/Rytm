import {
  Bar,
  BarChart,
  LabelList,
  Rectangle,
  type BarShapeProps,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatMinutes, formatWeekday } from '@/app/format';
import { useMotionReduced } from '@/app/motion';
import type { Lang } from '@/i18n';
import type { DayKey } from '@/domain/day';

export const BAR_CHART_HEIGHT = 200;

interface WeekBarChartProps {
  days: readonly DayKey[];
  minutesByDay: readonly number[];
  highlightIndex: number | null;
  /** Szerokość w px z `useElementWidth`; 0 → nic nie rysujemy. */
  width: number;
  lang: Lang;
}

interface Datum {
  label: string;
  /** `null` dla dni bez minut (brak słupka, Ruling 13). */
  minutes: number | null;
  highlight: boolean;
}

function isDatum(v: unknown): v is Datum {
  return typeof v === 'object' && v !== null && 'label' in v && 'minutes' in v;
}

interface TickProps {
  x?: number | string;
  y?: number | string;
  index?: number;
  payload?: { value?: unknown };
}

/** Słupki minut skupienia w tygodniu: jedna seria, wyróżniony dzień z najwyższą wartością. */
export function WeekBarChart({
  days,
  minutesByDay,
  highlightIndex,
  width,
  lang,
}: WeekBarChartProps) {
  const { t } = useTranslation();
  const reduced = useMotionReduced();
  if (width <= 0) return null;
  const data: Datum[] = days.map((d, i) => {
    const m = minutesByDay[i] ?? 0;
    return {
      label: formatWeekday(d, lang, 'short'),
      minutes: Math.round(m) > 0 ? m : null,
      highlight: i === highlightIndex,
    };
  });
  const top = Math.max(1, ...minutesByDay);

  const renderTick = ({ x, y, index, payload }: TickProps) => (
    <text
      x={Number(x ?? 0)}
      y={Number(y ?? 0) + 14}
      textAnchor="middle"
      fontSize={13}
      className={index === highlightIndex ? 'fill-ink font-bold' : 'fill-muted'}
    >
      {typeof payload?.value === 'string' ? payload.value : ''}
    </text>
  );

  return (
    <div aria-hidden="true">
      <BarChart
        width={width}
        height={BAR_CHART_HEIGHT}
        data={data}
        accessibilityLayer={false}
        margin={{ top: 24, right: 8, bottom: 4, left: 8 }}
      >
        <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0} tick={renderTick} />
        <YAxis hide domain={[0, top]} />
        <Tooltip
          cursor={false}
          isAnimationActive={!reduced}
          content={({ active, payload }) => {
            const item: unknown = active ? payload[0]?.payload : undefined;
            if (!isDatum(item) || item.minutes === null) return null;
            const { label, minutes } = item;
            return (
              <div className="bg-paper text-ink rounded-button border border-current px-2 py-1 text-[13px] tabular-nums">
                {label} · {formatMinutes(minutes, t)}
              </div>
            );
          }}
        />
        <Bar
          dataKey="minutes"
          barSize={32}
          radius={[10, 10, 0, 0]}
          shape={(props: BarShapeProps) => {
            // `props.index` liczy tylko słupki z wartością, więc wyróżnienie bierzemy z wiersza danych
            const payload: unknown = props.payload;
            const fill =
              isDatum(payload) && payload.highlight
                ? 'var(--color-field)'
                : 'var(--color-chart-bar)';
            // `style` obok atrybutu: var() w atrybucie prezentacyjnym SVG nie działa we wszystkich przeglądarkach
            return <Rectangle {...props} fill={fill} style={{ fill }} />;
          }}
          isAnimationActive={!reduced}
          animationDuration={300}
        >
          <LabelList
            dataKey="minutes"
            content={({ x, y, width: w, index, value }) =>
              index === highlightIndex && typeof value === 'number' ? (
                <text
                  x={Number(x) + Number(w) / 2}
                  y={Number(y) - 6}
                  textAnchor="middle"
                  fontSize={13}
                  className="fill-ink font-medium"
                >
                  {formatMinutes(value, t)}
                </text>
              ) : null
            }
          />
        </Bar>
      </BarChart>
    </div>
  );
}
