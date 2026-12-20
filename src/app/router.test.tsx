import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { routes } from './router';

// cast: atrapa sesji — tylko `status` czyta AppLayout; null = brak sesji
const state = vi.hoisted(() => ({
  session: null as { status: string } | null | undefined, // cast: atrapa sesji (jw.)
  runtimeMounts: 0,
}));

// UpdatePrompt wymaga DataProvider i rejestracji SW, FocusRuntime — bazy; tu niepotrzebne
vi.mock('./UpdatePrompt', () => ({ UpdatePrompt: () => null }));
// atrapa silnika liczy montowania: błąd chunka ekranu Fokus nie może go odmontować
vi.mock('./focus/FocusRuntime', () => ({
  FocusRuntime: function FocusRuntimeStub() {
    useEffect(() => {
      state.runtimeMounts += 1;
    }, []);
    return null;
  },
}));
// baner sesji czyta ustawienia (DataProvider) — testowany w FocusSessionView.test
vi.mock('@/screens/focus/ActiveSessionBanner', () => ({ ActiveSessionBanner: () => null }));
vi.mock('./hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./hooks')>()),
  useActiveSession: () => state.session,
}));
// ekrany z danymi nie są tu testowane
const focusStub = vi.hoisted(() => () => ({ FocusScreen: () => <p>fokus</p> }));
vi.mock('@/screens/FocusScreen', focusStub);
vi.mock('@/screens/StatsScreen', () => ({ StatsScreen: () => <p>statystyki</p> }));
vi.mock('@/screens/notes/NoteEditorScreen', () => ({
  NoteEditorScreen: () => <p>edytor-zaślepka</p>,
}));
vi.mock('@/screens/notes/NotePrintScreen', () => ({
  NotePrintScreen: () => <p>druk-zaślepka</p>,
}));
vi.mock('@/screens/TodayScreen', () => ({ TodayScreen: () => <p>dziś</p> }));

beforeAll(async () => {
  await initI18n('pl');
});

beforeEach(() => {
  state.session = null;
  state.runtimeMounts = 0;
});

function renderAt(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(<RouterProvider router={router} />);
}

describe('router', () => {
  it('nieznana ścieżka pokazuje 404 z linkiem do „/”', () => {
    renderAt('/nie-ma-tego');
    expect(screen.getByRole('heading', { name: pl.screens.notFound.emptyTitle })).toBeVisible();
    expect(screen.getByRole('link', { name: pl.screens.notFound.emptyAction })).toHaveAttribute(
      'href',
      '/',
    );
  });
});

describe('AppLayout: pełny ekran sesji (Ruling 24)', () => {
  const nav = () => screen.queryByRole('navigation', { name: pl.nav.label });

  it('/fokus bez sesji → nawigacja widoczna', () => {
    renderAt('/fokus');
    expect(nav()).not.toBeNull();
  });

  it('/fokus z sesją running lub paused → bez nawigacji', async () => {
    state.session = { status: 'paused' };
    renderAt('/fokus');
    expect(await screen.findByText('fokus')).toBeVisible();
    expect(nav()).toBeNull();
  });

  it('inny ekran w trakcie sesji → nawigacja widoczna', () => {
    state.session = { status: 'running' };
    renderAt('/');
    expect(nav()).not.toBeNull();
  });
});

/** Świeży moduł routera: `React.lazy` pamięta wynik pierwszego `import()` (także prefetchu). */
async function freshRouter(url: string) {
  vi.resetModules();
  const fresh = await import('./router');
  const router = createMemoryRouter(fresh.routes, { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('leniwe ekrany Fokus i Statystyki (Ruling 17)', () => {
  afterEach(() => {
    vi.doMock('@/screens/FocusScreen', focusStub);
    vi.restoreAllMocks();
  });

  it.each([
    ['/fokus', 'fokus'],
    ['/fokus?sesja=abc', 'fokus'],
    ['/fokus?zadanie=abc', 'fokus'],
    ['/statystyki', 'statystyki'],
  ])('%s: najpierw RouteLoading, potem ekran', async (url, text) => {
    await freshRouter(url);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText(text)).toBeNull();
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('odrzucony chunk Fokusu → „Odśwież”, nawigacja i silnik sesji zostają', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.session = { status: 'running' };
    // odrzucony `import()` chunka (offline bez precache)
    vi.doMock('@/screens/FocusScreen', () => {
      throw new Error('chunk');
    });
    const router = await freshRouter('/');
    expect(state.runtimeMounts).toBe(1);
    await router.navigate('/fokus');
    expect(await screen.findByRole('alert')).toHaveTextContent(pl.common.loadFailed);
    expect(screen.getByRole('button', { name: pl.common.retry })).toBeVisible();
    // pełny ekran sesji bez nawigacji: wyjściem jest link w komunikacie
    expect(screen.queryByRole('navigation', { name: pl.nav.label })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: pl.common.backToToday }));
    expect(await screen.findByText('dziś')).toBeVisible();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('navigation', { name: pl.nav.label })).toBeVisible();
    expect(state.runtimeMounts).toBe(1);
  });
});

describe('trasy notatek', () => {
  const nav = () => screen.queryByRole('navigation', { name: pl.nav.label });

  it('/notatki/abc ładuje leniwy edytor, zakładka Notatki jest aktywna', async () => {
    renderAt('/notatki/abc');
    expect(await screen.findByText('edytor-zaślepka')).toBeVisible();
    expect(screen.getByRole('link', { name: pl.nav.notes })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('/notatki/abc/druk ładuje druk bez nawigacji', async () => {
    renderAt('/notatki/abc/druk');
    expect(await screen.findByText('druk-zaślepka')).toBeVisible();
    expect(nav()).toBeNull();
  });

  it('/notatki/abc/x → 404', () => {
    renderAt('/notatki/abc/x');
    expect(screen.getByRole('heading', { name: pl.screens.notFound.emptyTitle })).toBeVisible();
  });
});

describe('AppLayout: gest przesunięcia (Task 12)', () => {
  const main = () => screen.getByRole('main');

  it('zakładka → touch-action pan-y i pinch-zoom', () => {
    renderAt('/');
    expect(main()).toHaveClass('touch-pan-y', 'touch-pinch-zoom');
  });

  it('podstrona notatki bez gestu', async () => {
    renderAt('/notatki/abc');
    expect(await screen.findByText('edytor-zaślepka')).toBeVisible();
    expect(main()).not.toHaveClass('touch-pan-y');
  });

  it('pełny ekran sesji bez gestu', () => {
    state.session = { status: 'running' };
    renderAt('/fokus');
    expect(main()).not.toHaveClass('touch-pan-y');
  });
});
