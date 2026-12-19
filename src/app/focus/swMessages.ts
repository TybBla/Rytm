/**
 * Wiadomość z `notify-sw.js` (`rytm:navigate`): kliknięcie powiadomienia, gdy okno jest
 * poza /fokus. Nawigacja w SPA (bez przeładowania): gdy ta karta widziała koniec sesji
 * (`ended`), od razu na jej podsumowanie (`ackEnded` — `FocusScreen` nie przekieruje drugi
 * raz), inaczej na /fokus.
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ROUTES, focusSummaryHref } from '@/app/routes';
import { useFocusActions, useFocusStore } from './store';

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
  const actions = useFocusActions();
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
      const { ended } = useFocusStore.getState();
      if (ended !== null) {
        void navigate(focusSummaryHref(ended.id));
        actions.ackEnded(ended.seq);
        return;
      }
      if (pathname !== ROUTES.focus) void navigate(ROUTES.focus);
    };
    c.addEventListener('message', onMessage);
    return () => {
      c.removeEventListener('message', onMessage);
    };
  }, [container, navigate, pathname, actions]);
}
