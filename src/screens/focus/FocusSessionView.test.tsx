import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/app/AppLayout';
import { DataProvider } from '@/app/DataProvider';
import {
  registerFocusController,
  resetFocusStore,
  setFocusView,
  type FocusController,
} from '@/app/focus/store';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { DayKeySchema, SETTINGS_ID, type FocusSession } from '@/data/schemas';
import { EXTEND_MS, pickState } from '@/domain/focus';
import { applyCommand, type SessionCommand } from '@/domain/session';
import { FocusScreen } from '@/screens/FocusScreen';
import { NowCard } from '@/screens/today/NowCard';
import { initI18n } from '@/i18n';
import { FakeLockCore } from '@/test/fakeTabApis';

// AppLayout odpala prefetch ekranu Fokus po 2 s bezczynności — w teście zbędny (timer po teście).
vi.mock('@/app/lazy/prefetch', () => ({ prefetchFocus: () => undefined }));

// 2026-12-19 10:00 w Warszawie (UTC+1)
const T0 = Date.UTC(2026, 11, 19, 9, 0);
const MIN = 60_000;
let db: RytmDB;
let repos: Repositories;
let n = 0;
let unregister: (() => void) | null = null;
let recoveryCalls: string[] = [];

const noop = (): Promise<void> => Promise.resolve();

