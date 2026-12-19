import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID } from '@/data/schemas';
import { toast } from 'sonner';
import { TodayScreen } from '../TodayScreen';

// czwartek 2026-12-17, 10:00 w Warszawie
const NOW = Date.UTC(2026, 11, 17, 9, 0);
const day = (s: string) => DayKeySchema.parse(s);
let db: RytmDB;
let n = 0;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = createDb(`week-view-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
});
afterEach(async () => {
  toast.dismiss();
  db.close();
  await db.delete();
  vi.useRealTimers();
});

function addTask(title: string, plannedFor: string) {
  return createRepositories(db).tasks.create(
    { title, plannedFor: day(plannedFor), actualMin: 0, done: false, source: 'user' },
    NOW,
  );
}
function addDeadline(title: string, date: string) {
  return createRepositories(db).deadlines.create({ title, date: day(date) }, NOW);
}

function renderWeek() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <>
            <TodayScreen />
            <Toaster />
          </>
        ),
      },
    ],
    { initialEntries: ['/?widok=tydzien'] },
  );
  render(
    <DataProvider db={db}>
      <RouterProvider router={router} />
    </DataProvider>,
  );
}

async function strip() {
  const group = await screen.findByRole('group', { name: 'Dni tygodnia' });
  return within(group).getAllByRole('button');
}

describe('WeekView', () => {
  it('pasek ma 7 dni od poniedziałku, dziś oznaczone aria-current', async () => {
    renderWeek();
    const days = await strip();
    expect(days).toHaveLength(7);
    expect(days[0]?.textContent).toMatch(/pon/i);
    expect(days[0]?.textContent).toContain('14');
    expect(days[6]?.textContent).toContain('20');
    expect(days[3]).toHaveAttribute('aria-current', 'date');
    expect(days[3]).toHaveAttribute('aria-pressed', 'true');
  });

  it('klik w piątek pokazuje jego zadania; „Przesuń na jutro” przenosi na sobotę', async () => {
    await addTask('Zadanie czwartkowe', '2026-12-17');
    const fri = await addTask('Zadanie piątkowe', '2026-12-18');
    renderWeek();
    await screen.findByText('Zadanie czwartkowe');
    expect(screen.queryByText('Zadanie piątkowe')).toBeNull();
    await userEvent.click((await strip())[4] as HTMLElement);
    await screen.findByText('Zadanie piątkowe');
    await userEvent.click(
      screen.getByRole('button', { name: /Przesuń na jutro: Zadanie piątkowe/ }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Zadanie piątkowe')).toBeNull();
    });
    expect((await createRepositories(db).tasks.get(fri.id))?.plannedFor).toBe('2026-12-19');
  });

  it('następny tydzień: od 21; termin z 22. widoczny, z 14. nie', async () => {
    await addDeadline('Termin tego tygodnia', '2026-12-14');
    await addDeadline('Termin przyszły', '2026-12-22');
    renderWeek();
    await screen.findByText(/Termin tego tygodnia/);
    expect(screen.queryByText(/Termin przyszły/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Następny tydzień' }));
    await screen.findByText(/Termin przyszły/);
    expect(screen.queryByText(/Termin tego tygodnia/)).toBeNull();
    expect((await strip())[0]?.textContent).toContain('21');
  });

  it('dodaje termin; pusty tytuł blokuje zapis', async () => {
    renderWeek();
    await userEvent.click(await screen.findByRole('button', { name: 'Dodaj termin' }));
    const dialog = await screen.findByRole('dialog');
    const save = within(dialog).getByRole('button', { name: 'Zapisz' });
    expect(save).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Tytuł'), 'Termin A');
    fireEvent.change(within(dialog).getByLabelText('Data'), { target: { value: '2026-12-19' } });
    expect(save).toBeEnabled();
    await userEvent.click(save);
    await waitFor(async () => {
      const list = await db.deadlines.toArray();
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ title: 'Termin A', date: '2026-12-19' });
    });
  });
});
