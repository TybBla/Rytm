import { expect, test, type Locator, type Page } from '@playwright/test';
import { buildLoadBackup } from './fixtures/loadBackup.ts';

/**
 * NFR1 (spec §12, §21; Ruling 25 planu 1f): 1000 zadań, 1500 sesji, 500 notatek po 10 linków.
 * Czasy mierzone w stronie (`performance.now()` + MutationObserver), bez kwantyzacji przez
 * polling `expect`. Wyniki trafiają do adnotacji `nfr:<nazwa>` (ms) i do konsoli.
 */
test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'Pomiar: Chromium na komputerze (CDP)',
);

/**
 * „Dziś” w strefie Europe/Warsaw z prawdziwego zegara. Bez `page.clock`: fałszuje on
 * `performance.now()` (nie zeruje się między dokumentami), więc pomiar w stronie byłby zły.
 */
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());
const NOTE_ROWS = 'main ul > li';
const BIG_NUMBER = 'p.text-stat';

interface Done {
  selector: string;
  minCount: number;
  /** Warunek dodatkowy: tekst pierwszego elementu różni się od tego. */
  textNot?: string;
}

function record(name: string, ms: number): void {
  test.info().annotations.push({ type: `nfr:${name}`, description: ms.toFixed(1) });
  console.log(`NFR1 ${name}=${ms.toFixed(1)}ms`);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const m = sorted[mid];
  if (m === undefined) throw new Error('brak pomiarów');
  return sorted.length % 2 === 1 ? m : (m + (sorted[mid - 1] ?? m)) / 2;
}

async function importBackup(page: Page, json: string): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByLabel('Importuj kopię').setInputFiles({
    name: 'kopia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(json),
  });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Importuj' }).click();
  await expect(page.getByText('Kopia została wczytana.')).toBeVisible();
}

/** Od początku nawigacji (po `goto`) do spełnienia warunku; wartość `performance.now()`. */
async function sinceNavigation(page: Page, done: Done): Promise<number> {
  return page.evaluate(
    (d) =>
      new Promise<number>((resolve) => {
        const ok = (): boolean => {
          const els = document.querySelectorAll(d.selector);
          return (
            els.length >= d.minCount &&
            (d.textNot === undefined || els[0]?.textContent !== d.textNot)
          );
        };
        if (ok()) {
          resolve(performance.now());
          return;
        }
        const obs = new MutationObserver(() => {
          if (ok()) {
            obs.disconnect();
            resolve(performance.now());
          }
        });
        obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      }),
    done,
  );
}

/** Od kliknięcia (faza przechwytywania) do spełnienia warunku. */
async function afterClick(
  page: Page,
  target: Locator,
  done: Done,
  trigger: 'click' | 'input' = 'click',
): Promise<number> {
  await page.evaluate(
    ({ d, ev }) => {
      const p = new Promise<number>((resolve) => {
        let t0 = 0;
        document.addEventListener(
          ev,
          () => {
            t0 = performance.now();
          },
          { once: true, capture: true },
        );
        const ok = (): boolean => {
          const els = document.querySelectorAll(d.selector);
          return (
            els.length >= d.minCount &&
            (d.textNot === undefined || els[0]?.textContent !== d.textNot)
          );
        };
        const obs = new MutationObserver(() => {
          if (t0 > 0 && ok()) {
            obs.disconnect();
            resolve(performance.now() - t0);
          }
        });
        obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      });
      Reflect.set(window, '__nfrDone', p);
    },
    { d: done, ev: trigger },
  );
  if (trigger === 'click') await target.click();
  else await target.press('0');
  return page.evaluate(async (): Promise<number> => {
    const p: unknown = Reflect.get(window, '__nfrDone');
    if (!(p instanceof Promise)) throw new Error('brak pomiaru');
    const ms: unknown = await p;
    if (typeof ms !== 'number') throw new Error('zły pomiar');
    return ms;
  });
}

async function bigNumber(page: Page): Promise<string> {
  const text = await page.locator(BIG_NUMBER).first().textContent();
  if (text === null || text.trim() === '') throw new Error('brak dużej liczby');
  return text;
}

