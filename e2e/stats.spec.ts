import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { pinDateScript } from './fixtures/pinnedDate.ts';
import { buildStatsBackup, type StatsBackupOptions } from './fixtures/statsBackup.ts';

/**
 * E2E Statystyk (1f, Task 9). „Dziś” = środa 2026-12-16, 10:30 Europe/Warsaw (09:30Z), przypięte
 * tylko `Date` (jak w `nfr.spec.ts`; `page.clock` zatrzymałby też timery Recharts i Dexie).
 */
test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });

const TODAY = '2026-12-16';
const NOW_UTC = Date.UTC(2026, 11, 16, 9, 30, 0);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(pinDateScript(NOW_UTC));
});

async function importBackup(page: Page, opts: StatsBackupOptions): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByLabel('Importuj kopię').setInputFiles({
    name: 'kopia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(buildStatsBackup(opts)),
  });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Importuj' }).click();
  await expect(page.getByText('Kopia została wczytana.')).toBeVisible();
}

/** Import i wejście w Statystyki (pełne przeładowanie: dane z IndexedDB). */
async function openStats(page: Page, opts: Partial<StatsBackupOptions> = {}): Promise<void> {
  await importBackup(page, { today: TODAY, ...opts });
  await page.goto('/statystyki');
  await expect(page.getByRole('heading', { level: 1, name: 'Statystyki' })).toBeVisible();
  await expect(page.locator('p.text-stat')).toBeVisible();
}

/** Otwiera wszystkie tabele wykresów (etykieta przycisku zmienia się po kliknięciu). */
async function openAllTables(page: Page): Promise<void> {
  const show = page.getByRole('button', { name: 'Pokaż tabelę' });
  const n = await show.count();
  for (let i = 0; i < n; i += 1) await show.first().click();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Główna nawigacja' });
const bigNumber = (page: Page) => page.locator('p.text-stat');
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
}

test.describe('widok tygodnia i nawigacja', () => {
  test('duża liczba, sesje, tabela i podsumowanie', async ({ page }) => {
    await openStats(page);
    await expect(bigNumber(page)).toHaveText('47 min');
    await expect(page.getByText('Ukończone sesje: 2')).toBeVisible();
    await expect(page.getByText('Zakończone wcześniej: 1')).toBeVisible();

    await page.getByRole('button', { name: 'Pokaż tabelę' }).first().click();
    const table = page.locator('table').first();
    await expect(table.locator('tbody tr')).toHaveCount(7);
    // brief: „niedz.” = 20 min; dziś jest środa, więc 20 min jest w „śr.” (Ruling w raporcie)
    await expect(table.getByRole('row', { name: /^pon\./ })).toContainText('25 min');
    await expect(table.getByRole('row', { name: /^wt\./ })).toContainText('2 min');
    await expect(table.getByRole('row', { name: /^śr\./ })).toContainText('20 min');
    await expect(table.getByRole('row', { name: /^niedz\./ })).toContainText('brak sesji');
    await expect(table.getByRole('row', { name: /^niedz\./ })).not.toContainText('0 min');

    // 47 min < 70 min z tego samego odcinka poprzedniego tygodnia → „lessThanLastWeek”
    await expect(
      page.getByText('47 min skupienia. Spokojniejszy tydzień też się liczy.'),
    ).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/(^|\s)0 min/);
  });

  test('Poprzedni / wstecz / Następny', async ({ page }) => {
    await openStats(page);
    const next = page.getByRole('button', { name: /^Następny tydzień/ });
    await expect(next).toBeDisabled();
    await page.getByRole('button', { name: /^Poprzedni tydzień/ }).click();
    await expect(page).toHaveURL(/\/statystyki\?tydzien=2026-12-07$/);
    await expect(bigNumber(page)).toHaveText('1 h 10 min');
    await expect(next).toBeEnabled();

    await page.goBack();
    await expect(page).toHaveURL(/\/statystyki$/);
    await expect(bigNumber(page)).toHaveText('47 min');
    await expect(next).toBeDisabled();
  });
});

test('tydzień z jednym dniem sesji: słupek i tabela', async ({ page }) => {
  await importBackup(page, { today: TODAY, onlyWednesday: true });
  await page.goto('/statystyki');
  await expect(bigNumber(page)).toHaveText('20 min');
  await expect(page.locator('.recharts-bar-rectangle path')).toHaveCount(1);
  await page.getByRole('button', { name: 'Pokaż tabelę' }).first().click();
  const rows = page.locator('table').first().locator('tbody tr');
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(2)).toContainText('20 min');
});

