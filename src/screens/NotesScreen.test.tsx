import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import type { NoteDoc } from '@/domain/noteDoc';
import { SETTINGS_ID } from '@/data/schemas';
import { initI18n, pl } from '@/i18n';
import { NotesScreen } from './NotesScreen';

const T0 = 1_760_000_000_000;
let db: RytmDB;
let repos: Repositories;
let n = 0;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  await initI18n('pl');
  db = createDb(`notes-screen-test-${String(n++)}`);
  await seedDefaults(db, Date.now(), 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
  repos = createRepositories(db);
});
afterEach(async () => {
  vi.useRealTimers();
  db.close();
  await db.delete();
});

function Loc() {
  const l = useLocation();
  return <output data-testid="loc">{l.pathname + l.search}</output>;
}

function renderAt(url = '/notatki') {
  render(
    <DataProvider db={db}>
      <MemoryRouter initialEntries={[url]}>
        <NotesScreen />
        <Loc />
      </MemoryRouter>
    </DataProvider>,
  );
}

const titles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('link')
    .map((a) => within(a).getAllByText(/./)[0]?.textContent);

describe('NotesScreen', () => {
  it('pusta lista: jeden przycisk „Nowa notatka”, bez wyszukiwarki', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { name: pl.notes.emptyTitle })).toBeVisible();
    expect(screen.getAllByRole('button', { name: pl.notes.new })).toHaveLength(1);
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('„Nowa notatka” prowadzi na /notatki/<id>?nowa=1', async () => {
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: pl.notes.new }));
    expect(screen.getByTestId('loc').textContent).toMatch(/^\/notatki\/[^/?]+\?nowa=1$/);
  });

  it('wiersze od najnowszej zmiany; pusty tytuł → „Bez tytułu”', async () => {
    await repos.notes.create({ title: 'Notatka A' }, T0);
    await repos.notes.create({ title: 'Notatka B' }, T0 + 2000);
    await repos.notes.create({ title: '' }, T0 + 1000);
    renderAt();
    await screen.findAllByRole('listitem');
    expect(titles()).toEqual(['Notatka B', pl.notes.untitled, 'Notatka A']);
    expect(screen.getByText('3 notatki')).toBeInTheDocument();
  });

  it('filtr „Drzewa” zostawia drzewa i zapisuje ?status=drzewo', async () => {
    await repos.notes.create({ title: 'Notatka A', status: 'tree' }, T0);
    await repos.notes.create({ title: 'Notatka B' }, T0 + 1);
    renderAt();
    await screen.findAllByRole('listitem');
    await userEvent.click(screen.getByRole('radio', { name: pl.notes.filter.tree }));
    expect(titles()).toEqual(['Notatka A']);
    expect(screen.getByTestId('loc').textContent).toBe('/notatki?status=drzewo');
    await userEvent.click(screen.getByRole('radio', { name: pl.notes.filterAll }));
    expect(titles()).toHaveLength(2);
    expect(screen.getByTestId('loc').textContent).toBe('/notatki');
  });

  it('wyszukiwanie bez polskich znaków i wielkości liter, ?q= po debounce', async () => {
    await repos.notes.create({ title: 'Łódź' }, T0);
    await repos.notes.create({ title: 'Notatka B' }, T0 + 1);
    renderAt();
    await screen.findAllByRole('listitem');
    await userEvent.type(screen.getByRole('searchbox', { name: pl.notes.search }), 'LODZ');
    await waitFor(() => {
      expect(screen.getByTestId('loc').textContent).toBe('/notatki?q=LODZ');
    });
    expect(titles()).toEqual(['Łódź']);
  });

  it('brak wyników: komunikat, a „Wyczyść wyszukiwanie” czyści q i status', async () => {
    await repos.notes.create({ title: 'Notatka A' }, T0);
    renderAt('/notatki?q=zzz&status=krzew');
    expect(await screen.findByRole('heading', { name: pl.notes.noResults })).toBeVisible();
    expect(screen.queryByRole('list')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: pl.notes.clearSearch }));
    await waitFor(() => {
      expect(screen.getByTestId('loc').textContent).toBe('/notatki');
    });
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(titles()).toEqual(['Notatka A']);
  });

  it('wiersz pokazuje „1 link · 2 linki zwrotne”', async () => {
    const doc = (id: string): NoteDoc => ({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'wikiLink', attrs: { noteId: id } }] }],
    });
    const a = await repos.notes.create({ title: 'Notatka A' }, T0);
    const c = await repos.notes.create({ title: 'Notatka C', doc: doc(a.id) }, T0 + 1);
    await repos.notes.create({ title: 'Notatka D', doc: doc(c.id) }, T0 + 2);
    await repos.notes.create({ title: 'Notatka E', doc: doc(c.id) }, T0 + 3);
    await repos.notes.create({ title: 'Notatka F' }, T0 + 4);
    renderAt();
    await screen.findAllByRole('listitem');
    expect(screen.getByRole('link', { name: /^Notatka C/ })).toHaveTextContent(
      '1 link · 2 linki zwrotne',
    );
    expect(screen.getByRole('link', { name: /^Notatka D/ })).toHaveTextContent('1 link · 0 linków');
    // notatka bez powiązań nie dostaje wiersza z licznikami
    expect(screen.getByRole('link', { name: /^Notatka F/ })).not.toHaveTextContent('·');
  });

  it('bardzo długi tytuł nie psuje wiersza (zawijanie, link do notatki)', async () => {
    const long = 'Długi'.repeat(80);
    const note = await repos.notes.create({ title: long }, T0);
    renderAt();
    const link = await screen.findByRole('link', { name: new RegExp(long.slice(0, 20)) });
    expect(link).toHaveAttribute('href', `/notatki/${note.id}`);
    expect(link.querySelector('.break-words')).not.toBeNull();
  });
});
