import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const NAV_PL = ['Dziś', 'Fokus', 'Notatki', 'Statystyki', 'Ustawienia'] as const;
const NAV_EN = ['Today', 'Focus', 'Notes', 'Stats', 'Settings'] as const;
const ROUTES = ['/', '/fokus', '/notatki', '/statystyki', '/ustawienia'] as const;
// Dziś: h1 to jednowierszowa data nagłówka (np. „Piątek, 18 grudnia”)
const H1_PL = [
  /^\p{Lu}\p{Ll}+, \d{1,2} \p{Ll}+$/u,
  'Fokus', // ekran ustawienia sesji (1d)
  'Na razie bez notatek',
  'Jeszcze nic do pokazania',
  'Ustawienia',
] as const;

const nav = (page: Page) =>
  page.getByRole('navigation', { name: /Główna nawigacja|Main navigation/ });

async function pickXlarge(page: Page): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
}

test.describe('PL', () => {
  test.use({ locale: 'pl-PL' });

  test('smoke: tytuł, lang i nawigacja kartami', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1_PL[0]);
    for (const [i, label] of NAV_PL.entries()) {
      await nav(page).getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(
        new RegExp(`^[^?#]*${ROUTES[i] === '/' ? '/' : (ROUTES[i] ?? '')}$`),
      );
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(H1_PL[i] ?? '');
      await expect(nav(page).getByRole('link', { name: label })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  });

  test('ustawienia są trwałe po przeładowaniu', async ({ page }) => {
    await pickXlarge(page);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
    await expect(page.getByRole('radio', { name: /Bardzo duży/ })).toBeChecked();
  });

  test('360 px, bardzo duży: bez poziomego przewijania, etykiety nieucięte', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await pickXlarge(page);
    for (const route of [...ROUTES, '/nie-ma-takiej']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, route).toBeLessThanOrEqual(360);
      const clipped = await nav(page)
        .locator('a span')
        .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).length);
      expect(clipped, route).toBe(0);
    }
  });

  test('import nowszej wersji nie zmienia danych; usunięcie wraca do stanu startowego', async ({
    page,
  }) => {
    await pickXlarge(page);
    const file = {
      name: 'kopia.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ app: 'rytm', schemaVersion: 999, exportedAt: 1, tables: {} }),
      ),
    };
    await page.getByLabel('Importuj kopię').setInputFiles(file);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Importuj' }).click();
    await expect(page.getByText(/nowszej wersji aplikacji/)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');

    await page.getByRole('button', { name: 'Usuń wszystkie dane' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń wszystko' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'normal');
    await expect(page.getByRole('radio', { name: /Normalny/ })).toBeChecked();
  });

  test('axe: 0 naruszeń WCAG A/AA na 5 ekranach i 404', async ({ page }) => {
    for (const route of [...ROUTES, '/nie-ma-takiej']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(results.violations, route).toEqual([]);
    }
  });
});

test.describe('EN', () => {
  test.use({ locale: 'en-US' });

  test('smoke: etykiety po angielsku, lang=en', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    for (const label of NAV_EN) {
      await expect(nav(page).getByRole('link', { name: label })).toBeVisible();
    }
  });
});

test.describe('zmiana języka', () => {
  test.use({ locale: 'pl-PL' });

  test('zmiana języka w Ustawieniach działa bez przeładowania', async ({ page }) => {
    await page.goto('/ustawienia');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
    await page.getByRole('radio', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    for (const label of NAV_EN) {
      await expect(nav(page).getByRole('link', { name: label })).toBeVisible();
    }
  });
});

test('offline: po aktywacji SW /ustawienia działa bez sieci', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'tylko chromium');
  test.skip(test.info().project.name !== 'chromium', 'tylko desktop chromium');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  }
  await context.setOffline(true);
  await page.goto('/ustawienia');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test.describe('PL: leniwe chunki', () => {
  test.use({ locale: 'pl-PL' });

  test('offline: po aktywacji SW leniwe Statystyki i Fokus wczytują się z precache, sesja trwa', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'tylko chromium');
    test.skip(test.info().project.name !== 'chromium', 'tylko desktop chromium');
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
      await page.reload();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    }
    await context.setOffline(true);
    // pierwsze wejście w tym dokumencie: chunk Statystyk z precache
    await page.goto('/statystyki');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // przejście w aplikacji: chunk Fokusu (albo jego prefetch) też z precache
    await nav(page).getByRole('link', { name: 'Fokus' }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByRole('timer')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/statystyki$/);
    await expect(page.getByText(/^Sesja trwa · zostało \d+ min$/)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('błąd chunka Fokusu w trakcie sesji: „Wróć do Dziś” wyprowadza z pełnego ekranu', async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'tylko chromium');
    test.skip(test.info().project.name !== 'chromium', 'tylko desktop chromium');
    // bez SW: żądania chunków widzi `route` (z SW szłyby z precache)
    const context = await browser.newContext({ locale: 'pl-PL', serviceWorkers: 'block' });
    const page = await context.newPage();
    try {
      await page.goto('/fokus');
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await expect(page.getByRole('timer')).toBeVisible();
      await context.route('**/assets/FocusScreen-*.js', (route) => route.abort());
      await page.reload();
      await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać');
      // pełny ekran sesji: bez nawigacji, wyjściem jest link w komunikacie
      await expect(nav(page)).toHaveCount(0);
      await page.getByRole('link', { name: 'Wróć do Dziś' }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(nav(page)).toBeVisible();
      await expect(page.getByText(/^Sesja trwa · zostało \d+ min$/)).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
test.describe('PWA', () => {
  test('manifest standalone z ikoną 512; kontroler SW po przeładowaniu', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'SW tylko chromium');
    await page.goto('/');
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).not.toBeNull();
    const manifest = await page.evaluate(async (h) => {
      const json: unknown = await (await fetch(h ?? '')).json();
      const display: unknown =
        typeof json === 'object' && json !== null ? Reflect.get(json, 'display') : undefined;
      const icons: unknown =
        typeof json === 'object' && json !== null ? Reflect.get(json, 'icons') : undefined;
      const has512 =
        Array.isArray(icons) &&
        icons.some((i: unknown) => {
          const sizes: unknown =
            typeof i === 'object' && i !== null ? Reflect.get(i, 'sizes') : undefined;
          return typeof sizes === 'string' && sizes.split(' ').includes('512x512');
        });
      return { display: typeof display === 'string' ? display : '', has512 };
    }, href);
    expect(manifest.display).toBe('standalone');
    expect(manifest.has512).toBe(true);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  });
});
