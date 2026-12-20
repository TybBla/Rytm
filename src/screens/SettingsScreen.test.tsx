import 'fake-indexeddb/auto';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { Toaster } from '@/components/ui/sonner';
import { createDb, type RytmDB } from '@/data/db';
import { seedDefaults } from '@/data/repositories';
import { SETTINGS_ID } from '@/data/schemas';
import type { NotifyEnv } from '@/app/focus/notify';
import { pl } from '@/i18n';
import { SettingsScreen } from './SettingsScreen';

let db: RytmDB;
let n = 0;

beforeEach(async () => {
  db = createDb(`settings-test-${String(n++)}`);
  // język systemowy w jsdom to angielski; testy sprawdzają polskie teksty
  await seedDefaults(db, Date.now(), 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
});
afterEach(async () => {
  toast.dismiss(); // sonner trzyma toasty w globalnym magazynie: bez tego następny test widzi zdublowany tekst
  db.close();
  await db.delete();
});

function renderScreen(notifyEnv?: NotifyEnv) {
  render(
    <DataProvider db={db}>
      <SettingsScreen {...(notifyEnv === undefined ? {} : { notifyEnv })} />
      <Toaster />
    </DataProvider>,
  );
}

const settingsRow = () => db.settings.get(SETTINGS_ID);

function jsonFile(content: unknown): File {
  return new File([JSON.stringify(content)], 'kopia.json', { type: 'application/json' });
}

describe('SettingsScreen', () => {
  it('wybór „Duży” zapisuje textScale w bazie', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(
      await screen.findByRole('radio', { name: new RegExp(pl.settings.appearance.textScaleLarge) }),
    );
    await waitFor(async () => {
      expect((await settingsRow())?.textScale).toBe('large');
    });
  });

  it('stepper sesji przy 180 min zostaje na 180 po kliknięciu „+”', async () => {
    const user = userEvent.setup();
    renderScreen();
    const inc = await screen.findByRole('button', { name: /Zwiększ: Długość sesji/ });
    await db.settings.update(SETTINGS_ID, { sessionMin: 180 });
    await waitFor(() => {
      expect(inc).toBeDisabled();
    });
    await user.click(inc);
    expect((await settingsRow())?.sessionMin).toBe(180);
  });

  it('stepper zwiększa o krok 5 i zapisuje', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Zwiększ: Długość sesji/ }));
    await waitFor(async () => {
      expect((await settingsRow())?.sessionMin).toBe(30);
    });
  });

  it('import pliku obcej aplikacji pokazuje komunikat not-rytm i nie zmienia ustawień', async () => {
    const user = userEvent.setup();
    renderScreen();
    const before = await screen.findByLabelText(pl.settings.data.import, { selector: 'input' });
    const settingsBefore = await settingsRow();
    await user.upload(before, jsonFile({ app: 'inna' }));
    await user.click(await screen.findByRole('button', { name: pl.settings.data.importConfirm }));
    expect(await screen.findByText(pl.settings.data.importNotRytm)).toBeInTheDocument();
    expect(await settingsRow()).toEqual(settingsBefore);
  });

  it('import kopii z nowszej wersji pokazuje komunikat newer-schema', async () => {
    const user = userEvent.setup();
    renderScreen();
    const input = await screen.findByLabelText(pl.settings.data.import, { selector: 'input' });
    await user.upload(input, jsonFile({ app: 'rytm', schemaVersion: 99 }));
    await user.click(await screen.findByRole('button', { name: pl.settings.data.importConfirm }));
    expect(await screen.findByText(pl.settings.data.importNewer)).toBeInTheDocument();
  });

  it('dwa szybkie kliknięcia „+” dają 25 → 35', async () => {
    const user = userEvent.setup({ delay: null });
    renderScreen();
    const inc = await screen.findByRole('button', { name: /Zwiększ: Długość sesji/ });
    await user.click(inc);
    await user.click(inc);
    await waitFor(async () => {
      expect((await settingsRow())?.sessionMin).toBe(35);
    });
  });

  it('import uszkodzonego JSON-a pokazuje komunikat invalid-format', async () => {
    const user = userEvent.setup();
    renderScreen();
    const input = await screen.findByLabelText(pl.settings.data.import, { selector: 'input' });
    await user.upload(input, new File(['{nie json'], 'x.json', { type: 'application/json' }));
    await user.click(await screen.findByRole('button', { name: pl.settings.data.importConfirm }));
    expect(await screen.findByText(pl.settings.data.importInvalid)).toBeInTheDocument();
  });

  it('plik większy niż 50 MB → komunikat invalid-format, bez czytania', async () => {
    const user = userEvent.setup();
    renderScreen();
    const input = await screen.findByLabelText(pl.settings.data.import, { selector: 'input' });
    const big = new File(['{}'], 'duzy.json', { type: 'application/json' });
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 });
    const read = vi.spyOn(big, 'text');
    await user.upload(input, big);
    await user.click(await screen.findByRole('button', { name: pl.settings.data.importConfirm }));
    expect((await screen.findAllByText(pl.settings.data.importInvalid)).length).toBeGreaterThan(0);
    expect(read).not.toHaveBeenCalled();
  });

  it('usunięcie danych wymaga potwierdzenia i przywraca ustawienia domyślne', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(await screen.findByRole('button', { name: /Zwiększ: Długość sesji/ }));
    await waitFor(async () => {
      expect((await settingsRow())?.sessionMin).toBe(30);
    });
    await user.click(screen.getByRole('button', { name: pl.settings.data.delete }));
    expect((await settingsRow())?.sessionMin).toBe(30); // jeszcze nic nie skasowano
    await user.click(await screen.findByRole('button', { name: pl.settings.data.deleteConfirm }));
    await waitFor(async () => {
      expect((await settingsRow())?.sessionMin).toBe(25);
    });
    expect(await db.categories.count()).toBe(3);
  });

  describe('powiadomienia', () => {
    const env = (permission: ReturnType<NotifyEnv['permission']>, iosTab = false) => {
      const request = vi.fn(() => Promise.resolve('granted' as const));
      return { request, env: { permission: () => permission, request, iosTab: () => iosTab } };
    };
    it('default → „Włącz” woła request w kliknięciu i pokazuje „Włączone”', async () => {
      const user = userEvent.setup();
      const { env: e, request } = env('default');
      renderScreen(e);
      const btn = await screen.findByRole('button', { name: pl.settings.focus.notifyEnable });
      expect(request).not.toHaveBeenCalled();
      await user.click(btn);
      expect(request).toHaveBeenCalledOnce();
      expect(await screen.findByText(pl.settings.focus.notifyOn)).toBeInTheDocument();
    });
    it('przycisk „Włącz” jest powiązany z etykietą wiersza', async () => {
      renderScreen(env('default').env);
      const btn = await screen.findByRole('button', { name: pl.settings.focus.notifyEnable });
      expect(btn).toHaveAccessibleDescription(pl.settings.focus.notify);
    });
    it('powrót do karty odświeża stan zgody', async () => {
      let p: ReturnType<NotifyEnv['permission']> = 'default';
      renderScreen({ permission: () => p, request: () => Promise.resolve(p), iosTab: () => false });
      await screen.findByRole('button', { name: pl.settings.focus.notifyEnable });
      p = 'granted';
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(await screen.findByText(pl.settings.focus.notifyOn)).toBeInTheDocument();
    });
    it('denied → wskazówka o blokadzie, bez przycisku', async () => {
      renderScreen(env('denied').env);
      expect(await screen.findByText(/Zablokowane w przeglądarce/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: pl.settings.focus.notifyEnable })).toBeNull();
    });
    it('brak Notification + iOS → tekst o ekranie głównym', async () => {
      renderScreen(env('unsupported', true).env);
      expect(await screen.findByText(/dodaniu Rytmu do ekranu głównego/)).toBeInTheDocument();
    });
    it('zawsze dopisek o ograniczeniach', async () => {
      renderScreen(env('granted').env);
      expect(await screen.findByText(pl.settings.focus.notifyLimit)).toBeInTheDocument();
    });
  });
});
