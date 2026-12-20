/**
 * Liczby ekranu Statystyki dla tygodnia ISO: minuty skupienia na dzień, wynik sesji,
 * trafność szacunków w czasie, współczynnik realizmu per kategoria i podsumowanie tygodnia.
 * Czas (`nowMs`, `today`) i strefa zawsze parametrem.
 */
import type { FocusSession } from '../data/schemas';
import { addDays, dayRange, toDayKey, type DayKey } from './day';
import { weeklySummary, type WeeklySummary } from './personalization';
import {
  MIN_SAMPLES,
  isAccurateRatio,
  medianOf,
  ratioOf,
  recentRatios,
  type CompletedEstimate,
} from './realism';
import { MIN_COUNTED_MS } from './session';
import { isoWeek } from './today';

const MS_PER_MIN = 60_000;
/** Tygodnie na wykresie trafności (wybrany i 7 wcześniejszych). */
export const ACCURACY_WEEKS = 8;

export type StatsSession = Pick<
  FocusSession,
  'status' | 'accumulatedActiveMs' | 'startedAt' | 'deletedAt'
>;

/**
 * Sesja liczona w statystykach: żywa, zakończona (także wcześniej — decyzja autora z 1d)
 * i z czasem aktywnym ≥ MIN_COUNTED_MS.
 */
export function isCountedSession(s: StatsSession): boolean {
  return (
    s.deletedAt === undefined &&
    (s.status === 'completed' || s.status === 'abandoned') &&
    s.accumulatedActiveMs >= MIN_COUNTED_MS
  );
}

/** Poniedziałek tygodnia ISO zawierającego `day`. */
export function weekStart(day: DayKey): DayKey {
  // isoWeek zawsze zwraca 7 dni
  return isoWeek(day)[0] ?? day;
}

/** Indeks dnia startu sesji w `days` (w strefie `timeZone`), −1 gdy poza zakresem. */
function dayIndexer(days: readonly DayKey[], timeZone: string): (s: StatsSession) => number {
  const index = new Map(days.map((d, i) => [d, i]));
  return (s) => index.get(toDayKey(s.startedAt, timeZone)) ?? -1;
}

/**
 * Minuty sesji liczonych na każdy dzień z `days` (wyrównane z `days`), niezaokrąglone.
 * Sesja należy do dnia swojego `startedAt`, także gdy przekracza północ. `before` to
 * wyłączne górne ograniczenie `startedAt`.
 */
export function focusMinutesByDay(
  sessions: readonly StatsSession[],
  days: readonly DayKey[],
  timeZone: string,
  before?: number,
): number[] {
  const out = days.map(() => 0);
  const indexOf = dayIndexer(days, timeZone);
  for (const s of sessions) {
    if (!isCountedSession(s) || (before !== undefined && s.startedAt >= before)) continue;
    const i = indexOf(s);
    if (i >= 0) out[i] = (out[i] ?? 0) + s.accumulatedActiveMs / MS_PER_MIN;
  }
  return out;
}

/** Liczba sesji liczonych w `days`: ukończonych i zakończonych wcześniej. */
export function sessionOutcomes(
  sessions: readonly StatsSession[],
  days: readonly DayKey[],
  timeZone: string,
): { completed: number; abandoned: number } {
  const indexOf = dayIndexer(days, timeZone);
  let completed = 0;
  let abandoned = 0;
  for (const s of sessions) {
    if (!isCountedSession(s) || indexOf(s) < 0) continue;
    if (s.status === 'completed') completed += 1;
    else abandoned += 1;
  }
  return { completed, abandoned };
}

/** Ważne r zadań z `doneAt` w jednym z `days`. */
function ratiosIn(
  history: readonly CompletedEstimate[],
  days: readonly DayKey[],
  timeZone: string,
): number[] {
  const set = new Set(days);
  const out: number[] = [];
  for (const t of history) {
    const r = ratioOf(t);
    if (r !== null && set.has(toDayKey(t.doneAt, timeZone))) out.push(r);
  }
  return out;
}

export interface WeekAccuracy {
  weekStart: DayKey;
  medianRatio: number | null;
  n: number;
}

/** Dla każdego tygodnia: mediana ważnych r zadań ukończonych w tym tygodniu (n ≥ MIN_SAMPLES). */
export function weekAccuracy(
  history: readonly CompletedEstimate[],
  weekStarts: readonly DayKey[],
  timeZone: string,
): WeekAccuracy[] {
  return weekStarts.map((ws) => {
    const ratios = ratiosIn(history, isoWeek(ws), timeZone);
    const n = ratios.length;
    return { weekStart: weekStart(ws), medianRatio: n < MIN_SAMPLES ? null : medianOf(ratios), n };
  });
}