test.describe('faza A', () => {
  test('dzień 2: bez trafności i współczynnika, z sugestią długości sesji', async ({ page }) => {
    await openStats(page, { phaseADay: 2, earlyAbandons: true });
    await expect(heading(page, 'Trafność szacunków')).toHaveCount(0);
    await expect(heading(page, 'Współczynnik realizmu')).toHaveCount(0);
    await expect(page.getByText(/Szacunki były bliżej/)).toHaveCount(0);
    await expect(page.getByText(/Krótsza sesja, np\. 20 min/)).toBeVisible();
    await expect(bigNumber(page)).toBeVisible();
    await expect(heading(page, 'Roślina')).toBeVisible();
    expect(await axeViolations(page), 'faza A').toEqual([]);
  });

  test('dzień 4: oba widoczne, współczynniki', async ({ page }) => {
    await openStats(page, { phaseADay: 4 });
    await expect(heading(page, 'Trafność szacunków')).toBeVisible();
    await expect(heading(page, 'Współczynnik realizmu')).toBeVisible();
    const list = page.getByRole('list', { name: 'Lista współczynników realizmu' });
    await expect(list.getByRole('listitem').filter({ hasText: 'Nauka' })).toHaveText(
      /Nauka\s×1,4\s—\szwykle trwa dłużej niż plan/,
    );
    await expect(list.getByRole('listitem').filter({ hasText: 'Praca' })).toHaveText(
      /Praca\s—\sza mało danych \(2 z 3\)/,
    );
  });
});

test.describe('roślina i tryb ścisły', () => {
  test('włączenie w Ustawieniach, wyłączenie przy „Zaniedbanej” działa od razu', async ({
    page,
  }) => {
    await importBackup(page, { today: TODAY, strict: { health: 1 } });
    await page.goto('/');
    await expect(page.getByText('Etap 3 z 5')).toBeVisible();
    await nav(page).getByRole('link', { name: 'Statystyki' }).click();
    const note = page.getByText('Roślina czeka na ukończoną sesję. Etap zostaje.');
    await expect(note).toBeVisible();
    expect(await axeViolations(page), 'Zaniedbana').toEqual([]);

    await nav(page).getByRole('link', { name: 'Ustawienia' }).click();
    const strict = page.getByRole('switch', { name: 'Tryb ścisły' });
    await expect(strict).toBeChecked();
    expect(await axeViolations(page), 'Ustawienia z trybem ścisłym').toEqual([]);
    await strict.click();
    await expect(strict).not.toBeChecked();
    await nav(page).getByRole('link', { name: 'Statystyki' }).click();
    await expect(heading(page, 'Roślina')).toBeVisible();
    await expect(note).toHaveCount(0);
    await nav(page).getByRole('link', { name: 'Dziś' }).click();
    await expect(page.getByText('Etap 3 z 5')).toBeVisible();
  });

  test('włączenie trybu ścisłego w Ustawieniach', async ({ page }) => {
    await importBackup(page, { today: TODAY });
    const strict = page.getByRole('switch', { name: 'Tryb ścisły' });
    await expect(strict).not.toBeChecked();
    await strict.click();
    await expect(strict).toBeChecked();
    await page.reload();
    await expect(page.getByRole('switch', { name: 'Tryb ścisły' })).toBeChecked();
  });
});

test.describe('ruch wykresu', () => {
  /**
   * Sonda wstrzyknięta przed załadowaniem strony: wysokość pierwszego słupka (`getBBox`) w pierwszej
   * klatce po pojawieniu się i 100 ms później. Recharts animuje przez JS, więc
   * `document.getAnimations()` nic by nie wykazało; pomiar w stronie nie traci klatki na CDP.
   */
  async function armProbe(page: Page): Promise<void> {
    await page.addInitScript(() => {
      const height = (): number | null => {
        const path = document.querySelector('.recharts-bar-rectangle path');
        return path instanceof SVGGraphicsElement ? path.getBBox().height : null;
      };
      const mo = new MutationObserver(() => {
        if (height() === null) return;
        mo.disconnect();
        requestAnimationFrame(() => {
          const first = height() ?? 0;
          setTimeout(() => {
            Object.assign(window, { barHeights: [first, height() ?? 0] });
          }, 100);
        });
      });
      mo.observe(document, { childList: true, subtree: true });
    });
  }

  async function readProbe(page: Page): Promise<[number, number]> {
    const handle = await page.waitForFunction(() => {
      const v: unknown = Reflect.get(window, 'barHeights');
      return v;
    });
    const value: unknown = await handle.jsonValue();
    if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number') {
      throw new Error('brak pomiaru słupka');
    }
    return [value[0], value[1]];
  }

  test('reduce: pierwsza klatka = stan końcowy', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await importBackup(page, { today: TODAY });
    await armProbe(page);
    await page.goto('/statystyki');
    const [first, second] = await readProbe(page);
    expect(first).toBeGreaterThan(0);
    expect(second).toBe(first);
  });

  test('bez reduce: słupek rośnie', async ({ page }) => {
    await importBackup(page, { today: TODAY });
    await armProbe(page);
    await page.goto('/statystyki');
    const [first, second] = await readProbe(page);
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
  });
});

