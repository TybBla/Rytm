/**
 * Powiadomienia lokalne (Ruling 18–21) i dźwięk końca (Ruling 26). Wszystkie zależności
 * przeglądarki są wstrzykiwane — testy nie ruszają globali. Zgodę wolno prosić tylko
 * z obsługi kliknięcia (`requestNotificationPermission`); odmowa/brak API → `false`/`unsupported`
 * bez błędów, wtedy zostaje dźwięk i UI.
 */

export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export const NOTIFY_ASKED_KEY = 'rytm.notify.asked';

/** Podzbiór `window` używany tu — pozwala wstrzykiwać atrapy bez rzutowania. */
export interface NotifyWindow {
  Notification?: Pick<typeof Notification, 'permission' | 'requestPermission'> | undefined;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function isPermission(v: unknown): v is Exclude<NotifyPermission, 'unsupported'> {
  return v === 'granted' || v === 'denied' || v === 'default';
}

export function notificationPermission(win: NotifyWindow = globalThis): NotifyPermission {
  if (win.Notification === undefined) return 'unsupported';
  const p: unknown = win.Notification.permission;
  return isPermission(p) ? p : 'unsupported';
}

function defaultStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function notifyAsked(storage: StorageLike | undefined = defaultStorage()): boolean {
  try {
    return storage?.getItem(NOTIFY_ASKED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markNotifyAsked(storage: StorageLike | undefined = defaultStorage()): void {
  try {
    storage?.setItem(NOTIFY_ASKED_KEY, '1');
  } catch {
    // tryb prywatny / pełny storage — pytamy najwyżej drugi raz
  }
}

/**
 * Prosi o zgodę. TYLKO z obsługi kliknięcia (gest). Wyjątek → `'denied'`.
 * `win` wstrzykiwalne w testach.
 */
export async function requestNotificationPermission(
  win: NotifyWindow = globalThis,
  storage: StorageLike | undefined = defaultStorage(),
): Promise<NotifyPermission> {
  if (win.Notification === undefined) return 'unsupported';
  markNotifyAsked(storage);
  try {
    const r: unknown = await win.Notification.requestPermission();
    return isPermission(r) ? r : 'denied';
  } catch {
    return 'denied';
  }
}

/** iOS/iPadOS w zwykłej karcie Safari (nie w PWA z ekranu głównego). */
export function isIosBrowserTab(nav: Navigator): boolean {
  const ios =
    /iPhone|iPad|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (!ios) return false;
  // cast: `standalone` to niestandardowe pole Safari, brak go w lib.dom
  const standalone = (nav as Navigator & { standalone?: boolean }).standalone === true;
  return !standalone;
}

export interface NotifyText {
  title: string;
  body: string;
}

export interface Notifier {
  sessionEnded(text: NotifyText): Promise<boolean>;
  breakEnded(text: NotifyText): Promise<boolean>;
}

export interface NotifierDeps {
  permission: () => NotifyPermission;
  getRegistration: () => Promise<ServiceWorkerRegistration | undefined>;
  NotificationCtor: typeof Notification | undefined;
  lang: () => string;
}

export const NOTIFY_ICON = '/icons/pwa-192x192.png';

export function createNotifier(deps: NotifierDeps): Notifier {
  async function show(tag: string, text: NotifyText): Promise<boolean> {
    if (deps.permission() !== 'granted') return false;
    const options: NotificationOptions = {
      body: text.body,
      tag,
      icon: NOTIFY_ICON,
      lang: deps.lang(),
    };
    try {
      const reg = await deps.getRegistration();
      if (reg !== undefined) {
        await reg.showNotification(text.title, options);
        return true;
      }
      if (deps.NotificationCtor === undefined) return false;
      new deps.NotificationCtor(text.title, options);
      return true;
    } catch {
      return false;
    }
  }
  return {
    sessionEnded: (text) => show('rytm-session-end', text),
    breakEnded: (text) => show('rytm-break-end', text),
  };
}

/** Domyślne zależności przeglądarki (bez błędów, gdy API brak). */
export function browserNotifierDeps(lang: () => string): NotifierDeps {
  return {
    permission: () => notificationPermission(),
    getRegistration: async () => {
      try {
        if (!('serviceWorker' in navigator)) return undefined;
        return await navigator.serviceWorker.getRegistration();
      } catch {
        return undefined;
      }
    },
    NotificationCtor: typeof Notification === 'undefined' ? undefined : Notification,
    lang,
  };
}

/** Widok środowiska dla UI (Ustawienia, karta opt-in z Task 9): wstrzykiwalny w testach. */
export interface NotifyEnv {
  permission(): NotifyPermission;
  /** Tylko z obsługi kliknięcia. */
  request(): Promise<NotifyPermission>;
  iosTab(): boolean;
}

export const browserNotifyEnv: NotifyEnv = {
  permission: () => notificationPermission(),
  request: () => requestNotificationPermission(),
  iosTab: () => typeof navigator !== 'undefined' && isIosBrowserTab(navigator),
};
