import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { routes } from './router';

// cast: atrapa sesji — tylko `status` czyta AppLayout; null = brak sesji
const state = vi.hoisted(() => ({ session: null as { status: string } | null | undefined }));

// UpdatePrompt wymaga DataProvider i rejestracji SW, FocusRuntime — bazy; tu niepotrzebne
vi.mock('./UpdatePrompt', () => ({ UpdatePrompt: () => null }));
vi.mock('./focus/FocusRuntime', () => ({ FocusRuntime: () => null }));
// baner sesji czyta ustawienia (DataProvider) — testowany w FocusSessionView.test
vi.mock('@/screens/focus/ActiveSessionBanner', () => ({ ActiveSessionBanner: () => null }));
vi.mock('./hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./hooks')>()),
  useActiveSession: () => state.session,
}));
// ekrany z danymi nie są tu testowane
vi.mock('@/screens/FocusScreen', () => ({ FocusScreen: () => <p>fokus</p> }));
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

  it('/fokus z sesją running lub paused → bez nawigacji', () => {
    state.session = { status: 'paused' };
    renderAt('/fokus');
    expect(screen.getByText('fokus')).toBeVisible();
    expect(nav()).toBeNull();
  });

  it('inny ekran w trakcie sesji → nawigacja widoczna', () => {
    state.session = { status: 'running' };
    renderAt('/');
    expect(nav()).not.toBeNull();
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
