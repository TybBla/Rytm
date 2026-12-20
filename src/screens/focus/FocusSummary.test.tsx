import 'fake-indexeddb/auto';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { BREAK_KEY, clearBreak, peekBreak, readBreak, startBreak } from '@/app/focus/breakTimer';
import { FocusRuntime, type Chime, type FocusRuntimeDeps } from '@/app/focus/FocusRuntime';
import { NOTIFY_ASKED_KEY } from '@/app/focus/notify';
import { resetFocusStore } from '@/app/focus/store';
import { createTabCoordinator } from '@/app/focus/tabCoordinator';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type FocusSession } from '@/data/schemas';
import { pickState } from '@/domain/focus';
import { applyCommand } from '@/domain/session';
import { FocusScreen } from '@/screens/FocusScreen';
import { ChannelBus, FakeLockCore } from '@/test/fakeTabApis';

// 2026-12-19 10:00 w Warszawie
const T0 = Date.UTC(2026, 11, 19, 9, 0);
const MIN = 60_000;
let db: RytmDB;
let repos: Repositories;
let n = 0;

const requestPermission = vi.fn(() => Promise.resolve('granted'));

function stubNotification(permission: NotificationPermission | null): void {
  requestPermission.mockClear();
  if (permission === null) {
    Reflect.deleteProperty(globalThis, 'Notification');
    return;
  }
  Object.defineProperty(globalThis, 'Notification', {
    configurable: true,
    writable: true,
    value: { permission, requestPermission },
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  localStorage.clear();
  resetFocusStore();
  stubNotification(null);
  db = createDb(`focus-summary-test-${String(n++)}`);
  await seedDefaults(db, T0, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, {
    language: 'pl',
    timeZone: 'Europe/Warsaw',
    breakMin: 5,
  });
  repos = createRepositories(db);
});
afterEach(async () => {
  stubNotification(null);
  db.close();
  await db.delete();
  vi.useRealTimers();
});

/** 3 ukończone zadania z r = 1,4 → k = 1,4 (globalnie). */
async function seedHistory(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    const t = await repos.tasks.create(
      { title: `Hist ${String(i)}`, done: false, source: 'user', estimateMin: 10, actualMin: 14 },
      T0 - 86_400_000,
    );
    await repos.tasks.update(t.id, { done: true, doneAt: T0 - (i + 1) * 3_600_000 }, T0);
  }
}

/** Sesja `activeMin` minut zakończona przez `sessions.end` (dopisuje `actualMin`, roślinę). */
async function endedSession(
  activeMinutes: number,
  opts: { taskId?: string; status?: 'completed' | 'abandoned'; endAt?: number } = {},
): Promise<FocusSession> {
  const activeMs = activeMinutes * MIN;
  const endAt = opts.endAt ?? T0;
  const start = endAt - activeMs;
  const res = await repos.sessions.start(
    {
      plannedMs: Math.max(activeMs, 25 * MIN),
      deviceId: 'dev-test',
      ...(opts.taskId !== undefined && { taskId: opts.taskId }),
    },
    start,
    0,
  );
  const cmd = opts.status === 'abandoned' ? 'abandon' : 'finish';
  const next = applyCommand(pickState(res.session), { type: cmd, now: endAt, perf: activeMs });
  const end = await repos.sessions.end(res.session.id, next, endAt, res.session);
  if (end.conflict) throw new Error('konflikt');
  return end.session;
}

