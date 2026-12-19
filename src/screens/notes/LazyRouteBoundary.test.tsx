import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy, Suspense } from 'react';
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
        <div>
          <nav aria-label="nawigacja">menu</nav>
          <LazyRouteBoundary>
            <Suspense fallback={null}>
              <Broken />
            </Suspense>
          </LazyRouteBoundary>
        </div>,
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(pl.notes.loadFailed);
      expect(screen.getByRole('navigation', { name: 'nawigacja' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: pl.notes.retry }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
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
