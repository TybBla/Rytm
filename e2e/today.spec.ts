import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });

test.beforeEach(async ({ page }) => {
  // zegar musi być zainstalowany przed `goto`
  await page.clock.install({ time: new Date('2026-12-18T08:00:00+01:00') });
});

async function addTask(
  page: Page,
  title: string,
  minutes: string,
  time?: string,
): Promise<void> {
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Tytuł').fill(title);
  await sheet.getByRole('radio', { name: minutes }).click();
  if (time !== undefined) await sheet.getByLabel('Godzina').fill(time);
  await sheet.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sheet).toBeHidden();
}

async function seedTwo(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Spokojny dzień' })).toBeVisible();
  await addTask(page, 'Zadanie A', '25 min', '09:00');
  await addTask(page, 'Zadanie B', '45 min');
}

const teraz = (page: Page) => page.getByRole('region', { name: 'Teraz' });
const next = (page: Page) => page.getByRole('region', { name: 'Następne' });

test('UC1: plan dnia — dwa zadania, karta „Teraz” i „Następne”', async ({ page }) => {
  await seedTwo(page);
  await expect(teraz(page).getByRole('heading', { name: 'Zadanie A' })).toBeVisible();
  await expect(teraz(page)).toContainText('09:00–09:25 · 25 min');
  await expect(next(page)).toContainText('Zadanie B');
});

test('odhaczenie z cofnięciem', async ({ page }) => {
  await seedTwo(page);
  // zadanie z karty „Teraz” odhacza się jej przyciskiem (checkbox jest tylko w „Następne”)
  await teraz(page).getByRole('button', { name: 'Zrobione' }).click();
  await expect(teraz(page).getByRole('heading', { name: 'Zadanie B' })).toBeVisible();
  await page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(teraz(page).getByRole('heading', { name: 'Zadanie A' })).toBeVisible();
});

test('północ: sam timer przenosi ekran na nowy dzień (bez zdarzeń wybudzenia)', async ({
  page,
}) => {
  await seedTwo(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Piątek, 18 grudnia');
  await page.clock.runFor('16:00:00');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobota, 19 grudnia');
  await expect(page.getByRole('button', { name: /Do przeniesienia/ })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(page.getByRole('button', { name: /Do przeniesienia \(2\)/ })).toBeVisible();
});

test('północ: skok zegara i wybudzenie karty, potem „Na dziś”', async ({ page }) => {
  await seedTwo(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Piątek, 18 grudnia');
  await page.clock.setSystemTime(new Date('2026-12-19T00:30:00+01:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobota, 19 grudnia');
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  const overdue = page.getByRole('button', { name: /Do przeniesienia \(2\)/ });
  await expect(overdue).toBeVisible();
  await overdue.click();
  await page.getByRole('button', { name: 'Na dziś: Zadanie A' }).click();
  await expect(page.getByRole('button', { name: /Do przeniesienia \(1\)/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Dziś' }).click();
  await expect(page.getByText('Zadanie A').first()).toBeVisible();
  await expect(teraz(page).getByRole('heading', { name: 'Zadanie A' })).toBeVisible();
});

test('tydzień: przełącznik, pasek dni i dodanie terminu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(page).toHaveURL(/\?widok=tydzien/);
  await expect(page.getByRole('group', { name: 'Dni tygodnia' }).getByRole('button')).toHaveCount(
    7,
  );
  await page.getByRole('button', { name: 'Dodaj termin' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Tytuł').fill('Termin X');
  await sheet.getByLabel('Data').fill('2026-12-20');
  await sheet.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('region', { name: 'Terminy' })).toContainText('Termin X');
});

test('axe: Dziś, Tydzień (z „Do przeniesienia”), arkusz', async ({ page }) => {
  const axe = async (): Promise<string[]> =>
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    );
  await seedTwo(page);
  // toasty „Zapisano” znikają dopiero po upływie czasu; w trakcie animacji kontrast bywa pośredni
  await page.clock.runFor(10_000);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  expect(await axe(), 'Dziś').toEqual([]);

  await page.clock.runFor('16:00:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(page.getByRole('group', { name: 'Dni tygodnia' })).toBeVisible();
  expect(await axe(), 'Tydzień').toEqual([]);
  await page.getByRole('button', { name: /Do przeniesienia/ }).click();
  await expect(page.getByRole('button', { name: 'Na dziś: Zadanie A' })).toBeVisible();
  expect(await axe(), 'Tydzień, rozwinięte').toEqual([]);

  await page.getByRole('radio', { name: 'Dziś' }).click();
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await axe(), 'arkusz').toEqual([]);
});

test('360 px, bardzo duży tekst: Dziś, Tydzień i arkusz z zadaniami bez poziomego przewijania', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/ustawienia');
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await addTask(page, 'Zadanie A', '25 min', '13:00');
  await addTask(page, 'Zadanie B', '45 min');
  await page.clock.runFor(10_000);
  const width = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width()).toBeLessThanOrEqual(360);
  await expect(teraz(page)).toBeVisible();

  await page.getByRole('radio', { name: 'Tydzień' }).click();
  await expect(page.getByRole('group', { name: 'Dni tygodnia' })).toBeVisible();
  expect(await width()).toBeLessThanOrEqual(360);

  await page.getByRole('radio', { name: 'Dziś' }).click();
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await width()).toBeLessThanOrEqual(360);
});
