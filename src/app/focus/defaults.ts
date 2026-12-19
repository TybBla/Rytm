/**
 * Domyślne (przeglądarkowe) zależności `FocusRuntime`: powiadomienia i dźwięk. Singleton,
 * bo `AudioContext` ma powstać raz i być odblokowany gestem (Ruling 26).
 */
import { i18n } from '@/i18n';
import { browserChime } from './chime';
import type { Chime, Notifier as RuntimeNotifier } from './FocusRuntime';
import { browserNotifierDeps, createNotifier } from './notify';

export const defaultChime: Chime = browserChime();

const notifier = createNotifier(browserNotifierDeps(() => i18n.language));

/** Adapter do `FocusRuntime.Notifier` (teksty z i18n w chwili końca). */
export const defaultNotifier: RuntimeNotifier = {
  sessionEnded: () => {
    void notifier.sessionEnded({
      title: i18n.t('notify.sessionEndTitle'),
      body: i18n.t('notify.sessionEndBody'),
    });
  },
  breakEnded: () => {
    void notifyBreakEnded();
  },
};

/** Koniec przerwy (`FocusRuntime.checkBreak`). */
export function notifyBreakEnded(): Promise<boolean> {
  return notifier.breakEnded({
    title: i18n.t('notify.breakEndTitle'),
    body: i18n.t('notify.breakEndBody'),
  });
}
