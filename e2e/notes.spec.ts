import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { buildNotesBackup } from './fixtures/notes500.ts';

test.use({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });

// ---------- pomocnicze ----------

const editor = (page: Page): Locator => page.getByLabel('Treść notatki');
const titleBox = (page: Page): Locator => page.getByLabel('Tytuł notatki');
const saved = (page: Page): Locator => page.getByRole('status').filter({ hasText: 'Zapisano' });

interface DbNote {
  id: string;
  title: string;
  status: string;
  deletedAt?: number;
  linkedNoteIds: string[];
  doc: unknown;
}

/** Odczyt tabeli `notes` surowym IndexedDB (działa także po `versionchange`). */
async function dbNotes(page: Page): Promise<DbNote[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('rytm');
        open.onerror = () => {
          reject(new Error(String(open.error)));
        };
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('notes').objectStore('notes').getAll();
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

/** Zebrany tekst dokumentu (do porównań „rekord zgodny z widokiem”). */
function docText(node: unknown): string {
  if (typeof node !== 'object' || node === null) return '';
  const text: unknown = Reflect.get(node, 'text');
  const content: unknown = Reflect.get(node, 'content');
  const own = typeof text === 'string' ? text : '';
  return own + (Array.isArray(content) ? content.map(docText).join('') : '');
}

function noteIdFromUrl(page: Page): string {
  const m = /\/notatki\/([^/?#]+)/.exec(page.url());
  if (m?.[1] === undefined) throw new Error(`Brak id notatki w ${page.url()}`);
  return m[1];
}

/** Lista → „Nowa notatka” → tytuł → Enter (fokus w treści) → „Zapisano”. */
async function createNote(page: Page, title: string): Promise<string> {
  await page.goto('/notatki');
  await page.getByRole('button', { name: 'Nowa notatka' }).first().click();
  await expect(page).toHaveURL(/\/notatki\/[^/]+\?nowa=1/);
  await titleBox(page).fill(title);
  await titleBox(page).press('Enter');
  await expect(editor(page)).toBeFocused();
  await expect(saved(page)).toBeVisible();
  return noteIdFromUrl(page);
}

async function openMore(page: Page, item: string): Promise<void> {
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('menuitem', { name: item }).click();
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

async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
}

async function setXlarge(page: Page): Promise<void> {
  await page.goto('/ustawienia');
  await page.getByRole('radio', { name: /Bardzo duży/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'xlarge');
}

/** Przeciągnięcie palcem przez CDP (zdarzenia dotyku → Pointer Events w stronie). */
async function drag(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  opts: { dy?: number; steps?: number; stepMs?: number } = {},
): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const steps = opts.steps ?? 8;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: from.x, y: from.y }],
  });
  for (let i = 1; i <= steps; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: from.x + (dx * i) / steps, y: from.y + ((opts.dy ?? 0) * i) / steps }],
    });
    await page.waitForTimeout(opts.stepMs ?? 16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

// ---------- desktop ----------

test.describe('edytor (desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'Scenariusze klawiaturowe — telefon ma własny blok');

  test('formatowanie i autozapis: struktura przeżywa przeładowanie', async ({ page }) => {
    await createNote(page, 'Notatka A');
    const ed = editor(page);

    await page.keyboard.press('Control+b');
    await page.keyboard.type('Pogrubione');
    await page.keyboard.press('Control+b');
    await page.keyboard.press('Enter');

    await page.keyboard.type('/');
    await page.getByRole('option', { name: 'Nagłówek 2' }).click();
    await page.keyboard.type('Podtytuł');
    await page.keyboard.press('Enter');

    await page.keyboard.type('/');
    await page.getByRole('option', { name: 'Lista zadań' }).click();
    await page.keyboard.type('Zadanie jeden');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');

    await page.keyboard.type('/');
    await page.getByRole('option', { name: 'Callout' }).click();
    await page.keyboard.type('Uwaga w ramce');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');

    await page.keyboard.type('/');
    await page.getByRole('option', { name: 'Tabela 3×3' }).click();
    await expect(ed.locator('table')).toHaveCount(1);
    await expect(saved(page)).toBeVisible();

    await page.reload();
    const after = editor(page);
    await expect(after.getByRole('heading', { level: 2, name: 'Podtytuł' })).toBeVisible();
    await expect(after.locator('strong')).toHaveText('Pogrubione');
    await expect(after.getByRole('checkbox')).toHaveCount(1);
    await expect(after.getByText('Uwaga w ramce')).toBeVisible();
    await expect(after.locator('table')).toHaveCount(1);
    await expect(after.locator('table tr')).toHaveCount(3);
    await expect(after.locator('table td, table th')).toHaveCount(9);
  });

  test('zamknięcie karty w oknie debounce: tekst jest po ponownym otwarciu', async ({
    page,
    context,
  }) => {
    const id = await createNote(page, 'Notatka A');
    const keeper = await context.newPage();
    await keeper.goto('/ustawienia');
    await page.keyboard.type('Szybki tekst');
    await page.close({ runBeforeUnload: true });

    const again = await context.newPage();
    await again.goto(`/notatki/${id}`);
    await expect(editor(again)).toContainText('Szybki tekst');
    await expect(titleBox(again)).toHaveValue('Notatka A');
    await keeper.close();
  });

  test('cofanie: po zapisie Ctrl+Z działa, a tuż po otwarciu nie opróżnia notatki', async ({
    page,
  }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('abc');
    await expect(saved(page)).toBeVisible();
    await expect(editor(page)).toHaveText('abc');

    await page.keyboard.press('Control+z');
    await expect(editor(page)).toHaveText('');
    await page.keyboard.press('Control+Shift+z');
    await expect(editor(page)).toHaveText('abc');
    await expect(saved(page)).toBeVisible();
    await expect.poll(async () => docText((await dbNotes(page))[0]?.doc)).toBe('abc');

    // świeży edytor nie ma historii: Ctrl+Z nie może niczego wymazać
    await page.reload();
    await expect(editor(page)).toHaveText('abc');
    await editor(page).click();
    await page.keyboard.press('Control+z');
    await expect(editor(page)).toHaveText('abc');
    // Ctrl+Z w świeżym edytorze nie zmienia dokumentu, więc nie może wystartować zapis pustej treści
    await expect(page.getByRole('status').filter({ hasText: 'Zapisywanie' })).toHaveCount(0);
    await expect.poll(async () => docText((await dbNotes(page))[0]?.doc)).toBe('abc');
  });

  test('ukrycie karty tuż po pisaniu i przeładowanie: tekst jest', async ({ page }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Ukryta karta');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.reload();
    await expect(editor(page)).toContainText('Ukryta karta');
  });

  test('IME: kompozycja dłuższa niż debounce nie jest przerywana', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Zdarzenia IME przez CDP — tylko Chromium');
    await createNote(page, 'Notatka A');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'zażó', selectionStart: 4, selectionEnd: 4 });
    // kompozycja musi trwać dłużej niż debounce (800 ms) — to jest sens testu
    await page.waitForTimeout(1500);
    await cdp.send('Input.insertText', { text: 'zażó' });
    await expect(editor(page)).toHaveText('zażó');
    await expect(saved(page)).toBeVisible();
    await expect.poll(async () => docText((await dbNotes(page))[0]?.doc)).toBe('zażó');
    // kursor na końcu: kolejny znak ląduje za „zażó”
    await page.keyboard.type('ł');
    await expect(editor(page)).toHaveText('zażół');
  });

  test('linki: nowa notatka z [[, zmiana tytułu i usunięcie (link martwy)', async ({ page }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Zob. [[');
    await page.keyboard.type('Notatka B');
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    await list.getByRole('option', { name: 'Utwórz notatkę „Notatka B”' }).click();
    const link = editor(page).locator('a.note-link');
    await expect(link).toHaveText('Notatka B');
    await expect(saved(page)).toBeVisible();
    const idA = noteIdFromUrl(page);

    // klik → B; panel „Linki zwrotne” zawiera A
    await link.click();
    await expect(titleBox(page)).toHaveValue('Notatka B');
    const backlinks = page.getByRole('region', { name: 'Linki zwrotne' });
    await expect(backlinks.getByText('Notatka A')).toBeVisible();

    // zmiana tytułu B → w A link pokazuje nowy tytuł
    await titleBox(page).fill('Notatka B2');
    await expect(saved(page)).toBeVisible();
    await backlinks.getByRole('link', { name: /Notatka A/ }).click();
    await expect(page).toHaveURL(new RegExp(`/notatki/${idA}$`));
    await expect(editor(page).locator('a.note-link')).toHaveText('Notatka B2');

    // usunięcie B: dialog z ostrzeżeniem o 1 notatce
    await editor(page).locator('a.note-link').click();
    await expect(titleBox(page)).toHaveValue('Notatka B2');
    await openMore(page, 'Usuń notatkę');
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Na tę notatkę wskazuje 1 notatka');
    await dialog.getByRole('button', { name: 'Usuń', exact: true }).click();
    await expect(page.getByText('Usunięto notatkę')).toBeVisible();

    // w A link przekreślony z title „Notatka usunięta”; „Cofnij” przywraca
    await page.goto(`/notatki/${idA}`);
    await expect(editor(page).locator('.note-link-dead')).toHaveAttribute(
      'title',
      'Notatka usunięta',
    );
    await expect(editor(page).locator('.note-link-dead')).toHaveCSS(
      'text-decoration-line',
      'line-through',
    );
  });

  test('linki: „Cofnij” w toaście przywraca żywy link, a martwy tworzy notatkę od nowa', async ({
    page,
  }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('[[');
    await page.keyboard.type('Notatka B');
    await page.getByRole('option', { name: 'Utwórz notatkę „Notatka B”' }).click();
    await expect(saved(page)).toBeVisible();
    const idA = noteIdFromUrl(page);
    await editor(page).locator('a.note-link').click();
    await expect(titleBox(page)).toHaveValue('Notatka B');

    await openMore(page, 'Usuń notatkę');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    // nawigacja po stronie klienta (toast „Cofnij” żyje 5 s i przechodzi między trasami)
    await expect(page).toHaveURL(/\/notatki(\?.*)?$/);
    await page.getByRole('link', { name: /Notatka A/ }).click();
    await expect(page).toHaveURL(new RegExp(`/notatki/${idA}$`));
    await expect(editor(page).locator('.note-link-dead')).toBeVisible();
    await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Cofnij' }).click();
    await expect(editor(page).locator('a.note-link')).toHaveText('Notatka B');
    await expect(editor(page).locator('.note-link-dead')).toHaveCount(0);

    // ponowne usunięcie (bez cofania) → klik martwego linku → nowa notatka, link żywy
    await editor(page).locator('a.note-link').click();
    await openMore(page, 'Usuń notatkę');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    await expect(page).toHaveURL(/\/notatki(\?.*)?$/);
    await page.getByRole('link', { name: /Notatka A/ }).click();
    const dead = editor(page).locator('.note-link-dead');
    await expect(dead).toBeVisible();
    await dead.click();
    await page.getByRole('button', { name: 'Utwórz notatkę „Notatka B”' }).click();
    await expect(editor(page).locator('a.note-link')).toHaveText('Notatka B');
    await expect(editor(page).locator('.note-link-dead')).toHaveCount(0);
    await expect(saved(page)).toBeVisible();
    const notes = await dbNotes(page);
    const live = notes.filter((n) => n.deletedAt === undefined);
    expect(live.map((n) => n.title).sort()).toEqual(['Notatka A', 'Notatka B']);
  });

  test('wklejka: HTML z Worda jest czyszczony, zbyt długi tekst odrzucony z komunikatem', async ({
    page,
  }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Start ');
    await editor(page).evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData(
        'text/html',
        '<p style="color:red">A<img src="x"><a href="javascript:alert(1)">x</a></p>',
      );
      dt.setData('text/plain', 'Ax');
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
      );
    });
    const ed = editor(page);
    await expect(ed).toContainText('Start A');
    await expect(ed.locator('img')).toHaveCount(0);
    await expect(ed.locator('a[href^="javascript"]')).toHaveCount(0);
    await expect(ed.locator('[style*="color"]')).toHaveCount(0);
    const before = await ed.innerText();

    await ed.evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', 'a'.repeat(100_001));
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
      );
    });
    await expect(page.getByText(/Ten tekst jest za długi/)).toBeVisible();
    expect(await ed.innerText()).toBe(before);
  });

  test('dwie karty: czytelnik na żywo, „Edytuj tutaj”, żaden znak nie ginie, brak kopii', async ({
    page,
    context,
  }) => {
    const id = await createNote(page, 'Notatka A');
    const hasLocks = await page.evaluate(() => 'locks' in navigator);
    test.skip(!hasLocks, 'Brak navigator.locks w tej przeglądarce');
    await page.keyboard.type('Pierwsza');
    await expect(saved(page)).toBeVisible();

    const second = await context.newPage();
    await second.goto(`/notatki/${id}`);
    await expect(
      second.getByText('Ta notatka jest otwarta do edycji w innej karcie'),
    ).toBeVisible();
    await expect(editor(second)).toHaveAttribute('contenteditable', 'false');
    await expect(editor(second)).toContainText('Pierwsza');

    await page.keyboard.type(' druga');
    await expect(editor(second)).toContainText('Pierwsza druga');

    await second.getByRole('button', { name: 'Edytuj tutaj' }).click();
    await expect(editor(second)).toHaveAttribute('contenteditable', 'true');
    await expect(editor(page)).toHaveAttribute('contenteditable', 'false');
    await expect(page.getByText('Ta notatka jest otwarta do edycji w innej karcie')).toBeVisible();
    await editor(second).click();
    await second.keyboard.press('Control+End');
    await second.keyboard.type(' trzecia');
    await expect(saved(second)).toBeVisible();
    await expect(editor(page)).toContainText('Pierwsza druga trzecia');

    const notes = await dbNotes(second);
    expect(notes).toHaveLength(1);
    expect(docText(notes[0]?.doc)).toBe('Pierwsza druga trzecia');
  });

  test('aktualizacja bazy w trakcie pisania: ekran „Odśwież”, tekst zachowany', async ({
    page,
    context,
  }) => {
    const id = await createNote(page, 'Notatka A');
    await page.keyboard.type('Tekst przed aktualizacją');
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
    // tekst jest w bazie (opróżnienie przed zamknięciem połączenia) albo w szkicu awaryjnym
    await expect
      .poll(async () => {
        const fromDb = docText((await dbNotes(second)).find((n) => n.id === id)?.doc);
        const draft = await second.evaluate(
          (key) => localStorage.getItem(key),
          `rytm.noteDraft.${id}`,
        );
        return fromDb.includes('Tekst przed aktualizacją') || (draft ?? '').includes('Tekst przed');
      })
      .toBe(true);
  });

  test('eksport: Markdown, HTML bez skryptów, druk bez nawigacji i bez paska w @media print', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Reflect.set(window, '__printCalls', 0);
      window.print = () => {
        Reflect.set(window, '__printCalls', Number(Reflect.get(window, '__printCalls')) + 1);
      };
    });
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Treść z linkiem [[');
    await page.keyboard.type('Notatka B');
    await page.getByRole('option', { name: 'Utwórz notatkę „Notatka B”' }).click();
    await expect(saved(page)).toBeVisible();
    const id = noteIdFromUrl(page);

    const md = page.waitForEvent('download');
    await openMore(page, 'Pobierz Markdown (.md)');
    const mdFile = await md;
    expect(mdFile.suggestedFilename()).toBe('notatka-a.md');
    const mdPath = await mdFile.path();
    const mdText = (await import('node:fs')).readFileSync(mdPath, 'utf8');
    expect(mdText.startsWith('# Notatka A')).toBe(true);
    expect(mdText).toContain('[[');

    const html = page.waitForEvent('download');
    await openMore(page, 'Pobierz HTML (.html)');
    const htmlFile = await html;
    const htmlText = (await import('node:fs')).readFileSync(await htmlFile.path(), 'utf8');
    expect(htmlText).not.toContain('<script');
    expect(htmlText).toContain('Notatka A');

    await openMore(page, 'Drukuj / PDF');
    await expect(page).toHaveURL(new RegExp(`/notatki/${id}/druk$`));
    await expect
      .poll(() => page.evaluate((): unknown => Reflect.get(window, '__printCalls')))
      .toBe(1);
    const bar = page.getByRole('button', { name: 'Drukuj', exact: true });
    await expect(bar).toBeVisible();
    expect(await page.evaluate((): unknown => Reflect.get(window, '__printCalls'))).toBe(1);
    await page.emulateMedia({ media: 'print' });
    await expect(bar).toBeHidden();
    await expect(page.getByRole('link', { name: 'Wróć' })).toBeHidden();
  });

  test('wejście z podsumowania sesji: notatka z tytułem zadania', async ({ page, context }) => {
    await context.clock.install({ time: new Date('2026-12-18T09:00:00+01:00') });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 2, name: 'Spokojny dzień' })).toBeVisible();
    await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Tytuł').fill('Zadanie A');
    await sheet.getByRole('radio', { name: '25 min' }).click();
    await sheet.getByLabel('Godzina').fill('09:00');
    await sheet.getByRole('button', { name: 'Zapisz' }).click();
    await expect(sheet).toBeHidden();

    await page.getByRole('link', { name: 'Start fokusu' }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByRole('timer')).toBeVisible();
    await context.clock.runFor('25:00');
    await expect(page).toHaveURL(/\?sesja=/);
    await page.getByRole('button', { name: 'Notatka z tej sesji' }).click();
    await expect(page).toHaveURL(/\/notatki\/[^/?]+/);
    await expect(titleBox(page)).toHaveValue('Zadanie A');
  });
});

