import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });

test.beforeEach(async ({ context }) => {
  // zegar kontekstu: wspólny dla kart, zainstalowany przed `goto`; płynie sam do chwili
  // `freeze` (tuż po starcie sesji), potem czas przesuwa już tylko `runFor`
  await context.clock.install({ time: new Date('2026-12-18T09:00:00+01:00') });
});

/**
 * Zatrzymuje zegar kontekstu tuż po starcie sesji: od teraz czas przesuwa tylko `runFor`,
 * więc odczyty „25:00”, „15:00” są deterministyczne (rozjazd ≤ czas od kliknięcia „Start”
 * do tej chwili, a zegar zaokrągla sekundy w górę).
 */
async function freeze(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now());
  const context = page.context();
  await context.clock.pauseAt(new Date(now + 20));
  // Zatrzymany zegar nie odpala też timerów 0 ms (React, Dexie): `runFor(0)` odpala je bez
  // przesuwania czasu, więc wartości zegara dalej zmienia wyłącznie `runFor(czas)`.
  const loop = { on: true };
  zeroTimerLoops.push(loop);
  void (async () => {
    while (loop.on) {
      try {
        await context.clock.runFor(0);
        await new Promise((r) => setTimeout(r, 20));
      } catch {
        return;
      }
    }
  })();
}

const zeroTimerLoops: { on: boolean }[] = [];

test.afterEach(() => {
  for (const l of zeroTimerLoops.splice(0)) l.on = false;
});

/** Po zatrzymaniu zegara nowa karta potrzebuje „wirtualnego” czasu na start (timery ładowania). */
async function pump(page: Page, ready: Locator): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    if (await ready.first().isVisible()) return;
    await page.context().clock.runFor(100);
    await page.waitForTimeout(30);
  }
}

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
  await freeze(page);
}

/** Start bez zadania: ustawienie z domyślną długością. */
async function startBare(page: Page): Promise<void> {
  await page.goto('/fokus');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(timer(page)).toBeVisible();
  await freeze(page);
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

/** Pola czasu sesji z IndexedDB (do odczytu zegara z zatrzymanego czasu wirtualnego). */
async function dbSessionTimes(page: Page): Promise<
  {
    startedAt: number;
    plannedMs: number;
    accumulatedActiveMs: number;
    lastResumeEpoch: number | null;
  }[]
> {
  // cast: rekordy sesji z IndexedDB mają te pola (schemat `FocusSession`)
  return (await dbSessions(page)) as unknown as {
    startedAt: number;
    plannedMs: number;
    accumulatedActiveMs: number;
    lastResumeEpoch: number | null;
  }[];
}

/** Jak `formatClock`: sekundy w górę, `mm:ss`. */
function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

async function dbTasks(page: Page): Promise<{ title: string; actualMin?: number }[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('rytm');
        open.onerror = () => {
          reject(new Error(String(open.error)));
        };
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('tasks').objectStore('tasks').getAll();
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
  await pump(page, page.getByText('Zaplanowano'));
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
  await pump(page, page.getByRole('button', { name: 'Wznów' }));
  await expect(page.getByText('Sesja nadal trwa. Wznowić?')).toBeVisible();
  await page.getByRole('button', { name: 'Wznów' }).click();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await expect(timer(page)).toHaveText('20:00');
});

