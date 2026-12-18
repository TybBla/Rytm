import { describe, expect, it } from 'vitest';
import { addDays, dayRange, isDayKey, toDayKey, type DayKey } from './day';

const WAW = 'Europe/Warsaw';
const HOUR = 60 * 60 * 1000;

function key(s: string): DayKey {
  if (!isDayKey(s)) throw new Error(`invalid day key in test: ${s}`);
  return s;
}

describe('toDayKey', () => {
  it('23:30 UTC 17 XII is already 18 XII in Warsaw (UTC+1)', () => {
    expect(toDayKey(Date.UTC(2026, 11, 17, 23, 30), WAW)).toBe('2026-12-18');
  });

  it('last millisecond before local midnight stays on 17 XII', () => {
    expect(toDayKey(Date.UTC(2026, 11, 17, 22, 59, 59, 999), WAW)).toBe('2026-12-17');
  });

  it('depends on the time zone', () => {
    const t = Date.UTC(2026, 11, 17, 23, 30);
    expect(toDayKey(t, 'UTC')).toBe('2026-12-17');
    expect(toDayKey(t, 'America/New_York')).toBe('2026-12-17');
  });

  it('produces a valid DayKey', () => {
    expect(isDayKey(toDayKey(Date.UTC(2026, 0, 5, 12), WAW))).toBe(true);
  });
});

describe('dayRange', () => {
  it('ordinary day lasts 24 h and starts at local midnight', () => {
    const { startMs, endMs } = dayRange(key('2026-12-18'), WAW);
    expect(startMs).toBe(Date.UTC(2026, 11, 17, 23, 0));
    expect(endMs - startMs).toBe(24 * HOUR);
  });

  it('spring-forward day 2026-03-29 lasts 23 h in Warsaw', () => {
    const { startMs, endMs } = dayRange(key('2026-03-29'), WAW);
    expect(endMs - startMs).toBe(23 * HOUR);
  });

  it('fall-back day 2026-10-25 lasts 25 h in Warsaw', () => {
    const { startMs, endMs } = dayRange(key('2026-10-25'), WAW);
    expect(endMs - startMs).toBe(25 * HOUR);
  });

  it('is half-open and consistent with toDayKey', () => {
    for (const d of ['2026-03-29', '2026-10-25', '2026-12-18']) {
      const day = key(d);
      const { startMs, endMs } = dayRange(day, WAW);
      expect(toDayKey(startMs, WAW)).toBe(day);
      expect(toDayKey(endMs - 1, WAW)).toBe(day);
      expect(toDayKey(endMs, WAW)).toBe(addDays(day, 1));
    }
  });

  it('a session started before midnight belongs to the start day', () => {
    const start = Date.UTC(2026, 11, 17, 22, 50); // 23:50 local
    const day = toDayKey(start, WAW);
    expect(day).toBe('2026-12-17');
    const { startMs, endMs } = dayRange(day, WAW);
    expect(start >= startMs && start < endMs).toBe(true);
  });
});

describe('addDays', () => {
  it('crosses year boundary', () => {
    expect(addDays(key('2026-12-31'), 1)).toBe('2027-01-01');
  });

  it('goes back across month boundary in non-leap year', () => {
    expect(addDays(key('2026-03-01'), -1)).toBe('2026-02-28');
  });

  it('handles leap years and zero', () => {
    expect(addDays(key('2028-03-01'), -1)).toBe('2028-02-29');
    expect(addDays(key('2026-06-15'), 0)).toBe('2026-06-15');
  });

  it('is not affected by DST transitions', () => {
    expect(addDays(key('2026-03-28'), 1)).toBe('2026-03-29');
    expect(addDays(key('2026-03-29'), 1)).toBe('2026-03-30');
    expect(addDays(key('2026-10-25'), 1)).toBe('2026-10-26');
    expect(addDays(key('2026-10-26'), -2)).toBe('2026-10-24');
  });

  it('throws on non-integer n', () => {
    expect(() => addDays(key('2026-06-15'), 1.5)).toThrow();
  });
});

describe('isDayKey', () => {
  it('accepts valid dates', () => {
    expect(isDayKey('2026-12-18')).toBe(true);
    expect(isDayKey('2028-02-29')).toBe(true);
  });

  it('rejects impossible dates', () => {
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('2026-02-29')).toBe(false);
    expect(isDayKey('2026-13-01')).toBe(false);
    expect(isDayKey('2026-00-10')).toBe(false);
  });

  it('rejects wrong formats', () => {
    expect(isDayKey('2026-1-05')).toBe(false);
    expect(isDayKey('2026-01-5')).toBe(false);
    expect(isDayKey('20260105')).toBe(false);
    expect(isDayKey(' 2026-01-05')).toBe(false);
    expect(isDayKey('2026-01-05T00:00')).toBe(false);
    expect(isDayKey('')).toBe(false);
  });
});
