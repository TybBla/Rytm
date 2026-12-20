/** Kolor kropki i odcinka skali: kategoria domyślna albo neutralnie („Wszystkie”, własne). */
export type ScaleTone = 'study' | 'work' | 'reading' | 'neutral';

export const SCALE_WIDTH = 120;
export const SCALE_HEIGHT = 16;
const RADIUS = 5;
const MID_Y = SCALE_HEIGHT / 2;
const MIN_K = 0.5;
const MAX_K = 2;

/** Pozycja x dla k na osi logarytmicznej ×0,5–×2; k poza osią ląduje przy krawędzi. */
export function scaleX(k: number): number {
  const clamped = Math.min(MAX_K, Math.max(MIN_K, k));
  const span = SCALE_WIDTH - 2 * RADIUS;
  return RADIUS + ((Math.log2(clamped) + 1) / 2) * span;
}

// Klasy pełne (statyczne), żeby Tailwind je wykrył.
const DOT: Record<ScaleTone, string> = {
  study: 'fill-cat-study',
  work: 'fill-cat-work',
  reading: 'fill-cat-reading-scale',
  neutral: 'fill-control',
};
const TINT: Record<ScaleTone, string> = {
  study: 'stroke-cat-study-tint',
  work: 'stroke-cat-work-tint',
  reading: 'stroke-cat-reading-tint',
  neutral: 'stroke-field-tint',
};

/**
 * Skala współczynnika k: kropkowana oś ×0,5–×2, kreska przy ×1, kropka przy k. Dekoracja:
 * wartość i słowo stoją w tekście obok (`aria-hidden`).
 */
export function RealismScale({ k, tone }: { k: number; tone: ScaleTone }) {
  const x = scaleX(k);
  const x1 = scaleX(1);
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={SCALE_WIDTH}
      height={SCALE_HEIGHT}
      viewBox={`0 0 ${String(SCALE_WIDTH)} ${String(SCALE_HEIGHT)}`}
      className="shrink-0"
    >
      <line
        data-part="axis"
        x1={RADIUS}
        x2={SCALE_WIDTH - RADIUS}
        y1={MID_Y}
        y2={MID_Y}
        className="stroke-axis"
        strokeWidth={2}
        strokeDasharray="1 4"
        strokeLinecap="round"
      />
      <line
        data-part="span"
        x1={x1}
        x2={x}
        y1={MID_Y}
        y2={MID_Y}
        className={TINT[tone]}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        data-part="one"
        x1={x1}
        x2={x1}
        y1={1}
        y2={SCALE_HEIGHT - 1}
        className="stroke-muted"
        strokeWidth={1.5}
      />
      <circle
        data-part="dot"
        cx={x}
        cy={MID_Y}
        r={RADIUS}
        className={`${DOT[tone]} stroke-paper`}
        strokeWidth={2}
      />
    </svg>
  );
}