/** Minimalny kontroler: komendy wprost przez repozytorium (silnik ma własne testy). */
async function command(type: 'pause' | 'resume' | 'extend' | 'finish' | 'abandon') {
  const [rec] = await repos.sessions.active();
  if (rec === undefined) return;
  const now = Date.now();
  const cmd: SessionCommand =
    type === 'extend' ? { type, ms: EXTEND_MS } : { type, now, perf: now - T0 };
  const next = applyCommand(pickState(rec), cmd);
  if (next.status === 'completed' || next.status === 'abandoned') {
    await repos.sessions.end(rec.id, next, now, rec);
  } else {
    await repos.sessions.saveState(rec.id, next, now, rec);
  }
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  resetFocusStore();
  recoveryCalls = [];
  db = createDb(`focus-session-view-test-${String(n++)}`);
  await seedDefaults(db, T0, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl', timeZone: 'Europe/Warsaw' });
  repos = createRepositories(db);
  const controller: FocusController = {
    start: () => Promise.reject(new Error('nieużywane')),
    pause: () => command('pause'),
    resume: () => command('resume'),
    extend: () => command('extend'),
    finish: () => command('finish'),
    abandon: () => command('abandon'),
    takeOver: noop,
    resolveRecovery: (choice) => {
      recoveryCalls.push(choice);
      return Promise.resolve();
    },
    answerDistraction: async (reason) => {
      const [rec] = await repos.sessions.active();
      const d = rec?.distractions[0];
      if (rec === undefined || d === undefined || reason === null) return;
      await repos.sessions.setDistractionReason(rec.id, d.at, reason, Date.now());
    },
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

async function startSession(plannedMin: number, taskId?: string): Promise<FocusSession> {
  const res = await repos.sessions.start(
    { plannedMs: plannedMin * MIN, deviceId: 'dev-test', ...(taskId !== undefined && { taskId }) },
    T0,
    0,
  );
  setFocusView({ role: 'owner', sessionId: res.session.id });
  return res.session;
}

function renderFocus() {
  return render(
    <DataProvider db={db}>
      <MemoryRouter initialEntries={['/fokus']}>
        <FocusScreen />
      </MemoryRouter>
    </DataProvider>,
  );
}

const timer = () => screen.findByRole('timer');

describe('FocusSessionView', () => {
  it('właściciel, 25 min po 7 min 46 s → zegar 17:14, z zadaniem i pierwszym krokiem', async () => {
    const task = await repos.tasks.create(
      {
        title: 'Zadanie A',
        done: false,
        source: 'user',
        plannedFor: DayKeySchema.parse('2026-12-19'),
        categoryId: 'category-study',
        firstStep: 'Otworzyć notatki',
      },
      T0,
    );
    await startSession(25, task.id);
    vi.setSystemTime(T0 + 7 * MIN + 46_000);
    renderFocus();
    expect(await timer()).toHaveTextContent('17:14');
    expect(await screen.findByRole('heading', { name: 'Zadanie A' })).toBeInTheDocument();
    expect(await screen.findByText('Otworzyć notatki')).toBeInTheDocument();
    // okruszek: kategoria i godziny 10:00–10:25 (start + plannedMs w strefie ustawień)
    expect(await screen.findByText('Nauka')).toBeInTheDocument();
    expect(screen.getByText('10:00–10:25')).toBeInTheDocument();
    expect(screen.getByText('z 25:00')).toBeInTheDocument();
    expect(screen.getByText(/Etap 1 z 5/)).toBeInTheDocument();
    expect(screen.getByText(/Rytm nie przeszkodzi do 10:25/)).toBeInTheDocument();
  });

  it('bez zadania → „Sesja bez zadania”', async () => {
    await startSession(25);
    renderFocus();
    expect(await screen.findByRole('heading', { name: 'Sesja bez zadania' })).toBeInTheDocument();
  });

  it('„Pauza” → „Wstrzymano” i „Wznów”; czas stoi', async () => {
    const user = userEvent.setup();
    await startSession(25);
    vi.setSystemTime(T0 + 5 * MIN);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Pauza' }));
    expect(await screen.findByText('Wstrzymano')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wznów' })).toBeInTheDocument();
    expect(screen.queryByText(/Rytm nie przeszkodzi/)).toBeNull();
    expect(await timer()).toHaveTextContent('20:00');
    vi.setSystemTime(T0 + 6 * MIN);
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(await timer()).toHaveTextContent('20:00');
    await user.click(screen.getByRole('button', { name: 'Wznów' }));
    await waitFor(() => {
      expect(screen.queryByText('Wstrzymano')).toBeNull();
    });
  });

  it('„+5 min” → „z 30:00”', async () => {
    const user = userEvent.setup();
    await startSession(25);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: '+5 min' }));
    expect(await screen.findByText('z 30:00')).toBeInTheDocument();
  });

  it('„+5 min” niedostępne przy 176 min', async () => {
    await startSession(176);
    renderFocus();
    expect(await screen.findByRole('button', { name: '+5 min' })).toBeDisabled();
  });

  it('„Zakończ” → dialog; „Przerywam” → abandoned', async () => {
    const user = userEvent.setup();
    const s = await startSession(25);
    vi.setSystemTime(T0 + 7 * MIN);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Skończyć wcześniej?' });
    expect(within(dialog).queryByText(/krótsza niż minuta/)).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Przerywam' }));
    await waitFor(async () => {
      expect((await repos.sessions.get(s.id))?.status).toBe('abandoned');
    });
  });

  it('„Skończone” → completed', async () => {
    const user = userEvent.setup();
    const s = await startSession(25);
    vi.setSystemTime(T0 + 7 * MIN);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    await user.click(await screen.findByRole('button', { name: 'Skończone' }));
    await waitFor(async () => {
      expect((await repos.sessions.get(s.id))?.status).toBe('completed');
    });
  });

  it('„Wróć” zamyka dialog bez zmian', async () => {
    const user = userEvent.setup();
    const s = await startSession(25);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    await user.click(await screen.findByRole('button', { name: 'Wróć' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect((await repos.sessions.get(s.id))?.status).toBe('running');
  });

  it('< 1 min aktywnie → dopisek o nieliczeniu', async () => {
    const user = userEvent.setup();
    await startSession(25);
    vi.setSystemTime(T0 + 30_000);
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    expect(
      await screen.findByText('Sesja krótsza niż minuta nie będzie liczona.'),
    ).toBeInTheDocument();
  });

  it('pytanie o rozproszenie: „Tak” → reason study', async () => {
    const user = userEvent.setup();
    const s = await startSession(25);
    const at = T0 + 2 * MIN;
    await repos.sessions.addDistraction(s.id, { at, durationMs: 3 * MIN }, T0 + 5 * MIN);
    vi.setSystemTime(T0 + 5 * MIN);
    setFocusView({ pendingDistraction: { at, durationMs: 3 * MIN } });
    renderFocus();
    expect(
      await screen.findByText('Nie było Cię 3 min. To było do nauki/zadania?'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pomiń' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tak' }));
    await waitFor(async () => {
      expect((await repos.sessions.get(s.id))?.distractions[0]?.reason).toBe('study');
    });
  });

  it('obserwator: bez „Pauza”, z „Przejmij tutaj”', async () => {
    await startSession(25);
    setFocusView({ role: 'observer', canTakeOver: true });
    renderFocus();
    expect(await screen.findByText('Sesja trwa w innej karcie')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Przejmij tutaj' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pauza' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zakończ' })).toBeNull();
    expect(await timer()).toHaveTextContent('25:00');
  });

  it('obserwator bez BroadcastChannel: brak „Przejmij tutaj”', async () => {
    await startSession(25);
    setFocusView({ role: 'observer', canTakeOver: false });
    renderFocus();
    expect(await screen.findByText('Sesja trwa w innej karcie')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Przejmij tutaj' })).toBeNull();
  });

  it('deciding przed planowanym końcem: „Zakończ” → EndDialog; „Przerywam” → resolveRecovery("abandon")', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    await startSession(25);
    vi.setSystemTime(T0 + 10 * MIN);
    setFocusView({ role: 'deciding' });
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: 'Skończone' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Przerywam' }));
    expect(recoveryCalls).toEqual(['abandon']);
  });

  it('deciding: „Skończone” w dialogu → resolveRecovery("finish"); < 1 min → dopisek', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    await startSession(25);
    vi.setSystemTime(T0 + 30_000);
    setFocusView({ role: 'deciding' });
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByText('Sesja krótsza niż minuta nie będzie liczona.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Skończone' }));
    expect(recoveryCalls).toEqual(['finish']);
  });

  it('deciding po planowanym końcu: „Zakończ” → od razu finish (completed), bez dialogu', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    await startSession(25);
    vi.setSystemTime(T0 + 26 * MIN);
    setFocusView({ role: 'deciding' });
    renderFocus();
    await user.click(await screen.findByRole('button', { name: 'Zakończ' }));
    expect(recoveryCalls).toEqual(['finish']);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('deciding: „Wznów” i „Zakończ”', async () => {
    await startSession(25);
    setFocusView({ role: 'deciding' });
    renderFocus();
    expect(await screen.findByText('Sesja nadal trwa. Wznowić?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wznów' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zakończ' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pauza' })).toBeNull();
  });
});

describe('AppLayout z sesją', () => {
  function renderLayout(url: string) {
    return render(
      <DataProvider db={db}>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<p>Ekran Dziś</p>} />
              <Route path="/fokus" element={<FocusScreen />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </DataProvider>,
    );
  }

  it('region aria-live w AppLayout: „Sesja zakończona” zostaje po odmontowaniu widoku sesji', async () => {
    const s = await startSession(25);
    renderLayout('/fokus');
    await timer();
    act(() => {
      setFocusView({ announcement: { text: 'Wstrzymano', seq: 1 } });
    });
    const live = () => document.querySelectorAll('div[aria-live="polite"]');
    expect(live()).toHaveLength(1);
    expect(live()[0]).toHaveTextContent('Wstrzymano');
    vi.setSystemTime(T0 + 5 * MIN);
    const next = applyCommand(pickState(s), { type: 'finish', now: Date.now(), perf: 0 });
    await repos.sessions.end(s.id, next, Date.now(), s);
    act(() => {
      setFocusView({ announcement: { text: 'Sesja zakończona', seq: 2 } });
    });
    await waitFor(() => {
      expect(screen.queryByRole('timer')).toBeNull();
    });
    expect(live()).toHaveLength(1);
    expect(live()[0]).toHaveTextContent('Sesja zakończona');
  });

  it('/fokus z sesją: brak NavBar', async () => {
    await startSession(25);
    renderLayout('/fokus');
    expect(await timer()).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Główna nawigacja' })).toBeNull();
  });

  it('Start z prawdziwym silnikiem: karta zostaje właścicielem (silnik nie montuje się od nowa)', async () => {
    // Web Locks w jsdom: bez nich regresja (nowe `deps` co render → dispose → UC 3d) jest niewidoczna
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: new FakeLockCore().client(),
    });
    try {
      const user = userEvent.setup();
      renderLayout('/fokus');
      await user.click(await screen.findByRole('button', { name: 'Start' }, { timeout: 5000 }));
      expect(
        await screen.findByRole('button', { name: 'Pauza' }, { timeout: 5000 }),
      ).toBeInTheDocument();
      await act(() => new Promise((r) => setTimeout(r, 300)));
      expect(screen.queryByText('Sesja nadal trwa. Wznowić?')).toBeNull();
      expect(screen.getByRole('button', { name: 'Pauza' })).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }
  }, 15_000);

  it('/ z sesją: baner „Sesja trwa · zostało 18 min” z linkiem do /fokus', async () => {
    await startSession(25);
    vi.setSystemTime(T0 + 7 * MIN);
    renderLayout('/');
    expect(await screen.findByText('Sesja trwa · zostało 18 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć' })).toHaveAttribute('href', '/fokus');
    expect(screen.getByRole('navigation', { name: 'Główna nawigacja' })).toBeInTheDocument();
  });

  it('/ z wstrzymaną sesją: „Sesja wstrzymana”', async () => {
    const s = await startSession(25);
    vi.setSystemTime(T0 + 2 * MIN);
    const next = applyCommand(pickState(s), { type: 'pause', now: Date.now(), perf: 0 });
    await repos.sessions.saveState(s.id, next, Date.now(), s);
    renderLayout('/');
    expect(await screen.findByText('Sesja wstrzymana')).toBeInTheDocument();
  });

  it('/ po końcu sesji: „Zobacz podsumowanie”', async () => {
    renderLayout('/');
    act(() => {
      setFocusView({ ended: { id: 'sesja-1', seq: 99 } });
    });
    expect(await screen.findByRole('link', { name: 'Zobacz podsumowanie' })).toHaveAttribute(
      'href',
      '/fokus?sesja=sesja-1',
    );
  });
});

