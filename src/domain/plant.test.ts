import { describe, expect, it } from 'vitest';
import { type DayKey } from './day';
import {
  MAX_HEALTH,
  MIN_GROWTH_SESSION_MS,
  MIN_HEALTH,
  STAGE_KEYS,
  STAGE_THRESHOLDS,
  isNeglected,
  onSessionEnded,
  plantProgress,
  plantStage,
  streak,
  type PlantState,
} from './plant';

const d = (s: string): DayKey => s as DayKey; // cast: test fixture, format YYYY-MM-DD
const days = (...s: string[]): ReadonlySet<DayKey> => new Set(s.map(d));
const plant = (growthPoints: number, health: number, strictMode = false): PlantState => ({
  growthPoints,
  health,
  strictMode,
});

describe('plantStage', () => {
  it.each([
    [0, 1],
    [2, 1],
    [3, 2],
    [7, 2],
    [8, 3],
    [14, 3],
    [15, 4],
    [24, 4],
    [25, 5],
    [500, 5],
  ] as const)('%i punktów → etap %i', (gp, stage) => {
    expect(plantStage(plant(gp, 3))).toBe(stage);
  });
  it('ma 5 progów', () => {
    expect(STAGE_THRESHOLDS).toHaveLength(5);
  });
});

describe('onSessionEnded', () => {
  it('ukończona ≥ 10 min: +1 punkt, +1 zdrowie (max)', () => {
    expect(
      onSessionEnded(plant(2, 1), { status: 'completed', activeMs: MIN_GROWTH_SESSION_MS }),
    ).toEqual(plant(3, 2));
    expect(
      onSessionEnded(plant(2, MAX_HEALTH), { status: 'completed', activeMs: 9e6 }).health,
    ).toBe(MAX_HEALTH);
  });
  it('ukończona 9 min: bez zmian', () => {
    const p = plant(2, 2);
    expect(onSessionEnded(p, { status: 'completed', activeMs: 540_000 })).toEqual(p);
  });
  it('porzucona bez trybu surowego: bez zmian', () => {
    const p = plant(2, 2);
    expect(onSessionEnded(p, { status: 'abandoned', activeMs: 9e6 })).toEqual(p);
  });
  it('porzucona w trybie surowym: zdrowie −1, nie poniżej minimum, punkty nie maleją', () => {
    expect(onSessionEnded(plant(5, 3, true), { status: 'abandoned', activeMs: 0 })).toEqual(
      plant(5, 2, true),
    );
    expect(
      onSessionEnded(plant(5, MIN_HEALTH, true), { status: 'abandoned', activeMs: 0 }).health,
    ).toBe(MIN_HEALTH);
  });
  it('nie mutuje wejścia', () => {
    const p = Object.freeze(plant(1, 1));
    expect(() => onSessionEnded(p, { status: 'completed', activeMs: 9e6 })).not.toThrow();
    expect(p).toEqual(plant(1, 1));
  });
});

describe('streak', () => {
  it('pusty zbiór → 0', () => {
    expect(streak(days(), d('2026-12-18'))).toEqual({ length: 0, repairUsedThisWeek: false });
  });
  it('ostatnia aktywność dawniej niż wczoraj → 0', () => {
    expect(streak(days('2026-12-15'), d('2026-12-18')).length).toBe(0);
  });
  it('dziś nieaktywny nie przerywa serii do wczoraj', () => {
    expect(streak(days('2026-12-16', '2026-12-17'), d('2026-12-18'))).toEqual({
      length: 2,
      repairUsedThisWeek: false,
    });
  });
  it('seria bez luk', () => {
    expect(streak(days('2026-12-16', '2026-12-17', '2026-12-18'), d('2026-12-18')).length).toBe(3);
  });
  it('pon–śr + pt (brak czw) → 5 z naprawą', () => {
    // 2026-12-14 to poniedziałek
    const a = days('2026-12-14', '2026-12-15', '2026-12-16', '2026-12-18');
    expect(streak(a, d('2026-12-18'))).toEqual({ length: 5, repairUsedThisWeek: true });
  });
  it('dwie luki w tym samym tygodniu ISO → przerwa na drugiej', () => {
    // pon aktywny, wt brak, śr aktywny, czw brak, pt aktywny
    const a = days('2026-12-14', '2026-12-16', '2026-12-18');
    expect(streak(a, d('2026-12-18'))).toEqual({ length: 3, repairUsedThisWeek: true });
  });
  it('dwie kolejne luki kończą serię', () => {
    const a = days('2026-12-14', '2026-12-18');
    expect(streak(a, d('2026-12-18')).length).toBe(1);
  });
  it('naprawa w poprzednim tygodniu nie blokuje naprawy w bieżącym', () => {
    // pt 11 aktywny, sob 12 brak, ndz 13 aktywny, pon 14 aktywny, wt 15 brak, śr 16 aktywny
    const a = days('2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14', '2026-12-16');
    expect(streak(a, d('2026-12-16'))).toEqual({ length: 7, repairUsedThisWeek: true });
  });
  it('naprawa tylko w poprzednim tygodniu: repairUsedThisWeek false', () => {
    const a = days('2026-12-10', '2026-12-12', '2026-12-13', '2026-12-14');
    expect(streak(a, d('2026-12-14'))).toEqual({ length: 5, repairUsedThisWeek: false });
  });
  it('granica roku ISO (53. tydzień)', () => {
    const a = days('2026-12-30', '2027-01-01');
    expect(streak(a, d('2027-01-01'))).toEqual({ length: 3, repairUsedThisWeek: true });
  });
});

describe('plantProgress', () => {
  it.each([
    [0, { stage: 1, current: 0, needed: 3 }],
    [2, { stage: 1, current: 2, needed: 3 }],
    [10, { stage: 3, current: 2, needed: 7 }],
    [24, { stage: 4, current: 9, needed: 10 }],
    [25, { stage: 5, current: 0, needed: null }],
    [40, { stage: 5, current: 15, needed: null }],
  ] as const)('%s punktów → %o', (points, expected) => {
    expect(plantProgress(plant(points, MAX_HEALTH))).toEqual(expected);
  });

  it('pięć kluczy etapów', () => {
    expect(STAGE_KEYS).toHaveLength(STAGE_THRESHOLDS.length);
  });
});

describe('isNeglected', () => {
  it('tylko tryb ścisły przy najniższym zdrowiu', () => {
    expect(isNeglected(plant(5, MIN_HEALTH, true))).toBe(true);
    expect(isNeglected(plant(5, 2, true))).toBe(false);
    expect(isNeglected(plant(5, MIN_HEALTH, false))).toBe(false);
  });
});
