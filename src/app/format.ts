import type { TFunction } from 'i18next';
import type { DayKey } from '@/domain/day';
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