test.describe('NFR1: 1000 zadań, 1500 sesji, 500 notatek', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(240_000);
    await importBackup(
      page,
      buildLoadBackup({ tasks: 1000, sessions: 1500, notes: 500, linksPerNote: 10, today: TODAY }),
    );
  });

  test('Dziś i Tydzień', async ({ page }) => {
    await page.goto('/');
    const todayMs = await sinceNavigation(page, {
      selector: 'section[aria-label="Teraz"]',
      minCount: 1,
    });
    record('dzis', todayMs);

    const weekMs = await afterClick(
      page,
      page
        .getByRole('radio', { name: 'Tydzień' })
        .or(page.getByRole('button', { name: 'Tydzień' }))
        .first(),
      { selector: '[aria-label="Dni tygodnia"] button', minCount: 7 },
    );
    record('tydzien', weekMs);
    await expect(page.locator('#week-day')).toBeVisible();

    expect(todayMs).toBeLessThan(1500);
    expect(weekMs).toBeLessThan(500);
  });

  test('Statystyki: wejście i zmiana tygodnia', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('section[aria-label="Teraz"]')).toBeVisible();
    const statsMs = await afterClick(
      page,
      page
        .getByRole('navigation', { name: 'Główna nawigacja' })
        .getByRole('link', { name: 'Statystyki' }),
      { selector: '.recharts-bar-rectangle', minCount: 1 },
    );
    record('statystyki', statsMs);
    await expect(page.locator(BIG_NUMBER).first()).toBeVisible();

    const before = await bigNumber(page);
    const prevMs = await afterClick(
      page,
      page.getByRole('button', { name: /^Poprzedni tydzień:/ }),
      { selector: BIG_NUMBER, minCount: 1, textNot: before },
    );
    record('statystyki-poprzedni', prevMs);

    expect(statsMs).toBeLessThan(1500);
    expect(prevMs).toBeLessThan(500);
  });

  test('Notatki: lista, wyszukiwanie (mediana z 5), otwarcie', async ({ page }) => {
    await page.goto('/notatki');
    const listMs = await sinceNavigation(page, { selector: NOTE_ROWS, minCount: 500 });
    record('notatki-lista', listMs);

    const rows = page.locator(NOTE_ROWS);
    const search = page.getByLabel('Szukaj w notatkach');
    const samples: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      await search.fill('');
      await expect(rows).toHaveCount(500);
      // „Notatka 250”: tytuł + 10 notatek linkujących (zajawka zawiera tytuł) = 11 wierszy.
      // Pomiar od zdarzenia `input` ostatniego znaku (z debounce 150 ms).
      await search.pressSequentially('Notatka 25', { delay: 5 });
      await expect(rows.first()).toBeVisible();
      await expect.poll(async () => rows.count()).toBeGreaterThan(0);
      await page.waitForTimeout(300); // debounce i render częściowego wyniku
      samples.push(await afterClick(page, search, { selector: NOTE_ROWS, minCount: 11 }, 'input'));
      await expect(rows).toHaveCount(11);
    }
    const searchMs = median(samples);
    record('notatki-szukaj-mediana', searchMs);
    record('notatki-szukaj-max', Math.max(...samples));
    await expect(rows.first()).toContainText('Notatka 250');

    const openMs = await afterClick(page, rows.first().getByText('Notatka 250').first(), {
      selector: '.note-content a.note-link',
      minCount: 10,
    });
    record('notatki-otwarcie', openMs);

    expect(listMs).toBeLessThan(1500);
    expect(searchMs).toBeLessThan(300);
    expect(openMs).toBeLessThan(1500);
  });

  test('dławienie CPU ×4: lista notatek i Statystyki na zimno', async ({ context }) => {
    const throttled = async (): Promise<Page> => {
      const p = await context.newPage();
      const cdp = await context.newCDPSession(p);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      return p;
    };

    const notesPage = await throttled();
    await notesPage.goto('/notatki');
    const listMs = await sinceNavigation(notesPage, { selector: NOTE_ROWS, minCount: 500 });
    record('x4-notatki-lista', listMs);
    await notesPage.close();

    const statsPage = await throttled();
    await statsPage.goto('/');
    await expect(statsPage.locator('section[aria-label="Teraz"]')).toBeVisible({ timeout: 20_000 });
    const statsMs = await afterClick(
      statsPage,
      statsPage
        .getByRole('navigation', { name: 'Główna nawigacja' })
        .getByRole('link', { name: 'Statystyki' }),
      { selector: '.recharts-bar-rectangle', minCount: 1 },
    );
    record('x4-statystyki', statsMs);
    await statsPage.close();

    expect(listMs).toBeLessThan(3000);
    expect(statsMs).toBeLessThan(3000);
  });
});
