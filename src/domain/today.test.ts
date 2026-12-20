import { describe, expect, it } from 'vitest';
import type { FocusSession, Task } from '../data/schemas';
import type { DayKey } from './day';
import {
  activeDays,
  addMinutesToTime,
  daysBetween,
  isoWeek,
  orderNext,
  selectTeraz,
  STREAK_LOOKBACK_DAYS,
  streakFor,
  streakWindowStartMs,
  sumEstimates,
  timeToMinutes,
  wallMinutes,
} from './today';

let seq = 0;
function task(opts: { plannedStart?: string; estimateMin?: number; done?: boolean } = {}): Task {
  seq += 1;
  const t: Task = {
    id: `task-${String(seq)}`,
    createdAt: 0,
    updatedAt: 0,
    fieldClock: {},
    title: `Zadanie ${String(seq)}`,
    actualMin: 0,
    done: opts.done ?? false,
    source: 'user',
  };
  if (opts.plannedStart !== undefined) t.plannedStart = opts.plannedStart;
  if (opts.estimateMin !== undefined) t.estimateMin = opts.estimateMin;
  return t;
}

function session(
  status: FocusSession['status'],
  startedAt: number,
  accumulatedActiveMs: number,
): FocusSession {
  seq += 1;
  return {
    id: `session-${String(seq)}`,
    createdAt: startedAt,
    updatedAt: startedAt,
    fieldClock: {},
    deviceId: 'device-1',
    status,
    plannedMs: 25 * 60_000,
    accumulatedActiveMs,
    lastResumeEpoch: null,
    lastResumePerf: null,
    startedAt,
    endedAt: startedAt + accumulatedActiveMs,
    clockSuspect: false,
    distractions: [],
  };
}

const d = (s: string): DayKey => s as DayKey; // cast: literały testowe w poprawnym formacie

describe('timeToMinutes / addMinutesToTime', () => {
  it('parsuje HH:mm', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('09:30')).toBe(9 * 60 + 30);
    expect(timeToMinutes('23:59')).toBe(1439);
  });

  it('dodaje minuty modulo 24 h', () => {
    expect(addMinutesToTime('23:30', 60)).toBe('00:30');
    expect(addMinutesToTime('09:30', 50)).toBe('10:20');
    expect(addMinutesToTime('00:10', -20)).toBe('23:50');
    expect(addMinutesToTime('08:00', 24 * 60)).toBe('08:00');
  });
});

describe('wallMinutes', () => {
  it('liczy minuty zegara ściennego w dniu zmiany czasu (Warszawa)', () => {
    expect(wallMinutes(Date.parse('2026-03-29T01:30:00Z'), 'Europe/Warsaw')).toBe(3 * 60 + 30);
  });

  it('używa podanej strefy, nie strefy procesu (Auckland)', () => {
    expect(wallMinutes(Date.parse('2026-12-18T12:00:00Z'), 'Pacific/Auckland')).toBe(1 * 60);
  });
});

describe('selectTeraz', () => {
  it('trwające zadanie → current; koniec przedziału jest otwarty → upcoming', () => {
    const a = task({ plannedStart: '09:30', estimateMin: 50 });
    const b = task({ plannedStart: '12:00' });
    expect(selectTeraz([a, b], 10 * 60, 25)).toEqual({ task: a, reason: 'current' });
    expect(selectTeraz([a, b], 10 * 60 + 20, 25)).toEqual({ task: b, reason: 'upcoming' });
  });

  it('nakładające się zadania → pierwsze w kolejności', () => {
    const a = task({ plannedStart: '09:00', estimateMin: 120 });
    const b = task({ plannedStart: '10:00', estimateMin: 30 });
    expect(selectTeraz([a, b], 10 * 60 + 10, 25)).toEqual({ task: a, reason: 'current' });
  });

  it('zadanie bez szacunku trwa defaultMin', () => {
    const a = task({ plannedStart: '09:00' });
    expect(selectTeraz([a], 9 * 60 + 24, 25)).toEqual({ task: a, reason: 'current' });
    expect(selectTeraz([a], 9 * 60 + 25, 25)?.reason).not.toBe('current');
  });

  it('same minione + bez godziny → untimed; bez niego → najwcześniejsze minione', () => {
    const late = task({ plannedStart: '09:00' });
    const early = task({ plannedStart: '08:00' });
    const untimed = task();
    expect(selectTeraz([late, early, untimed], 15 * 60, 25)).toEqual({
      task: untimed,
      reason: 'untimed',
    });
    expect(selectTeraz([late, early], 15 * 60, 25)).toEqual({ task: early, reason: 'missed' });
    expect(selectTeraz([early, late], 15 * 60, 25)).toEqual({ task: early, reason: 'missed' });
  });

  it('pomija zrobione', () => {
    const doneNow = task({ plannedStart: '10:00', estimateMin: 60, done: true });
    const later = task({ plannedStart: '11:00' });
    expect(selectTeraz([doneNow, later], 10 * 60 + 5, 25)).toEqual({
      task: later,
      reason: 'upcoming',
    });
  });

  it('wszystkie zrobione lub pusta lista → null', () => {
    expect(
      selectTeraz([task({ done: true }), task({ plannedStart: '09:00', done: true })], 600, 25),
    ).toBeNull();
    expect(selectTeraz([], 600, 25)).toBeNull();
  });
});

