import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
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
