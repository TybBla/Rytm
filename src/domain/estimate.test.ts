import { describe, expect, it } from 'vitest';
import type { ResearchState } from '../data/schemas';
import { buildEstimateFields, suggestionHidden, type EstimateFields } from './estimate';
import { suggestEstimate, type CompletedEstimate } from './realism';

const TZ = 'Europe/Warsaw';
const DAY = 86_400_000;
/** 2026-12-19 12:00 w Warszawie (UTC+1). */
const NOW = Date.UTC(2026, 11, 19, 11, 0);

function research(fields: Partial<Pick<ResearchState, 'enrolledAt' | 'consentAt'>>): ResearchState {
  return {
    id: 'research',
    createdAt: NOW - 10 * DAY,
    updatedAt: NOW - 10 * DAY,
    fieldClock: {},
    uploadMode: 'file',
    ...fields,
  };
}

describe('suggestionHidden', () => {
  it('brak rekordu → false', () => {
    expect(suggestionHidden(undefined, NOW, TZ)).toBe(false);
  });
  it('zapis dziś ze zgodą → true (faza A)', () => {
    expect(suggestionHidden(research({ enrolledAt: NOW, consentAt: NOW }), NOW, TZ)).toBe(true);
  });
  it('dzień 2 → true', () => {
    const r = research({ enrolledAt: NOW - DAY, consentAt: NOW - DAY });
    expect(suggestionHidden(r, NOW, TZ)).toBe(true);
  });
  it('dzień 3 (faza B) → false', () => {
    const r = research({ enrolledAt: NOW - 2 * DAY, consentAt: NOW - 2 * DAY });
    expect(suggestionHidden(r, NOW, TZ)).toBe(false);
  });
  it('dzień 8 (koniec) → false', () => {
    const r = research({ enrolledAt: NOW - 7 * DAY, consentAt: NOW - 7 * DAY });
    expect(suggestionHidden(r, NOW, TZ)).toBe(false);
  });
  it('zapis jutro (zegar cofnięty) → false bez wyjątku', () => {
    const r = research({ enrolledAt: NOW + DAY, consentAt: NOW + DAY });
    expect(() => suggestionHidden(r, NOW, TZ)).not.toThrow();
    expect(suggestionHidden(r, NOW, TZ)).toBe(false);
  });
  it('bez consentAt → false', () => {
    expect(suggestionHidden(research({ enrolledAt: NOW }), NOW, TZ)).toBe(false);
  });
  it('bez enrolledAt → false', () => {
    expect(suggestionHidden(research({ consentAt: NOW }), NOW, TZ)).toBe(false);
  });
});

/** 3 zadania z r = 1,4 → k = 1,4. */
const HISTORY: CompletedEstimate[] = [1, 2, 3].map((i) => ({
  estimateMin: 10,
  actualMin: 14,
  doneAt: NOW - i * DAY,
  categoryId: undefined,
}));