test('dwie karty: obserwator, przejęcie i jedno zakończenie', async ({ page, context }) => {
  await seedTask(page);
  await startFromToday(page);
  const hasLocks = await page.evaluate(() => 'locks' in navigator);
  test.skip(!hasLocks, 'Brak navigator.locks w tej przeglądarce');
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/fokus');
  await pump(second, second.getByText('Sesja trwa w innej karcie'));
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
  await second.getByRole('button', { name: 'Przejmij tutaj' }).click();
  // przejęcie idzie przez blokadę i BroadcastChannel; pod sztucznym zegarem timery trzeba pchnąć
  // (wolny runner CI, Firefox)
  await pump(second, second.getByRole('button', { name: 'Pauza' }));
  await expect(second.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await pump(page, page.getByText('Sesja trwa w innej karcie'));
  await expect(page.getByText('Sesja trwa w innej karcie')).toBeVisible();

  await context.clock.runFor('10:00');
  await second.getByRole('button', { name: 'Zakończ' }).click();
  await second.getByRole('button', { name: 'Skończone' }).click();

  // przejmująca karta: podsumowanie tej sesji
  await expect(second).toHaveURL(/\/fokus\?sesja=/);
  await expect(second.getByText('Sesja zakończona').first()).toBeVisible();
  // druga karta: też nie sesja i nie obserwator — podsumowanie albo ustawienie
  await expect(page.getByText('Sesja trwa w innej karcie')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeHidden();
  await pump(
    page,
    page
      .getByText('Sesja zakończona')
      .first()
      .or(page.getByRole('button', { name: 'Start', exact: true })),
  );
  await expect(
    page
      .getByText('Sesja zakończona')
      .first()
      .or(page.getByRole('button', { name: 'Start', exact: true })),
  ).toBeVisible();

  const sessions = await dbSessions(page);
  expect(sessions).toHaveLength(1);
  expect(sessions[0]?.status).toBe('completed');
  const tasks = await dbTasks(page);
  const task = tasks.find((x) => x.title === 'Zadanie A');
  // 10 min czasu aktywnego, dodane dokładnie raz (nie 20)
  expect(task?.actualMin).toBe(10);
});

test('przeładowanie karty sesji przy drugiej otwartej: pytanie w przeładowanej, druga obserwuje', async ({
  page,
  context,
}) => {
  await startBare(page);
  const hasLocks = await page.evaluate(() => 'locks' in navigator);
  test.skip(!hasLocks, 'Brak navigator.locks w tej przeglądarce');
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/fokus');
  await pump(second, second.getByText('Sesja trwa w innej karcie'));
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
  await context.clock.runFor('05:00');

  // przeładowanie: blokadę dostaje na chwilę druga karta (kolejka), ale oddaje ją na `claim`
  await page.reload();
  await pump(page, page.getByRole('button', { name: 'Wznów' }));
  await expect(page.getByText('Sesja nadal trwa. Wznowić?')).toBeVisible();
  await pump(second, second.getByText('Sesja trwa w innej karcie'));
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
  await expect(second.getByRole('button', { name: 'Wznów' })).toBeHidden();

  await page.getByRole('button', { name: 'Wznów' }).click();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
  // Sesja `running` liczy się także w trakcie przeładowania i pytania (`recoverSession` dolicza
  // czas ścienny), więc do 5:00 dochodzi wirtualny czas z `freeze` i z `pump` przy wczytaniu
  // obu kart (leniwy chunk Fokusu + próg odsłonięcia Suspense: ~0,6 s na kartę). Oczekiwany
  // odczyt liczymy z zatrzymanego zegara strony zamiast stałego „20:00”.
  const [rec] = await dbSessionTimes(page);
  const nowMs = await page.evaluate(() => Date.now());
  if (rec === undefined) throw new Error('brak sesji');
  const elapsed = nowMs - rec.startedAt;
  expect(elapsed).toBeGreaterThanOrEqual(5 * 60_000);
  expect(elapsed).toBeLessThan(5 * 60_000 + 5_000);
  // czas przed przeładowaniem policzony raz (podwójne liczenie dałoby ~10 min)
  expect(rec.accumulatedActiveMs + (nowMs - (rec.lastResumeEpoch ?? nowMs))).toBe(elapsed);
  await expect(timer(page)).toHaveText(clockText(rec.plannedMs - elapsed));
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
});

test('sesja krótsza niż minuta: łagodny komunikat, bez prośby o powiadomienia', async ({
  page,
  context,
}) => {
  await startBare(page);
  await context.clock.runFor(30_000);
  await page.getByRole('button', { name: 'Zakończ' }).click();
  await page.getByRole('button', { name: 'Skończone' }).click();
  await pump(page, page.getByText('Za krótka, by się liczyć. Nic się nie stało.'));
  await expect(page.getByText('Za krótka, by się liczyć. Nic się nie stało.')).toBeVisible();
  await expect(page.getByText(/Dać znać, gdy sesja/)).toHaveCount(0);
});

test('powiadomienia: prośba dopiero po ukończonej sesji, zgoda → Ustawienia „Włączone”', async ({
  page,
  context,
}) => {
  // Atrapa Notification: stan zgody różni się między przeglądarkami i trybami headless (w CI
  // bywa od razu „denied”), a test sprawdza przepływ aplikacji, nie okno przeglądarki.
  // Stan zgody w sessionStorage — przeżywa page.goto.
  await page.addInitScript(() => {
    const KEY = 'e2e.notifyPermission';
    const fake = {
      get permission(): string {
        return sessionStorage.getItem(KEY) ?? 'default';
      },
      requestPermission(): Promise<string> {
        sessionStorage.setItem(KEY, 'granted');
        return Promise.resolve('granted');
      },
    };
    Object.defineProperty(window, 'Notification', { configurable: true, value: fake });
  });
  await startBare(page);
  await context.clock.runFor('25:00');
  await expect(page).toHaveURL(/\?sesja=/);
  await pump(page, page.getByText(/Dać znać, gdy sesja/));
  await expect(page.getByText(/Dać znać, gdy sesja/)).toBeVisible();

  await page.getByRole('button', { name: 'Włącz powiadomienia' }).click();

  await page.goto('/ustawienia');
  await pump(page, page.getByRole('heading', { level: 1 }));
  await pump(page, page.getByText('Włączone'));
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
  // axe używa własnych timerów > 0 ms: przy zatrzymanym zegarze by się zawiesił
  await page.context().clock.resume();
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
  await freeze(page);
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
  await expect(timer(page)).toBeVisible();
  await freeze(page);
  await expect(timer(page)).toHaveText('1:05:00');
  const width = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width(), 'sesja').toBeLessThanOrEqual(360);
  // `overflow-x: hidden` na przodku ukryłby przepełnienie w scrollWidth — mierzymy elementy
  const inside = async (loc: Locator, label: string): Promise<void> => {
    const box = await loc.boundingBox();
    expect(box, label).not.toBeNull();
    expect(box?.x ?? -1, `${label}: x`).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 999), `${label}: prawa krawędź`).toBeLessThanOrEqual(360);
  };
  await inside(timer(page), 'zegar');
  await inside(page.getByRole('button', { name: 'Pauza' }), 'Pauza');
  await inside(page.getByRole('button', { name: 'Zakończ' }), 'Zakończ');

  await page.getByRole('button', { name: 'Pauza' }).click();
  expect(await width(), 'pauza').toBeLessThanOrEqual(360);
  await inside(page.getByRole('button', { name: 'Wznów' }), 'Wznów');
  await page.getByRole('button', { name: 'Wznów' }).click();

  await context.clock.runFor('01:05:00');
  await pump(page, page.getByText('Sesja zakończona').first());
  await expect(page).toHaveURL(/\?sesja=/);
  await expect(page.getByText('Sesja zakończona').first()).toBeVisible();
  expect(await width(), 'podsumowanie').toBeLessThanOrEqual(360);
});

