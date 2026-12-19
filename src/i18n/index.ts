import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import type { Lang } from './language';
import { pl } from './pl';

export const i18n = i18next.createInstance();

let initPromise: Promise<unknown> | undefined;

/**
 * Inicjalizuje i18n (zasoby wbudowane). Init uruchamia się raz — równoległe
 * wywołania czekają na ten sam init, a wygrywa język z ostatniego wywołania.
 * W trybie DEV brak klucza rzuca błąd; testy nie zależą od tego trybu.
 */
export async function initI18n(lang: Lang): Promise<void> {
  if (initPromise === undefined) {
    initPromise = i18n.use(initReactI18next).init({
      resources: { pl: { translation: pl }, en: { translation: en } },
      lng: lang,
      fallbackLng: false,
      initAsync: false,
      interpolation: { escapeValue: false },
      ...(import.meta.env.DEV
        ? {
            saveMissing: true,
            missingKeyHandler: (_lngs: readonly string[], _ns: string, key: string): void => {
              throw new Error(`Brak klucza i18n: ${key}`);
            },
          }
        : {}),
    });
  }
  await initPromise;
  if (i18n.language !== lang) await i18n.changeLanguage(lang);
}

export { pl, en };
export { resolveLanguage } from './language';
export type { Lang, LanguageSetting } from './language';