describe('buildEstimateFields', () => {
  const suggest = { kind: 'suggest', k: 1.4, scope: 'global', suggestedMin: 65 } as const;

  it('sugestia przyjęta', () => {
    expect(buildEstimateFields({ ownMin: 45, accepted: true, suggestion: suggest })).toEqual({
      estimateInitialMin: 45,
      estimateMin: 65,
      suggestedMin: 65,
      suggestionDecision: 'accepted',
    });
  });
  it('sugestia odrzucona', () => {
    expect(buildEstimateFields({ ownMin: 45, accepted: false, suggestion: suggest })).toEqual({
      estimateInitialMin: 45,
      estimateMin: 45,
      suggestedMin: 65,
      suggestionDecision: 'rejected',
    });
  });
  it('faza A z danymi: suggestedMin zapisany, decyzja none, szacunek własny', () => {
    const suggestion = suggestEstimate(45, HISTORY, undefined, { hidden: true });
    if (suggestion.kind !== 'none' || suggestion.reason !== 'research-phase-a') {
      throw new Error('oczekiwano fazy A');
    }
    const hidden = suggestion.hidden;
    if (hidden?.kind !== 'suggest') throw new Error('oczekiwano ukrytej sugestii');
    // accepted ignorowane, bo nic nie było pokazane
    expect(buildEstimateFields({ ownMin: 45, accepted: true, suggestion })).toEqual({
      estimateInitialMin: 45,
      estimateMin: 45,
      suggestedMin: hidden.suggestedMin,
      suggestionDecision: 'none',
    });
    expect(hidden.suggestedMin).toBe(65);
  });
  it('faza A bez danych → bez suggestedMin, none', () => {
    const suggestion = suggestEstimate(45, [], undefined, { hidden: true });
    const result = buildEstimateFields({ ownMin: 45, accepted: false, suggestion });
    expect(result).toEqual({ estimateInitialMin: 45, estimateMin: 45, suggestionDecision: 'none' });
    expect('suggestedMin' in result).toBe(false);
  });
  it('faza A z ukrytym „trafnie” → bez suggestedMin', () => {
    const result = buildEstimateFields({
      ownMin: 45,
      accepted: false,
      suggestion: {
        kind: 'none',
        reason: 'research-phase-a',
        hidden: { kind: 'accurate', k: 1, scope: 'global' },
      },
    });
    expect('suggestedMin' in result).toBe(false);
    expect(result.suggestionDecision).toBe('none');
  });
  it('accurate → none, bez klucza suggestedMin', () => {
    const result = buildEstimateFields({
      ownMin: 45,
      accepted: true,
      suggestion: { kind: 'accurate', k: 1.05, scope: 'category' },
    });
    expect(result).toEqual({ estimateInitialMin: 45, estimateMin: 45, suggestionDecision: 'none' });
    expect('suggestedMin' in result).toBe(false);
  });
  it('brak danych / brak sugestii → none', () => {
    expect(
      buildEstimateFields({
        ownMin: 30,
        accepted: false,
        suggestion: { kind: 'none', reason: 'insufficient-data' },
      }),
    ).toEqual({ estimateInitialMin: 30, estimateMin: 30, suggestionDecision: 'none' });
    expect(buildEstimateFields({ ownMin: 30, accepted: false, suggestion: undefined })).toEqual({
      estimateInitialMin: 30,
      estimateMin: 30,
      suggestionDecision: 'none',
    });
  });
  it('ownMin undefined → {} (żadnego klucza)', () => {
    const result = buildEstimateFields({ ownMin: undefined, accepted: true, suggestion: suggest });
    expect(result).toEqual({});
    expect(Object.keys(result)).toHaveLength(0);
  });

  describe('edycja', () => {
    const existing: EstimateFields = {
      estimateInitialMin: 45,
      estimateMin: 65,
      suggestedMin: 65,
      suggestionDecision: 'accepted',
    };
    it('zmiana szacunku: pierwszy szacunek i decyzja bez zmian', () => {
      expect(
        buildEstimateFields({ ownMin: 30, accepted: false, suggestion: suggest, existing }),
      ).toEqual({
        estimateInitialMin: 45,
        estimateMin: 30,
        suggestedMin: 65,
        suggestionDecision: 'accepted',
      });
    });
    it('accepted przy edycji bierze zapisane suggestedMin', () => {
      expect(
        buildEstimateFields({ ownMin: 30, accepted: true, suggestion: undefined, existing }),
      ).toEqual(existing);
    });
    it('accepted bez zapisanego suggestedMin → ownMin', () => {
      const ex: EstimateFields = {
        estimateInitialMin: 45,
        estimateMin: 45,
        suggestionDecision: 'none',
      };
      const result = buildEstimateFields({
        ownMin: 50,
        accepted: true,
        suggestion: undefined,
        existing: ex,
      });
      expect(result).toEqual({
        estimateInitialMin: 45,
        estimateMin: 50,
        suggestionDecision: 'none',
      });
      expect('suggestedMin' in result).toBe(false);
    });
    it('wyczyszczenie szacunku czyści tylko estimateMin', () => {
      const result = buildEstimateFields({
        ownMin: undefined,
        accepted: false,
        suggestion: undefined,
        existing,
      });
      expect(result).toEqual({
        estimateInitialMin: 45,
        suggestedMin: 65,
        suggestionDecision: 'accepted',
      });
      expect('estimateMin' in result).toBe(false);
    });
    it('edycja zadania bez estimateInitialMin działa jak tworzenie', () => {
      expect(
        buildEstimateFields({ ownMin: 45, accepted: true, suggestion: suggest, existing: {} }),
      ).toEqual({
        estimateInitialMin: 45,
        estimateMin: 65,
        suggestedMin: 65,
        suggestionDecision: 'accepted',
      });
      expect(
        buildEstimateFields({
          ownMin: undefined,
          accepted: true,
          suggestion: suggest,
          existing: {},
        }),
      ).toEqual({});
    });
  });
});
