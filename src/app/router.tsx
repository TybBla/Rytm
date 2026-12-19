import { lazy, Suspense } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { ErrorScreen } from '@/screens/ErrorScreen';
import { FocusScreen } from '@/screens/FocusScreen';
import { LazyRouteBoundary } from '@/screens/notes/LazyRouteBoundary';
import { RouteLoading } from '@/screens/notes/RouteLoading';
import { NotFoundScreen } from '@/screens/NotFoundScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { StatsScreen } from '@/screens/StatsScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { AppLayout } from './AppLayout';
import { ROUTES } from './routes';

// edytor i druk ciągną TipTapa — osobne chunki (Ruling 30); lista notatek też leniwa
// (budżet głównego chunka ≤ 891 + 25 kB, Task 12)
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
      { path: ROUTES.focus, element: <FocusScreen /> },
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
      { path: ROUTES.stats, element: <StatsScreen /> },
      { path: ROUTES.settings, element: <SettingsScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
