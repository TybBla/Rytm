import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });

test.beforeEach(async ({ context }) => {
  // zegar kontekstu: wspólny dla kart, zainstalowany przed `goto`
  await context.clock.install({ time: new Date('2026-12-18T09:00:00+01:00') });
});

async function addTask(page: Page, title: string, minutes: string, time?: string): Promise<void> {
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Tytuł').fill(title);
  await sheet.getByRole('radio', { name: minutes }).click();
  if (time !== undefined) await sheet.getByLabel('Godzina').fill(time);
  await sheet.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sheet).toBeHidden();
}

async function seedTask(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Spokojny dzień' })).toBeVisible();
  await addTask(page, 'Zadanie A', '25 min', '09:00');
}

const timer = (page: Page) => page.getByRole('timer');

/** Z Dziś: „Start fokusu” → ustawienie → „Start”. */
async function startFromToday(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Start fokusu' }).click();
  await expect(page).toHaveURL(/\/fokus\?zadanie=/);
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await expect(start).toBeFocused();
  await start.click();
  await expect(timer(page)).toBeVisible();
}

/** Start bez zadania: ustawienie z domyślną długością. */
async function startBare(page: Page): Promise<void> {
  await page.goto('/fokus');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(timer(page)).toBeVisible();
}

async function dbSessions(page: Page): Promise<{ status: string; accumulatedActiveMs: number }[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('rytm');
        open.onerror = () => {
          reject(new Error(String(open.error)));
        };
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('sessions').objectStore('sessions').getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result);
          };
          req.onerror = () => {
            reject(new Error(String(req.error)));
          };
        };
      }),
  );
}

async function setXlarge(page: Page): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
}

test('UC sesji: pauza, +5 min, koniec czasu i podsumowanie plan vs fakt', async ({
  page,
  context,
}) => {
  await seedTask(page);
  await startFromToday(page);
  await expect(page).toHaveURL(/\/fokus$/);
  await expect(timer(page)).toHaveText('25:00');

  await context.clock.runFor('10:00');
  await expect(timer(page)).toHaveText('15:00');

  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.getByText('Wstrzymano', { exact: true }).first()).toBeVisible();
  await context.clock.runFor('05:00');
  await expect(timer(page)).toHaveText('15:00');

  await page.getByRole('button', { name: 'Wznów' }).click();
  await page.getByRole('button', { name: '+5 min' }).click();
  await expect(page.getByText('z 30:00')).toBeVisible();

  await context.clock.runFor('20:00');
  await expect(page).toHaveURL(/\?sesja=/);
  await expect(page.getByText('Sesja zakończona').first()).toBeVisible();
  await expect(page.getByText('Zaplanowano')).toBeVisible();
  await expect(page.getByText('Faktycznie')).toBeVisible();
  await expect(page.getByText('30 min').first()).toBeVisible();
  await expect(page.getByText('1,2× więcej niż plan')).toBeVisible();
});

test('przeładowanie w trakcie: pytanie „Wznów” i czas biegnie dalej', async ({ page, context }) => {
  await startBare(page);
  await context.clock.runFor('05:00');
  await expect(timer(page)).toHaveText('20:00');

  await page.reload();
  await expect(page.getByText('Sesja nadal trwa. Wznowić?')).toBeVisible();
  await page.getByRole('button', { name: 'Wznów' }).click();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await expect(timer(page)).toHaveText(/^(20:00|19:5\d)$/);
});