async function taskA(estimateMin: number | undefined, actualMin: number) {
  return repos.tasks.create(
    {
      title: 'Zadanie A',
      done: false,
      source: 'user',
      actualMin,
      ...(estimateMin !== undefined && { estimateMin }),
    },
    T0 - 86_400_000,
  );
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function renderSummary(id: string, deps?: FocusRuntimeDeps) {
  return render(
    <DataProvider db={db}>
      {deps !== undefined && <FocusRuntime deps={deps} />}
      <MemoryRouter initialEntries={[`/fokus?sesja=${id}`]}>
        <FocusScreen />
        <Where />
      </MemoryRouter>
    </DataProvider>,
  );
}

/** Wiersz paska „Zaplanowano / Faktycznie”: etykieta + wartość w jednym tekście. */
const row = (key: 'planned' | 'actual') => document.querySelector(`[data-row="${key}"]`);

describe('FocusSummary: plan vs fakt', () => {
  it('25 min szacunku, 33 min faktycznie → 1,3× i sugestia ok. 35 min (k = 1,4)', async () => {
    await seedHistory();
    const task = await taskA(25, 8);
    const s = await endedSession(25, { taskId: task.id });
    renderSummary(s.id);
    expect(await screen.findByRole('heading', { name: 'Sesja zakończona' })).toBeInTheDocument();
    expect(screen.getByText('Zadanie A')).toBeInTheDocument();
    await waitFor(() => {
      expect(row('planned')).toHaveTextContent('Zaplanowano25 min');
    });
    expect(row('actual')).toHaveTextContent('Faktycznie · do tej pory33 min');
    expect(screen.getByText(/1,3× więcej niż plan/)).toBeInTheDocument();
    expect(screen.getByText(/ok\. 35 min/)).toBeInTheDocument();
    expect(screen.getByText(/mediany Twoich ostatnich 10/)).toBeInTheDocument();
    expect(screen.getByText('Roślina urosła')).toBeInTheDocument();
  });

  it('faza A badania → liczby widoczne, bez współczynnika i sugestii', async () => {
    await seedHistory();
    await repos.research.create(
      { uploadMode: 'auto', enrolledAt: T0 - 3_600_000, consentAt: T0 - 3_600_000 },
      T0,
    );
    const task = await taskA(25, 8);
    const s = await endedSession(25, { taskId: task.id });
    renderSummary(s.id);
    await waitFor(() => {
      expect(row('actual')).toHaveTextContent('33 min');
    });
    expect(row('planned')).toHaveTextContent('25 min');
    expect(screen.queryByText(/więcej niż plan/)).toBeNull();
    expect(screen.queryByText(/ok\. 35 min/)).toBeNull();
    expect(screen.queryByText(/mediany/)).toBeNull();
  });

  it('onPlan → „Zgodnie z planem.” bez liczby współczynnika', async () => {
    const task = await taskA(25, 0);
    const s = await endedSession(25, { taskId: task.id });
    renderSummary(s.id);
    expect(await screen.findByText('Zgodnie z planem.')).toBeInTheDocument();
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it('sesja 40 s → „Za krótka, by się liczyć”, bez „Faktycznie” i karty powiadomień', async () => {
    stubNotification('default');
    const task = await taskA(25, 0);
    const res = await repos.sessions.start(
      { plannedMs: 25 * MIN, deviceId: 'dev-test', taskId: task.id },
      T0 - 40_000,
      0,
    );
    const next = applyCommand(pickState(res.session), { type: 'finish', now: T0, perf: 40_000 });
    await repos.sessions.end(res.session.id, next, T0, res.session);
    renderSummary(res.session.id);
    expect(await screen.findByText(/Za krótka, by się liczyć/)).toBeInTheDocument();
    expect(screen.queryByText(/Faktycznie/)).toBeNull();
    expect(screen.queryByText(/Dać znać/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Wróć do planu dnia' })).toBeInTheDocument();
  });

  it('sesja bez zadania 20 min → „Skupienie: 20 min”', async () => {
    const s = await endedSession(20);
    renderSummary(s.id);
    expect(await screen.findByText('Skupienie: 20 min')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zadanie zrobione' })).toBeNull();
  });

  it('rozproszenia: „2 przerwy w skupieniu”', async () => {
    const s = await endedSession(20);
    await repos.sessions.addDistraction(s.id, { at: T0 - 10 * MIN, durationMs: 30_000 }, T0);
    await repos.sessions.addDistraction(s.id, { at: T0 - 5 * MIN, durationMs: 30_000 }, T0);
    renderSummary(s.id);
    expect(await screen.findByText('2 przerwy w skupieniu')).toBeInTheDocument();
  });

  it('„Zadanie zrobione” → done: true, doneAt; przycisk znika', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const task = await taskA(25, 0);
    const s = await endedSession(25, { taskId: task.id });
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Zadanie zrobione' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Zadanie zrobione' })).toBeNull();
    });
    const saved = await repos.tasks.get(task.id);
    expect(saved?.done).toBe(true);
    expect(typeof saved?.doneAt).toBe('number');
    expect(row('actual')).toHaveTextContent(/^Faktycznie25 min$/); // bez „do tej pory”
  });

  it('przerwana sesja ≥ 1 min → nagłówek łagodny, bez „Przerwa 5 min”', async () => {
    const s = await endedSession(12, { status: 'abandoned' });
    renderSummary(s.id);
    expect(
      await screen.findByRole('heading', { name: 'Sesja przerwana — to też się liczy' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Skupienie: 12 min')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Przerwa 5 min' })).toBeNull();
    expect(screen.queryByText('Roślina urosła')).toBeNull();
  });
});

