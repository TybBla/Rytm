import type { TFunction } from 'i18next';
import type { DayKey } from '@/domain/day';
import { isAccurateRatio } from '@/domain/realism';
import type { Lang } from '@/i18n';

export type PluralCategory = 'one' | 'few' | 'many' | 'other';

/** Dzień jako północ UTC — formatowany w `timeZone: 'UTC'`, więc strefa procesu nie ma wpływu. */
function utcDate(day: DayKey): Date {
  return new Date(
    Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))),
  );
}

function capitalize(s: string, lang: Lang): string {
  return s.charAt(0).toLocaleUpperCase(lang) + s.slice(1);
}

/** „Piątek, 18 grudnia” / „Friday, December 18”. */
export function formatDayHeader(day: DayKey, lang: Lang): string {
  const fmt = new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  return capitalize(fmt.format(utcDate(day)), lang);
}

/** Nazwa dnia tygodnia: `short` („pt.”, „Fri”) lub `narrow` („P”, „F”). */
export function formatWeekday(day: DayKey, lang: Lang, style: 'short' | 'narrow'): string {
  return new Intl.DateTimeFormat(lang, { weekday: style, timeZone: 'UTC' }).format(utcDate(day));
}

/** „50 min”, „1 h”, „1 h 40 min”. */
export function formatMinutes(min: number, t: TFunction): string {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return t('units.min', { n: m });
  if (m === 0) return t('units.h', { n: h });
  return `${t('units.h', { n: h })} ${t('units.min', { n: m })}`;
}

/**
 * Kategoria liczby mnogiej do kluczy `….one/.few/.many/.other` (bez sufiksów i18next,
 * żeby zbiory kluczy PL i EN były identyczne). Kategorie spoza zbioru → `other`.
 */
export function pluralKey(lang: Lang, n: number): PluralCategory {
  const c = new Intl.PluralRules(lang).select(n);
  return c === 'one' || c === 'few' || c === 'many' ? c : 'other';
}

/** „jutro”, „za 3 dni”, „today”… */
export function formatRelativeDay(days: number, lang: Lang): string {
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(days, 'day');
}

/** „14 gru” / „Dec 14” — krótka data dnia (etykieta zakresu tygodnia). */
export function formatDayMonth(day: DayKey, lang: Lang): string {
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    utcDate(day),
  );
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Zegar sesji (Ruling 27): `mm:ss`, od godziny `h:mm:ss`; sekundy zaokrąglane w górę
 * (59,001 s → „01:00”), więc „00:00” pojawia się dopiero na końcu. Ujemne/NaN → „00:00”.
 */
export function formatClock(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${String(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

/** Współczynnik realizmu: „×1,4” / „×1.4” (jedno miejsce po przecinku). */
export function formatRatio(k: number, lang: Lang): string {
  const fmt = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `×${fmt.format(k)}`;
}

/**
 * k do wyświetlenia obok słowa o trafności. Werdykt zostaje na k niezaokrąglonym, więc gdy nie
 * jest „trafnie”, a wartość z 1 miejscem mieści się w [0,9; 1,1], pokazujemy 2 miejsca,
 * zaokrąglone od jedynki (k > 1 w górę, k < 1 w dół): 1,104 → ×1,11, 0,896 → ×0,89.
 */
export function formatRatioVerdict(k: number, lang: Lang): string {
  const oneDecimal = Math.round(k * 10) / 10;
  if (isAccurateRatio(k) || oneDecimal < 0.9 || oneDecimal > 1.1) return formatRatio(k, lang);
  const hundredths = k > 1 ? Math.ceil(k * 100 - 1e-9) : Math.floor(k * 100 + 1e-9);
  const fmt = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `×${fmt.format(hundredths / 100)}`;
}

/** Zakres tygodnia: „8–14 gru” / „Dec 8–14”, a przy przejściu miesiąca „28 gru – 3 sty”. */
export function formatWeekRange(first: DayKey, last: DayKey, lang: Lang): string {
  if (first.slice(0, 7) === last.slice(0, 7)) {
    // pl: „7–13 gru” (dzień, miesiąc na końcu); en: „Dec 7–13” (miesiąc przed dniem)
    return lang === 'en'
      ? `${formatDayMonth(first, lang)}–${String(Number(last.slice(8, 10)))}`
      : `${String(Number(first.slice(8, 10)))}–${formatDayMonth(last, lang)}`;
  }
  return `${formatDayMonth(first, lang)} – ${formatDayMonth(last, lang)}`;
}
