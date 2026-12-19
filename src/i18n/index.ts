import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import type { Lang } from './language';
import { pl } from './pl';

export const i18n = i18next.createInstance();

/**
 * Inicjalizuje i18n (zasoby wbudowane). W trybie DEV brak klucza rzuca błąd;
 * testy nie zależą od tego trybu.
 */
export async function initI18n(lang: Lang): Promise<void> {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(lang);
    return;
  }
  await i18n.use(initReactI18next).init({
    resources: { pl: { translation: pl }, en: { translation: en } },
    lng: lang,
    fallbackLng: false,
    saveMissing: false,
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

export { pl, en };
export { resolveLanguage } from './language';
export type { Lang, LanguageSetting } from './language';
