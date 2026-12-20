import { lazy, Suspense } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { ErrorScreen } from '@/screens/ErrorScreen';
import { NotFoundScreen } from '@/screens/NotFoundScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { AppLayout } from './AppLayout';
import { LazyRouteBoundary } from './lazy/LazyRouteBoundary';
import { loadFocusScreen } from './lazy/prefetch';
import { RouteLoading } from './lazy/RouteLoading';
import { ROUTES } from './routes';

// edytor i druk ciągną TipTapa — osobne chunki (Ruling 30); lista notatek też leniwa
// (budżet głównego chunka ≤ 891 + 25 kB, Task 12)
// Ustawienia (kopia zapasowa, import, tryb badania) też leniwe — zapas budżetu na Task 6–11.
// Plan 1f, Ruling 17: Statystyki (Recharts) i ekran Fokus leniwe. Silnik sesji (FocusRuntime),
// baner sesji i blokada kart zostają w AppLayout (eager) — sesja trwa bez chunka Fokusu.
// Chunk Fokusu pobiera wcześniej `prefetchFocus()` (AppLayout), tym samym `loadFocusScreen`.
const FocusScreen = lazy(() => loadFocusScreen().then((m) => ({ default: m.FocusScreen })));
const StatsScreen = lazy(() =>
  import('@/screens/StatsScreen').then((m) => ({ default: m.StatsScreen })),
);
const SettingsScreen = lazy(() =>
  import('@/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);
const NotesScreen = lazy(() =>
  import('@/screens/NotesScreen').then((m) => ({ default: m.NotesScreen })),
);
const NoteEditorScreen = lazy(() =>
  import('@/screens/notes/NoteEditorScreen').then((m) => ({ default: m.NoteEditorScreen })),
);
const NotePrintScreen = lazy(() =>
  import('@/screens/notes/NotePrintScreen').then((m) => ({ default: m.NotePrintScreen })),
);

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <ErrorScreen kind="route" />,
    children: [
      { path: ROUTES.today, element: <TodayScreen /> },
      {
        path: ROUTES.focus,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <FocusScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      {
        path: ROUTES.notes,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <NotesScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      {
        path: ROUTES.note,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <NoteEditorScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      {
        path: ROUTES.notePrint,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <NotePrintScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      {
        path: ROUTES.stats,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <StatsScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      {
        path: ROUTES.settings,
        element: (
          <LazyRouteBoundary>
            <Suspense fallback={<RouteLoading />}>
              <SettingsScreen />
            </Suspense>
          </LazyRouteBoundary>
        ),
      },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
