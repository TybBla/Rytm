import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type Task } from '@/data/schemas';
import { toast } from 'sonner';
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
  toast.dismiss();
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
            <Toaster />
            <Url />
          </>
        ),
      },
    ],
    { initialEntries: [url] },
  );
  return render(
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

  it('sesja trwa dla innego zadania → „Wróć do sesji” zamiast „Start fokusu”', async () => {
    await addTask({ plannedStart: '09:30', estimateMin: 50 });
    const other = await addTask({ title: 'Inne', plannedStart: '15:00' });
    await createRepositories(db).sessions.start(
      { plannedMs: 25 * 60_000, deviceId: 'dev-x', taskId: other.id },
      NOW,
      0,
    );
    renderAt('/');
    expect(await screen.findByRole('link', { name: pl.today.backToSession })).toHaveAttribute(
      'href',
      '/fokus',
    );
    expect(screen.queryByRole('link', { name: pl.today.startFocus })).toBeNull();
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

  it('zadanie bez godziny w blokach ma tekst dla czytników „bez godziny”', async () => {
    await addTask({ title: 'Zadanie A', plannedStart: '09:30', estimateMin: 50 });
    await addTask({ title: 'Bez godziny', estimateMin: 25 });
    renderAt('/');
    expect(await screen.findByText(pl.today.noTime)).toBeInTheDocument();
  });

  it('z godziną i bez szacunku pokazuje samą godzinę', async () => {
    await addTask({ plannedStart: '09:30' });
    renderAt('/');
    expect(await screen.findByText('09:30')).toBeVisible();
  });
});

describe('TodayView: odhaczanie z cofnięciem', () => {
  it('odhaczenie zadania „Teraz” zapisuje done+doneAt i pokazuje następne; „Cofnij” przywraca', async () => {
    const user = userEvent.setup();
    const a = await addTask({ title: 'Zadanie A', plannedStart: '09:30', estimateMin: 50 });
    await addTask({ title: 'Zadanie B', plannedStart: '12:00', estimateMin: 30 });
    renderAt('/');
    await screen.findByRole('heading', { name: 'Zadanie A' });
    await user.click(screen.getByRole('button', { name: pl.today.done }));
    expect(await screen.findByRole('heading', { name: 'Zadanie B' })).toBeVisible();
    const rec = await db.tasks.get(a.id);
    expect(rec?.done).toBe(true);
    expect(typeof rec?.doneAt).toBe('number');
    await user.click(await screen.findByRole('button', { name: pl.today.undo }));
    await waitFor(async () => {
      const back = await db.tasks.get(a.id);
      expect(back?.done).toBe(false);
      expect(back !== undefined && 'doneAt' in back).toBe(false);
    });
    expect(await screen.findByRole('heading', { name: 'Zadanie A' })).toBeVisible();
  });

  it('po 5 s przycisk „Cofnij” znika, a zadanie zostaje zrobione', async () => {
    // Pełne fałszywe timery zawieszają fake-indexeddb, więc czekamy realnie (toast = 5 s).
    const user = userEvent.setup();
    const a = await addTask({ plannedStart: '09:30', estimateMin: 50 });
    renderAt('/');
    await user.click(await screen.findByRole('button', { name: pl.today.done }));
    expect(await screen.findByRole('button', { name: pl.today.undo })).toBeVisible();
    await waitFor(
      () => {
        expect(screen.queryByRole('button', { name: pl.today.undo })).toBeNull();
      },
      { timeout: 8_000 },
    );
    expect((await db.tasks.get(a.id))?.done).toBe(true);
  }, 15_000);

  it('„Cofnij” po zmianie zadania (ponowne odhaczenie przez inną drogę) nie nadpisuje stanu', async () => {
    const user = userEvent.setup();
    const repos = createRepositories(db);
    const a = await addTask({ plannedStart: '09:30', estimateMin: 50 });
    renderAt('/');
    await user.click(await screen.findByRole('button', { name: pl.today.done }));
    const undo = await screen.findByRole('button', { name: pl.today.undo });
    await repos.tasks.update(a.id, { done: true, doneAt: NOW + 1_000 }, NOW + 1_000);
    await user.click(undo);
    await new Promise((r) => setTimeout(r, 50));
    const rec = await db.tasks.get(a.id);
    expect(rec?.done).toBe(true);
    expect(rec?.doneAt).toBe(NOW + 1_000);
  });
});

describe('TodayView: Następne', () => {
  async function four() {
    await addTask({ title: 'T1', plannedStart: '09:30', estimateMin: 50 });
    await addTask({
      title: 'T2',
      plannedStart: '11:00',
      estimateMin: 30,
      categoryId: 'category-work',
    });
    await addTask({ title: 'T3', plannedStart: '12:00', estimateMin: 30 });
    await addTask({ title: 'T4', plannedStart: '14:00', estimateMin: 45 });
  }

  it('pokazuje 2 bloki, po „Pokaż wszystkie” 4 bez „Teraz” (także zrobione, przekreślone)', async () => {
    const user = userEvent.setup();
    await four();
    const done = await addTask({ title: 'T0', plannedStart: '08:00', estimateMin: 10 });
    await createRepositories(db).tasks.update(done.id, { done: true, doneAt: NOW - 1000 }, NOW);
    renderAt('/');
    const list = await screen.findByRole('list', { name: /Następne/ });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: pl.today.showAll }));
    // zadanie z karty „Teraz” (T1) nie powtarza się na rozwiniętej liście
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('button', { name: pl.today.showLess })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const box = screen.getByRole('checkbox', { name: /T0/ });
    expect(box).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('T0')).toHaveClass('line-through');
  });

  it('nagłówek: liczba bloków i suma czasu', async () => {
    await four();
    renderAt('/');
    expect(await screen.findByText(/3 bloki/)).toHaveTextContent('1 h 45 min');
  });

  it('data-view zależy od settings.listView', async () => {
    await four();
    await db.settings.update(SETTINGS_ID, { listView: 'timeline' });
    renderAt('/');
    expect((await screen.findByRole('list', { name: /Następne/ })).getAttribute('data-view')).toBe(
      'timeline',
    );
  });

  it('domyślnie blocks', async () => {
    await four();
    renderAt('/');
    expect((await screen.findByRole('list', { name: /Następne/ })).getAttribute('data-view')).toBe(
      'blocks',
    );
  });
});

