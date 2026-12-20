import { PlantRing, type PlantStage } from '@/screens/today/PlantRing';

// Geometria z makiety R2-2-Fokus (viewBox 320 × 344): łuk 270° wokół rośliny, od dołu z lewej.
const CX = 160;
const CY = 172;
const R = 144;
const START_DEG = 135;
const SWEEP_DEG = 270;
const ARC_LEN = (R * Math.PI * SWEEP_DEG) / 180;
const ARC = 'M58.2 273.8 A144 144 0 1 1 261.8 273.8';
const BLOB =
  'M160 70 C220 68 262 114 260 174 C258 240 220 284 160 284 C98 284 60 242 60 180 C60 118 102 72 160 70Z';

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

export interface TimerRingProps {
  /** Część czasu aktywnego: `activeMs / plannedMs` (przycinana do [0, 1]). */
  progress: number;
  stage: PlantStage;
  neglected?: boolean;
  /** `calmView`: bez przejść (systemowe `prefers-reduced-motion` — `motion-reduce:`). */
  calm: boolean;
}

/** Pierścień postępu z rośliną w środku (czysto dekoracyjny — czas podaje `role="timer"`). */
export function TimerRing({ progress, stage, neglected = false, calm }: TimerRingProps) {
  const p = clamp01(progress);
  const rad = ((START_DEG + SWEEP_DEG * p) * Math.PI) / 180;
  const kx = CX + R * Math.cos(rad);
  const ky = CY + R * Math.sin(rad);
  const motion = calm
    ? ''
    : 'transition-[stroke-dasharray] duration-700 motion-reduce:transition-none';
  return (
    <div aria-hidden="true" className="relative aspect-[320/344] w-full max-w-[320px]">
      <svg viewBox="0 0 320 344" className="absolute inset-0 size-full">
        <path d={BLOB} className="fill-field-blob" />
        <path
          d={ARC}
          fill="none"
          className="stroke-on-field/45"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="0.1 9"
        />
        <path
          d={ARC}
          fill="none"
          className={`stroke-on-field ${motion}`}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${(ARC_LEN * p).toFixed(1)} 2000`}
        />
        <circle cx={kx.toFixed(1)} cy={ky.toFixed(1)} r="7" className="fill-on-field" />
        <circle cx={kx.toFixed(1)} cy={ky.toFixed(1)} r="3" className="fill-field" />
      </svg>
      <div className="absolute top-[26.7%] left-[24%] w-[52%] [&_svg]:h-auto [&_svg]:w-full">
        <PlantRing stage={stage} size="card" neglected={neglected} />
      </div>
    </div>
  );
}
