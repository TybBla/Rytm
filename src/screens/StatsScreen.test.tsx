import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { DEFAULT_CATEGORY_ID, DayKeySchema, SETTINGS_ID, type FocusSession } from '@/data/schemas';
import { pl } from '@/i18n';
import { StatsScreen } from './StatsScreen';

// środa 2026-12-16 10:30 w Warszawie (UTC+1); poniedziałek tygodnia: 2026-12-14
const NOW = Date.UTC(2026, 11, 16, 9, 30);
const MIN = 60_000;
const DAY = 86_400_000;
let db: RytmDB;
let n = 0;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = createDb(`stats-screen-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
});
afterEach(async () => {
  db.close();
  await db.delete();
  vi.useRealTimers();
});

async function addSession(
  startedAt: number,
  activeMin: number,
  status: FocusSession['status'] = 'completed',
  plannedMin = 25,
): Promise<void> {
  await createRepositories(db).sessions.create(
    {
      deviceId: 'dev-1',
      status,
      plannedMs: plannedMin * MIN,
      accumulatedActiveMs: activeMin * MIN,
      lastResumeEpoch: null,
      lastResumePerf: null,
      startedAt,
      endedAt: startedAt + activeMin * MIN,
      clockSuspect: false,
      distractions: [],
    },
    NOW,
  );
}

async function addDoneTask(
  doneAt: number,
  estimateMin: number,
  actualMin: number,
  categoryId?: string,
) {
  await createRepositories(db).tasks.create(
    {
      title: 'Zadanie A',
      plannedFor: DayKeySchema.parse('2026-12-10'),
      done: true,
      doneAt,
      estimateMin,
      actualMin,
      source: 'user',
      ...(categoryId === undefined ? {} : { categoryId }),
    },
    NOW,
  );
}

function Url() {
  const loc = useLocation();
  return <output data-testid="url">{loc.pathname + loc.search}</output>;
}

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/statystyki',
        element: (
          <>
            <StatsScreen />
            <Url />
          </>
        ),
      },
      { path: '/fokus', element: <p>Ekran Fokus</p> },
    ],
    { initialEntries: [url] },
  );
  return render(
    <DataProvider db={db}>
      <RouterProvider router={router} />
    </DataProvider>,
  );
}

const MON = Date.UTC(2026, 11, 14, 9, 0); // poniedziałek 10:00 w Warszawie

/** Tabela dla czytników powtarza wartości wykresu; tu liczy się widoczny tekst. */
const NO_TABLE = { ignore: 'script, style, table *' };

describe('StatsScreen', () => {
  it('pusta baza → EmptyState z jednym przyciskiem „Zacznij sesję”', async () => {
    renderAt('/statystyki');
    expect(await screen.findByRole('heading', { name: pl.screens.stats.emptyTitle })).toBeVisible();
    const link = screen.getByRole('link', { name: pl.stats.startSession });
    expect(link).toHaveAttribute('href', '/fokus');
    await userEvent.click(link);
    expect(await screen.findByText('Ekran Fokus')).toBeVisible();
  });

  it('suma minut i wyniki sesji tygodnia; nigdy „0 min”', async () => {
    await addSession(MON, 25);
    await addSession(MON + DAY, 2);
    await addSession(MON + 2 * DAY - 3_600_000, 20, 'abandoned');
    renderAt('/statystyki');
    expect(await screen.findByText('47 min', NO_TABLE)).toBeVisible();
    expect(screen.getByText('Ukończone sesje: 2')).toBeVisible();
    expect(screen.getByText('Zakończone wcześniej: 1')).toBeVisible();
    expect(screen.queryByText(/(^|\s)0 min/)).toBeNull();
    expect(screen.getByText(pl.stats.totalThisWeek)).toBeVisible();
  });

  it('poprzedni tydzień z URL: podpis „w tygodniu”, Następny aktywny, Poprzedni wyłączony na najstarszym', async () => {
    await addSession(MON - 7 * DAY, 30);
    renderAt('/statystyki?tydzien=2026-12-07');
    expect(await screen.findByText(/w tygodniu 7–13 gru/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Następny tydzień/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Poprzedni tydzień/ })).toBeDisabled();
  });

  it('nawigacja Następny/Poprzedni zmienia URL', async () => {
    await addSession(MON - 14 * DAY, 30);
    renderAt('/statystyki?tydzien=2026-12-07');
    await userEvent.click(await screen.findByRole('button', { name: /Następny tydzień/ }));
    await waitFor(() => {
      expect(screen.getByTestId('url')).toHaveTextContent('/statystyki?tydzien=2026-12-14');
    });
    expect(screen.getByRole('button', { name: /Następny tydzień/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /Poprzedni tydzień/ }));
    await waitFor(() => {
      expect(screen.getByTestId('url')).toHaveTextContent('/statystyki?tydzien=2026-12-07');
    });
  });

  it('nawigacja zostaje na miejscu: fokus na przycisku i nagłówek nie znikają przy ładowaniu', async () => {
    await addSession(MON - 14 * DAY, 30);
    await addSession(MON, 25);
    renderAt('/statystyki?tydzien=2026-11-30');
    const next = await screen.findByRole('button', { name: /Następny tydzień/ });
    next.focus();
    expect(next).toHaveFocus();
    const heading = screen.getByRole('heading', { level: 1, name: pl.stats.title });
    await userEvent.click(next);
    // bez czekania: stan ładowania nowego tygodnia nie odmontowuje nawigacji
    expect(screen.getByRole('heading', { level: 1, name: pl.stats.title })).toBe(heading);
    expect(screen.getByRole('button', { name: /Następny tydzień/ })).toBe(next);
    await waitFor(() => {
      expect(screen.getByTestId('url')).toHaveTextContent('/statystyki?tydzien=2026-12-07');
    });
    await waitFor(() => {
      expect(screen.getByText(pl.stats.summary.empty)).toBeVisible();
    });
    expect(screen.getByRole('heading', { level: 1, name: pl.stats.title })).toBe(heading);
    expect(document.activeElement).toBe(next);
  });

  it.each(['xyz', '2027-03-01'])('parametr „%s” → bieżący tydzień, URL poprawiony', async (raw) => {
    await addSession(MON, 25);
    renderAt(`/statystyki?tydzien=${raw}`);
    expect(await screen.findByText(pl.stats.totalThisWeek)).toBeVisible();
    await waitFor(() => {
      expect(screen.getByTestId('url')).toHaveTextContent('/statystyki?tydzien=2026-12-14');
    });
    expect(screen.getByRole('button', { name: /Następny tydzień/ })).toBeDisabled();
  });

  it('tydzień bez sesji przy istniejącej historii → tekst zachęty, bez dużej liczby', async () => {
    await addSession(MON - 21 * DAY, 25);
    renderAt('/statystyki');
    expect(await screen.findByText(pl.stats.summary.empty)).toBeVisible();
    expect(screen.queryByText(pl.stats.totalThisWeek)).toBeNull();
    expect(screen.queryByText(/(^|\s)0 min/)).toBeNull();
  });

  describe('faza badania', () => {
    async function enrol(daysAgo: number): Promise<void> {
      await createRepositories(db).research.create(
        { uploadMode: 'file', enrolledAt: NOW - daysAgo * DAY, consentAt: NOW - daysAgo * DAY },
        NOW,
      );
    }

    /** Dane, przy których poza fazą A wypada „szacunki były bliżej” + 5 sesji wcześnie zakończonych. */
    async function seedImprovingEstimates(): Promise<void> {
      await addSession(MON, 25);
      for (let i = 0; i < 5; i++) await addSession(MON - (i + 1) * DAY, 5, 'abandoned');
      for (let i = 0; i < 3; i++) await addDoneTask(MON + i * 3_600_000, 20, 20); // r = 1 w tym tygodniu
      for (let i = 0; i < 3; i++) await addDoneTask(MON - 7 * DAY + i * 3_600_000, 20, 40); // r = 2 wcześniej
    }

    it('dzień 2 (faza A): brak sekcji o szacunkach, minuty i roślina widoczne', async () => {
      await seedImprovingEstimates();
      await enrol(1);
      renderAt('/statystyki');
      expect(await screen.findByText('25 min', NO_TABLE)).toBeVisible();
      expect(screen.queryByText(pl.stats.summary.estimatesImproving)).toBeNull();
      expect(screen.getByText(/Krótsza sesja, np\. 20 min/)).toBeVisible();
      expect(screen.queryByRole('heading', { name: pl.stats.accuracy.title })).toBeNull();
      expect(screen.queryByRole('heading', { name: pl.stats.realism.title })).toBeNull();
      expect(screen.getByRole('heading', { name: pl.stats.plant.title })).toBeVisible();
    });

    it('dzień 4 (faza B): obie sekcje widoczne', async () => {
      await seedImprovingEstimates();
      await enrol(3);
      renderAt('/statystyki');
      expect(await screen.findByRole('heading', { name: pl.stats.accuracy.title })).toBeVisible();
      expect(screen.getByText(pl.stats.summary.estimatesImproving)).toBeVisible();
      expect(screen.getByRole('heading', { name: pl.stats.realism.title })).toBeVisible();
    });
  });

  it('5 z 10 ostatnich sesji zakończonych wcześniej → podpowiedź z „20 min”', async () => {
    for (let i = 0; i < 5; i++) await addSession(MON - (i + 1) * DAY, 5, 'abandoned');
    for (let i = 0; i < 5; i++) await addSession(MON - (i + 8) * DAY, 25);
    renderAt('/statystyki');
    expect(await screen.findByText(/krótsza sesja, np\. 20 min/i)).toBeVisible();
  });

  it('seria liczona od dziś, nie od oglądanego tygodnia', async () => {
    for (const d of [1, 2, 3]) await addSession(NOW - d * DAY, 25);
    await addSession(NOW - 70 * DAY, 25);
    renderAt(`/statystyki?tydzien=${DayKeySchema.parse('2026-10-05')}`);
    expect(await screen.findByText('3 dni z rzędu')).toBeVisible();
  });

  it('zmiana strefy przelicza minuty (poniedziałek 01:00 w Warszawie → niedziela w Nowym Jorku)', async () => {
    const monday0100 = Date.UTC(2026, 11, 14, 0, 0); // 01:00 w Warszawie, 19:00 w NY (niedziela)
    await addSession(monday0100, 30);
    await addSession(monday0100 + DAY, 10);
    const view = renderAt('/statystyki');
    expect(await screen.findByText('40 min', NO_TABLE)).toBeVisible();
    view.unmount();
    await db.settings.update(SETTINGS_ID, { timeZone: 'America/New_York' });
    renderAt('/statystyki');
    expect(await screen.findByText('10 min', NO_TABLE)).toBeVisible();
    expect(screen.queryByText('40 min', NO_TABLE)).toBeNull();
  });

  it('sekcja realizmu jest ukryta, gdy nie ma żadnego ukończonego zadania z szacunkiem', async () => {
    await addSession(MON, 25);
    renderAt('/statystyki');
    expect(await screen.findByRole('heading', { name: pl.stats.accuracy.title })).toBeVisible();
    expect(screen.queryByRole('heading', { name: pl.stats.realism.title })).toBeNull();
  });

  it('zadania bez kategorii, z istniejącej i z usuniętej kategorii w jednym tygodniu', async () => {
    const repos = createRepositories(db);
    const gone = await repos.categories.create(
      { key: 'custom', name: 'Usunięta', color: 'blue', icon: 'book-open' },
      NOW,
    );
    await addDoneTask(MON, 20, 30);
    await addDoneTask(MON + DAY / 2, 20, 30, gone.id);
    await addDoneTask(MON + DAY, 20, 30, DEFAULT_CATEGORY_ID.study);
    await repos.categories.remove(gone.id, NOW);
    renderAt('/statystyki');
    expect(await screen.findByRole('heading', { name: pl.stats.accuracy.title })).toBeVisible();
    // 3 ważne próbki w tygodniu → jest punkt, więc tekst pustego stanu nie pojawia się
    expect(screen.queryByText(pl.stats.accuracy.empty)).toBeNull();
    expect(screen.getByRole('heading', { name: pl.stats.realism.title })).toBeVisible();
  });
});
