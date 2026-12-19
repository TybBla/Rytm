/**
 * Pola szacunku zapisywane przy tworzeniu i edycji zadania (spec §7.2) oraz ukrycie
 * sugestii w fazie A badania (dni 1–2: sugestia liczona i logowana, ale niewidoczna).
 */
import type { ResearchState, Task } from '../data/schemas';
import type { Suggestion } from './realism';
import { studyDay, studyPhase } from './research';

/**
 * `true` tylko dla uczestnika zapisanego i ze zgodą, w dniu badania 1–2 (faza A).
 * Dzień < 1 (np. zegar cofnięty przed datę zapisu) → `false`, bez wyjątku.
 */
export function suggestionHidden(
  research: ResearchState | undefined,
  nowMs: number,
  timeZone: string,
): boolean {
  if (research?.enrolledAt === undefined || research.consentAt === undefined) return false;
  const day = studyDay(research.enrolledAt, nowMs, timeZone);
  if (day < 1) return false;
  return studyPhase(day) === 'A';
}

export type EstimateFields = Pick<
  Task,
  'estimateInitialMin' | 'estimateMin' | 'suggestedMin' | 'suggestionDecision'
>;

export interface EstimateInput {
  /** Szacunek wpisany przez użytkownika; `undefined` = brak szacunku. */
  ownMin: number | undefined;
  /** Użytkownik przyjął pokazaną sugestię. */
  accepted: boolean;
  suggestion: Suggestion | undefined;
  /** Pola zapisanego zadania (edycja). */
  existing?: EstimateFields;
}

/**
 * Pola szacunku do zapisu. Brak wartości = brak klucza (`exactOptionalPropertyTypes`).
 * Przy edycji zadania z `estimateInitialMin` pierwszy szacunek, sugestia i decyzja
 * zostają bez zmian (PB2) — zmienia się tylko `estimateMin`.
 */
export function buildEstimateFields(input: EstimateInput): EstimateFields {
  const { ownMin, accepted, suggestion, existing } = input;

  if (existing?.estimateInitialMin !== undefined) {
    const kept: EstimateFields = { estimateInitialMin: existing.estimateInitialMin };
    if (existing.suggestedMin !== undefined) kept.suggestedMin = existing.suggestedMin;
    if (existing.suggestionDecision !== undefined) {
      kept.suggestionDecision = existing.suggestionDecision;
    }
    if (ownMin === undefined) return kept;
    const estimateMin =
      accepted && existing.suggestedMin !== undefined ? existing.suggestedMin : ownMin;
    return { ...kept, estimateMin };
  }

  if (ownMin === undefined) return {};

  if (suggestion?.kind === 'suggest') {
    return {
      estimateInitialMin: ownMin,
      estimateMin: accepted ? suggestion.suggestedMin : ownMin,
      suggestedMin: suggestion.suggestedMin,
      suggestionDecision: accepted ? 'accepted' : 'rejected',
    };
  }

  if (
    suggestion?.kind === 'none' &&
    suggestion.reason === 'research-phase-a' &&
    suggestion.hidden?.kind === 'suggest'
  ) {
    return {
      estimateInitialMin: ownMin,
      estimateMin: ownMin,
      suggestedMin: suggestion.hidden.suggestedMin,
      suggestionDecision: 'none',
    };
  }

  return { estimateInitialMin: ownMin, estimateMin: ownMin, suggestionDecision: 'none' };
}