describe('FocusSummary: prośba o powiadomienia (Ruling 20)', () => {
  it('default i bez „asked” → karta; „Nie teraz” → znika i zapisuje asked; ponownie brak', async () => {
    stubNotification('default');
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const s = await endedSession(20);
    const view = renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Nie teraz' }));
    expect(screen.queryByText(/Dać znać/)).toBeNull();
    expect(localStorage.getItem(NOTIFY_ASKED_KEY)).toBe('1');
    view.unmount();
    renderSummary(s.id);
    await screen.findByText('Skupienie: 20 min');
    expect(screen.queryByText(/Dać znać/)).toBeNull();
  });

  it('„Włącz powiadomienia” → requestPermission w geście, karta znika', async () => {
    stubNotification('default');
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const s = await endedSession(20);
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Włącz powiadomienia' }));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Dać znać/)).toBeNull();
    expect(localStorage.getItem(NOTIFY_ASKED_KEY)).toBe('1');
  });

  it('denied → brak karty; przerwana sesja → brak karty', async () => {
    stubNotification('denied');
    const s = await endedSession(20);
    const view = renderSummary(s.id);
    await screen.findByText('Skupienie: 20 min');
    expect(screen.queryByText(/Dać znać/)).toBeNull();
    view.unmount();
    stubNotification('default');
    const a = await endedSession(20, { status: 'abandoned' });
    renderSummary(a.id);
    await screen.findByRole('heading', { name: 'Sesja przerwana — to też się liczy' });
    expect(screen.queryByText(/Dać znać/)).toBeNull();
  });
});

