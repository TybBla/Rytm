import { TZDate } from '@date-fns/tz';
import { describe, expect, it } from 'vitest';
import { addDays, type DayKey } from './day';
import { realismCoefficient, type CompletedEstimate } from './realism';
import {
  buildWeekStats,
  coefficientRows,
  focusMinutesByDay,
  medianAbsLogRatio,
  realismTrend,
  sessionOutcomes,
  weekAccuracy,
  weekStart,
  type StatsSession,
} from './stats';
import { isCountedSession } from './session';
import { isoWeek } from './today';

const TZ = 'Europe/Warsaw';
const MIN = 60_000;
const d = (s: string): DayKey => s as DayKey; // cast: test fixture, format YYYY-MM-DD

/** Poniedziałek tygodnia testowego. */
const W = d('2026-12-14');

/** Chwila zegara ściennego w Warszawie. */
function at(day: DayKey, hh: number, mm = 0, tz = TZ): number {
  const [y, m, dd] = day.split('-').map(Number);
  return new TZDate(y ?? 0, (m ?? 1) - 1, dd ?? 1, hh, mm, tz).getTime();
}

function session(
  startedAt: number,
  min: number,
  status: StatsSession['status'] = 'completed',
  deletedAt?: number,
): StatsSession {
  const s: StatsSession = { status, accumulatedActiveMs: min * MIN, startedAt };
  if (deletedAt !== undefined) s.deletedAt = deletedAt;
  return s;
}

function task(r: number, doneAt: number, categoryId?: string, estimateMin = 10): CompletedEstimate {
  return { estimateMin, actualMin: estimateMin * r, doneAt, categoryId };
}

const base = {
  history: [] as CompletedEstimate[],
  today: addDays(W, 2),
  nowMs: at(addDays(W, 2), 10),
  timeZone: TZ,
  hideEstimates: false,
};

describe('isCountedSession', () => {
  it('liczy ukończone i zakończone wcześniej od 1 min', () => {
    expect(isCountedSession(session(0, 1))).toBe(true);
    expect(isCountedSession(session(0, 1, 'abandoned'))).toBe(true);
  });

  it('pomija sesje poniżej 1 min, trwające, wstrzymane i usunięte', () => {
    expect(isCountedSession(session(0, 59 / 60))).toBe(false);
    expect(isCountedSession(session(0, 40, 'running'))).toBe(false);
    expect(isCountedSession(session(0, 40, 'paused'))).toBe(false);
    expect(isCountedSession(session(0, 40, 'completed', 5))).toBe(false);
  });
});

describe('weekStart', () => {
  it('niedziela → poniedziałek tego samego tygodnia ISO', () => {
    expect(weekStart(d('2026-12-20'))).toBe('2026-12-14');
  });

  it('poniedziałek → ten sam dzień', () => {
    expect(weekStart(W)).toBe(W);
  });

  it('tydzień ISO na przełomie roku', () => {
    expect(weekStart(d('2027-01-01'))).toBe('2026-12-28');
    expect(weekStart(d('2027-01-03'))).toBe('2026-12-28');
    expect(weekStart(d('2027-01-04'))).toBe('2027-01-04');
  });
});

describe('buildWeekStats — sesje w tygodniu', () => {
  const sessions = [
    session(at(W, 9), 25),
    session(at(addDays(W, 1), 10), 2, 'abandoned'),
    session(at(addDays(W, 1), 12), 0.5, 'abandoned'),
    session(at(addDays(W, 2), 8), 40, 'running'),
    session(at(addDays(W, 3), 8), 50, 'completed', at(addDays(W, 3), 9)),
    session(at(addDays(W, 6), 23, 50), 20),
  ];
  const stats = buildWeekStats({ ...base, sessions, week: W, today: addDays(W, 6) });

  it('minuty na dzień, suma i wyróżniony dzień', () => {
    expect(stats.days).toEqual(isoWeek(W));
    expect(stats.minutesByDay).toEqual([25, 2, 0, 0, 0, 0, 20]);
    expect(stats.totalMin).toBe(47);
    expect(stats.highlightIndex).toBe(0);
  });

  it('wynik sesji i dni z sesją', () => {
    expect(stats.outcomes).toEqual({ completed: 2, abandoned: 1 });
    expect(stats.activeDays).toBe(3);
  });

  it('sesja przez północ należy do dnia startu', () => {
    const next = buildWeekStats({ ...base, sessions, week: addDays(W, 7) });
    expect(next.totalMin).toBe(0);
  });

  it('remis maksimum → wcześniejszy dzień', () => {
    const s = buildWeekStats({
      ...base,
      sessions: [session(at(addDays(W, 1), 9), 30), session(at(addDays(W, 4), 9), 30)],
      week: W,
    });
    expect(s.highlightIndex).toBe(1);
  });

  it('dowolny dzień tygodnia jako `week` daje ten sam tydzień', () => {
    expect(
      buildWeekStats({ ...base, sessions, week: addDays(W, 3), today: addDays(W, 6) }),
    ).toEqual(stats);
  });
});

