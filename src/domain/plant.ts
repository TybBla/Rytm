import { getISOWeek, getISOWeekYear, parseISO } from 'date-fns';
import { addDays, type DayKey } from './day';

export interface PlantState {
  growthPoints: number;
  health: number;
  strictMode: boolean;
}

/** Próg punktów wzrostu dla etapów 1..5. */
export const STAGE_THRESHOLDS = [0, 3, 8, 15, 25] as const;
export const MAX_HEALTH = 3;
export const MIN_HEALTH = 1;
/** Minimalny czas aktywny sesji (10 min), by roślina rosła. */
export const MIN_GROWTH_SESSION_MS = 600_000;

export function plantStage(p: PlantState): 1 | 2 | 3 | 4 | 5 {
  const n = STAGE_THRESHOLDS.filter((t) => t <= p.growthPoints).length;
  // Próg 0 zawsze spełniony (growthPoints ≥ 0), więc n ∈ 1..5.
  return Math.min(5, Math.max(1, n)) as 1 | 2 | 3 | 4 | 5; // cast: n ograniczone do 1..5
}

export function onSessionEnded(
  p: PlantState,
  s: { status: 'completed' | 'abandoned'; activeMs: number },
): PlantState {
  if (s.status === 'completed') {
    if (s.activeMs < MIN_GROWTH_SESSION_MS) return p;
    return {
      ...p,
      growthPoints: p.growthPoints + 1,
      health: Math.min(MAX_HEALTH, p.health + 1),
    };
  }
  if (!p.strictMode) return p;
  return { ...p, health: Math.max(MIN_HEALTH, p.health - 1) };
}

function isoWeekId(day: DayKey): string {
  const date = parseISO(day);
  return `${String(getISOWeekYear(date))}-${String(getISOWeek(date))}`;
}

/**
 * Seria dni aktywnych. Liczona od dziś (jeśli aktywny) albo od wczoraj.
 * Brakujący dzień można „naprawić” raz na tydzień ISO, o ile poprzedni dzień
 * jest aktywny; naprawiony dzień wlicza się do długości.
 */
export function streak(
  activeDays: ReadonlySet<DayKey>,
  today: DayKey,
): { length: number; repairUsedThisWeek: boolean } {
  let cursor = activeDays.has(today) ? today : addDays(today, -1);
  const repairedWeeks = new Set<string>();
  let length = 0;
  for (;;) {
    if (activeDays.has(cursor)) {
      length += 1;
    } else {
      const week = isoWeekId(cursor);
      const canRepair =
        length > 0 && activeDays.has(addDays(cursor, -1)) && !repairedWeeks.has(week);
      if (!canRepair) break;
      repairedWeeks.add(week);
      length += 1;
    }
    cursor = addDays(cursor, -1);
  }
  return { length, repairUsedThisWeek: repairedWeeks.has(isoWeekId(today)) };
}