// ---------- NFR1 ----------

test.describe('NFR1: 500 notatek po 10 linków', () => {
  test.skip(({ isMobile }) => isMobile, 'Pomiar na komputerze (Chromium)');

  test('lista, wyszukiwanie i otwarcie notatki mieszczą się w budżecie', async ({ page }) => {
    test.setTimeout(120_000);
    await importBackup(page, buildNotesBackup(500, 10));

    // Czasy mierzone w stronie (`performance.now()` + MutationObserver), bez kwantyzacji przez
    // polling `expect`. Lista: od początku nawigacji do 500 wierszy w DOM. Wyszukiwanie: od
    // zdarzenia `input` ostatniego znaku (z debounce 150 ms) do 11 wierszy. Otwarcie: od kliknięcia
    // wiersza do 10 linków w treści (z ładowaniem chunka edytora).
    await page.goto('/notatki');
    const listMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const rowsNow = (): number => document.querySelectorAll('main ul > li').length;
          const check = (): boolean => {
            if (rowsNow() !== 500) return false;
            resolve(performance.now());
            return true;
          };
          if (check()) return;
          const obs = new MutationObserver(() => {
            if (check()) obs.disconnect();
          });
          obs.observe(document.body, { childList: true, subtree: true });
        }),
    );
    const rows = page.locator('main ul > li');

    // „Notatka 250” — tytuł + 10 notatek, które do niej linkują (zajawka zawiera bieżący tytuł)
    const search = page.getByLabel('Szukaj w notatkach');
    await search.pressSequentially('Notatka 25', { delay: 5 });
    await expect(rows.first()).toBeVisible();
    await search.evaluate((el) => {
      const done = new Promise<number>((resolve) => {
        let t0 = 0;
        el.addEventListener(
          'input',
          () => {
            t0 = performance.now();
          },
          { once: true, capture: true },
        );
        const obs = new MutationObserver(() => {
          if (t0 > 0 && document.querySelectorAll('main ul > li').length === 11) {
            obs.disconnect();
            resolve(performance.now() - t0);
          }
        });
        obs.observe(document.body, { childList: true, subtree: true });
      });
      Reflect.set(window, '__searchDone', done);
    });
    await search.press('0');
    const searchMs = await page.evaluate(async (): Promise<number> => {
      const p: unknown = Reflect.get(window, '__searchDone');
      if (!(p instanceof Promise)) throw new Error('brak pomiaru');
      const ms: unknown = await p;
      if (typeof ms !== 'number') throw new Error('zły pomiar');
      return ms;
    });
    await expect(rows).toHaveCount(11);
    await expect(rows.first()).toContainText('Notatka 250');

    await page.evaluate(() => {
      const done = new Promise<number>((resolve) => {
        let t0 = 0;
        document.addEventListener(
          'click',
          () => {
            t0 = performance.now();
          },
          { once: true, capture: true },
        );
        const obs = new MutationObserver(() => {
          if (t0 > 0 && document.querySelectorAll('.note-content a.note-link').length === 10) {
            obs.disconnect();
            resolve(performance.now() - t0);
          }
        });
        obs.observe(document.body, { childList: true, subtree: true });
      });
      Reflect.set(window, '__openDone', done);
    });
    await rows.first().getByText('Notatka 250').first().click();
    const openMs = await page.evaluate(async (): Promise<number> => {
      const p: unknown = Reflect.get(window, '__openDone');
      if (!(p instanceof Promise)) throw new Error('brak pomiaru');
      const ms: unknown = await p;
      if (typeof ms !== 'number') throw new Error('zły pomiar');
      return ms;
    });
    await expect(editor(page)).toContainText('Zapisuję tu myśli');
    await expect(page.getByRole('region', { name: 'Linki zwrotne' }).getByRole('link')).toHaveCount(
      10,
    );

    console.log(
      `NFR1 lista=${String(listMs)}ms szukaj=${String(searchMs)}ms otwarcie=${String(openMs)}ms`,
    );
    expect(listMs).toBeLessThan(1500);
    expect(searchMs).toBeLessThan(300);
    expect(openMs).toBeLessThan(1500);
  });
});