describe('NowCard z aktywną sesją', () => {
  // bez DataProvider język bierze się z globalnego i18n — w kolejności losowej bywa jeszcze „en”
  beforeEach(async () => {
    await initI18n('pl');
  });

  it('sesja tego zadania → „Wróć do sesji” do /fokus', async () => {
    const task = await repos.tasks.create({ title: 'Zadanie A', done: false, source: 'user' }, T0);
    const s = await startSession(25, task.id);
    render(
      <MemoryRouter>
        <NowCard
          task={task}
          category={undefined}
          stage={1}
          suggestionRow={null}
          onDone={() => undefined}
          activeSession={s}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Wróć do sesji' })).toHaveAttribute('href', '/fokus');
    expect(screen.queryByRole('link', { name: 'Start fokusu' })).toBeNull();
  });

  it('inna aktywna sesja → „Wróć do sesji” (nie „Start fokusu”) prowadzi do /fokus', async () => {
    const task = await repos.tasks.create({ title: 'Zadanie A', done: false, source: 'user' }, T0);
    const s = await startSession(25);
    render(
      <MemoryRouter>
        <NowCard
          task={task}
          category={undefined}
          stage={1}
          suggestionRow={null}
          onDone={() => undefined}
          activeSession={s}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Wróć do sesji' })).toHaveAttribute('href', '/fokus');
    expect(screen.queryByRole('link', { name: 'Start fokusu' })).toBeNull();
  });
});
