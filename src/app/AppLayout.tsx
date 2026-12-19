import { Outlet, useLocation } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { defaultChime, defaultNotifier } from './focus/defaults';
import { FocusRuntime } from './focus/FocusRuntime';
import { useServiceWorkerNavigate } from './focus/swMessages';
import { useActiveSession } from './hooks';
import { NavBar } from './NavBar';
import { ROUTES } from './routes';
import { UpdatePrompt } from './UpdatePrompt';

export function AppLayout() {
  const { pathname } = useLocation();
  const session = useActiveSession();
  useServiceWorkerNavigate();
  // Ruling 24: sesja (także wstrzymana) na /fokus jest pełnoekranowa — bez nawigacji
  const immersive = pathname === ROUTES.focus && session !== null && session !== undefined;
  return (
    <div className="relative z-[1] min-h-dvh">
      <FocusRuntime deps={{ notifier: defaultNotifier, chime: defaultChime }} />
      {!immersive && <NavBar />}
      <Toaster position="top-center" />
      <UpdatePrompt />
      <main
        className={
          'mx-auto w-full max-w-3xl px-4 pt-6 ' +
          (immersive
            ? 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(6.5rem+env(safe-area-inset-bottom))] ' +
              'min-[840px]:pr-6 min-[840px]:pb-6 min-[840px]:pl-32')
        }
      >
        <Outlet />
      </main>
    </div>
  );
}
