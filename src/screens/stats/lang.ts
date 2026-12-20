import type { Lang } from '@/i18n';

/** Język interfejsu z `i18n.language` (wszystko poza „en” to polski). */
export function langOf(language: string): Lang {
  return language === 'en' ? 'en' : 'pl';
}