// ---------- telefon ----------

test.describe('telefon (Pixel 7)', () => {
  test.skip(({ isMobile }) => !isMobile, 'Tylko emulacja telefonu');

  test('pływający pasek w całości na ekranie, pasek formatowania nad dołem, przyciski ≥ 44 px', async ({
    page,
  }) => {
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Słowo środek koniec');
    await expect(saved(page)).toBeVisible();

    const bar = page.getByTestId('editor-toolbar');
    await expect(bar).toBeVisible();
    const viewport = await page.evaluate(() => {
      const v = window.visualViewport;
      return { w: v?.width ?? window.innerWidth, h: v?.height ?? window.innerHeight };
    });
    const barBox = await bar.boundingBox();
    expect(barBox).not.toBeNull();
    expect((barBox?.y ?? 0) + (barBox?.height ?? 0)).toBeLessThanOrEqual(viewport.h);
    expect((barBox?.x ?? -1) + (barBox?.width ?? 999)).toBeLessThanOrEqual(viewport.w + 1);
    for (const b of await bar.getByRole('button').all()) {
      if (!(await b.isVisible())) continue;
      const box = await b.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(43.5);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
    }

    // zaznaczenie słowa → pływający pasek
    await editor(page).evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode();
      if (node === null) throw new Error('brak tekstu');
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 5);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    const bubble = page.getByRole('toolbar', { name: 'Formatowanie zaznaczenia' });
    await expect(bubble).toBeVisible();
    const bb = await bubble.boundingBox();
    expect(bb).not.toBeNull();
    expect(bb?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect(bb?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((bb?.x ?? 0) + (bb?.width ?? 999)).toBeLessThanOrEqual(viewport.w + 1);
    expect((bb?.y ?? 0) + (bb?.height ?? 999)).toBeLessThanOrEqual(viewport.h);
  });
});

// ---------- axe ----------

test.describe('axe', () => {
  test.skip(({ isMobile }) => isMobile, 'Jeden przebieg na komputerze');

  test('lista (pusta i z wynikami)', async ({ page }) => {
    await page.goto('/notatki');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Na razie bez notatek' }),
    ).toBeVisible();
    expect(await axeViolations(page), 'pusta').toEqual([]);

    await createNote(page, 'Notatka A');
    await page.goto('/notatki');
    await expect(page.getByRole('heading', { level: 1, name: 'Notatki' })).toBeVisible();
    expect(await axeViolations(page), 'z wynikami').toEqual([]);
  });

  test('edytor: menu /, wyszukiwarka [[, pływający pasek, dialog usuwania, czytelnik, druk', async ({
    page,
    context,
  }) => {
    const id = await createNote(page, 'Notatka A');
    await page.keyboard.type('Tekst do zaznaczenia ');
    await expect(saved(page)).toBeVisible();
    expect(await axeViolations(page), 'edytor').toEqual([]);

    await page.keyboard.type('/');
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await axeViolations(page), 'menu /').toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');

    await page.keyboard.type('[[Nota');
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await axeViolations(page), 'wyszukiwarka [[').toEqual([]);
    await page.keyboard.press('Escape');
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('Backspace');

    await page.keyboard.press('Shift+Home');
    await expect(page.getByRole('toolbar', { name: 'Formatowanie zaznaczenia' })).toBeVisible();
    expect(await axeViolations(page), 'pływający pasek').toEqual([]);
    const bubble = page.getByRole('toolbar', { name: 'Formatowanie zaznaczenia' });
    await bubble.getByRole('button', { name: 'Kolor tekstu' }).click();
    await expect(page.getByRole('button', { name: 'Czerwony' })).toBeVisible();
    expect(await axeViolations(page), 'wybór koloru').toEqual([]);
    await page.keyboard.press('Escape');
    await editor(page).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Home');
    await expect(bubble).toBeVisible();
    await bubble.getByRole('button', { name: 'Link do strony' }).click();
    await expect(page.getByRole('group', { name: 'Link do strony' })).toBeVisible();
    expect(await axeViolations(page), 'LinkDialog').toEqual([]);
    await page.getByRole('button', { name: 'Anuluj' }).click();
    await page.keyboard.press('ArrowRight');

    await page.getByRole('button', { name: 'Więcej' }).click();
    await expect(page.getByRole('menuitem', { name: 'Usuń notatkę' })).toBeVisible();
    expect(await axeViolations(page), 'menu Więcej').toEqual([]);
    await page.keyboard.press('Escape');

    await openMore(page, 'Usuń notatkę');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    expect(await axeViolations(page), 'dialog usuwania').toEqual([]);
    await page.getByRole('button', { name: 'Anuluj' }).click();
    await expect(saved(page)).toBeVisible();

    const reader = await context.newPage();
    const hasLocks = await reader.evaluate(() => 'locks' in navigator);
    if (hasLocks) {
      await reader.goto(`/notatki/${id}`);
      await expect(
        reader.getByText('Ta notatka jest otwarta do edycji w innej karcie'),
      ).toBeVisible();
      expect(await axeViolations(reader), 'czytelnik').toEqual([]);
    }
    await reader.goto(`/notatki/${id}/druk`);
    await expect(reader.getByRole('button', { name: 'Drukuj', exact: true })).toBeVisible();
    expect(await axeViolations(reader), 'druk').toEqual([]);
    await reader.emulateMedia({ media: 'print' });
    expect(await axeViolations(reader), 'druk (@media print)').toEqual([]);
  });
});