describe('orderNext', () => {
  it('przyszłe z godziną, potem bez godziny, potem minione', () => {
    const a = task({ plannedStart: '08:00' });
    const b = task({ plannedStart: '16:00' });
    const c = task();
    expect(orderNext([a, b, c], null, 12 * 60)).toEqual([b, c, a]);
  });

  it('wyklucza „Teraz” i zrobione, zachowuje kolejność w grupach', () => {
    const teraz = task({ plannedStart: '12:00' });
    const x = task({ plannedStart: '15:00' });
    const y = task({ plannedStart: '13:00' });
    const z = task({ done: true });
    const u1 = task();
    const u2 = task();
    expect(orderNext([teraz, x, u1, y, z, u2], teraz, 12 * 60)).toEqual([x, y, u1, u2]);
  });

  it('start równy nowMin należy do przyszłych', () => {
    const a = task({ plannedStart: '12:00' });
    const b = task();
    expect(orderNext([b, a], null, 12 * 60)).toEqual([a, b]);
  });
});

describe('sumEstimates', () => {
  it('sumuje szacunki, brak = defaultMin', () => {
    expect(sumEstimates([task({ estimateMin: 50 }), task(), task({ estimateMin: 10 })], 25)).toBe(
      85,
    );
    expect(sumEstimates([], 25)).toBe(0);
  });
});

describe('isoWeek', () => {
  it('tydzień przez granicę roku', () => {
    const w = isoWeek(d('2026-12-31'));
    expect(w).toHaveLength(7);
    expect(w[0]).toBe('2026-12-28');
    expect(w[6]).toBe('2027-01-03');
  });

  it('poniedziałek i niedziela należą do swojego tygodnia', () => {
    expect(isoWeek(d('2026-12-28'))[0]).toBe('2026-12-28');
    expect(isoWeek(d('2027-01-03'))[0]).toBe('2026-12-28');
  });

  it('tydzień ze zmianą czasu ma 7 kolejnych dni', () => {
    expect(isoWeek(d('2026-03-29'))).toEqual([
      '2026-03-23',
      '2026-03-24',
      '2026-03-25',
      '2026-03-26',
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
    ]);
  });
});

describe('daysBetween', () => {
  it('liczy dni kalendarzowe ze znakiem, niezależnie od DST', () => {
    expect(daysBetween(d('2026-03-28'), d('2026-03-30'))).toBe(2);
    expect(daysBetween(d('2026-12-19'), d('2026-12-18'))).toBe(-1);
    expect(daysBetween(d('2026-10-24'), d('2026-10-26'))).toBe(2);
    expect(daysBetween(d('2026-12-31'), d('2027-01-01'))).toBe(1);
    expect(daysBetween(d('2026-12-19'), d('2026-12-19'))).toBe(0);
  });
});

describe('activeDays', () => {
  it('liczy ukończone i zakończone wcześniej ≥ MIN_COUNTED_MS, w strefie użytkownika', () => {
    const MIN = 60_000;
    const short = session('completed', Date.parse('2026-12-17T10:00:00Z'), 30_000);
    const abandoned = session('abandoned', Date.parse('2026-12-16T10:00:00Z'), 20 * MIN);
    const abandonedShort = session('abandoned', Date.parse('2026-12-15T10:00:00Z'), 30_000);
    const running = session('running', Date.parse('2026-12-14T10:00:00Z'), 20 * MIN);
    const lateUtc = session('completed', Date.parse('2026-12-18T23:30:00Z'), 20 * MIN);
    const days = activeDays([short, abandoned, abandonedShort, running, lateUtc], 'Europe/Warsaw');
    expect([...days].sort()).toEqual(['2026-12-16', '2026-12-19']);
  });

  it('pomija usunięte sesje', () => {
    const del = {
      ...session('completed', Date.parse('2026-12-16T10:00:00Z'), 20 * 60_000),
      deletedAt: 1,
    };
    expect(activeDays([del], 'Europe/Warsaw').size).toBe(0);
  });

  it('dzień tylko z porzuconą sesją ≥ 1 min przedłuża serię, < 1 min nie', () => {
    const MIN = 60_000;
    const done = (day: string) => session('completed', Date.parse(`${day}T10:00:00Z`), 20 * MIN);
    const dropped = (day: string, ms: number) =>
      session('abandoned', Date.parse(`${day}T10:00:00Z`), ms);
    const today = d('2026-12-18');
    const withLong = streakFor(
      [done('2026-12-16'), dropped('2026-12-17', 2 * MIN), done(today)],
      'Europe/Warsaw',
      today,
    );
    expect(withLong).toEqual({ length: 3, repairUsedThisWeek: false });
    const withShort = streakFor(
      [done('2026-12-16'), dropped('2026-12-17', 30_000), done(today)],
      'Europe/Warsaw',
      today,
    );
    // dzień < 1 min nie jest aktywny: seria przeżywa tylko dzięki naprawie
    expect(withShort.repairUsedThisWeek).toBe(true);
  });

  it('pusta lista → pusty zbiór', () => {
    expect(activeDays([], 'Europe/Warsaw').size).toBe(0);
  });
});

describe('timeToMinutes — błędne wejście', () => {
  it('odrzuca niepoprawny format', () => {
    expect(() => timeToMinutes('24:00')).toThrow();
    expect(() => timeToMinutes('9:30')).toThrow();
  });
});

describe('streakWindowStartMs', () => {
  it('północ UTC dnia today − (okno + 1)', () => {
    expect(STREAK_LOOKBACK_DAYS).toBe(60);
    expect(streakWindowStartMs('2026-12-18' as DayKey)).toBe(Date.UTC(2026, 9, 18)); // cast: literał
  });
});
