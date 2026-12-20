/**
 * Roślina z pierścieniem pięciu segmentów-pasków (wypełnione = etap). Rysunek rośliny: `PlantArt`.
 * `aria-hidden` — podpis „Etap N z 5” jest tekstem obok.
 */
import { PlantArt, type PlantStage } from '@/components/PlantArt';

export type { PlantStage };

const RING_R = 27;
const SEG_SPAN = 56; // stopnie łuku; reszta z 72° to przerwa

/** Łuk i-tego z pięciu segmentów pierścienia (start u góry, zgodnie z ruchem wskazówek). */
function segmentPath(i: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const start = i * 72 + (72 - SEG_SPAN) / 2;
  const end = start + SEG_SPAN;
  const pt = (deg: number) =>
    `${(32 + RING_R * Math.cos(rad(deg))).toFixed(2)} ${(32 + RING_R * Math.sin(rad(deg))).toFixed(2)}`;
  return `M${pt(start)} A${String(RING_R)} ${String(RING_R)} 0 0 1 ${pt(end)}`;
}

export function PlantRing({
  stage,
  size,
  neglected = false,
}: {
  stage: PlantStage;
  size: 'header' | 'card';
  neglected?: boolean;
}) {
  if (size === 'card') {
    return (
      <PlantArt stage={stage} neglected={neglected} variant="field" width={58} height={72.5} />
    );
  }
  return (
    <span className="relative block size-14 flex-none" aria-hidden="true">
      <svg width="56" height="56" viewBox="0 0 64 64" className="absolute top-0 left-0">
        {Array.from({ length: 5 }, (_, i) => (
          <path
            key={i}
            d={segmentPath(i)}
            fill="none"
            strokeWidth="4.5"
            strokeLinecap="round"
            className={i < stage ? 'stroke-field-deep' : 'stroke-plant-ring-dots'}
          />
        ))}
      </svg>
      <PlantArt
        stage={stage}
        neglected={neglected}
        variant="paper"
        width={24.5}
        height={30.6}
        className="absolute"
        style={{ left: 15.75, top: 11.8 }}
      />
    </span>
  );
}
