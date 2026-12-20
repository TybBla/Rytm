import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { LazyRouteBoundary } from './LazyRouteBoundary';

beforeAll(async () => {
  await initI18n('pl');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('LazyRouteBoundary', () => {
  it('odrzucony import: komunikat, nawigacja obok zostaje, przycisk przeładowuje stronę', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload },
    });
    const Broken = lazy(() => Promise.reject(new Error('chunk')));
    try {
      render(
        <MemoryRouter>
          <nav aria-label="nawigacja">menu</nav>
          <LazyRouteBoundary>
            <Suspense fallback={null}>
              <Broken />
            </Suspense>
          </LazyRouteBoundary>
        </MemoryRouter>,
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(pl.common.loadFailed);
      expect(screen.getByRole('navigation', { name: 'nawigacja' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: pl.common.retry }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });

  it('odrzucony import: link „Wróć do Dziś” przechodzi w aplikacji, bez przeładowania', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Broken = lazy(() => Promise.reject(new Error('chunk')));
    render(
      <MemoryRouter initialEntries={['/fokus']}>
        <Routes>
          <Route path="/" element={<p>ekran-dziś</p>} />
          <Route
            path="/fokus"
            element={
              <LazyRouteBoundary>
                <Suspense fallback={null}>
                  <Broken />
                </Suspense>
              </LazyRouteBoundary>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    const back = await screen.findByRole('link', { name: pl.common.backToToday });
    expect(back).toHaveAttribute('href', '/');
    await userEvent.click(back);
    expect(await screen.findByText('ekran-dziś')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('bez błędu renderuje dzieci', () => {
    render(
      <LazyRouteBoundary>
        <p>treść</p>
      </LazyRouteBoundary>,
    );
    expect(screen.getByText('treść')).toBeVisible();
  });
});
