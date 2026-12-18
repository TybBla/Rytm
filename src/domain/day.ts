import { TZDate } from '@date-fns/tz';
import { addDays as addDaysFns, format, startOfDay } from 'date-fns';

/** Dzień kalendarzowy w strefie lokalnej użytkownika, format `YYYY-MM-DD`. */
export type DayKey = string & { readonly __day: true };

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMAT = 'yyyy-MM-dd';

/** Type guard: poprawny format `YYYY-MM-DD` i istniejąca data kalendarzowa. */
export function isDayKey(s: string): s is DayKey {
  const m = DAY_KEY_RE.exec(s);
  if (m === null) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  // Dzień 0 następnego miesiąca = ostatni dzień miesiąca `mo`.
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= daysInMonth;
}

function toKey(s: string): DayKey {
  if (!isDayKey(s)) throw new Error(`Niepoprawny klucz dnia: ${s}`);
  return s;
}

function parts(day: DayKey): { y: number; m: number; d: number } {
  // Format gwarantowany przez brand: YYYY-MM-DD.
  return { y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) };
}

/** Dzień (w strefie `timeZone`), do którego należy chwila `epochMs`. */
export function toDayKey(epochMs: number, timeZone: string): DayKey {
  return toKey(format(new TZDate(epochMs, timeZone), FORMAT));
}

function startOfLocalDay(y: number, m: number, d: number, timeZone: string): number {
  // TZDate normalizuje przepełnienie dnia (np. 32 XII → 1 I).
  return startOfDay(new TZDate(y, m - 1, d, timeZone)).getTime();
}

/** Zakres dnia w strefie `timeZone`, półotwarty `[startMs, endMs)`; przy DST 23 h lub 25 h. */
export function dayRange(day: DayKey, timeZone: string): { startMs: number; endMs: number } {
  const { y, m, d } = parts(day);
  return {
    startMs: startOfLocalDay(y, m, d, timeZone),
    endMs: startOfLocalDay(y, m, d + 1, timeZone),
  };
}

/** Przesunięcie o `n` dni kalendarzowych (niezależne od strefy i DST). */
export function addDays(day: DayKey, n: number): DayKey {
  if (!Number.isInteger(n)) throw new Error(`Liczba dni musi być całkowita: ${String(n)}`);
  const { y, m, d } = parts(day);
  return toKey(format(addDaysFns(new TZDate(y, m - 1, d, 'UTC'), n), FORMAT));
}