describe('TodayView: Do przeniesienia i termin', () => {
  it('„Do przeniesienia” nie jest na ekranie Dziś, tylko w Tygodniu', async () => {
    await addTask({ title: 'Zadanie A', plannedStart: '09:30', estimateMin: 50 });
    await addTask({ title: 'Stare', plannedFor: DayKeySchema.parse('2026-12-17') });
    renderAt('/');
    await screen.findByRole('heading', { name: 'Zadanie A' });
    expect(screen.queryByRole('button', { name: /Do przeniesienia/ })).toBeNull();
  });

  it('w Tygodniu wiersz „Do przeniesienia” jest nad paskiem dni', async () => {
    await addTask({ title: 'Stare', plannedFor: DayKeySchema.parse('2026-12-17') });
    renderAt('/?widok=tydzien');
    const row = await screen.findByRole('button', { name: /Do przeniesienia \(1\)/ });
    const strip = screen.getByRole('group', { name: pl.week.strip });
    expect(row.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('„Na dziś” przenosi zaległe zadanie i wiersz znika', async () => {
    const user = userEvent.setup();
    await addTask({ title: 'Zadanie A', plannedStart: '09:30', estimateMin: 50 });
    await addTask({
      title: 'Stare',
      plannedFor: DayKeySchema.parse('2026-12-17'),
      estimateMin: 20,
    });
    renderAt('/?widok=tydzien');
    const row = await screen.findByRole('button', { name: /Do przeniesienia \(1\)/ });
    await user.click(row);
    await user.click(screen.getByRole('button', { name: /^Na dziś/ }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Do przeniesienia/ })).toBeNull();
    });
    expect(await screen.findByText('Stare')).toBeVisible();
  });

  it('„Usuń” pyta o potwierdzenie i robi tombstone', async () => {
    const user = userEvent.setup();
    const old = await addTask({ title: 'Stare', plannedFor: DayKeySchema.parse('2026-12-17') });
    renderAt('/?widok=tydzien');
    await user.click(await screen.findByRole('button', { name: /Do przeniesienia/ }));
    await user.click(screen.getByRole('button', { name: /^Usuń: Stare/ }));
    await user.click(await screen.findByRole('button', { name: pl.today.delete }));
    await waitFor(async () => {
      expect((await db.tasks.get(old.id))?.deletedAt).toBeTypeOf('number');
    });
  });

  it('termin za 3 dni pokazuje „za 3 dni”, za 20 dni — brak wiersza', async () => {
    const repos = createRepositories(db);
    await repos.deadlines.create({ title: 'Oddanie', date: DayKeySchema.parse('2026-12-21') }, NOW);
    renderAt('/');
    expect(await screen.findByText(/za 3 dni/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Oddanie/ })).toHaveAttribute(
      'href',
      '/?widok=tydzien',
    );
  });

  it('termin za 20 dni nie jest pokazany', async () => {
    const repos = createRepositories(db);
    await addTask();
    await repos.deadlines.create({ title: 'Daleko', date: DayKeySchema.parse('2027-01-07') }, NOW);
    renderAt('/');
    await screen.findByRole('heading', { name: 'Zadanie A' });
    expect(screen.queryByText(/Daleko/)).toBeNull();
  });
});

