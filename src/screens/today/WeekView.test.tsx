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

async function strip(): Promise<HTMLElement[]> {
  const group = await screen.findByRole('group', { name: 'Dni tygodnia' });
  return within(group).getAllByRole('button');
}

function nth(list: HTMLElement[], i: number): HTMLElement {
  const el = list[i];
  if (el === undefined) throw new Error(`brak elementu ${String(i)}`);
  return el;
}

describe('WeekView', () => {
  it('pasek ma 7 dni od poniedziałku, dziś oznaczone aria-current', async () => {
    renderWeek();
    const days = await strip();
    expect(days).toHaveLength(7);
    expect(days[0]?.textContent).toMatch(/poniedziałek, 14 grudnia/i);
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
    await userEvent.click(nth(await strip(), 4));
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

  it('termin z przeszłości ma „minął”', async () => {
    await addDeadline('Termin stary', '2026-12-14');
    renderWeek();
    const row = await screen.findByText(/Termin stary/);
    expect(row.closest('button')).toHaveTextContent('minął');
  });

  it('dzień z niezrobionym zadaniem ma licznik dla czytników; zrobiony nie', async () => {
    await addTask('Zadanie A', '2026-12-17');
    const done = await addTask('Zadanie B', '2026-12-18');
    await createRepositories(db).tasks.update(done.id, { done: true, doneAt: NOW }, NOW);
    renderWeek();
    await screen.findByText('Zadanie A');
    await waitFor(async () => {
      expect(nth(await strip(), 3)).toHaveTextContent('1 do zrobienia');
    });
    expect(nth(await strip(), 4)).not.toHaveTextContent('do zrobienia');
  });

  it('aria-current podąża za dzisiejszą datą (znika w innym tygodniu)', async () => {
    renderWeek();
    await strip();
    await userEvent.click(screen.getByRole('button', { name: 'Następny tydzień' }));
    await waitFor(async () => {
      expect(nth(await strip(), 0)).toHaveTextContent('21 grudnia');
    });
    for (const b of await strip()) expect(b).not.toHaveAttribute('aria-current');
    await userEvent.click(screen.getByRole('button', { name: 'Poprzedni tydzień' }));
    await waitFor(async () => {
      expect(nth(await strip(), 3)).toHaveAttribute('aria-current', 'date');
    });
  });

  it('granica roku: 31.12 → 28.12–03.01, następny tydzień od 04.01', async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 31, 9, 0));
    renderWeek();
    const days = await strip();
    expect(nth(days, 0)).toHaveTextContent('28 grudnia');
    expect(nth(days, 6)).toHaveTextContent('3 stycznia');
    await userEvent.click(screen.getByRole('button', { name: 'Następny tydzień' }));
    await waitFor(async () => {
      expect(nth(await strip(), 0)).toHaveTextContent('4 stycznia');
    });
  });

  it('fokus zostaje na przycisku „Następny tydzień” po kliknięciu', async () => {
    renderWeek();
    await strip();
    const next = screen.getByRole('button', { name: 'Następny tydzień' });
    await userEvent.click(next);
    await waitFor(async () => {
      expect(nth(await strip(), 0)).toHaveTextContent('21 grudnia');
    });
    expect(screen.getByRole('button', { name: 'Następny tydzień' })).toHaveFocus();
  });

  it('„Przesuń na jutro” pokazuje toast z Cofnij, który przywraca dzień', async () => {
    const task = await addTask('Zadanie A', '2026-12-17');
    renderWeek();
    await userEvent.click(
      await screen.findByRole('button', { name: /Przesuń na jutro: Zadanie A/ }),
    );
    await screen.findByText('Przeniesiono zadanie');
    await userEvent.click(screen.getByRole('button', { name: 'Cofnij' }));
    await waitFor(async () => {
      expect((await createRepositories(db).tasks.get(task.id))?.plannedFor).toBe('2026-12-17');
    });
  });

  it('edycja terminu zapisuje zmiany', async () => {
    const d = await addDeadline('Termin A', '2026-12-18');
    renderWeek();
    await userEvent.click(await screen.findByText(/Termin A/));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Tytuł');
    await userEvent.clear(input);
    await userEvent.type(input, 'Termin B');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    await waitFor(async () => {
      expect((await createRepositories(db).deadlines.get(d.id))?.title).toBe('Termin B');
    });
  });

  it('usuwanie terminu wymaga potwierdzenia i ustawia tombstone', async () => {
    const d = await addDeadline('Termin A', '2026-12-18');
    renderWeek();
    await userEvent.click(await screen.findByText(/Termin A/));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń' }));
    const confirm = await screen.findByRole('alertdialog');
    expect((await db.deadlines.get(d.id))?.deletedAt).toBeUndefined();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Usuń' }));
    await waitFor(async () => {
      expect((await db.deadlines.get(d.id))?.deletedAt).toBeDefined();
    });
  });

  it('Cofnij nie nadpisuje późniejszego przesunięcia', async () => {
    const task = await addTask('Zadanie A', '2026-12-18');
    renderWeek();
    await userEvent.click(nth(await strip(), 4));
    await userEvent.click(
      await screen.findByRole('button', { name: /Przesuń na jutro: Zadanie A/ }),
    );
    const firstUndo = await screen.findByRole('button', { name: 'Cofnij' });
    await userEvent.click(nth(await strip(), 5));
    await userEvent.click(
      await screen.findByRole('button', { name: /Przesuń na jutro: Zadanie A/ }),
    );
    await waitFor(async () => {
      expect((await createRepositories(db).tasks.get(task.id))?.plannedFor).toBe('2026-12-20');
    });
    const get = vi.spyOn(db.tasks, 'get');
    await userEvent.click(firstUndo);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith(task.id); // handler faktycznie się wykonał
    });
    await new Promise((r) => setTimeout(r, 100));
    expect((await createRepositories(db).tasks.get(task.id))?.plannedFor).toBe('2026-12-20');
  });

  it('Cofnij po usunięciu zadania nie wywala i zostawia je usunięte', async () => {
    const task = await addTask('Zadanie A', '2026-12-17');
    renderWeek();
    await userEvent.click(
      await screen.findByRole('button', { name: /Przesuń na jutro: Zadanie A/ }),
    );
    const undo = await screen.findByRole('button', { name: 'Cofnij' });
    await createRepositories(db).tasks.remove(task.id, NOW);
    const get = vi.spyOn(db.tasks, 'get');
    await userEvent.click(undo);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith(task.id); // handler faktycznie się wykonał
    });
    await new Promise((r) => setTimeout(r, 100));
    expect((await db.tasks.get(task.id))?.deletedAt).toBeDefined();
    expect((await db.tasks.get(task.id))?.plannedFor).toBe('2026-12-18');
  });
});
