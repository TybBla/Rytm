import type { CSSProperties } from 'react';

export type PlantStage = 1 | 2 | 3 | 4 | 5;
export type PlantVariant = 'paper' | 'field' | 'hero';

interface Palette {
  stem: string;
  leafA: string;
  leafB: string;
  vein: string;
  rim: string;
}

// Klasy Tailwind z tokenów `--color-plant-*` (bez wartości hex w komponencie).
const PAPER: Palette = {
  stem: 'stroke-field-deep',
  leafA: 'fill-plant-leaf',
  leafB: 'fill-field',
  vein: 'stroke-plant-vein',
  rim: 'fill-plant-rim',
};
const FIELD: Palette = {
  stem: 'stroke-plant-stem-card',
  leafA: 'fill-plant-card-leaf-a',
  leafB: 'fill-plant-card-leaf-b',
  vein: 'stroke-field',
  rim: 'fill-plant-card-rim',
};
const NEGLECT: Palette = {
  stem: 'stroke-plant-neglect-stem',
  leafA: 'fill-plant-neglect-leaf-a',
  leafB: 'fill-plant-neglect-leaf-b',
  vein: 'stroke-plant-vein',
  rim: 'fill-plant-card-rim',
};

const PALETTES: Record<PlantVariant, Palette> = { paper: PAPER, field: FIELD, hero: PAPER };

/** Liść: kształt wzdłuż osi +x (długość 15), żyłka w środku. */
const LEAF = 'M0 0C4-5 11-5 15 0C11 5 4 5 0 0Z';
const VEIN = 'M1 0H12';
const PETALS = [0, 72, 144, 216, 288] as const;

/** [x, y, kąt°, skala, kolor 0=A 1=B]; kolejność = kolejność pojawiania się z etapami. */
type LeafDef = readonly [number, number, number, number, 0 | 1];
const LEAVES_BY_STAGE: readonly (readonly LeafDef[])[] = [
  [[32, 47, -160, 1.1, 0]],
  [[32, 41, -22, 1.2, 1]],
  [[32, 30, -125, 1.3, 0]],
  [
    [32, 22, -35, 1.1, 1],
    [32, 17, -95, 0.9, 0],
    [44, 29, -30, 0.9, 0],
    [20, 21, -150, 0.9, 1],
  ],
  [[32, 12, -150, 0.8, 1]],
];
const STEM_TOP = [44, 36, 24, 12, 11] as const;
/** Boczne gałązki od etapu 4: [x0, y0, x1, y1] (końce = liście z listy wyżej). */
const BRANCHES = [
  [32, 36, 44, 29],
  [32, 28, 20, 21],
] as const;
const FLOWERS = [
  [40, 13],
  [24, 19],
  [46, 24],
] as const;

export interface PlantArtProps {
  stage: PlantStage;
  neglected?: boolean;
  variant: PlantVariant;
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Roślina w 5 etapach + „Zaniedbana” (viewBox 64×80, dekoracyjna: `aria-hidden`).
 * Liście przybywają z etapem, od 4. boczne gałązki, na 5. kwiaty; zaniedbana ma opadające
 * liście, przygaszone kolory i doniczkę `opacity-70`, bez kwiatów.
 */
export function PlantArt({
  stage,
  neglected = false,
  variant,
  width,
  height,
  className,
  style,
}: PlantArtProps) {
  const p = neglected ? NEGLECT : PALETTES[variant];
  const top = STEM_TOP[stage - 1] ?? 44;
  const leaves = LEAVES_BY_STAGE.slice(0, stage).flat();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 80"
      width={width}
      height={height}
      className={className}
      style={style}
    >
      <g fill="none" strokeLinecap="round" className={p.stem}>
        <path
          d={`M32 55C32 ${String(55 - (55 - top) / 3)} 31 ${String(top + 12)} 32 ${String(top)}`}
          strokeWidth="2.2"
        />
        {stage >= 4 &&
          BRANCHES.map(([x0, y0, x1, y1]) => (
            <path
              key={`${String(x0)}-${String(y0)}`}
              data-part="branch"
              d={`M${String(x0)} ${String(y0)}Q${String((x0 + x1) / 2)} ${String(y0 - 1)} ${String(x1)} ${String(y1)}`}
              strokeWidth="1.4"
            />
          ))}
      </g>
      {leaves.map(([x, y, a, s, c], i) => {
        // zaniedbana: liście opadają (kąt w stronę dołu)
        const angle = neglected ? (Math.cos((a * Math.PI) / 180) >= 0 ? a + 35 : a - 35) : a;
        return (
          <g
            key={i}
            data-part="leaf"
            transform={`translate(${String(x)} ${String(y)}) rotate(${String(angle)}) scale(${String(s)})`}
          >
            <path d={LEAF} className={c === 0 ? p.leafA : p.leafB} />
            <path d={VEIN} fill="none" strokeWidth=".8" strokeLinecap="round" className={p.vein} />
          </g>
        );
      })}
      {stage === 5 &&
        !neglected &&
        FLOWERS.map(([x, y]) => (
          <g key={x} data-part="flower" transform={`translate(${String(x)} ${String(y)})`}>
            {PETALS.map((deg) => (
              <circle
                key={deg}
                r="2.1"
                cx={(2.6 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}
                cy={(2.6 * Math.sin((deg * Math.PI) / 180)).toFixed(2)}
                className="fill-plant-petal"
              />
            ))}
            <circle r="1.5" className="fill-plant-petal-center" />
          </g>
        ))}
      <path
        d="M13.5 54H50.5A2.5 2.5 0 0 1 53 56.5V59.5A2.5 2.5 0 0 1 50.5 62H13.5A2.5 2.5 0 0 1 11 59.5V56.5A2.5 2.5 0 0 1 13.5 54Z"
        className={p.rim}
      />
      <path
        d="M15 62H49L45.6 75.6A3 3 0 0 1 42.7 78H21.3A3 3 0 0 1 18.4 75.6Z"
        className={neglected ? 'fill-plant-pot opacity-70' : 'fill-plant-pot'}
      />
    </svg>
  );
}