test('360 px, bardzo duży tekst: Statystyki bez poziomego przewijania', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await importBackup(page, {
    today: TODAY,
    strict: { health: 1 },
    earlyAbandons: true,
  });
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
  await nav(page).getByRole('link', { name: 'Statystyki' }).click();
  await expect(bigNumber(page)).toBeVisible();
  await expect(heading(page, 'Współczynnik realizmu')).toBeVisible();
  const width = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width(), 'tabele zamknięte').toBeLessThanOrEqual(360);
  await openAllTables(page);
  expect(await width(), 'tabele otwarte').toBeLessThanOrEqual(360);
  // etykiety nawigacji: stałe 13 px mimo skali tekstu
  const sizes = await nav(page)
    .getByRole('link')
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).fontSize));
  expect(sizes.length).toBeGreaterThan(0);
  for (const s of sizes) expect(s).toBe('13px');
});

test.describe('axe (wcag2a, wcag2aa)', () => {
  // Toast „gotowa offline” pojawia się, gdy SW skończy instalację — w losowej chwili skanu
  // i w trakcie animacji (fałszywy błąd kontrastu). SW sprawdza shell.spec (offline).
  test.use({ serviceWorkers: 'block' });
  test('Statystyki: pełne, z tabelą otwartą i zamkniętą, z tooltipem', async ({ page }) => {
    await openStats(page, { earlyAbandons: true });
    expect(await axeViolations(page), 'pełne, tabela zamknięta').toEqual([]);
    await openAllTables(page);
    await expect(page.getByRole('button', { name: 'Ukryj tabelę' }).first()).toBeVisible();
    expect(await axeViolations(page), 'tabela otwarta').toEqual([]);
    await page.getByRole('button', { name: 'Ukryj tabelę' }).first().click();
    await page.locator('.recharts-bar-rectangle').first().click();
    await expect(page.locator('.recharts-tooltip-wrapper').first()).toBeVisible();
    expect(await axeViolations(page), 'tooltip').toEqual([]);
  });

  test('Statystyki: stan pusty', async ({ page }) => {
    await page.goto('/statystyki');
    await expect(page.getByText('Jeszcze nic do pokazania')).toBeVisible();
    expect(await axeViolations(page), 'pusty').toEqual([]);
  });

  test('Dziś i Tydzień z danymi', async ({ page }) => {
    await importBackup(page, { today: TODAY });
    await page.goto('/');
    await expect(page.getByText('Zadanie 8').first()).toBeVisible();
    expect(await axeViolations(page), 'Dziś').toEqual([]);
    await page.goto('/?widok=tydzien');
    await expect(page.getByText('Zadanie 8').first()).toBeVisible();
    expect(await axeViolations(page), 'Tydzień').toEqual([]);
  });
});

test('offline po aktywacji SW: Statystyki i Fokus; trwająca sesja biegnie dalej', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'tylko chromium');
  test.skip(test.info().project.name !== 'chromium', 'tylko desktop chromium');
  await importBackup(page, { today: TODAY });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  }
  await context.setOffline(true);
  await page.goto('/statystyki');
  await expect(bigNumber(page)).toHaveText('47 min');
  // wejście w Fokus przez NavBar (nawigacja klientowa), start sesji
  await nav(page).getByRole('link', { name: 'Fokus' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();
  const secs = async (): Promise<number> => {
    const [m, s] = ((await timer.textContent()) ?? '0:0').split(':').map(Number);
    return (m ?? 0) * 60 + (s ?? 0);
  };
  const before = await secs();
  // z powrotem na Statystyki (historia routera): sesja trwa, ekran działa offline
  await page.goBack();
  await expect(page).toHaveURL(/\/statystyki$/);
  await expect(bigNumber(page)).toHaveText('47 min');
  await expect(page.getByText(/^Sesja trwa · zostało \d+ min$/)).toBeVisible();
  // i do sesji: zegar zszedł niżej (bez sztywnego czekania)
  await page.goForward();
  await expect(timer).toBeVisible();
  await expect.poll(secs, { timeout: 10_000 }).toBeLessThan(before - 1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