describe('Przerwa (Ruling 25)', () => {
  it('„Przerwa 5 min” → widok przerwy 05:00; po 5 min dźwięk raz, przerwa znika', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const chime = { play: vi.fn<Chime['play']>(), unlock: vi.fn<Chime['unlock']>() };
    const coordinator = createTabCoordinator({
      locks: new FakeLockCore().client(),
      openChannel: new ChannelBus().open,
      tabId: 'ME',
      setTimeout,
    });
    const s = await endedSession(25);
    renderSummary(s.id, { coordinator, chime, wakeLock: null, perf: () => 0 });
    await user.click(await screen.findByRole('button', { name: 'Przerwa 5 min' }));
    expect(chime.unlock).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('heading', { name: 'Przerwa' })).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent('05:00');
    expect(screen.getByText('Przerwa jest sugestią, nie przymusem.')).toBeInTheDocument();

    act(() => {
      vi.setSystemTime(T0 + 5 * MIN);
    });
    // interwał silnika (1 s, prawdziwy) wykrywa koniec przerwy
    await waitFor(
      () => {
        expect(chime.play).toHaveBeenCalledTimes(1);
      },
      { timeout: 5000 },
    );
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Przerwa' })).toBeNull();
    });
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
    coordinator.close();
  }, 10_000);

  it('„Pomiń przerwę” → ustawienie sesji, bez dźwięku', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const chime = { play: vi.fn<Chime['play']>(), unlock: vi.fn<Chime['unlock']>() };
    const coordinator = createTabCoordinator({
      locks: new FakeLockCore().client(),
      openChannel: new ChannelBus().open,
      tabId: 'ME',
      setTimeout,
    });
    const s = await endedSession(25);
    renderSummary(s.id, { coordinator, chime, wakeLock: null, perf: () => 0 });
    await user.click(await screen.findByRole('button', { name: 'Przerwa 5 min' }));
    await user.click(await screen.findByRole('button', { name: 'Pomiń przerwę' }));
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
    expect(chime.play).not.toHaveBeenCalled();
    coordinator.close();
  });

  it('„Start kolejnej sesji” → ustawienie z zadaniem ostatniej sesji zaznaczonym, fokus na Start', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const coordinator = createTabCoordinator({
      locks: new FakeLockCore().client(),
      openChannel: new ChannelBus().open,
      tabId: 'ME',
      setTimeout,
    });
    const task = await repos.tasks.create(
      {
        title: 'Zadanie B',
        done: false,
        source: 'user',
        plannedFor: DayKeySchema.parse('2026-12-19'),
      },
      T0 - MIN,
    );
    const s = await endedSession(25, { taskId: task.id });
    renderSummary(s.id, { coordinator, wakeLock: null, perf: () => 0 });
    await user.click(await screen.findByRole('button', { name: 'Przerwa 5 min' }));
    await user.click(await screen.findByRole('button', { name: 'Start kolejnej sesji' }));
    expect(await screen.findByRole('radio', { name: /Zadanie B/ })).toBeChecked();
    await waitFor(async () => {
      expect(await screen.findByRole('button', { name: 'Start' })).toHaveFocus();
    });
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
    coordinator.close();
  });

  it('„Start kolejnej sesji”, zadanie już zrobione → zwykłe ustawienie bez zadania', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const coordinator = createTabCoordinator({
      locks: new FakeLockCore().client(),
      openChannel: new ChannelBus().open,
      tabId: 'ME',
      setTimeout,
    });
    const task = await repos.tasks.create(
      {
        title: 'Zadanie B',
        done: false,
        source: 'user',
        plannedFor: DayKeySchema.parse('2026-12-19'),
      },
      T0 - MIN,
    );
    const s = await endedSession(25, { taskId: task.id });
    await repos.tasks.update(task.id, { done: true, doneAt: T0 }, T0);
    renderSummary(s.id, { coordinator, wakeLock: null, perf: () => 0 });
    await user.click(await screen.findByRole('button', { name: 'Przerwa 5 min' }));
    await user.click(await screen.findByRole('button', { name: 'Start kolejnej sesji' }));
    expect(await screen.findByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Zadanie B/ })).toBeNull();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
    coordinator.close();
  });
});

describe('breakTimer', () => {
  it('startBreak / readBreak / clearBreak', () => {
    const endsAt = startBreak(localStorage, T0, 5);
    expect(endsAt).toBe(T0 + 5 * MIN);
    expect(readBreak(localStorage, T0 + MIN)).toEqual({ endsAt });
    clearBreak(localStorage);
    expect(readBreak(localStorage, T0)).toBeNull();
  });

  it('przeterminowana → null i usunięta', () => {
    startBreak(localStorage, T0, 5);
    expect(readBreak(localStorage, T0 + 5 * MIN)).toBeNull();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
  });

  it('peekBreak: przeterminowana zostaje w storage (usuwa ją tylko koniec przerwy)', () => {
    const endsAt = startBreak(localStorage, T0, 5);
    expect(peekBreak(localStorage)).toEqual({ endsAt });
    vi.setSystemTime(T0 + 10 * MIN);
    expect(peekBreak(localStorage)).toEqual({ endsAt });
    expect(localStorage.getItem(BREAK_KEY)).not.toBeNull();
    localStorage.setItem(BREAK_KEY, '{nie json');
    expect(peekBreak(localStorage)).toBeNull();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
  });

  it('uszkodzony JSON / zły kształt → null bez wyjątku', () => {
    localStorage.setItem(BREAK_KEY, '{nie json');
    expect(readBreak(localStorage, T0)).toBeNull();
    localStorage.setItem(BREAK_KEY, JSON.stringify({ endsAt: 'jutro' }));
    expect(readBreak(localStorage, T0)).toBeNull();
    expect(localStorage.getItem(BREAK_KEY)).toBeNull();
  });

  it('storage rzuca → null / brak wyjątku', () => {
    const broken = {
      getItem: () => {
        throw new Error('prywatny');
      },
      setItem: () => {
        throw new Error('pełny');
      },
      removeItem: () => {
        throw new Error('prywatny');
      },
    };
    expect(readBreak(broken, T0)).toBeNull();
    expect(startBreak(broken, T0, 5)).toBe(T0 + 5 * MIN);
    expect(() => {
      clearBreak(broken);
    }).not.toThrow();
  });
});

