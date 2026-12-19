import { resolveLanguage, type Lang } from '@/i18n';
import type { Settings } from '@/data/schemas';

/**
 * Nakłada ustawienia globalne na dokument: `lang`, `data-text-scale`, `data-calm`.
 * Zwraca rozwiązany język, który wywołujący przekazuje do `i18n.changeLanguage`.
 */
export function applySettingsToDocument(
  s: Pick<Settings, 'language' | 'textScale' | 'calmView'>,
  doc: Document,
  navigatorLanguages: readonly string[],
): Lang {
  const lang = resolveLanguage(s.language, navigatorLanguages);
  const root = doc.documentElement;
  root.lang = lang;
  root.dataset['textScale'] = s.textScale;
  root.dataset['calm'] = String(s.calmView);
  return lang;
}
