import { createBrowserRouter, type RouteObject } from 'react-router';
import { ErrorScreen } from '@/screens/ErrorScreen';
import { FocusScreen } from '@/screens/FocusScreen';
import { NotesScreen } from '@/screens/NotesScreen';
import { NotFoundScreen } from '@/screens/NotFoundScreen';
import { SettingsPlaceholder } from '@/screens/SettingsPlaceholder';
import { StatsScreen } from '@/screens/StatsScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { AppLayout } from './AppLayout';
import { ROUTES } from './routes';

export { ROUTES };

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <ErrorScreen kind="route" />,
    children: [
      { path: ROUTES.today, element: <TodayScreen /> },
      { path: ROUTES.focus, element: <FocusScreen /> },
      { path: ROUTES.notes, element: <NotesScreen /> },
      { path: ROUTES.stats, element: <StatsScreen /> },
      { path: ROUTES.settings, element: <SettingsPlaceholder /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
