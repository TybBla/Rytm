import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider } from '@/app/DataProvider';
import { Toaster } from '@/components/ui/sonner';
import { createDb, PLANT_ID, type RytmDB } from '@/data/db';
import { createRepositories, seedDefaults } from '@/data/repositories';
import { SETTINGS_ID, type Settings } from '@/data/schemas';
import { initI18n, pl } from '@/i18n';
import { FocusSection } from './FocusSection';

const NOW = Date.UTC(2026, 11, 18, 9, 0);
let db: RytmDB;
let n = 0;

beforeEach(async () => {
  await initI18n('pl');
  db = createDb(`focus-section-test-${String(n++)}`);
  await seedDefaults(db, NOW, 'Europe/Warsaw');
  await db.settings.update(SETTINGS_ID, { language: 'pl' });
});
afterEach(async () => {
  toast.dismiss();
  vi.restoreAllMocks();
  db.close();
  await db.delete();
});

async function renderSection() {
  const settings: Settings | undefined = await createRepositories(db).settings.get();
  if (settings === undefined) throw new Error(`brak ustawień ${SETTINGS_ID}`);
  return render(
    <DataProvider db={db}>
      <FocusSection settings={settings} />
      <Toaster />
    </DataProvider>,
  );
}

describe('FocusSection › Tryb ścisły', () => {
  it('domyślnie wyłączony; klik zapisuje strictMode, ponowny klik przy zdrowiu 1 leczy roślinę', async () => {
    const user = userEvent.setup();
    await renderSection();
    const sw = await screen.findByRole('switch', { name: /Tryb ścisły/ });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await user.click(sw);
    await waitFor(async () => {
      expect((await db.plant.get(PLANT_ID))?.strictMode).toBe(true);
    });
    await db.plant.update(PLANT_ID, { health: 1 });
    await user.click(screen.getByRole('switch', { name: /Tryb ścisły/ }));
    await waitFor(async () => {
      expect(await db.plant.get(PLANT_ID)).toMatchObject({ strictMode: false, health: 3 });
    });
  });

  it('błąd zapisu trybu ścisłego: toast, bez nieobsłużonego odrzucenia', async () => {
    const user = userEvent.setup();
    await renderSection();
    const sw = await screen.findByRole('switch', { name: /Tryb ścisły/ });
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('awaria zapisu'));
    await user.click(sw);
    expect(await screen.findByText(pl.settings.saveError)).toBeVisible();
    expect((await db.plant.get(PLANT_ID))?.strictMode).not.toBe(true);
  });

  it('błąd kroku steppera: toast, wartość bez zmian', async () => {
    const user = userEvent.setup();
    await renderSection();
    const inc = await screen.findByRole('button', { name: /Zwiększ: Długość sesji/ });
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('awaria zapisu'));
    await user.click(inc);
    expect(await screen.findByText(pl.settings.saveError)).toBeVisible();
    expect((await db.settings.get(SETTINGS_ID))?.sessionMin).toBe(25);
  });

  it('błąd zapisu przełącznika (save): toast', async () => {
    const user = userEvent.setup();
    await renderSection();
    const sw = await screen.findByRole('switch', { name: /Dźwięk/ });
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('awaria zapisu'));
    await user.click(sw);
    expect(await screen.findByText(pl.settings.saveError)).toBeVisible();
  });
});
