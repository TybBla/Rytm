/**
 * Selektory ekranu Dziś / Tydzień: co jest „Teraz”, kolejność „Następne”, tydzień ISO,
 * dni aktywne. Czas (`nowMin`, `epochMs`) i strefa zawsze parametrem.
 */
import { TZDate } from '@date-fns/tz';
import { startOfISOWeek } from 'date-fns';
import type { FocusSession, Task } from '../data/schemas';
import { addDays, toDayKey, type DayKey } from './day';
import { streak } from './plant';
import { MIN_COUNTED_MS } from './session';

const MIN_PER_DAY = 24 * 60;
export const MS_PER_DAY = 86_400_000;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minuty od północy zegara ściennego w strefie `timeZone` (0–1439). */
export function wallMinutes(epochMs: number, timeZone: string): number {
  const t = new TZDate(epochMs, timeZone);
  return t.getHours() * 60 + t.getMinutes();
}

/** `HH:mm` → minuty od północy. */
export function timeToMinutes(hhmm: string): number {
  const m = TIME_RE.exec(hhmm);
  if (m === null) throw new Error(`Niepoprawna godzina: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** `HH:mm` + `min` minut, modulo 24 h (np. 23:30 + 60 → 00:30). */
export function addMinutesToTime(hhmm: string, min: number): string {
  const total = (((timeToMinutes(hhmm) + min) % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
  const h = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export type TerazReason = 'current' | 'upcoming' | 'untimed' | 'missed';

/**
 * Zadanie „Teraz” (pierwsza pasująca reguła, `tasks` w kolejności `byDay`):
 * current → trwa teraz (`[start, start + (estimateMin ?? defaultMin))`);
 * upcoming → pierwsze z `start > nowMin`; untimed → pierwsze bez godziny;
 * missed → najwcześniejsze minione (wieczorem dzień nie jest pusty); inaczej `null`.
 */
export function selectTeraz(
  tasks: readonly Task[],
  nowMin: number,
  defaultMin: number,
): { task: Task; reason: TerazReason } | null {
  const open = tasks.filter((t) => !t.done);
  const timed = open.flatMap((t) =>
    t.plannedStart === undefined ? [] : [{ task: t, start: timeToMinutes(t.plannedStart) }],
  );

  const current = timed.find(
    ({ task, start }) => start <= nowMin && nowMin < start + (task.estimateMin ?? defaultMin),
  );
  if (current !== undefined) return { task: current.task, reason: 'current' };

  const upcoming = timed.find(({ start }) => start > nowMin);
  if (upcoming !== undefined) return { task: upcoming.task, reason: 'upcoming' };

  const untimed = open.find((t) => t.plannedStart === undefined);
  if (untimed !== undefined) return { task: untimed, reason: 'untimed' };

  // Tu wszystkie `timed` są minione; stabilnie najwcześniejsze.
  let missed: (typeof timed)[number] | undefined;
  for (const entry of timed) {
    if (missed === undefined || entry.start < missed.start) missed = entry;
  }
  return missed === undefined ? null : { task: missed.task, reason: 'missed' };
}

/**
 * „Następne”: niezrobione bez „Teraz” — (1) z godziną `start ≥ nowMin`, (2) bez godziny,
 * (3) z godziną minioną; w grupach kolejność wejścia.
 */
export function orderNext(tasks: readonly Task[], teraz: Task | null, nowMin: number): Task[] {
  const future: Task[] = [];
  const untimed: Task[] = [];
  const past: Task[] = [];
  for (const t of tasks) {
    if (t.done || (teraz !== null && t.id === teraz.id)) continue;
    if (t.plannedStart === undefined) untimed.push(t);
    else if (timeToMinutes(t.plannedStart) >= nowMin) future.push(t);
    else past.push(t);
  }
  return [...future, ...untimed, ...past];
}

/** Suma szacunków; zadanie bez szacunku liczy się jako `defaultMin`. */
export function sumEstimates(tasks: readonly Task[], defaultMin: number): number {
  return tasks.reduce((sum, t) => sum + (t.estimateMin ?? defaultMin), 0);
}

function utcMidnight(day: DayKey): number {
  return Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/** Tydzień ISO zawierający `day`: 7 dni, poniedziałek–niedziela. */
export function isoWeek(day: DayKey): DayKey[] {
  const monday = toDayKey(startOfISOWeek(new TZDate(utcMidnight(day), 'UTC')).getTime(), 'UTC');
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Liczba dni kalendarzowych od `from` do `to` (ze znakiem, niezależna od DST). */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / MS_PER_DAY);
}

/**
 * Dni (w strefie `timeZone`) z co najmniej jedną ukończoną sesją liczoną w statystykach
 * (`accumulatedActiveMs ≥ MIN_COUNTED_MS`) — wejście do `streak` z `plant.ts`.
 */
export function activeDays(sessions: readonly FocusSession[], timeZone: string): Set<DayKey> {
  const days = new Set<DayKey>();
  for (const s of sessions) {
    if (s.status === 'completed' && s.accumulatedActiveMs >= MIN_COUNTED_MS) {
      days.add(toDayKey(s.startedAt, timeZone));
    }
  }
  return days;
}

/** Seria z sesji (okno `streakWindowStartMs`): `activeDays` → `streak`, jak na Dziś i w Statystykach. */
export function streakFor(
  sessions: readonly FocusSession[],
  timeZone: string,
  today: DayKey,
): { length: number; repairUsedThisWeek: boolean } {
  return streak(activeDays(sessions, timeZone), today);
}

/** Okno serii wstecz od „dziś” (dni); wspólne dla nagłówka Dziś i Statystyk. */
export const STREAK_LOOKBACK_DAYS = 60;

/**
 * Początek okna sesji dla `streak`: dzień wcześniej na zapas, bo granica dnia w strefie
 * użytkownika różni się od UTC o < 1 dobę.
 */
export function streakWindowStartMs(today: DayKey): number {
  return Date.parse(`${addDays(today, -(STREAK_LOOKBACK_DAYS + 1))}T00:00:00Z`);
}
