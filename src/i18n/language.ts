export type Lang = 'pl' | 'en';
export type LanguageSetting = Lang | 'system';

/** Rozwiązuje ustawienie języka: `system` → pierwszy obsługiwany język przeglądarki, inaczej en. */
export function resolveLanguage(
  setting: LanguageSetting,
  navigatorLanguages: readonly string[],
): Lang {
  if (setting !== 'system') return setting;
  for (const tag of navigatorLanguages) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'pl') return 'pl';
    if (base === 'en') return 'en';
  }
  return 'en';
}
