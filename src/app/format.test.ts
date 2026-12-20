import { beforeAll, describe, expect, it } from 'vitest';
import type { DayKey } from '@/domain/day';
import { i18n, initI18n } from '@/i18n';
import {
  formatClock,
  formatDayHeader,
  formatMinutes,
  formatRatio,
  formatRatioVerdict,
  formatRelativeDay,
  formatWeekRange,
  formatWeekday,
  pluralKey,
} from './format';

const day = (s: string): DayKey => s as DayKey; // cast: literał testowy w poprawnym formacie

describe('formatDayHeader', () => {
  it('PL: dzień tygodnia wielką literą, dzień i miesiąc w dopełniaczu', () => {
    expect(formatDayHeader(day('2026-12-18'), 'pl')).toBe('Piątek, 18 grudnia');
  });
  it('EN', () => {
    expect(formatDayHeader(day('2026-12-18'), 'en')).toBe('Friday, December 18');
  });
  it('nie zależy od strefy procesu (31.12 zostaje 31.12)', () => {
    expect(formatDayHeader(day('2026-12-31'), 'pl')).toBe('Czwartek, 31 grudnia');
  });
});

describe('formatWeekday', () => {
  it('krótko i wąsko', () => {
    expect(formatWeekday(day('2026-12-18'), 'en', 'short')).toBe('Fri');
    expect(formatWeekday(day('2026-12-18'), 'pl', 'short')).toBe('pt.');
    expect(formatWeekday(day('2026-12-14'), 'pl', 'narrow')).toBe('P');
  });
});

describe('pluralKey', () => {
  it('PL: one / few / many', () => {
    expect(pluralKey('pl', 1)).toBe('one');
    expect(pluralKey('pl', 4)).toBe('few');
    expect(pluralKey('pl', 5)).toBe('many');
    expect(pluralKey('pl', 22)).toBe('few');
  });
  it('EN: one / other', () => {
    expect(pluralKey('en', 1)).toBe('one');
    expect(pluralKey('en', 4)).toBe('other');
  });
  it('kategorie spoza zbioru (np. ułamki w PL → other)', () => {
    expect(pluralKey('pl', 1.5)).toBe('other');
  });
});

describe('formatRelativeDay', () => {
  it('PL i EN, numeric: auto', () => {
    expect(formatRelativeDay(3, 'pl')).toBe('za 3 dni');
    expect(formatRelativeDay(1, 'pl')).toBe('jutro');
    expect(formatRelativeDay(0, 'en')).toBe('today');
  });
});

describe('formatMinutes', () => {
  beforeAll(async () => {
    await initI18n('pl');
  });
  const t = (): typeof i18n.t => i18n.t;
  it('minuty, pełne godziny i mieszane', () => {
    expect(formatMinutes(50, t())).toBe('50 min');
    expect(formatMinutes(60, t())).toBe('1 h');
    expect(formatMinutes(100, t())).toBe('1 h 40 min');
    expect(formatMinutes(0, t())).toBe('0 min');
  });
});

describe('formatClock', () => {
  it('mm:ss z sekundami zaokrąglanymi w górę, od godziny h:mm:ss', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(1_500_000)).toBe('25:00');
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(3_900_000)).toBe('1:05:00');
  });
  it('ujemne i niepoprawne → 00:00; tuż pod godziną zostaje mm:ss', () => {
    expect(formatClock(-5000)).toBe('00:00');
    expect(formatClock(Number.NaN)).toBe('00:00');
    expect(formatClock(3_599_000)).toBe('59:59');
    expect(formatClock(3_600_000)).toBe('1:00:00');
  });
});

describe('formatRatio', () => {
  it('jedno miejsce po przecinku, separator wg języka', () => {
    expect(formatRatio(1.44, 'pl')).toBe('×1,4');
    expect(formatRatio(1, 'en')).toBe('×1.0');
    expect(formatRatio(1.44, 'en')).toBe('×1.4');
  });
});

describe('formatRatioVerdict', () => {
  it.each([
    [1.04, '×1,0'],
    [1.1, '×1,1'],
    [1.104, '×1,11'],
    [1.149, '×1,15'],
    [1.151, '×1,2'],
    [0.9, '×0,9'],
    [0.896, '×0,89'],
    [0.851, '×0,85'],
    [0.849, '×0,8'],
    [1.2, '×1,2'],
  ])('PL %s → %s', (k, expected) => {
    expect(formatRatioVerdict(k, 'pl')).toBe(expected);
  });

  it('EN: kropka dziesiętna', () => {
    expect(formatRatioVerdict(1.104, 'en')).toBe('×1.11');
    expect(formatRatioVerdict(0.896, 'en')).toBe('×0.89');
    expect(formatRatioVerdict(1.2, 'en')).toBe('×1.2');
  });
});

describe('formatWeekRange', () => {
  it('w jednym miesiącu i na styku miesięcy', () => {
    expect(formatWeekRange(day('2026-12-07'), day('2026-12-13'), 'pl')).toBe('7–13 gru');
    expect(formatWeekRange(day('2026-12-28'), day('2027-01-03'), 'en')).toBe('Dec 28 – Jan 3');
  });

  it('en w jednym miesiącu: miesiąc przed dniem', () => {
    expect(formatWeekRange(day('2026-12-07'), day('2026-12-13'), 'en')).toBe('Dec 7–13');
  });

  it('tygodnie ze zmianą czasu (29.03 i 25.10.2026)', () => {
    expect(formatWeekRange(day('2026-03-23'), day('2026-03-29'), 'pl')).toBe('23–29 mar');
    expect(formatWeekRange(day('2026-03-30'), day('2026-04-05'), 'pl')).toBe('30 mar – 5 kwi');
    expect(formatWeekRange(day('2026-10-19'), day('2026-10-25'), 'en')).toBe('Oct 19–25');
    expect(formatWeekRange(day('2026-10-26'), day('2026-11-01'), 'pl')).toBe('26 paź – 1 lis');
  });
});