test('dwie karty: obserwator, przejęcie i jedno zakończenie', async ({ page, context }) => {
  await startBare(page);
  const hasLocks = await page.evaluate(() => 'locks' in navigator);
  test.skip(!hasLocks, 'Brak navigator.locks w tej przeglądarce');
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/fokus');
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
  await second.getByRole('button', { name: 'Przejmij tutaj' }).click();
  await expect(second.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await expect(page.getByText('Sesja trwa w innej karcie')).toBeVisible();

  await second.getByRole('button', { name: 'Zakończ' }).click();
  await second.getByRole('button', { name: 'Skończone' }).click();
  await expect(second).toHaveURL(/\?sesja=|\/fokus$/);
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeHidden();

  const sessions = await dbSessions(page);
  expect(sessions).toHaveLength(1);
  expect(sessions[0]?.status).toBe('completed');
});

test('sesja krótsza niż minuta: łagodny komunikat, bez prośby o powiadomienia', async ({
  page,
  context,
}) => {
  await startBare(page);
  await context.clock.runFor(30_000);
  await page.getByRole('button', { name: 'Zakończ' }).click();
  await page.getByRole('button', { name: 'Skończone' }).click();
  await expect(page.getByText('Za krótka, by się liczyć. Nic się nie stało.')).toBeVisible();
  await expect(page.getByText(/Dać znać, gdy sesja/)).toHaveCount(0);
});

test('powiadomienia: prośba dopiero po ukończonej sesji, zgoda → Ustawienia „Włączone”', async ({
  page,
  context,
}) => {
  await startBare(page);
  await context.clock.runFor('25:00');
  await expect(page).toHaveURL(/\?sesja=/);
  await expect(page.getByText(/Dać znać, gdy sesja/)).toBeVisible();

  await context.grantPermissions(['notifications']);
  await page.getByRole('button', { name: 'Włącz powiadomienia' }).click();

  await page.goto('/ustawienia');
  await expect(page.getByText('Włączone')).toBeVisible();
});

test('versionchange: druga karta podnosi wersję bazy, pierwsza prosi o odświeżenie', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/ustawienia');
  await second.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const q = indexedDB.open('rytm', 999);
        q.onerror = () => {
          reject(new Error(String(q.error)));
        };
        q.onsuccess = () => {
          q.result.close();
          resolve(null);
        };
      }),
  );

  await expect(page.getByText('Rytm został zaktualizowany w innej karcie')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeVisible();
});

async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
}

test('axe: ustawienie sesji, sesja (running, paused, dialog „Zakończ”) i podsumowanie', async ({
  page,
  context,
}) => {
  await seedTask(page);
  await context.clock.runFor(10_000);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Start fokusu' }).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  expect(await axeViolations(page), 'ustawienie').toEqual([]);

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(timer(page)).toBeVisible();
  await context.clock.runFor('02:00');
  expect(await axeViolations(page), 'sesja running').toEqual([]);

  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.getByRole('button', { name: 'Wznów' })).toBeVisible();
  expect(await axeViolations(page), 'sesja paused').toEqual([]);

  await page.getByRole('button', { name: 'Zakończ' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  expect(await axeViolations(page), 'dialog Zakończ').toEqual([]);

  await page.getByRole('button', { name: 'Skończone' }).click();
  await expect(page).toHaveURL(/\?sesja=/);
  await expect(page.getByText('Sesja zakończona').first()).toBeVisible();
  expect(await axeViolations(page), 'podsumowanie').toEqual([]);
});

test('360 px, bardzo duży tekst: sesja 65 min i podsumowanie bez poziomego przewijania', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await setXlarge(page);
  await page.goto('/fokus');
  await page.getByRole('radio', { name: 'Własna' }).click();
  await page.getByRole('spinbutton').fill('65');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(timer(page)).toHaveText('1:05:00');
  const width = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width(), 'sesja').toBeLessThanOrEqual(360);

  await page.getByRole('button', { name: 'Pauza' }).click();
  expect(await width(), 'pauza').toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: 'Wznów' }).click();

  await context.clock.runFor('01:05:00');
  await expect(page).toHaveURL(/\?sesja=/);
  await expect(page.getByText('Sesja zakończona').first()).toBeVisible();
  expect(await width(), 'podsumowanie').toBeLessThanOrEqual(360);
});
