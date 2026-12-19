import 'fake-indexeddb/auto';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { resetFocusStore, setFocusView, useFocusStore } from '@/app/focus/store';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { SETTINGS_ID } from '@/data/schemas';
import { FocusScreen } from './FocusScreen';

let db: RytmDB;
let n = 0;

beforeEach(async () => {
  resetFocusStore();
  db = createDb(`focus-screen-test-${String(n++)}`);
  await seedDefaults(db, Date.now(), 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
});
afterEach(async () => {
  db.close();
  await db.delete();
});

function Loc() {
  const l = useLocation();
  return <output data-testid="loc">{l.pathname + l.search}</output>;
}

function renderAt(url: string) {
  render(
    <DataProvider db={db}>
      <MemoryRouter initialEntries={[url]}>
        <FocusScreen />
        <Loc />
      </MemoryRouter>
    </DataProvider>,
  );
}

describe('FocusScreen', () => {
  it('aktywna sesja: czyści ?zadanie i ?czas z adresu', async () => {
    await createRepositories(db).sessions.start(
      { plannedMs: 25 * 60_000, deviceId: 'd' },
      Date.now(),
      0,
    );
    renderAt('/fokus?zadanie=abc&czas=zmien');
    await waitFor(() => {
      expect(screen.getByTestId('loc')).toHaveTextContent(/^\/fokus$/);
    });
  });

  it('aktywna sesja: zachowuje ?sesja', async () => {
    await createRepositories(db).sessions.start(
      { plannedMs: 25 * 60_000, deviceId: 'd' },
      Date.now(),
      0,
    );
    renderAt('/fokus?zadanie=abc&sesja=xyz');
    await waitFor(() => {
      expect(screen.getByTestId('loc')).toHaveTextContent('/fokus?sesja=xyz');
    });
  });

  it('bez sesji: parametry zostają, widać ustawienie', async () => {
    renderAt('/fokus?zadanie=abc');
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('/fokus?zadanie=abc');
  });

  it('nieznane ?sesja: zwykły wybór (ustawienie), nie zastępczy ekran', async () => {
    renderAt('/fokus?sesja=nie-ma-takiej');
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('?sesja zakończonej sesji: podsumowanie (zastępczo)', async () => {
    const repos = createRepositories(db);
    const { session } = await repos.sessions.start(
      { plannedMs: 25 * 60_000, deviceId: 'd' },
      Date.now(),
      0,
    );
    await repos.sessions.end(
      session.id,
      { ...session, status: 'abandoned', endedAt: Date.now(), lastResumeEpoch: null },
      Date.now(),
      session,
    );
    renderAt(`/fokus?sesja=${session.id}`);
    expect(await screen.findByText('Tu zacznie się sesja')).toBeInTheDocument();
  });

  it('?sesja trwającej sesji: widok sesji', async () => {
    const { session } = await createRepositories(db).sessions.start(
      { plannedMs: 25 * 60_000, deviceId: 'd' },
      Date.now(),
      0,
    );
    renderAt(`/fokus?sesja=${session.id}`);
    expect(await screen.findByRole('timer')).toBeInTheDocument();
  });

  it('zdarzenie ended → podsumowanie i ack', async () => {
    renderAt('/fokus');
    await screen.findByRole('button', { name: 'Start' });
    act(() => {
      setFocusView({ ended: { id: 'abc', seq: 7 } });
    });
    await waitFor(() => {
      expect(screen.getByTestId('loc')).toHaveTextContent('/fokus?sesja=abc');
    });
    expect(useFocusStore.getState().ended).toBeNull();
  });
});
