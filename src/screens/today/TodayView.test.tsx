import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type Task } from '@/data/schemas';
import { pl } from '@/i18n';
import { TodayScreen } from '../TodayScreen';

// 2026-12-18 10:00 w Warszawie (UTC+1)
const NOW = Date.UTC(2026, 11, 18, 9, 0);
const TODAY = DayKeySchema.parse('2026-12-18');
const EARLIER = DayKeySchema.parse('2026-12-10');
let db: RytmDB;
let n = 0;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = createDb(`today-view-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
});
afterEach(async () => {
  db.close();
  await db.delete();
  vi.useRealTimers();
});

type TaskInput = Parameters<ReturnType<typeof createRepositories>['tasks']['create']>[0];

async function addTask(extra: Partial<TaskInput> = {}): Promise<Task> {
  const repos = createRepositories(db);
  const input: TaskInput = {
    title: 'Zadanie A',
    plannedFor: TODAY,
    actualMin: 0,
    done: false,
    source: 'user',
    ...extra,
  };
  return repos.tasks.create(input, NOW);
}

function Url() {
  const loc = useLocation();
  return <output data-testid="url">{loc.pathname + loc.search}</output>;
}

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <>
            <TodayScreen />
            <Url />
          </>
        ),
      },
    ],
    { initialEntries: [url] },
  );
  render(
    <DataProvider db={db}>
      <RouterProvider router={router} />
    </DataProvider>,
  );
}

describe('TodayView: karta Teraz', () => {
  it('pokazuje zadanie z godziną, pierwszym krokiem i linkiem Start fokusu', async () => {
    const task = await addTask({
      plannedStart: '09:30',
      estimateMin: 50,
      firstStep: 'Otwórz notatkę',
    });
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Zadanie A' })).toBeVisible();
    expect(screen.getByText('09:30–10:20 · 50 min')).toBeVisible();
    expect(screen.getByText('Otwórz notatkę')).toBeVisible();
    expect(screen.getByRole('link', { name: pl.today.startFocus })).toHaveAttribute(
      'href',
      `/fokus?zadanie=${task.id}`,
    );
  });

  it('bez zadań pokazuje „Dodaj zadanie” i nie ma linku Start fokusu', async () => {
    renderAt('/');
    expect(await screen.findByRole('button', { name: pl.today.add })).toBeVisible();
    expect(screen.queryByRole('link', { name: pl.today.startFocus })).toBeNull();
  });

  it('sugestia widoczna bez badania', async () => {
    await addTask({
      plannedStart: '09:30',
      estimateMin: 50,
      suggestedMin: 70,
      suggestionDecision: 'rejected',
    });
    // k z historii: 4 ukończone zadania, actual = 1,4 × szacunek
    const repos = createRepositories(db);
    for (let i = 0; i < 4; i++) {
      const t = await addTask({
        title: `Hist ${String(i)}`,
        plannedFor: EARLIER,
        estimateMin: 50,
        actualMin: 70,
      });
      await repos.tasks.update(t.id, { done: true, doneAt: NOW - (i + 1) * 3_600_000 }, NOW);
    }
    renderAt('/');
    expect(await screen.findByText(/proponuję 70 min/)).toBeVisible();
  });

  it('w fazie A badania nie pokazuje sugestii', async () => {
    await addTask({
      plannedStart: '09:30',
      estimateMin: 50,
      suggestedMin: 70,
      suggestionDecision: 'rejected',
    });
    const repos = createRepositories(db);
    for (let i = 0; i < 4; i++) {
      const t = await addTask({
        title: `Hist ${String(i)}`,
        plannedFor: EARLIER,
        estimateMin: 50,
        actualMin: 70,
      });
      await repos.tasks.update(t.id, { done: true, doneAt: NOW - (i + 1) * 3_600_000 }, NOW);
    }
    await repos.research.create(
      { uploadMode: 'auto', enrolledAt: NOW - 3_600_000, consentAt: NOW - 3_600_000 },
      NOW,
    );
    renderAt('/');
    await screen.findByRole('heading', { name: 'Zadanie A' });
    expect(screen.queryByText(/proponuję/)).toBeNull();
  });
});

describe('TodayView: przełącznik widoku', () => {
  it('?widok=tydzien zaznacza „Tydzień”, kliknięcie „Dziś” ustawia ?widok=dzis', async () => {
    const user = userEvent.setup();
    renderAt('/?widok=tydzien');
    const week = await screen.findByRole('radio', { name: pl.today.modeWeek });
    expect(week).toBeChecked();
    await user.click(screen.getByRole('radio', { name: pl.today.modeToday }));
    await waitFor(() => {
      expect(screen.getByTestId('url')).toHaveTextContent('/?widok=dzis');
    });
  });

  it('błędne ?widok=xyz zaznacza „Dziś”', async () => {
    renderAt('/?widok=xyz');
    expect(await screen.findByRole('radio', { name: pl.today.modeToday })).toBeChecked();
  });
});

describe('TodayView: szczegóły karty', () => {
  it('„Zmień czas” prowadzi do czas=zmien', async () => {
    await addTask({ plannedStart: '09:30', estimateMin: 50 });
    renderAt('/');
    const link = await screen.findByRole('link', { name: pl.today.changeTime });
    expect(link.getAttribute('href')).toContain('czas=zmien');
  });

  it('suggestionDecision „accepted” ukrywa wiersz Sugestia', async () => {
    await addTask({
      plannedStart: '09:30',
      estimateMin: 50,
      suggestedMin: 70,
      suggestionDecision: 'accepted',
    });
    const repos = createRepositories(db);
    for (let i = 0; i < 4; i++) {
      const t = await addTask({
        title: `Hist ${String(i)}`,
        plannedFor: EARLIER,
        estimateMin: 50,
        actualMin: 70,
      });
      await repos.tasks.update(t.id, { done: true, doneAt: NOW - (i + 1) * 3_600_000 }, NOW);
    }
    renderAt('/');
    await screen.findByRole('heading', { name: 'Zadanie A' });
    expect(screen.queryByText(pl.today.suggestion)).toBeNull();
  });

  it('zadanie bez godziny: „Nauka · 50 min”, z godziną bez szacunku: sama godzina', async () => {
    await addTask({ categoryId: 'category-study', estimateMin: 50 });
    renderAt('/');
    expect(await screen.findByText(/Nauka/)).toHaveTextContent('Nauka · 50 min');
  });

  it('z godziną i bez szacunku pokazuje samą godzinę', async () => {
    await addTask({ plannedStart: '09:30' });
    renderAt('/');
    expect(await screen.findByText('09:30')).toBeVisible();
  });
});