test('axe: obserwator, RecoveryPrompt i DistractionPrompt', async ({ page, context }) => {
  await startBare(page);
  const hasLocks = await page.evaluate(() => 'locks' in navigator);
  test.skip(!hasLocks, 'Brak navigator.locks w tej przeglądarce');

  // DistractionPrompt: nieobecność dłuższa niż karencja (10 s), potem powrót
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await context.clock.runFor('03:00');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#focus-distraction')).toBeVisible();
  // Ruling 30: jedno ogłoszenie w regionie aria-live z AppLayout, sekcja bez role=status
  await expect(page.locator('div[aria-live="polite"]')).toContainText(/To było do nauki/);
  await expect(page.getByRole('status')).toHaveCount(0);
  expect(await axeViolations(page), 'DistractionPrompt').toEqual([]);

  // obserwator
  const second = await context.newPage();
  await second.goto('/fokus');
  await pump(second, second.getByText('Sesja trwa w innej karcie'));
  await expect(second.getByText('Sesja trwa w innej karcie')).toBeVisible();
  expect(await axeViolations(second), 'obserwator').toEqual([]);
  await second.close();

  // RecoveryPrompt: przeładowanie sesji w toku
  await page.reload();
  await pump(page, page.getByRole('button', { name: 'Wznów' }));
  await expect(page.getByText('Sesja nadal trwa. Wznowić?')).toBeVisible();
  expect(await axeViolations(page), 'RecoveryPrompt').toEqual([]);
});
