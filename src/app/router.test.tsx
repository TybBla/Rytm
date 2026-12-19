import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { routes } from './router';

// UpdatePrompt wymaga DataProvider i rejestracji SW — tu niepotrzebne
vi.mock('./UpdatePrompt', () => ({ UpdatePrompt: () => null }));

beforeAll(async () => {
  await initI18n('pl');
});

describe('router', () => {
  it('nieznana ścieżka pokazuje 404 z linkiem do „/”', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/nie-ma-tego'] });
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('heading', { name: pl.screens.notFound.emptyTitle })).toBeVisible();
    expect(screen.getByRole('link', { name: pl.screens.notFound.emptyAction })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