/** Mediana |ln r| zadań ukończonych w `days`; `null` przy mniej niż MIN_SAMPLES próbkach. */
export function medianAbsLogRatio(
  history: readonly CompletedEstimate[],
  days: readonly DayKey[],
  timeZone: string,
): number | null {
  const logs = ratiosIn(history, days, timeZone).map((r) => Math.abs(Math.log(r)));
  return logs.length < MIN_SAMPLES ? null : medianOf(logs);
}

export type CoefficientRow =
  | { scope: 'category'; categoryId: string; k: number | null; n: number }
  | { scope: 'global'; k: number | null; n: number };

function coefficient(history: readonly CompletedEstimate[]): { k: number | null; n: number } {
  const ratios = recentRatios(history);
  return { k: ratios.length < MIN_SAMPLES ? null : medianOf(ratios), n: ratios.length };
}

/**
 * k per kategoria tylko z jej zadań (ostatnie WINDOW ważnych, ≥ MIN_SAMPLES), bez spadku do
 * globalnego. Kategorie bez ważnego zadania są pomijane; wiersz globalny zawsze ostatni.
 */
export function coefficientRows(
  history: readonly CompletedEstimate[],
  categoryIds: readonly string[],
): CoefficientRow[] {
  const rows: CoefficientRow[] = [];
  for (const categoryId of categoryIds) {
    const c = coefficient(history.filter((t) => t.categoryId === categoryId));
    if (c.n > 0) rows.push({ scope: 'category', categoryId, ...c });
  }
  rows.push({ scope: 'global', ...coefficient(history) });
  return rows;
}

export type RealismTrend = 'accurate' | 'longer' | 'shorter';

/** Słowo przy k: trafnie (|k − 1| ≤ ACCURATE_BAND), dłużej albo krócej niż plan. */
export function realismTrend(k: number): RealismTrend {
  if (isAccurateRatio(k)) return 'accurate';
  return k > 1 ? 'longer' : 'shorter';
}

export interface WeekStats {
  days: DayKey[];
  minutesByDay: number[];
  totalMin: number;
  /** Dzień z największą liczbą minut (> 0; remis → wcześniejszy), `null` przy samych zerach. */
  highlightIndex: number | null;
  outcomes: { completed: number; abandoned: number };
  /** Dni z dowolną sesją liczoną (także zakończoną wcześniej). */
  activeDays: number;
  summary: WeeklySummary;
  /** `ACCURACY_WEEKS` tygodni kończących się wybranym; `null` w fazie A badania. */
  accuracy: WeekAccuracy[] | null;
}

function highlightOf(minutes: readonly number[]): number | null {
  let best: number | null = null;
  let max = 0;
  for (const [i, m] of minutes.entries()) {
    if (m > max) {
      max = m;
      best = i;
    }
  }
  return best;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * Statystyki tygodnia ISO zawierającego `week`. Bieżący tydzień porównujemy z tym samym
 * odcinkiem poprzedniego (sesje przed `lastWeekCutoff`), tydzień miniony — z pełnym
 * poprzednim. `hideEstimates` (faza A) wyłącza trafność i komunikat o szacunkach.
 */
export function buildWeekStats(input: {
  sessions: readonly StatsSession[];
  history: readonly CompletedEstimate[];
  week: DayKey;
  today: DayKey;
  nowMs: number;
  timeZone: string;
  hideEstimates: boolean;
}): WeekStats {
  const { sessions, history, today, nowMs, timeZone, hideEstimates } = input;
  const monday = weekStart(input.week);
  const days = isoWeek(monday);
  const prevDays = isoWeek(addDays(monday, -7));

  const minutesByDay = focusMinutesByDay(sessions, days, timeZone);
  const totalMin = sum(minutesByDay);
  const activeDays = minutesByDay.filter((m) => m > 0).length;

  let cutoff: number | undefined;
  if (monday === weekStart(today)) {
    const sinceMidnight = nowMs - dayRange(today, timeZone).startMs;
    cutoff = dayRange(addDays(today, -7), timeZone).startMs + sinceMidnight;
  }
  const focusMinLastWeek = sum(focusMinutesByDay(sessions, prevDays, timeZone, cutoff));

  const summary = weeklySummary({
    focusMinThisWeek: totalMin,
    focusMinLastWeek,
    activeDays,
    medianAbsLogRatioThisWeek: hideEstimates ? null : medianAbsLogRatio(history, days, timeZone),
    medianAbsLogRatioLastWeek: hideEstimates
      ? null
      : medianAbsLogRatio(history, prevDays, timeZone),
  });

  const accuracy = hideEstimates
    ? null
    : weekAccuracy(
        history,
        Array.from({ length: ACCURACY_WEEKS }, (_, i) =>
          addDays(monday, -7 * (ACCURACY_WEEKS - 1 - i)),
        ),
        timeZone,
      );

  return {
    days,
    minutesByDay,
    totalMin,
    highlightIndex: highlightOf(minutesByDay),
    outcomes: sessionOutcomes(sessions, days, timeZone),
    activeDays,
    summary,
    accuracy,
  };
}