// ---------- 360 px, xlarge ----------

test.describe('360 px, bardzo duży tekst', () => {
  test.skip(({ isMobile }) => isMobile, 'Widok 360 px ustawiany ręcznie na komputerze');

  test('lista, edytor z tabelą i długim tytułem, menu / i druk bez poziomego przewijania', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await setXlarge(page);
    const width = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth);

    const longTitle = 'Bardzo długi tytuł notatki, który musi się zawinąć w wąskim widoku telefonu';
    await createNote(page, longTitle);
    await page.keyboard.type('/');
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await width(), 'menu /').toBeLessThanOrEqual(360);
    await page.getByRole('option', { name: 'Tabela 3×3' }).click();
    await expect(editor(page).locator('table')).toHaveCount(1);
    await expect(saved(page)).toBeVisible();
    expect(await width(), 'edytor').toBeLessThanOrEqual(360);

    const id = noteIdFromUrl(page);
    await page.goto('/notatki');
    await expect(page.getByRole('heading', { level: 1, name: 'Notatki' })).toBeVisible();
    expect(await width(), 'lista').toBeLessThanOrEqual(360);

    await page.goto(`/notatki/${id}/druk`);
    await expect(page.getByRole('button', { name: 'Drukuj', exact: true })).toBeVisible();
    expect(await width(), 'druk').toBeLessThanOrEqual(360);

    await page.goto('/notatki');
    const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
    await expect(nav.getByRole('link', { name: 'Notatki' })).toBeVisible();
    const labels = await nav
      .locator('a span')
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).fontSize));
    expect(labels.length).toBeGreaterThan(0);
    for (const size of labels) expect(size).toBe('13px');
  });
});

