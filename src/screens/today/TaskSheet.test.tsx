import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { toast } from 'sonner';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type Task } from '@/data/schemas';
import { addDays } from '@/domain/day';
import { pl } from '@/i18n';
import { TaskSheet } from './TaskSheet';

// 2026-12-18 10:00 w Warszawie (UTC+1)
const NOW = Date.UTC(2026, 11, 18, 9, 0);
const TODAY = DayKeySchema.parse('2026-12-18');
let db: RytmDB;
let n = 0;

type TaskInput = Parameters<ReturnType<typeof createRepositories>['tasks']['create']>[0];

async function seedHistory(count: number): Promise<void> {
  const repos = createRepositories(db);
  for (let i = 0; i < count; i++) {
    await repos.tasks.create(
      {
        title: `Historia ${String(i)}`,
        done: true,
        doneAt: NOW - (i + 1) * 3_600_000,
        estimateMin: 20,
        actualMin: 28,
        source: 'user',
      } satisfies TaskInput,
      NOW,
    );
  }
}

async function liveTasks(): Promise<Task[]> {
  return (await db.tasks.toArray()).filter((t) => !t.title.startsWith('Historia'));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = createDb(`task-sheet-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
});
afterEach(async () => {
  toast.dismiss();
  db.close();
  await db.delete();
  vi.useRealTimers();
});

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function renderSheet(task?: Task) {
  const onOpenChange = vi.fn();
  render(
    <DataProvider db={db}>
      <MemoryRouter>
        <TaskSheet
          open
          onOpenChange={onOpenChange}
          defaultDay={TODAY}
          {...(task ? { task } : {})}
        />
        <Toaster />
        <Where />
      </MemoryRouter>
    </DataProvider>,
  );
  return onOpenChange;
}

const saveBtn = () => screen.getByRole('button', { name: pl.taskSheet.save });

describe('TaskSheet: tworzenie', () => {
  it('fokusuje tytuł; Zapisz wyłączony dla pustego tytułu i samych spacji', async () => {
    const user = userEvent.setup();
    renderSheet();
    const title = await screen.findByLabelText(pl.taskSheet.title);
    expect(title).toHaveFocus();
    expect(saveBtn()).toBeDisabled();
    await user.type(title, '   ');
    expect(saveBtn()).toBeDisabled();
  });

  it('przyjęta sugestia: estimateMin 65, decyzja accepted', async () => {
    await seedHistory(3);
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    await user.click(await screen.findByRole('button', { name: pl.taskSheet.accept }));
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({
      title: 'Zadanie A',
      estimateInitialMin: 45,
      estimateMin: 65,
      suggestedMin: 65,
      suggestionDecision: 'accepted',
      plannedFor: TODAY,
      done: false,
      source: 'user',
    });
  });

  it('bez „Przyjmij”: estimateMin 45, rejected, suggestedMin 65', async () => {
    await seedHistory(3);
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    expect(await screen.findByText(/Zwykle potrzebujesz ×1,4 — proponuję 65 min/)).toBeVisible();
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({
      estimateMin: 45,
      suggestedMin: 65,
      suggestionDecision: 'rejected',
    });
  });

  it('faza A badania: sugestia niewidoczna, ale zapisana jako none', async () => {
    await seedHistory(3);
    await createRepositories(db).research.create(
      { uploadMode: 'auto', enrolledAt: NOW, consentAt: NOW },
      NOW,
    );
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    expect(screen.queryByText(/proponuję/)).toBeNull();
    expect(screen.queryByRole('button', { name: pl.taskSheet.accept })).toBeNull();
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({
      estimateMin: 45,
      suggestedMin: 65,
      suggestionDecision: 'none',
    });
  });

  it('za mało historii: brak sugestii, none bez suggestedMin', async () => {
    await seedHistory(2);
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    expect(screen.queryByText(/proponuję/)).toBeNull();
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({ estimateMin: 45, suggestionDecision: 'none' });
    expect(rec && 'suggestedMin' in rec).toBe(false);
  });

  it('jutro + godzina 14:00', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: pl.taskSheet.tomorrow }));
    fireEvent.change(screen.getByLabelText(pl.taskSheet.time), { target: { value: '14:00' } });
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({ plannedFor: addDays(TODAY, 1), plannedStart: '14:00' });
  });

  it('własny czas poza zakresem: komunikat i brak zapisu', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: pl.taskSheet.custom }));
    await user.type(screen.getByLabelText(pl.taskSheet.custom), '700');
    expect(await screen.findByText(pl.taskSheet.customRange)).toBeVisible();
    await user.click(saveBtn());
    expect(await liveTasks()).toHaveLength(0);
  });
});

describe('TaskSheet: edycja', () => {
  async function seedTask(extra: Partial<TaskInput> = {}): Promise<Task> {
    return createRepositories(db).tasks.create(
      {
        title: 'Zadanie B',
        plannedFor: TODAY,
        plannedStart: '09:30',
        estimateMin: 25,
        estimateInitialMin: 25,
        suggestionDecision: 'none',
        actualMin: 0,
        done: false,
        source: 'user',
        ...extra,
      },
      NOW,
    );
  }

  it('wypełnia pola; wyczyszczenie godziny usuwa klucz', async () => {
    const task = await seedTask();
    const user = userEvent.setup();
    renderSheet(task);
    expect(await screen.findByLabelText(pl.taskSheet.title)).toHaveValue('Zadanie B');
    expect(screen.getByLabelText(pl.taskSheet.time)).toHaveValue('09:30');
    expect(screen.getByRole('radio', { name: '25 min' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: pl.taskSheet.clearTime }));
    await user.click(saveBtn());
    await waitFor(async () => {
      const rec = await db.tasks.get(task.id);
      expect(rec && 'plannedStart' in rec).toBe(false);
    });
    const rec = await db.tasks.get(task.id);
    expect(rec).toMatchObject({ estimateInitialMin: 25, estimateMin: 25 });
  });

  it('edycja zachowuje estimateInitialMin, zmienia estimateMin', async () => {
    const task = await seedTask();
    const user = userEvent.setup();
    renderSheet(task);
    await screen.findByLabelText(pl.taskSheet.title);
    await user.click(screen.getByRole('radio', { name: '60 min' }));
    await user.click(saveBtn());
    await waitFor(async () => {
      expect((await db.tasks.get(task.id))?.estimateMin).toBe(60);
    });
    expect((await db.tasks.get(task.id))?.estimateInitialMin).toBe(25);
  });

  it('zadanie bez szacunku dostaje go później: sugestia i decyzja jak przy tworzeniu', async () => {
    await seedHistory(3);
    const task = await createRepositories(db).tasks.create(
      { title: 'Zadanie C', plannedFor: TODAY, actualMin: 0, done: false, source: 'user' },
      NOW,
    );
    const user = userEvent.setup();
    renderSheet(task);
    await screen.findByLabelText(pl.taskSheet.title);
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    expect(await screen.findByText(/proponuję 65 min/)).toBeVisible();
    await user.click(saveBtn());
    await waitFor(async () => {
      expect((await db.tasks.get(task.id))?.suggestionDecision).toBe('rejected');
    });
    expect(await db.tasks.get(task.id)).toMatchObject({
      estimateInitialMin: 45,
      estimateMin: 45,
      suggestedMin: 65,
    });
  });

  it('Usuń → potwierdzenie → tombstone', async () => {
    const task = await seedTask();
    const user = userEvent.setup();
    const onOpenChange = renderSheet(task);
    await user.click(await screen.findByRole('button', { name: pl.taskSheet.delete }));
    await user.click(await screen.findByRole('button', { name: pl.today.delete }));
    await waitFor(async () => {
      expect((await db.tasks.get(task.id))?.deletedAt).toBeDefined();
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

function Harness({ task }: { task: Task }) {
  const [state, setState] = useState<{ open: boolean; task?: Task }>({ open: false });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setState({ open: true, task });
        }}
      >
        opener-edit
      </button>
      <button
        type="button"
        onClick={() => {
          setState({ open: true });
        }}
      >
        opener-add
      </button>
      <TaskSheet
        open={state.open}
        onOpenChange={(open) => {
          setState((x) => ({ ...x, open }));
        }}
        defaultDay={TODAY}
        {...(state.task === undefined ? {} : { task: state.task })}
      />
    </>
  );
}

describe('TaskSheet: fokus, podwójny zapis, drobne', () => {
  it('Escape oddaje fokus elementowi otwierającemu', async () => {
    const task = await createRepositories(db).tasks.create(
      { title: 'Zadanie B', plannedFor: TODAY, actualMin: 0, done: false, source: 'user' },
      NOW,
    );
    const user = userEvent.setup();
    render(
      <DataProvider db={db}>
        <MemoryRouter>
          <Harness task={task} />
        </MemoryRouter>
      </DataProvider>,
    );
    const opener = await screen.findByRole('button', { name: 'opener-add' });
    await user.click(opener);
    expect(await screen.findByLabelText(pl.taskSheet.title)).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });

  it('dodawanie po edycji otwiera pusty formularz', async () => {
    const task = await createRepositories(db).tasks.create(
      { title: 'Zadanie B', plannedFor: TODAY, actualMin: 0, done: false, source: 'user' },
      NOW,
    );
    const user = userEvent.setup();
    render(
      <DataProvider db={db}>
        <MemoryRouter>
          <Harness task={task} />
        </MemoryRouter>
      </DataProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'opener-edit' }));
    expect(await screen.findByLabelText(pl.taskSheet.title)).toHaveValue('Zadanie B');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.click(screen.getByRole('button', { name: 'opener-add' }));
    expect(await screen.findByLabelText(pl.taskSheet.title)).toHaveValue('');
  });

  it('podwójne wysłanie w jednym ticku tworzy jedno zadanie', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await waitFor(() => {
      expect(saveBtn()).toBeEnabled();
    });
    const form = saveBtn().closest('form');
    if (form === null) throw new Error('brak formularza');
    // oba wysłania w jednym `act` (jeden tick)
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(await liveTasks()).toHaveLength(1);
  });

  it('po udanym zapisie (arkusz jeszcze zamontowany) kolejne wysłanie nie tworzy duplikatu', async () => {
    const user = userEvent.setup();
    const onOpenChange = renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await waitFor(() => {
      expect(saveBtn()).toBeEnabled();
    });
    const form = saveBtn().closest('form');
    if (form === null) throw new Error('brak formularza');
    fireEvent.submit(form);
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    // arkusz w teście zostaje otwarty (mock), jak w animacji zamykania
    fireEvent.submit(form);
    await user.keyboard('{Enter}');
    await new Promise((r) => setTimeout(r, 100));
    expect(await liveTasks()).toHaveLength(1);
  });

  it('przyjęcie, potem zmiana czasu → rejected', async () => {
    await seedHistory(3);
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: '45 min' }));
    await user.click(await screen.findByRole('button', { name: pl.taskSheet.accept }));
    await user.click(screen.getByRole('radio', { name: '60 min' }));
    await user.click(saveBtn());
    await waitFor(async () => {
      expect(await liveTasks()).toHaveLength(1);
    });
    const [rec] = await liveTasks();
    expect(rec).toMatchObject({ estimateMin: 60, suggestionDecision: 'rejected' });
  });

  it('Własny puste lub 0: Zapisz wyłączony i widać podpowiedź', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.type(await screen.findByLabelText(pl.taskSheet.title), 'Zadanie A');
    await user.click(screen.getByRole('radio', { name: pl.taskSheet.custom }));
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText(pl.taskSheet.customRange)).toBeVisible();
    await user.type(screen.getByLabelText(pl.taskSheet.custom), '0');
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByLabelText(pl.taskSheet.custom)).toHaveAccessibleDescription(
      pl.taskSheet.customRange,
    );
  });

  it('„Bez kategorii” to chip zaznaczony domyślnie', async () => {
    const user = userEvent.setup();
    renderSheet();
    const none = await screen.findByRole('radio', { name: pl.taskSheet.noCategory });
    expect(none).toBeChecked();
    await user.click(await screen.findByRole('radio', { name: pl.categories.study }));
    expect(none).not.toBeChecked();
  });
});

describe('TaskSheet: nowa notatka z zadania', () => {
  const seed = (title: string): Promise<Task> =>
    createRepositories(db).tasks.create(
      { title, plannedFor: TODAY, actualMin: 0, done: false, source: 'user' },
      NOW,
    );

  it('edycja: tworzy notatkę o tytule zadania, zamyka arkusz i przechodzi do edytora', async () => {
    const task = await seed('Zadanie A');
    const user = userEvent.setup();
    const onOpenChange = renderSheet(task);
    await user.click(await screen.findByRole('button', { name: pl.taskSheet.newNote }));
    await waitFor(async () => {
      expect(await db.notes.count()).toBe(1);
    });
    const [note] = await db.notes.toArray();
    expect(note?.title).toBe('Zadanie A');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('where')).toHaveTextContent(`/notatki/${note?.id ?? ''}`);
  });

  describe('zadanie bez plannedFor (Ruling 29a)', () => {
    const seedUnplanned = (): Promise<Task> =>
      createRepositories(db).tasks.create(
        { title: 'Zadanie A', actualMin: 0, done: false, source: 'user' },
        NOW,
      );

    it('„Nowa notatka” jest aktywna, a zadanie zostaje bez plannedFor', async () => {
      const task = await seedUnplanned();
      const user = userEvent.setup();
      renderSheet(task);
      const btn = await screen.findByRole('button', { name: pl.taskSheet.newNote });
      expect(btn).toBeEnabled();
      await user.click(btn);
      await waitFor(async () => {
        expect(await db.notes.count()).toBe(1);
      });
      const [note] = await db.notes.toArray();
      expect(note?.title).toBe('Zadanie A');
      const rec = await db.tasks.get(task.id);
      expect(rec?.plannedFor).toBeUndefined();
    });

    it('zmiana tytułu bez ruszania dnia nie planuje zadania na dziś', async () => {
      const task = await seedUnplanned();
      const user = userEvent.setup();
      renderSheet(task);
      const title = await screen.findByLabelText(pl.taskSheet.title);
      await user.type(title, ' 2');
      await user.click(saveBtn());
      await waitFor(async () => {
        expect((await db.tasks.get(task.id))?.title).toBe('Zadanie A 2');
      });
      expect((await db.tasks.get(task.id))?.plannedFor).toBeUndefined();
    });

    it('zmiana dnia na jutro + Zapisz ustawia plannedFor', async () => {
      const task = await seedUnplanned();
      const user = userEvent.setup();
      renderSheet(task);
      await user.click(await screen.findByRole('radio', { name: pl.taskSheet.tomorrow }));
      await user.click(saveBtn());
      await waitFor(async () => {
        expect((await db.tasks.get(task.id))?.plannedFor).toBe(addDays(TODAY, 1));
      });
    });
  });

  it('podwójne kliknięcie tworzy jedną notatkę', async () => {
    const task = await seed('Zadanie A');
    renderSheet(task);
    const btn = await screen.findByRole('button', { name: pl.taskSheet.newNote });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(async () => {
      expect(await db.notes.count()).toBe(1);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(await db.notes.count()).toBe(1);
  });

  it('zmieniony tytuł: zapisuje zadanie i tworzy notatkę o nowym tytule', async () => {
    const task = await seed('Zadanie A');
    const user = userEvent.setup();
    renderSheet(task);
    const title = await screen.findByLabelText(pl.taskSheet.title);
    await user.clear(title);
    await user.type(title, '  Zadanie B ');
    await user.click(screen.getByRole('button', { name: pl.taskSheet.newNote }));
    await waitFor(async () => {
      expect(await db.notes.count()).toBe(1);
    });
    const [note] = await db.notes.toArray();
    expect(note?.title).toBe('Zadanie B');
    expect((await db.tasks.get(task.id))?.title).toBe('Zadanie B');
  });

  it('zmieniony formularz, którego nie da się zapisać: przycisk wyłączony', async () => {
    const task = await seed('Zadanie A');
    const user = userEvent.setup();
    renderSheet(task);
    const title = await screen.findByLabelText(pl.taskSheet.title);
    await user.clear(title);
    expect(screen.getByRole('button', { name: pl.taskSheet.newNote })).toBeDisabled();
    await user.type(title, 'X');
    expect(screen.getByRole('button', { name: pl.taskSheet.newNote })).toBeEnabled();
  });

  it('tryb dodawania: brak przycisku', async () => {
    renderSheet();
    await screen.findByLabelText(pl.taskSheet.title);
    expect(screen.queryByRole('button', { name: pl.taskSheet.newNote })).toBeNull();
  });
});

describe('useSheetFocus: element otwierający', () => {
  function FocusHarness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <h1 tabIndex={-1} data-focus-fallback>
          Dziś
        </h1>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
        >
          opener
        </button>
        <TaskSheet open={open} onOpenChange={setOpen} defaultDay={TODAY} />
      </>
    );
  }

  it('gdy otwierający nie ma fokusu (Safari: activeElement = body), fokus wraca na nagłówek', async () => {
    const user = userEvent.setup();
    render(
      <DataProvider db={db}>
        <MemoryRouter>
          <FocusHarness />
        </MemoryRouter>
      </DataProvider>,
    );
    // `fireEvent.click` nie ustawia fokusu na przycisku, więc `activeElement` to `body`
    fireEvent.click(await screen.findByRole('button', { name: 'opener' }));
    expect(await screen.findByLabelText(pl.taskSheet.title)).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dziś' })).toHaveFocus();
    });
  });
});
