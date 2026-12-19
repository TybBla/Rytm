import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createBrowserRouter, createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { NavBar } from './NavBar';

beforeAll(async () => {
  await initI18n('pl');
});

describe('NavBar', () => {
  it('pokazuje 5 linków w kolejności, aktywny tylko bieżący', () => {
    const router = createMemoryRouter([{ path: '*', element: <NavBar /> }], {
      initialEntries: ['/notatki'],
    });
    render(<RouterProvider router={router} />);
    const nav = screen.getByRole('navigation', { name: pl.nav.label });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      pl.nav.today,
      pl.nav.focus,
      pl.nav.notes,
      pl.nav.stats,
      pl.nav.settings,
    ]);
    expect(links.map((l) => l.getAttribute('aria-current'))).toEqual([
      null,
      null,
      'page',
      null,
      null,
    ]);
  });

  it('Dziś jest aktywne tylko na dokładnie „/”', () => {
    const router = createMemoryRouter([{ path: '*', element: <NavBar /> }], {
      initialEntries: ['/fokus'],
    });
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('link', { name: pl.nav.today })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: pl.nav.focus })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('NavBar: animacja przejścia (View Transition)', () => {
  const startViewTransition = vi.fn((cb: () => unknown) => {
    const done = Promise.resolve(cb()).then(() => undefined);
    return {
      finished: done,
      ready: done,
      updateCallbackDone: done,
      skipTransition: () => undefined,
    };
  });

  beforeEach(() => {
    startViewTransition.mockClear();
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startViewTransition,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'startViewTransition');
    delete document.documentElement.dataset['calm'];
    delete document.documentElement.dataset['tabDir'];
    window.history.replaceState(null, '', '/');
  });

  function renderBrowserAt(url: string) {
    window.history.replaceState(null, '', url);
    const router = createBrowserRouter([{ path: '*', element: <NavBar /> }]);
    render(<RouterProvider router={router} />);
    return router;
  }

  it('klik w zakładkę dalej → przejście z kierunkiem „forward”', async () => {
    const router = renderBrowserAt('/notatki');
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: pl.nav.settings }));
    });
    expect(document.documentElement.dataset['tabDir']).toBe('forward');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/ustawienia');
    });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    // kierunek znika po przejściu (300 ms)
    await waitFor(
      () => {
        expect(document.documentElement.dataset['tabDir']).toBeUndefined();
      },
      { timeout: 3000 },
    );
  });

  it('klik w zakładkę wcześniej → „back”; z podstrony do jej zakładki też „back”', async () => {
    const router = renderBrowserAt('/notatki/abc');
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: pl.nav.notes }));
    });
    expect(document.documentElement.dataset['tabDir']).toBe('back');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/notatki');
    });
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: pl.nav.today }));
    });
    expect(document.documentElement.dataset['tabDir']).toBe('back');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(startViewTransition).toHaveBeenCalledTimes(2);
  });

  it('bieżąca zakładka i „Spokojny widok” → bez przejścia', async () => {
    const router = renderBrowserAt('/fokus');
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: pl.nav.focus }));
    });
    expect(startViewTransition).not.toHaveBeenCalled();
    // MutationObserver na `html[data-calm]` przerysowuje pasek bez przejść
    await act(async () => {
      document.documentElement.dataset['calm'] = 'true';
      await Promise.resolve();
    });
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: pl.nav.stats }));
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/statystyki');
    });
    expect(startViewTransition).not.toHaveBeenCalled();
  });
});