// ---------- przesunięcie między zakładkami (Task 12) ----------

test.describe('przesunięcie między zakładkami (390 px, dotyk przez CDP)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  const mainStyle = (page: Page): Promise<string | null> =>
    page.locator('main').evaluate((m) => m.getAttribute('style'));

  /**
   * Hak gestu podpina się po montażu (efekt), a nie ma widocznego sygnału gotowości — dlatego
   * gest powtarzamy (`toPass`), aż nawigacja nastąpi. Dotyczy tylko gestów, które MAJĄ działać.
   */
  async function swipeUntil(
    page: Page,
    from: { x: number; y: number },
    dx: number,
    url: RegExp,
  ): Promise<void> {
    await expect(async () => {
      await drag(page, from, dx);
      await expect(page).toHaveURL(url, { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await expect.poll(() => mainStyle(page)).toBeFalsy();
  }

  /**
   * Kontrola: gest w lewo i w prawo na trasie zakładki nawiguje — dowodzi, że zdarzenia dotyku
   * docierają do strony i hak jest podpięty, więc brak nawigacji w teście negatywnym jest
   * skutkiem blokady, nie martwego gestu. Kończy na `/` bez przeładowania.
   */
  async function controlSwipe(page: Page): Promise<void> {
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
    await swipeUntil(page, { x: 300, y: 400 }, -160, /\/fokus$/);
    await swipeUntil(page, { x: 100, y: 400 }, 160, /\/$/);
  }

  test('w lewo → następna zakładka, w prawo → poprzednia', async ({ page }) => {
    await controlSwipe(page);
  });

  test('krótkie, wolne przesunięcie wraca na tę samą zakładkę', async ({ page }) => {
    await controlSwipe(page);
    await drag(page, { x: 300, y: 400 }, -40, { stepMs: 40 });
    await expect.poll(() => mainStyle(page)).toBeFalsy();
    // negatyw: dociągnięcie trwa ≤ 180 ms — krótkie okno, by ewentualna nawigacja zdążyła wejść
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/$/);
  });

  test('w edytorze i na /notatki/:id gest nic nie zmienia', async ({ page }) => {
    await controlSwipe(page);
    await createNote(page, 'Notatka A');
    await page.keyboard.type('Tekst');
    await expect(saved(page)).toBeVisible();
    const url = page.url();
    const box = await editor(page).boundingBox();
    if (!box) throw new Error('brak edytora');
    await drag(page, { x: box.x + box.width - 20, y: box.y + 10 }, -160);
    // poza treścią (nagłówek) — to też podtrasa, więc nie jest zakładką
    await drag(page, { x: 300, y: 12 }, -160);
    // negatyw: czas na ewentualną nawigację (dociągnięcie ≤ 180 ms)
    await page.waitForTimeout(300);
    expect(page.url()).toBe(url);
    await expect(editor(page)).toContainText('Tekst');
  });

  test('w trakcie sesji Fokus gest jest wyłączony', async ({ page }) => {
    await controlSwipe(page);
    await page.getByRole('link', { name: 'Fokus' }).click();
    await expect(page).toHaveURL(/\/fokus$/);
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByRole('timer')).toBeVisible();
    await drag(page, { x: 300, y: 400 }, -160);
    // negatyw: czas na ewentualną nawigację (dociągnięcie ≤ 180 ms)
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/fokus$/);
    await expect(page.getByRole('timer')).toBeVisible();
  });
});