describe('zmiana czasu i strefa', () => {
  it('sesja 02:30 w ostatnią niedzielę października → niedziela', () => {
    const sunday = d('2026-10-25');
    const mins = focusMinutesByDay([session(at(sunday, 2, 30), 30)], isoWeek(sunday), TZ);
    expect(mins).toEqual([0, 0, 0, 0, 0, 0, 30]);
  });

  it('niedziela 23:30 UTC = poniedziałek 00:30 w Warszawie → następny tydzień', () => {
    const startedAt = Date.UTC(2026, 10, 1, 23, 30);
    const s = [session(startedAt, 30)];
    expect(focusMinutesByDay(s, isoWeek(d('2026-10-26')), TZ)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(focusMinutesByDay(s, isoWeek(d('2026-11-02')), TZ)).toEqual([30, 0, 0, 0, 0, 0, 0]);
    expect(focusMinutesByDay(s, isoWeek(d('2026-10-26')), 'UTC')).toEqual([0, 0, 0, 0, 0, 0, 30]);
  });

  it('`before` wyklucza sesje od podanej chwili', () => {
    const s = [session(at(W, 9), 10), session(at(W, 11), 10)];
    expect(focusMinutesByDay(s, isoWeek(W), TZ, at(W, 10))).toEqual([10, 0, 0, 0, 0, 0, 0]);
    expect(focusMinutesByDay(s, isoWeek(W), TZ, at(W, 9))).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('sessionOutcomes', () => {
  it('liczy tylko sesje liczone z dni tygodnia', () => {
    const s = [
      session(at(W, 9), 5),
      session(at(W, 10), 5, 'abandoned'),
      session(at(addDays(W, -1), 10), 5, 'abandoned'),
      session(at(W, 11), 0.2, 'abandoned'),
    ];
    expect(sessionOutcomes(s, isoWeek(W), TZ)).toEqual({ completed: 1, abandoned: 1 });
  });
});

describe('porównanie z poprzednim tygodniem (Ruling 4)', () => {
  const P = addDays(W, -7);
  const lastWeek = [
    session(at(P, 9), 30),
    session(at(addDays(P, 2), 9), 30),
    session(at(addDays(P, 2), 11), 30),
    session(at(addDays(P, 3), 9), 30),
  ];
  const thisWeek = [session(at(W, 9), 30), session(at(addDays(W, 1), 9), 30)];

  it('bieżący tydzień: poprzedni odcięty w tym samym miejscu → steady', () => {
    const s = buildWeekStats({ ...base, sessions: [...lastWeek, ...thisWeek], week: W });
    expect(s.totalMin).toBe(60);
    expect(s.summary.key).toBe('steady');
  });

  it('tydzień miniony porównujemy z pełnym poprzednim → lessThanLastWeek', () => {
    const s = buildWeekStats({
      ...base,
      sessions: [...lastWeek, ...thisWeek],
      week: W,
      today: addDays(W, 9),
      nowMs: at(addDays(W, 9), 10),
    });
    expect(s.summary.key).toBe('lessThanLastWeek');
    expect(s.summary.params.deltaPct).toBe(50);
  });

  it('brak sesji w poprzednim tygodniu → firstSessions', () => {
    const s = buildWeekStats({ ...base, sessions: thisWeek, week: W });
    expect(s.summary).toEqual({ key: 'firstSessions', params: { focusMin: 60, activeDays: 2 } });
  });
});

describe('weekAccuracy', () => {
  const prev = addDays(W, -7);
  const history = [
    task(1.2, at(W, 9)),
    task(1.6, at(addDays(W, 2), 9)),
    task(1.4, at(addDays(W, 6), 22)),
    task(6, at(addDays(W, 3), 9)),
    task(1, at(prev, 9)),
    task(1.1, at(addDays(prev, 1), 9)),
  ];

  it('mediana r z ≥ 3 zadań, przerwa przy mniejszej liczbie, r poza zakresem pomijane', () => {
    const acc = weekAccuracy(history, [prev, W], TZ);
    expect(acc[0]).toEqual({ weekStart: prev, medianRatio: null, n: 2 });
    expect(acc[1]?.weekStart).toBe(W);
    expect(acc[1]?.n).toBe(3);
    expect(acc[1]?.medianRatio).toBeCloseTo(1.4, 12);
  });

  it('tydzień bez zadań → n 0', () => {
    expect(weekAccuracy(history, [addDays(W, 7)], TZ)).toEqual([
      { weekStart: addDays(W, 7), medianRatio: null, n: 0 },
    ]);
  });

  it('buildWeekStats daje 8 tygodni kończących się wybranym', () => {
    const s = buildWeekStats({ ...base, sessions: [], history, week: addDays(W, 4) });
    expect(s.accuracy?.map((a) => a.weekStart)).toEqual(
      Array.from({ length: 8 }, (_, i) => addDays(W, -7 * (7 - i))),
    );
    expect(s.accuracy?.[7]?.n).toBe(3);
  });
});

describe('medianAbsLogRatio', () => {
  it('mediana |ln r| przy ≥ 3 próbkach, inaczej null', () => {
    const h = [task(Math.E, at(W, 9)), task(1 / Math.E, at(W, 10)), task(1, at(W, 11))];
    expect(medianAbsLogRatio(h, isoWeek(W), TZ)).toBeCloseTo(1, 12);
    expect(medianAbsLogRatio(h.slice(0, 2), isoWeek(W), TZ)).toBeNull();
  });
});

describe('coefficientRows', () => {
  const t0 = at(W, 9);
  const history = [
    task(1.4, t0, 'study'),
    task(1.4, t0 + 1, 'study'),
    task(1.4, t0 + 2, 'study'),
    task(0.8, t0 + 3, 'work'),
    task(0.8, t0 + 4, 'work'),
    task(9, t0 + 5, 'work'),
  ];
  const rows = coefficientRows(history, ['study', 'work', 'reading']);

  it('k z zadań kategorii, n < 3 → k null, kategoria bez danych pominięta', () => {
    expect(rows[0]).toEqual({ scope: 'category', categoryId: 'study', k: 1.4, n: 3 });
    expect(rows[1]).toEqual({ scope: 'category', categoryId: 'work', k: null, n: 2 });
    expect(rows).toHaveLength(3);
  });

  it('wiersz globalny na końcu', () => {
    expect(rows[2]).toEqual({ scope: 'global', k: 1.4, n: 5 });
  });

  it('k kategorii zgodne z realismCoefficient', () => {
    const row = rows[0];
    expect(row?.scope).toBe('category');
    expect(row?.k).toBe(realismCoefficient(history, 'study')?.k);
  });

  it('globalny z ostatnich 10 ważnych', () => {
    const many = Array.from({ length: 12 }, (_, i) => task(i < 2 ? 4 : 1, t0 + i));
    expect(coefficientRows(many, [])).toEqual([{ scope: 'global', k: 1, n: 10 }]);
  });

  it('brak danych → tylko globalny z k null', () => {
    expect(coefficientRows([], ['study'])).toEqual([{ scope: 'global', k: null, n: 0 }]);
  });
});

describe('realismTrend', () => {
  it.each([
    [1.1, 'accurate'],
    [1.11, 'longer'],
    [0.9, 'accurate'],
    [0.89, 'shorter'],
    [1, 'accurate'],
  ] as const)('k = %s → %s', (k, trend) => {
    expect(realismTrend(k)).toBe(trend);
  });
});

describe('faza A badania i puste tygodnie', () => {
  const prev = addDays(W, -7);
  // |ln r| ≈ 0,1 w tym tygodniu, ≈ 0,5 w poprzednim
  const history = [
    ...[0, 1, 2].map((i) => task(Math.exp(0.1), at(W, 9 + i))),
    ...[0, 1, 2].map((i) => task(Math.exp(0.5), at(prev, 9 + i))),
  ];
  const sessions = [session(at(W, 9), 30), session(at(prev, 9), 30)];

  it('bez ukrycia → estimatesImproving', () => {
    const s = buildWeekStats({ ...base, sessions, history, week: W });
    expect(s.summary.key).toBe('estimatesImproving');
    expect(s.accuracy).not.toBeNull();
  });

  it('hideEstimates → bez komunikatu o szacunkach i bez trafności', () => {
    const s = buildWeekStats({ ...base, sessions, history, week: W, hideEstimates: true });
    expect(s.summary.key).not.toBe('estimatesImproving');
    expect(s.accuracy).toBeNull();
  });

  it('same zera → empty, bez wyróżnienia', () => {
    const s = buildWeekStats({ ...base, sessions: [], week: W });
    expect(s.summary.key).toBe('empty');
    expect(s.highlightIndex).toBeNull();
    expect(s.totalMin).toBe(0);
    expect(s.activeDays).toBe(0);
    expect(s.outcomes).toEqual({ completed: 0, abandoned: 0 });
  });

  it('tydzień z 0,4 min → empty', () => {
    const s = buildWeekStats({ ...base, sessions: [session(at(W, 9), 0.4)], week: W });
    expect(s.summary.key).toBe('empty');
  });
});

describe('buildWeekStats — zmiana czasu (Europe/Warsaw)', () => {
  // 2026-03-29: 02:00→03:00 (dzień 23 h); 2026-10-25: 03:00→02:00 (dzień 25 h)
  const cases: { name: string; monday: DayKey; sunday: DayKey; shortOrLong: string }[] = [
    {
      name: 'wiosna (tydzień z dniem 23 h)',
      monday: d('2026-03-23'),
      sunday: d('2026-03-29'),
      shortOrLong: '23 h',
    },
    {
      name: 'jesień (tydzień z dniem 25 h)',
      monday: d('2026-10-19'),
      sunday: d('2026-10-25'),
      shortOrLong: '25 h',
    },
  ];

  it.each(cases)(
    '$name: 7 różnych dni, ostatni to niedziela, następny tydzień zaczyna poniedziałek',
    ({ monday, sunday }) => {
      const days = isoWeek(monday);
      expect(days).toHaveLength(7);
      expect(new Set(days).size).toBe(7);
      expect(days[6]).toBe(sunday);
      expect(weekStart(sunday)).toBe(monday);
      expect(weekStart(addDays(sunday, 1))).toBe(addDays(monday, 7));
    },
  );

  it.each(cases)(
    '$name: sesje tuż po północy i tuż przed nią trafiają do swoich dni',
    ({ monday, sunday }) => {
      const sessions = [
        session(at(sunday, 0, 30), 10), // niedziela po północy (przed/po przestawieniu)
        session(at(sunday, 23, 30), 20), // niedziela przed północą
        session(at(addDays(sunday, 1), 0, 30), 40), // następny poniedziałek: inny tydzień
        session(at(monday, 0, 5), 5),
      ];
      const stats = buildWeekStats({
        ...base,
        sessions,
        week: monday,
        today: sunday,
        nowMs: at(sunday, 23, 59),
      });
      expect(stats.days).toEqual(isoWeek(monday));
      expect(stats.minutesByDay).toEqual([5, 0, 0, 0, 0, 0, 30]);
      expect(stats.totalMin).toBe(35);
      const next = buildWeekStats({
        ...base,
        sessions,
        week: addDays(monday, 7),
        today: addDays(sunday, 1),
        nowMs: at(addDays(sunday, 1), 12),
      });
      expect(next.minutesByDay[0]).toBe(40);
      expect(next.totalMin).toBe(40);
    },
  );

  it('jesień: dwie sesje w powtórzonej godzinie 02:xx tego samego dnia', () => {
    const day = d('2026-10-25');
    const first = Date.UTC(2026, 9, 25, 0, 30); // 02:30 CEST
    const second = Date.UTC(2026, 9, 25, 1, 30); // 02:30 CET
    const stats = buildWeekStats({
      ...base,
      sessions: [session(first, 15), session(second, 25)],
      week: d('2026-10-19'),
      today: day,
      nowMs: Date.UTC(2026, 9, 25, 12),
    });
    expect(stats.minutesByDay[6]).toBe(40);
    expect(stats.activeDays).toBe(1);
  });
});
