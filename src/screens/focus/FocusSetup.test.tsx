import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { registerFocusController, resetFocusStore, type FocusController } from '@/app/focus/store';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type Task } from '@/data/schemas';
import { pl } from '@/i18n';
import { FocusSetup } from './FocusSetup';

// 2026-12-18 10:00 w Warszawie (UTC+1)
const NOW = Date.UTC(2026, 11, 18, 9, 0);
const TODAY = DayKeySchema.parse('2026-12-18');
const MIN = 60_000;
let db: RytmDB;
let repos: Repositories;
let n = 0;
let unregister: (() => void) | null = null;
let startOverride: FocusController['start'] | null = null;

type TaskInput = Parameters<Repositories['tasks']['create']>[0];

const noop = (): Promise<void> => Promise.resolve();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetFocusStore();
  startOverride = null;
  db = createDb(`focus-setup-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
  repos = createRepositories(db);
  const controller: FocusController = {
    start: async (input) => {
      if (startOverride !== null) return startOverride(input);
      const res = await repos.sessions.start(
        {
          plannedMs: input.plannedMin * MIN,
          deviceId: 'dev-test',
          ...(input.taskId !== undefined && { taskId: input.taskId }),
        },
        Date.now(),
        0,
      );
      return res.session.id;
    },
    pause: noop,
    resume: noop,
    extend: noop,
    finish: noop,
    abandon: noop,
    takeOver: noop,
    resolveRecovery: noop,
    answerDistraction: noop,
    unlockAudio: () => undefined,
    startBreak: () => undefined,
    skipBreak: () => undefined,
  };
  unregister = registerFocusController(controller);
});
afterEach(async () => {
  unregister?.();
  db.close();
  await db.delete();
  vi.useRealTimers();
});

async function addTask(extra: Partial<TaskInput> = {}): Promise<Task> {
  return repos.tasks.create(
    {
      title: 'Zadanie A',
      done: false,
      source: 'user',
      plannedFor: TODAY,
      estimateMin: 50,
      ...extra,
    } satisfies TaskInput,
    NOW,
  );
}

/** Kończy `count` sesji (25 min) z czasem aktywnym `activeMin`; od najstarszej. */
async function seedEnded(count: number, status: 'abandoned' | 'completed', activeMin: number) {
  for (let i = 0; i < count; i++) {
    const started = NOW - (count - i + 1) * 3_600_000;
    const { session } = await repos.sessions.start(
      { plannedMs: 25 * MIN, deviceId: 'dev-test' },
      started,
      0,
    );
    await db.sessions.update(session.id, {
      status,
      accumulatedActiveMs: activeMin * MIN,
      lastResumeEpoch: null,
      lastResumePerf: null,
      endedAt: started + activeMin * MIN,
    });
  }
}

function renderSetup(props: { taskId?: string; changeTime?: boolean } = {}) {
  render(
    <DataProvider db={db}>
      <FocusSetup
        {...(props.taskId === undefined ? {} : { taskId: props.taskId })}
        changeTime={props.changeTime ?? false}
      />
      <Toaster />
    </DataProvider>,
  );
}

const startBtn = () => screen.findByRole('button', { name: pl.focus.setup.start });

describe('FocusSetup', () => {
  it('?zadanie: zadanie zaznaczone, chip szacunku wciśnięty, fokus na Start', async () => {
    const task = await addTask();
    renderSetup({ taskId: task.id });
    const radio = await screen.findByRole('radio', { name: /Zadanie A/ });
    expect(radio).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Szacunek · 50 min' })).toBeChecked();
    expect(await startBtn()).toHaveFocus();
  });

  it('czas=zmien: fokus w grupie długości', async () => {
    const task = await addTask();
    renderSetup({ taskId: task.id, changeTime: true });
    const group = await screen.findByRole('radiogroup', { name: pl.focus.setup.length });
    await waitFor(() => {
      expect(group.contains(document.activeElement)).toBe(true);
    });
  });

  it('nieznane id → „Bez zadania” zaznaczone, bez komunikatu błędu', async () => {
    await addTask();
    renderSetup({ taskId: 'nieznane' });
    expect(await screen.findByRole('radio', { name: pl.focus.setup.noTask })).toBeChecked();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('zrobione zadanie nie jest na liście, a jego id → „Bez zadania”', async () => {
    const done = await addTask({ title: 'Zadanie B', done: true });
    renderSetup({ taskId: done.id });
    expect(await screen.findByRole('radio', { name: pl.focus.setup.noTask })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Zadanie B/ })).toBeNull();
  });

  it('pod zaznaczonym zadaniem widać pierwszy krok', async () => {
    const task = await addTask({ firstStep: 'Otworzyć notatki' });
    renderSetup({ taskId: task.id });
    expect(await screen.findByText(/Otworzyć notatki/)).toBeInTheDocument();
  });

  it('„Własna”: 0 i 181 → komunikat zakresu i Start wyłączony; 45 → Start aktywny', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    await user.click(await screen.findByRole('radio', { name: pl.focus.setup.lengthCustom }));
    const input = screen.getByLabelText(pl.focus.setup.lengthCustom);
    await user.type(input, '0');
    expect(screen.getByRole('alert')).toHaveTextContent(pl.focus.setup.customRange);
    expect(await startBtn()).toBeDisabled();
    await user.clear(input);
    await user.type(input, '181');
    expect(screen.getByRole('alert')).toHaveTextContent(pl.focus.setup.customRange);
    expect(await startBtn()).toBeDisabled();
    await user.clear(input);
    await user.type(input, '45');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await startBtn()).toBeEnabled();
  });

  it('5 z 10 sesji porzuconych < 60% → podpowiedź; „Użyj 20 min” wybiera Własna 20', async () => {
    await seedEnded(5, 'abandoned', 5);
    await seedEnded(5, 'completed', 25);
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    expect(await screen.findByText(/Spróbować 20 min\?/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Użyj 20 min' }));
    expect(screen.getByRole('radio', { name: pl.focus.setup.lengthCustom })).toBeChecked();
    expect(screen.getByLabelText(pl.focus.setup.lengthCustom)).toHaveValue(20);
  });

  it('„Nie teraz” ukrywa podpowiedź', async () => {
    await seedEnded(5, 'abandoned', 5);
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    await screen.findByText(/Spróbować 20 min\?/);
    await user.click(screen.getByRole('button', { name: pl.focus.setup.notNow }));
    expect(screen.queryByText(/Spróbować 20 min\?/)).toBeNull();
  });

  it('faza A badania: podpowiedź długości nadal widoczna', async () => {
    await seedEnded(5, 'abandoned', 5);
    await repos.research.create({ uploadMode: 'auto', enrolledAt: NOW, consentAt: NOW }, NOW);
    renderSetup();
    expect(await screen.findByText(/Spróbować 20 min\?/)).toBeInTheDocument();
  });

  it('Start tworzy sesję running z taskId i plannedMs z szacunku', async () => {
    const task = await addTask();
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup({ taskId: task.id });
    await user.click(await startBtn());
    await waitFor(
      async () => {
        expect(await db.sessions.count()).toBe(1);
      },
      { timeout: 5000 },
    );
    const [rec] = await db.sessions.toArray();
    expect(rec).toMatchObject({ status: 'running', taskId: task.id, plannedMs: 50 * MIN });
  }, 15_000);

  it('bez zadania: Start używa długości domyślnej (25 min), bez taskId', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    await user.click(await startBtn());
    await waitFor(
      async () => {
        expect(await db.sessions.count()).toBe(1);
      },
      { timeout: 5000 },
    );
    const [rec] = await db.sessions.toArray();
    expect(rec?.plannedMs).toBe(25 * MIN);
    expect(rec?.taskId).toBeUndefined();
  }, 15_000);

  it('Start: dwa dotknięcia → jedno wywołanie; przycisk wyłączony i aria-busy w trakcie', async () => {
    const calls = vi.fn();
    startOverride = (input) => {
      calls(input);
      return new Promise<string>(() => undefined);
    };
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    const btn = await startBtn();
    await user.click(btn);
    await user.click(btn);
    expect(calls).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(btn).toBeDisabled();
    });
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('Start odrzucony: toast błędu i przycisk znów aktywny', async () => {
    startOverride = () => Promise.reject(new Error('boom'));
    const user = userEvent.setup({ advanceTimers: () => undefined });
    renderSetup();
    const btn = await startBtn();
    await user.click(btn);
    expect(await screen.findByText(pl.focus.setup.startError)).toBeInTheDocument();
    await waitFor(() => {
      expect(btn).toBeEnabled();
    });
    expect(btn).toHaveAttribute('aria-busy', 'false');
  });
});