describe('FocusSummary: notatka z sesji', () => {
  it('tworzy notatkę o tytule zadania, wiąże z sesją i otwiera; ponownie → „Otwórz”', async () => {
    const task = await taskA(25, 8);
    const s = await endedSession(25, { taskId: task.id });
    const user = userEvent.setup();
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Notatka z tej sesji' }));
    await waitFor(() => {
      expect(screen.getByTestId('where').textContent).toMatch(/^\/notatki\//);
    });
    const notes = await db.notes.toArray();
    expect(notes).toHaveLength(1);
    expect(notes[0]?.title).toBe('Zadanie A');
    expect((await db.sessions.get(s.id))?.noteId).toBe(notes[0]?.id);
  });

  it('sesja z notatką → „Otwórz notatkę z tej sesji”, bez duplikatu', async () => {
    const s = await endedSession(25);
    const { note } = await repos.notes.forSession(s.id, 'Moja', T0);
    const user = userEvent.setup();
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Otwórz notatkę z tej sesji' }));
    await waitFor(() => {
      expect(screen.getByTestId('where')).toHaveTextContent(`/notatki/${note.id}`);
    });
    expect(await db.notes.count()).toBe(1);
  });

  it('EN o północy: godzina „00:05”, nie „24:05”', async () => {
    await db.settings.update(SETTINGS_ID, { language: 'en' });
    // start 00:05 w Warszawie (23:05 UTC dzień wcześniej), koniec 00:30
    const s = await endedSession(25, { endAt: Date.UTC(2026, 11, 18, 23, 30) });
    const user = userEvent.setup();
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Note from this session' }));
    await waitFor(async () => {
      expect(await db.notes.count()).toBe(1);
    });
    const [note] = await db.notes.toArray();
    expect(note?.title).toMatch(/00:05$/);
  });

  it('sesja bez zadania → tytuł „Sesja 19 gru, 09:35” (strefa użytkownika)', async () => {
    const s = await endedSession(25);
    const user = userEvent.setup();
    renderSummary(s.id);
    await user.click(await screen.findByRole('button', { name: 'Notatka z tej sesji' }));
    await waitFor(async () => {
      expect(await db.notes.count()).toBe(1);
    });
    const [note] = await db.notes.toArray();
    expect(note?.title).toMatch(/^Sesja 19 .+, 09:35$/);
  });

  it('sesja krótsza niż minuta też ma przycisk notatki', async () => {
    const res = await repos.sessions.start(
      { plannedMs: 25 * MIN, deviceId: 'dev-test' },
      T0 - 40_000,
      0,
    );
    const next = applyCommand(pickState(res.session), { type: 'finish', now: T0, perf: 40_000 });
    await repos.sessions.end(res.session.id, next, T0, res.session);
    renderSummary(res.session.id);
    expect(await screen.findByRole('button', { name: 'Notatka z tej sesji' })).toBeInTheDocument();
  });
});
