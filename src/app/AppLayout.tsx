import { useEffect, useRef } from 'react';
import { matchPath, Outlet, useLocation } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { ActiveSessionBanner } from '@/screens/focus/ActiveSessionBanner';
import { defaultChime, defaultNotifier } from './focus/defaults';
import { FocusRuntime, type FocusRuntimeDeps } from './focus/FocusRuntime';
import { useServiceWorkerNavigate } from './focus/swMessages';
import { useFocusStore } from './focus/store';
import { useActiveSession } from './hooks';
import { prefetchFocus } from './lazy/prefetch';
import { NavBar } from './NavBar';
import { ROUTES } from './routes';
import { UpdatePrompt } from './UpdatePrompt';
import { useTabSwipe } from './useTabSwipe';

/** Stałe `deps`: nowy obiekt przy każdym renderze odmontowywałby silnik (oddanie blokady → UC 3d). */
const RUNTIME_DEPS: FocusRuntimeDeps = { notifier: defaultNotifier, chime: defaultChime };

export function AppLayout() {
  const { pathname } = useLocation();
  const session = useActiveSession();
  const announcement = useFocusStore((s) => s.announcement);
  useServiceWorkerNavigate();
  const mainRef = useRef<HTMLElement>(null);
  // Task 12: przesunięcie palcem między zakładkami (tylko na dokładnych ścieżkach zakładek)
  const swipe = useTabSwipe(mainRef);
  // Ruling 17: chunk ekranu Fokus w tle (bezczynność), żeby start sesji z Dziś nie czekał
  useEffect(() => {
    prefetchFocus();
  }, []);
  // Ruling 24: sesja (także wstrzymana) na /fokus jest pełnoekranowa — bez nawigacji
  // Ruling 27: druk notatki bez nawigacji i banera sesji (FocusRuntime dalej działa)
  const printing = matchPath(ROUTES.notePrint, pathname) !== null;
  const immersive = pathname === ROUTES.focus && session !== null && session !== undefined;
  return (
    <div className="relative z-[1] min-h-dvh">
      <FocusRuntime deps={RUNTIME_DEPS} />
      {!immersive && !printing && <NavBar />}
      <Toaster position="top-center" />
      <UpdatePrompt />
      <main
        ref={mainRef}
        className={cn(
          immersive
            ? // widok sesji sam rysuje pełnoekranowe pole i odstępy 26/24/22 (design)
              undefined
            : printing
              ? 'mx-auto w-full max-w-3xl px-4 pt-6 pb-6'
              : 'mx-auto w-full max-w-3xl px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] ' +
                'min-[840px]:pr-6 min-[840px]:pb-6 min-[840px]:pl-32',
          // poziomy ruch należy do gestu; pion i powiększanie zostają przeglądarce
          swipe.enabled && 'touch-pan-y touch-pinch-zoom',
        )}
      >
        {pathname !== ROUTES.focus && !printing && <ActiveSessionBanner session={session} />}
        <Outlet />
      </main>
      {/* Ruling 27: zawsze zamontowany, więc „Sesja zakończona” nie ginie z widokiem sesji */}
      <div aria-live="polite" className="sr-only">
        {announcement !== null && <span key={announcement.seq}>{announcement.text}</span>}
      </div>
    </div>
  );
}
