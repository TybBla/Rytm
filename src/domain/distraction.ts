/** Distraction guard: turns visibility/focus events into absences and distractions. */

export type AbsenceEvent =
  { kind: 'hidden' | 'blur'; at: number } | { kind: 'visible' | 'focus'; at: number };

export interface Distraction {
  at: number;
  durationMs: number;
  reason?: 'study' | 'other';
}

export interface Absence {
  at: number;
  durationMs: number;
}

export const DEFAULT_GRACE_MS = 10_000;

/**
 * Collapses overlapping hidden/blur into single absences. An absence starts at the
 * first hidden/blur while present and ends when the user is visible AND focused again.
 * An unfinished absence at the end is dropped.
 */
export function collapseAbsences(events: readonly AbsenceEvent[]): Absence[] {
  const sorted = [...events].sort((a, b) => a.at - b.at); // stable
  const result: Absence[] = [];
  let hidden = false;
  let blurred = false;
  let start: number | null = null;

  for (const e of sorted) {
    switch (e.kind) {
      case 'hidden':
        hidden = true;
        break;
      case 'blur':
        blurred = true;
        break;
      case 'visible':
        hidden = false;
        break;
      case 'focus':
        blurred = false;
        break;
    }
    const absent = hidden || blurred;
    if (absent && start === null) {
      start = e.at;
    } else if (!absent && start !== null) {
      result.push({ at: start, durationMs: e.at - start });
      start = null;
    }
  }
  return result;
}

/** Keeps only absences strictly longer than the grace period. */
export function toDistractions(
  absences: readonly Absence[],
  graceMs: number,
): Omit<Distraction, 'reason'>[] {
  return absences
    .filter((a) => a.durationMs > graceMs)
    .map((a) => ({ at: a.at, durationMs: a.durationMs }));
}