describe('TodayView: arkusz zadania', () => {
  it('„Dodaj zadanie” w pustym stanie otwiera arkusz dodawania', async () => {
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: pl.today.add }));
    expect(await screen.findByRole('dialog', { name: pl.taskSheet.titleNew })).toBeVisible();
  });

  it('dotknięcie bloku zadania otwiera edycję z wypełnionym tytułem', async () => {
    await addTask({ title: 'Zadanie A', plannedStart: '11:00', estimateMin: 30 });
    await addTask({ title: 'Zadanie B', plannedStart: '12:00', estimateMin: 30 });
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: /Zadanie B/ }));
    const dialog = await screen.findByRole('dialog', { name: pl.taskSheet.titleEdit });
    expect(within(dialog).getByLabelText(pl.taskSheet.title)).toHaveValue('Zadanie B');
  });
});

describe('TodayView: dzień w całości zrobiony', () => {
  it('pokazuje „Wszystko zrobione” i pozwala dojść do zrobionych zadań', async () => {
    const user = userEvent.setup();
    const t1 = await addTask({ title: 'Zrobione 1', plannedStart: '08:00', estimateMin: 10 });
    await createRepositories(db).tasks.update(t1.id, { done: true, doneAt: NOW - 1000 }, NOW);
    renderAt('/');
    expect(await screen.findByRole('heading', { name: pl.today.allDoneTitle })).toBeVisible();
    expect(screen.queryByText(pl.today.emptyBody)).toBeNull();
    await user.click(screen.getByRole('button', { name: pl.today.showAll }));
    expect(await screen.findByText('Zrobione 1')).toBeVisible();
    expect(screen.getByRole('button', { name: pl.today.showLess })).toBeVisible();
  });
});

describe('TodayView: przesunięcie zaległego z cofnięciem', () => {
  const YESTERDAY = DayKeySchema.parse('2026-12-17');

  it('„Na jutro” pokazuje toast, a „Cofnij” przywraca poprzedni dzień (handler się wykonał)', async () => {
    const user = userEvent.setup();
    const old = await addTask({ title: 'Stare', plannedFor: YESTERDAY });
    renderAt('/?widok=tydzien');
    await user.click(await screen.findByRole('button', { name: /Do przeniesienia/ }));
    await user.click(screen.getByRole('button', { name: /^Na jutro: Stare/ }));
    await waitFor(async () => {
      expect((await db.tasks.get(old.id))?.plannedFor).toBe('2026-12-19');
    });
    const get = vi.spyOn(db.tasks, 'get');
    await user.click(await screen.findByRole('button', { name: pl.today.undo }));
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith(old.id);
    });
    await waitFor(async () => {
      expect((await db.tasks.get(old.id))?.plannedFor).toBe('2026-12-17');
    });
  });
});

describe('TodayView: błędy zapisu i odmontowanie', () => {
  it('błąd zapisu przy odhaczaniu daje toast błędu zamiast nieobsłużonego odrzucenia', async () => {
    const user = userEvent.setup();
    await addTask({ plannedStart: '09:30', estimateMin: 50 });
    renderAt('/');
    const button = await screen.findByRole('button', { name: pl.today.done });
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('quota'));
    await user.click(button);
    expect(await screen.findByText(pl.today.actionError)).toBeVisible();
  });

  it('błąd zapisu przy przenoszeniu daje toast błędu', async () => {
    const user = userEvent.setup();
    await addTask({ title: 'Stare', plannedFor: DayKeySchema.parse('2026-12-17') });
    renderAt('/?widok=tydzien');
    await user.click(await screen.findByRole('button', { name: /Do przeniesienia/ }));
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('quota'));
    await user.click(screen.getByRole('button', { name: /^Na dziś: Stare/ }));
    expect(await screen.findByText(pl.today.actionError)).toBeVisible();
  });

  it('„Cofnij” działa także po odmontowaniu widoku (toast żyje dłużej)', async () => {
    const user = userEvent.setup();
    const a = await addTask({ plannedStart: '09:30', estimateMin: 50 });
    // Toaster w osobnym drzewie, żeby przeżył odmontowanie ekranu
    render(<Toaster />);
    const view = renderAt('/');
    await user.click(await screen.findByRole('button', { name: pl.today.done }));
    await screen.findAllByRole('button', { name: pl.today.undo });
    const get = vi.spyOn(db.tasks, 'get');
    view.unmount();
    const undo = await screen.findByRole('button', { name: pl.today.undo });
    await user.click(undo);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith(a.id);
    });
    await waitFor(async () => {
      expect((await db.tasks.get(a.id))?.done).toBe(false);
    });
  });
});
