import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n, pl } from '@/i18n';
import { routes } from './router';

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
