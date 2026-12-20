import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { createDb, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults, type Repositories } from '@/data/repositories';
import { SETTINGS_ID } from '@/data/schemas';
import type { NoteDoc } from '@/domain/noteDoc';
import { initI18n, pl } from '@/i18n';
import { NotePrintScreen } from './NotePrintScreen';

const T0 = 1_760_000_000_000;
let db: RytmDB;
let repos: Repositories;
let n = 0;

const para = (text: string): NoteDoc => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function Loc() {
  const l = useLocation();
  return <output data-testid="state">{JSON.stringify(l.state ?? null)}</output>;
}

function open(url: string, state?: unknown) {
  return render(
    <StrictMode>
      <DataProvider db={db}>
        <MemoryRouter initialEntries={[{ pathname: url, state }]}>
          <Routes>
            <Route path="/notatki/:id/druk" element={<NotePrintScreen />} />
          </Routes>
          <Loc />
        </MemoryRouter>
      </DataProvider>
    </StrictMode>,
  );
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  await initI18n('pl');
  db = createDb(`note-print-test-${String(n++)}`);
  await seedDefaults(db, Date.now(), 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
  repos = createRepositories(db);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
    setTimeout(() => {
      cb(0);
    }, 0),
  );
  vi.stubGlobal('cancelAnimationFrame', (h: number) => {
    clearTimeout(h);
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
  vi.restoreAllMocks();
  db.close();
  await db.delete();
});

describe('NotePrintScreen', () => {
  it('autoPrint w StrictMode: dokładnie jedno print(), potem state = null', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    open(`/notatki/${note.id}/druk`, { autoPrint: true });
    expect(await screen.findByText('Treść A')).toBeVisible();
    await waitFor(() => {
      expect(print).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByTestId('state')).toHaveTextContent('null');
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('bez autoPrint: nie drukuje, przycisk „Drukuj” drukuje', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    open(`/notatki/${note.id}/druk`);
    await screen.findByText('Treść A');
    await new Promise((r) => setTimeout(r, 50));
    expect(print).not.toHaveBeenCalled();
    screen.getByRole('button', { name: pl.notes.print.print }).click();
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('nieznane id → „Nie ma takiej notatki”', async () => {
    open('/notatki/nieznana/druk', { autoPrint: true });
    expect(await screen.findByText(pl.notes.editor.missingBar)).toBeVisible();
  });

  it('usunięta notatka → „Nie ma takiej notatki”, bez druku', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const note = await repos.notes.create({ title: 'Notatka A', doc: para('Treść A') }, T0);
    await repos.notes.remove(note.id, T0 + 1);
    open(`/notatki/${note.id}/druk`, { autoPrint: true });
    expect(await screen.findByText(pl.notes.editor.missingBar)).toBeVisible();
    await new Promise((r) => setTimeout(r, 50));
    expect(print).not.toHaveBeenCalled();
  });
});
