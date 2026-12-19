/**
 * Wiadomość z `notify-sw.js` (`rytm:navigate`): kliknięcie powiadomienia, gdy okno jest
 * poza /fokus. Nawigacja w SPA (bez przeładowania); pomijana, gdy jest zakończona sesja
 * do pokazania (`ended`) — wtedy ekran sam przechodzi na podsumowanie.
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ROUTES } from '@/app/routes';
import { useFocusStore } from './store';

export interface SwContainerLike {
  addEventListener(type: 'message', l: (e: Event) => void): void;
  removeEventListener(type: 'message', l: (e: Event) => void): void;
}

export function isNavigateMessage(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    'type' in data &&
    data.type === 'rytm:navigate' &&
    'to' in data &&
    data.to === '/fokus'
  );
}

export function useServiceWorkerNavigate(container?: SwContainerLike | null): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const c =
      container !== undefined
        ? container
        : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? navigator.serviceWorker
          : null;
    if (c === null) return;
    const onMessage = (e: Event): void => {
      if (!(e instanceof MessageEvent) || !isNavigateMessage(e.data)) return;
      if (useFocusStore.getState().ended !== null) return;
      if (pathname !== ROUTES.focus) void navigate(ROUTES.focus);
    };
    c.addEventListener('message', onMessage);
    return () => {
      c.removeEventListener('message', onMessage);
    };
  }, [container, navigate, pathname]);
}
