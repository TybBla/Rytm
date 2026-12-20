import { expect, test, type Locator, type Page } from '@playwright/test';
import { pinDateScript } from './fixtures/pinnedDate.ts';
import {
  buildVisualBackup,
  RICH_NOTE_ID,
  SUMMARY_SESSION_ID,
  VISUAL_NOW,
  type VisualBackupOptions,
} from './fixtures/visualData.ts';

/**
 * Zrzuty wizualne (1f, Task 11; projekt `visual`, 390×844). Chwila „teraz” jest przypięta tylko
 * w `Date` (`pinDateScript`), bo `page.clock.setFixedTime` zatrzymuje też timery Recharts i Dexie.
 * Wzorce są platformowe (`-visual-linux`): aktualizuje je `npm run e2e:visual:update` na Linuksie.
 */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(pinDateScript(VISUAL_NOW));
});

async function importBackup(page: Page, opts: VisualBackupOptions = {}): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByLabel('Importuj kopię').setInputFiles({
    name: 'kopia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(buildVisualBackup(opts)),
  });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Importuj' }).click();
  await expect(page.getByText('Kopia została wczytana.')).toBeVisible();
}

async function setXlarge(page: Page): Promise<void> {
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
}

/** Pełne przeładowanie (dane z IndexedDB), czekanie na fonty i brak przewijania poziomego. */
async function open(page: Page, url: string, ready: Locator): Promise<void> {
  await page.goto(url);
  await expect(ready).toBeVisible();
  await settle(page);
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Na stronie wyższej niż okno stały pasek nawigacji nachodziłby w zrzucie na środek treści. */
const HIDE_FIXED_NAV = 'nav[aria-label="Główna nawigacja"] { visibility: hidden !important; }';

const SHOT = {
  animations: 'disabled',
  caret: 'hide',
  maxDiffPixelRatio: 0.01,
  fullPage: true,
} as const;

async function shot(page: Page, name: string, mask: Locator[] = []): Promise<void> {
  await settle(page);
  const tall = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
  const style = tall ? await page.addStyleTag({ content: HIDE_FIXED_NAV }) : undefined;
  await expect(page).toHaveScreenshot(name, { ...SHOT, mask });
  await style?.evaluate((el) => {
    el.parentNode?.removeChild(el);
  });
}

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const statsReady = (page: Page) => page.locator('p.text-stat');

test('Dziś i Tydzień', async ({ page }) => {
  await importBackup(page);
  await open(page, '/', page.getByRole('heading', { level: 1 }));
  await shot(page, 'dzis.png');
  await open(page, '/?widok=tydzien', page.getByRole('radio', { name: 'Tydzień', checked: true }));
  await shot(page, 'tydzien.png');
});

test('Fokus: wybór, sesja wstrzymana, podsumowanie', async ({ page }) => {
  await importBackup(page);
  await open(page, '/fokus', page.getByRole('button', { name: 'Start', exact: true }));
  await shot(page, 'fokus-wybor.png');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.getByText('Wstrzymano', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText('25:00');
  await shot(page, 'fokus-sesja.png');
  // aktywna sesja przesłania podsumowanie, więc dane wracają do stanu z importu
  await importBackup(page);
  await open(
    page,
    `/fokus?sesja=${SUMMARY_SESSION_ID}`,
    page.getByText('Sesja zakończona').first(),
  );
  await shot(page, 'fokus-podsumowanie.png');
});

test('Notatki: lista i edytor', async ({ page }) => {
  await importBackup(page);
  await open(page, '/notatki', h1(page, 'Notatki'));
  await shot(page, 'notatki-lista.png');
  await open(page, `/notatki/${RICH_NOTE_ID}`, page.locator('.ProseMirror'));
  await expect(page.locator('.ProseMirror table')).toBeVisible();
  // emoji callouta zależy od czcionki systemowej (różni się między środowiskami), więc maska
  await shot(page, 'notatka-edytor.png', [page.locator('.note-callout-emoji')]);
});

test('Statystyki: dane, pusto, faza A, ustawienia', async ({ page }) => {
  await importBackup(page);
  await open(page, '/statystyki', statsReady(page));
  await shot(page, 'statystyki.png');
  await open(page, '/ustawienia', h1(page, 'Ustawienia'));
  await shot(page, 'ustawienia.png');

  await importBackup(page, { empty: true });
  await open(page, '/statystyki', page.getByText('Jeszcze nic do pokazania'));
  await expect(page.getByRole('link', { name: 'Zacznij sesję' })).toBeVisible();
  await shot(page, 'statystyki-pusto.png');

  await importBackup(page, { phaseA: true });
  await open(page, '/statystyki', statsReady(page));
  await expect(page.getByRole('heading', { name: 'Trafność szacunków' })).toHaveCount(0);
  await shot(page, 'statystyki-faza-a.png');
});

test('Roślina: 5 etapów i „Zaniedbana”', async ({ page }) => {
  const states: { name: string; opts: VisualBackupOptions }[] = [
    ...[0, 3, 8, 15, 25].map((growthPoints, i) => ({
      name: `etap-${String(i + 1)}`,
      opts: { plant: { growthPoints } },
    })),
    { name: 'zaniedbana', opts: { plant: { growthPoints: 9, neglected: true } } },
  ];
  const images: string[] = [];
  for (const s of states) {
    await importBackup(page, s.opts);
    await open(page, '/statystyki', statsReady(page));
    const panel = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Roślina', exact: true }) });
    await expect(panel).toBeVisible();
    const buf = await panel.screenshot({ animations: 'disabled', caret: 'hide' });
    images.push(`<img alt="${s.name}" src="data:image/png;base64,${buf.toString('base64')}">`);
  }
  await page.goto('about:blank');
  await page.setContent(
    `<body style="margin:0;background:#fff;display:flex;flex-direction:column;gap:8px;width:390px">${images.join('')}</body>`,
  );
  await expect(page.locator('img')).toHaveCount(6);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await expect(page).toHaveScreenshot('roslina-etapy.png', SHOT);
});

test('duży tekst: Dziś i Statystyki', async ({ page }) => {
  await importBackup(page);
  await setXlarge(page);
  await open(page, '/', page.getByRole('heading', { level: 1 }));
  await shot(page, 'dzis-xlarge.png');
  await open(page, '/statystyki', statsReady(page));
  await shot(page, 'statystyki-xlarge.png');
});
