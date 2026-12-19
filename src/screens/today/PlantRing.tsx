/**
 * Roślina z pierścieniem pięciu listków (wypełnione = etap). Prosty rysunek wg makiety
 * R8-6; dopracuje go 1f. `aria-hidden` — podpis „Etap N z 5” jest tekstem obok.
 */
export type PlantStage = 1 | 2 | 3 | 4 | 5;

const LEAF_ANGLES = [-90, -18, 54, 126, 198] as const;
const LEAF_PATH = 'M-5.6 0 C-2.8 -3.4 2.8 -3.4 5.6 0 C2.8 3.4 -2.8 3.4 -5.6 0Z';

interface PlantPalette {
  stem: string;
  leafA: string;
  leafB: string;
  vein: string;
  rim: string;
}

// Klasy Tailwind z tokenów `--color-plant-*` / pól motywu (bez wartości hex w komponencie).
const HEADER_PALETTE: PlantPalette = {
  stem: 'stroke-field-deep',
  leafA: 'fill-plant-leaf',
  leafB: 'fill-field',
  vein: 'stroke-plant-vein',
  rim: 'fill-plant-rim',
};
const CARD_PALETTE: PlantPalette = {
  stem: 'stroke-plant-stem-card',
  leafA: 'fill-plant-card-leaf-a',
  leafB: 'fill-plant-card-leaf-b',
  vein: 'stroke-field',
  rim: 'fill-plant-card-rim',
};

/** Rysunek rośliny (viewBox 64×80); liście przybywają z etapem, na 5. — kwiat. */
function Plant({ stage, p }: { stage: PlantStage; p: PlantPalette }) {
  const stemTop = stage === 1 ? 44 : stage === 2 ? 36 : 22;
  return (
    <>
      <path
        d={`M32 55 C32.5 ${String(50 - (55 - stemTop) / 3)} 30.5 ${String(stemTop + 12)} 33 ${String(stemTop)}`}
        fill="none"
        className={p.stem}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M31.8 45 C24 45.5 17 41 14.5 33.5 C22.5 32 29.5 36.5 31.8 45Z" className={p.leafA} />
      <path
        d="M31.8 45 C26 41 20 37.5 16.5 34.5"
        fill="none"
        className={p.vein}
        strokeWidth=".9"
        strokeLinecap="round"
      />
      {stage >= 2 && (
        <path
          d="M32.2 38 C38.5 38.5 46 34 48.5 25.5 C40.5 24.5 34 29.5 32.2 38Z"
          className={p.leafB}
        />
      )}
      {stage >= 3 && (
        <path
          d="M32.6 29.5 C27 28.5 22 23.5 21.5 16.5 C27.5 16.5 32 21.5 32.6 29.5Z"
          className={p.leafA}
        />
      )}
      {stage >= 4 && (
        <path
          d="M33 22.5 C34.5 17 38.5 13.5 43.5 12.5 C42.5 18 38.5 21.5 33 22.5Z"
          className={p.leafB}
        />
      )}
      {stage >= 5 && (
        <g>
          <circle cx="33" cy="19" r="4.2" className="fill-plant-flower" />
          <circle cx="33" cy="19" r="1.6" className="fill-clay" />
        </g>
      )}
      <path
        d="M13.5 54 H50.5 A2.5 2.5 0 0 1 53 56.5 V59.5 A2.5 2.5 0 0 1 50.5 62 H13.5 A2.5 2.5 0 0 1 11 59.5 V56.5 A2.5 2.5 0 0 1 13.5 54Z"
        className={p.rim}
      />
      <path
        d="M15 62 H49 L45.6 75.6 A3 3 0 0 1 42.7 78 H21.3 A3 3 0 0 1 18.4 75.6Z"
        className="fill-plant-pot"
      />
    </>
  );
}

export function PlantRing({ stage, size }: { stage: PlantStage; size: 'header' | 'card' }) {
  if (size === 'card') {
    return (
      <svg aria-hidden="true" width="58" height="72.5" viewBox="0 0 64 80">
        <Plant stage={stage} p={CARD_PALETTE} />
      </svg>
    );
  }
  return (
    <span className="relative block size-16 flex-none" aria-hidden="true">
      <svg width="64" height="64" viewBox="0 0 64 64" className="absolute top-0 left-0">
        <circle
          cx="32"
          cy="32"
          r="22"
          fill="none"
          className="stroke-plant-ring-dots"
          strokeWidth="1"
          strokeDasharray="1.5 3"
        />
        {LEAF_ANGLES.map((angle, i) => {
          const filled = i < stage;
          const stroke = filled ? 'stroke-field-deep' : 'stroke-plant-ring-off';
          return (
            <g key={angle} transform={`rotate(${String(angle)} 32 32) translate(54 32) rotate(90)`}>
              <path
                transform="scale(1.7)"
                vectorEffect="non-scaling-stroke"
                d={LEAF_PATH}
                className={`${filled ? 'fill-plant-ring-leaf' : 'fill-paper'} ${stroke}`}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M-6.12 0 H6.12" className={stroke} strokeWidth=".8" strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      <svg
        width="28"
        height="35"
        viewBox="0 0 64 80"
        className="absolute"
        style={{ left: 18, top: 13.5 }}
      >
        <Plant stage={stage} p={HEADER_PALETTE} />
      </svg>
    </span>
  );
}
