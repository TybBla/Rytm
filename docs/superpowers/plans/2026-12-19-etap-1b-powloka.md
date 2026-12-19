# Etap 1b: powłoka aplikacji — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Instalowalna, działająca offline PWA z nawigacją B (5 kart z etykietami), routerem, i18n PL/EN, motywem „Ogród o świcie” (Tailwind 4 + shadcn/ui) i działającym ekranem Ustawień (zapis w Dexie). Ekrany Dziś/Fokus/Notatki/Statystyki to puste stany, które wypełnią etapy 1c–1f.

**Architecture:** `src/app/` — powłoka (dostawca danych, router, układ, pasek nawigacji, monit aktualizacji PWA). `src/i18n/` — zasoby PL/EN z typowanymi kluczami. `src/screens/` — ekrany. `src/components/ui/` — komponenty shadcn. Stan trwały wyłącznie w Dexie, czytany przez `useLiveQuery` (Zustand nie jest potrzebny w tym etapie). Ustawienia wpływające na cały dokument (`lang`, skala tekstu, spokojny widok) nakłada jedna czysta funkcja `applySettingsToDocument`.

**Tech Stack:** React 19, React Router 7 (tryb danych, `createBrowserRouter`), Tailwind 4 (`@tailwindcss/vite`), shadcn/ui (Radix, `lucide-react`), i18next + react-i18next, dexie-react-hooks, vite-plugin-pwa (Workbox), `@fontsource-variable/fraunces` i `@fontsource-variable/figtree`, Vitest (+ jsdom, Testing Library), Playwright + `@axe-core/playwright`.

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (§4, §5, §12, §17, §18), design: `docs/design/`.

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; **zakaz `any`**; `as` tylko z komentarzem `// cast: <powód>`. Lint i typy: 0 błędów.
- `src/domain/**` bez zmian w tym etapie (poza ewentualnym importem typów); czas w `src/app` z `Date.now()` przekazywany do repozytoriów parametrem `now`.
- Aplikacja działa **bez konta i bez sieci** po pierwszym załadowaniu. Żadnych zasobów z CDN (fonty lokalnie z `@fontsource-variable`).
- Nawigacja B: 5 pozycji w kolejności **Dziś, Fokus, Notatki, Statystyki, Ustawienia**, ikona + etykieta zawsze widoczna; dolny pasek < 840 px, boczny ≥ 840 px. Aktywna karta oznaczona nie tylko kolorem (tło pigułki + `aria-current="page"`).
- Ścieżki: `/` (Dziś), `/fokus`, `/notatki`, `/statystyki`, `/ustawienia`; inne → ekran 404 z linkiem do Dziś.
- Cele dotykowe ≥ 44 px. Kontrast tekstu ≥ 4,5:1. Minimalny rozmiar tekstu 13 px (przy skali normalnej). `prefers-reduced-motion` i „Spokojny widok” wyłączają animacje.
- i18n: każdy tekst UI przez `t()`; zestawy kluczy PL i EN identyczne (test); brak klucza = błąd typów i testu. Ton łagodny, bez ocen.
- PWA: `registerType: 'prompt'`; monit o aktualizację **nie pojawia się, gdy istnieje sesja `running|paused`**.
- Repo publiczne: żadnych danych osobowych w kodzie, fixturach, commitach.
- Praca na gałęzi `etap-1b`, na koniec fast-forward do `main` i push. Stopka commitów zgodna z instrukcją sesji.
- Wersje pakietów: najnowsze stabilne w dniu instalacji, przypięte w `package-lock.json`.

## Review Focus

1. **Stary rekord ustawień bez nowych pól** (baza z etapu 1a) — po migracji Dexie v2 ma `listView: 'blocks'` i `textScale: 'normal'`, reszta nietknięta (test w Task 1).
2. **IndexedDB niedostępne** (tryb prywatny, zablokowana pamięć, błąd otwarcia) — zamiast białego ekranu czytelny komunikat z przyciskiem „Spróbuj ponownie” (test w Task 4).
3. **Język `system` przy `navigator.languages` = `['pl-PL']`, `['en-GB']`, `['de-DE']`, `[]`** → pl, en, en, en; `<html lang>` zgodny (test w Task 3).
4. **Skala „Bardzo duży” na ekranie 360 px** — pasek nawigacji i Ustawienia bez poziomego przewijania, etykiety kart nieucięte (test e2e w Task 8).
5. **Import uszkodzonego pliku / nowszej wersji** — komunikat błędu, dane nietknięte; „Usuń wszystkie dane” wymaga potwierdzenia i po nim aplikacja wraca do stanu startowego (seed) (test e2e w Task 8).

---

## Struktura plików

```
src/main.tsx                      # montuje <DataProvider><RouterProvider/></DataProvider>, import css
src/App.tsx                       # usunięty
src/styles/index.css              # @import "tailwindcss"; fonty; theme.css; baza (papier, ziarno)
src/styles/theme.css              # tokeny @theme (źródło prawdy; docs/design/theme.css → wskaźnik)
src/lib/utils.ts                  # cn() (shadcn)
src/components/ui/*.tsx           # shadcn: button, switch, radio-group, label, alert-dialog, sonner
src/i18n/pl.ts, en.ts, index.ts, language.ts (+ i18n.test.ts, language.test.ts)
src/app/DataProvider.tsx          # db, repos, seed, persist(), stan błędu (+ DataProvider.test.tsx)
src/app/hooks.ts                  # useRepos(), useSettings(), useActiveSession()
src/app/applySettings.ts          # applySettingsToDocument (+ applySettings.test.ts)
src/app/router.tsx                # createBrowserRouter, trasy, errorElement
src/app/AppLayout.tsx             # układ + <NavBar/> + <Outlet/>
src/app/NavBar.tsx                # (+ NavBar.test.tsx)
src/app/UpdatePrompt.tsx          # monit PWA
src/screens/TodayScreen.tsx, FocusScreen.tsx, NotesScreen.tsx, StatsScreen.tsx,
            SettingsScreen.tsx, NotFoundScreen.tsx, ErrorScreen.tsx, EmptyState.tsx
src/data/schemas.ts, db.ts        # nowe pola ustawień, Dexie v2 (+ testy)
public/icons/*                    # ikony PWA (generowane z public/icons/source.svg)
e2e/shell.spec.ts                 # smoke, nawigacja, ustawienia, axe, offline
```

---

### Task 1: Nowe ustawienia i migracja Dexie v2
**Model:** Sonnet 5.5

**Files:** Modify `src/data/schemas.ts`, `src/data/db.ts`; Test `src/data/schemas.test.ts`, `src/data/migrations.test.ts` (nowy).

**Interfaces:** Produces w `SettingsSchema`: `listView: z.enum(['blocks', 'timeline']).default('blocks')`, `textScale: z.enum(['normal', 'large', 'xlarge']).default('normal')`; eksportowane `LIST_VIEWS`, `TEXT_SCALES` (tablice `as const`) i typy `ListView`, `TextScale`.

- [ ] **Step 1: Testy:**
  - `SettingsSchema.parse({ ...minimalneUstawieniaZ1a })` → `listView === 'blocks'`, `textScale === 'normal'`.
  - `migrations.test.ts`: otwórz bazę o unikalnej nazwie w wersji 1 (surowy `new Dexie(name).version(1).stores(...)` ze schematem z etapu 1a), zapisz rekord ustawień bez nowych pól, zamknij; otwórz `createDb(name)` → rekord ma `listView: 'blocks'`, `textScale: 'normal'`, `fieldClock.listView === fieldClock.textScale === updatedAt` rekordu (bez zmiany `updatedAt`), pozostałe pola bez zmian, **bez** wpisu w outbox.
- [ ] **Step 2:** Run `npx vitest run src/data` → FAIL.
- [ ] **Step 3:** Dodaj pola; w `RytmDB` `this.version(2).stores({})` (indeksy bez zmian) z `.upgrade(tx => tx.table('settings').toCollection().modify(...))` uzupełniającym brakujące pola wartościami domyślnymi i ich `fieldClock`.
- [ ] **Step 4:** Run `npm test` → PASS (cały zestaw, w tym backup).
- [ ] **Step 5:** Commit „Dane: ustawienia listView i textScale, migracja Dexie v2”.

---

### Task 2: Tailwind 4, tokeny, fonty, shadcn, testy komponentów
**Model:** Sonnet 5.5

**Files:** Create `src/styles/index.css`, `src/styles/theme.css`, `src/lib/utils.ts`, `components.json`, `src/components/ui/{button,switch,radio-group,label,alert-dialog,sonner}.tsx`; Modify `vite.config.ts`, `tsconfig.app.json` (alias `@/*` → `src/*`), `vitest.config.ts`, `src/main.tsx`, `docs/design/theme.css` (zastąp jedną linią-komentarzem: źródłem jest `src/styles/theme.css`), `docs/design/README.md`.

**Interfaces:** Produces: klasy Tailwind z tokenów poniżej; alias `@/`; `cn(...inputs: ClassValue[]): string`; atrybuty na `<html>` czytane przez CSS: `data-text-scale="normal|large|xlarge"`, `data-calm="true|false"`.

Tokeny (wartości z finałowych makiet rundy 8, nadpisują dotychczasowe w `docs/design/theme.css`):
- Kolory jak w `docs/design/theme.css`, z różnicami: `--color-muted: #55534B`; nowe tła bloków `--color-block-study: #E2E9DA`, `--color-block-work: #F3E2D5`, `--color-block-reading: #F2E9D0`; tekst kategorii na tle bloku `--color-cat-work-text: #8F4D2B`, `--color-cat-reading-text: #6E5418` (nauka: `field-deep`); `--color-surface: #FFFCF6` (pływający pasek kart).
- Tekst: rozmiar i interlinia mnożone przez `--text-scale` (1 / 1.125 / 1.25 dla `normal/large/xlarge`, ustawiane selektorem `html[data-text-scale=…]`), np. `--text-base: calc(16px * var(--text-scale)); --text-base--line-height: calc(22px * var(--text-scale));`. Skala: `timer 68/72`, `stat 60/62`, `h1 32/38`, `title 30/34`, `h2 23/30`, `time 20/26`, `lg 17/24`, `base 16/22`, `sm 15/21`, `xs 14/19`, `2xs 13/18` (minimum). Letter-spacing z obecnego pliku dla odpowiedników.
- Promienie i narzędzia `rounded-field/button/button-lg/tab`, `font-display-soft` bez zmian; nowe `--radius-nav: 24px`.
- `html[data-calm="true"] *, @media (prefers-reduced-motion: reduce) *` → `animation: none; transition: none`.
- Fonty: `@fontsource-variable/fraunces` (z osią SOFT i opsz — pakiet „full”, jeśli podstawowy jej nie ma) i `@fontsource-variable/figtree`; `--font-display`, `--font-sans` jak w obecnym pliku. Body: `bg-paper text-ink font-sans text-base`.

- [ ] **Step 1:** Zainstaluj `tailwindcss @tailwindcss/vite`, fonty, `clsx tailwind-merge class-variance-authority lucide-react`; `vite.config.ts` z `tailwindcss()` i aliasem; `shadcn init` (styl new-york, baza neutral, bez nadpisywania naszych tokenów) i `shadcn add button switch radio-group label alert-dialog sonner`. Jeśli CLI nie ma sieci do rejestru shadcn — przepisz te komponenty ręcznie z ich źródła (te same nazwy eksportów). Zmapuj zmienne shadcn (`--primary`, `--background` …) na nasze tokeny (`field`, `paper`, `ink`, `hairline`), żeby komponenty miały nasz wygląd.
- [ ] **Step 2:** `vitest.config.ts`: `include: ['src/**/*.test.{ts,tsx}']`, pliki `*.test.tsx` w środowisku `jsdom` (np. `projects` albo komentarz `// @vitest-environment jsdom` — wybierz jedno i trzymaj się go), `@testing-library/jest-dom` w setup. Doinstaluj `jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`.
- [ ] **Step 3: Test** `src/components/ui/button.test.tsx`: `render(<Button>Start</Button>)` → `getByRole('button', { name: 'Start' })` istnieje (dowód, że jsdom + alias działają).
- [ ] **Step 4:** `docs/design/README.md`: sekcja „Tokeny” wskazuje `src/styles/theme.css`; dopisz zasady z rund 3–8: tekst podstawowy 16 px (min. 13), bloki „Następne” na tłach kategorii z kolumną godziny, „Dodaj zadanie” jako przerywany kafelek pod blokami, pływający pasek kart z etykietami, pierścień wzrostu „Etap N z 5”, mały link „Zmień czas” obok dużego „Start fokusu”, przełącznik Dziś|Tydzień jako pigułka. Link do strony „Runda 8” na kanwie.
- [ ] **Step 5:** Run `npm run typecheck && npm run lint && npm test && npm run build` → PASS.
- [ ] **Step 6:** Commit „UI: Tailwind 4, tokeny Ogród o świcie, fonty lokalne, shadcn”.

---

### Task 3: i18n PL/EN
**Model:** Sonnet 5.5

**Files:** Create `src/i18n/pl.ts`, `src/i18n/en.ts`, `src/i18n/index.ts`, `src/i18n/language.ts`, `src/i18n/i18n.test.ts`, `src/i18n/language.test.ts`, `src/i18n/i18next.d.ts`.

**Interfaces:**
- Produces: `pl` (obiekt `as const`, źródło kształtu), `en: Translation` gdzie `type Translation = DeepStringRecord<typeof pl>` (te same klucze, wartości `string`); `resolveLanguage(setting: 'pl' | 'en' | 'system', navigatorLanguages: readonly string[]): 'pl' | 'en'`; `initI18n(lang: 'pl' | 'en'): Promise<void>` i `i18n` (instancja); deklaracja `CustomTypeOptions` (typowane `t('nav.today')`).
- Klucze potrzebne w etapie: `nav.{today,focus,notes,stats,settings}`, `screens.<ekran>.{title,emptyTitle,emptyBody,emptyAction}`, `settings.*` (sekcje i etykiety z Task 6), `pwa.{updateTitle,updateAction,offlineReady}`, `errors.{storageTitle,storageBody,retry,routeTitle,routeBody,goHome,notFoundTitle,notFoundBody}`.

- [ ] **Step 1: Testy:**
  - `language.test.ts`: `resolveLanguage('system', ['pl-PL'])==='pl'`, `(['en-GB'])==='en'`, `(['de-DE','pl'])==='pl'` (pierwszy obsługiwany z listy), `(['de-DE'])==='en'`, `([])==='en'`, `resolveLanguage('pl', ['en-US'])==='pl'`.
  - `i18n.test.ts`: zbiór ścieżek kluczy `pl` === zbiór ścieżek `en`; żadna wartość pusta; każda wartość z `{{zmienną}}` w PL ma te same zmienne w EN.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja (`i18next` z `resources` wbudowanymi, `fallbackLng: false`, `saveMissing` wyłączone, `missingKeyHandler` rzuca w trybie `import.meta.env.DEV`). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „i18n: PL i EN z typowanymi kluczami”.

---

### Task 4: Dostawca danych i nakładanie ustawień na dokument
**Model:** Sonnet 5.5

**Files:** Create `src/app/DataProvider.tsx`, `src/app/hooks.ts`, `src/app/applySettings.ts`, `src/app/applySettings.test.ts`, `src/app/DataProvider.test.tsx`, `src/screens/ErrorScreen.tsx`; Modify `src/main.tsx`.

**Interfaces:**
- Consumes: `createDb`, `createRepositories`, `seedDefaults`, `Repositories`, `Settings` (etap 1a + Task 1); `resolveLanguage`, `initI18n` (Task 3).
- Produces:
  - `<DataProvider db?: RytmDB>` — otwiera bazę, `seedDefaults(db, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone)`, wywołuje `navigator.storage?.persist?.()` (wynik ignorowany, brak API nie jest błędem); stany: ładowanie (pusty papier, bez migotania tekstu), błąd → `<ErrorScreen kind="storage" onRetry>`, gotowe → dzieci.
  - `useRepos(): Repositories`, `useDb(): RytmDB`, `useSettings(): Settings | undefined` (`useLiveQuery`), `useActiveSession(): FocusSession | undefined` (pierwsza z `sessions.active()`).
  - `applySettingsToDocument(s: Pick<Settings,'language'|'textScale'|'calmView'>, doc: Document, navigatorLanguages: readonly string[]): 'pl' | 'en'` — ustawia `lang`, `data-text-scale`, `data-calm`; zwraca język do `i18n.changeLanguage`.
  - Komponent `<SettingsEffects/>` w `DataProvider` wywołuje powyższe przy każdej zmianie ustawień.
- [ ] **Step 1: Testy:**
  - `applySettings.test.ts` (jsdom): `{language:'system', textScale:'xlarge', calmView:true}` z `['pl-PL']` → `documentElement.lang==='pl'`, `dataset.textScale==='xlarge'`, `dataset.calm==='true'`, zwrot `'pl'`.
  - `DataProvider.test.tsx`: z bazą fake-indexeddb dzieci renderują się, a `useSettings()` zwraca rekord z `listView:'blocks'`; z bazą, której `open()` odrzuca (`vi.spyOn(db, 'open').mockRejectedValue(new Error('blocked'))`) → widoczny tekst `errors.storageTitle` i przycisk „Spróbuj ponownie”, którego kliknięcie ponawia otwarcie.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „Powłoka: dostawca danych, ustawienia dokumentu, ekran błędu pamięci”.

---

### Task 5: Router, układ i pasek nawigacji B
**Model:** Sonnet 5.5

**Files:** Create `src/app/router.tsx`, `src/app/AppLayout.tsx`, `src/app/NavBar.tsx`, `src/app/NavBar.test.tsx`, `src/screens/{TodayScreen,FocusScreen,NotesScreen,StatsScreen,NotFoundScreen,EmptyState}.tsx`; Modify `src/screens/ErrorScreen.tsx` (wariant `kind="route"`), `src/main.tsx`; Delete `src/App.tsx`.

**Interfaces:**
- Consumes: `useSettings`, i18n (Task 3–4).
- Produces: `ROUTES = { today: '/', focus: '/fokus', notes: '/notatki', stats: '/statystyki', settings: '/ustawienia' } as const`; `router` (`createBrowserRouter`), w którym `AppLayout` jest rodzicem 5 tras i 404, `errorElement` = `<ErrorScreen kind="route"/>`; `<EmptyState title body action?: {label, to}/>`. Etapy 1c–1f podmieniają ekrany pod tymi trasami; pełnoekranowa sesja Fokusu (1d) dostanie trasę poza `AppLayout`.
- Wygląd: dolny pływający pasek (`bg-surface`, `rounded-[--radius-nav]`, 5 równych kolumn, ikony `lucide-react`: `Sunrise`, `Hourglass`, `FileText`, `ChartColumn`, `SlidersHorizontal`), aktywna pozycja = pigułka `bg-field text-on-field rounded-tab`; ≥ 840 px pionowy pasek po lewej z tymi samymi pozycjami. Treść ma dolny odstęp równy wysokości paska + `env(safe-area-inset-bottom)`. Puste ekrany: tytuł (`font-display text-h1`) i jedno łagodne zdanie, bez przycisków (akcje dodadzą etapy 1c–1f; `action` w `EmptyState` jest opcjonalne).
- [ ] **Step 1: Test** `NavBar.test.tsx` (`createMemoryRouter` z `initialEntries: ['/notatki']`): 5 linków w kolejności Dziś, Fokus, Notatki, Statystyki, Ustawienia (role `link`, nazwy z etykiet PL), tylko „Notatki” ma `aria-current="page"`; nawigacja `role="navigation"` z `aria-label`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja. **Step 4:** Run → PASS; `npm run dev` i ręczne kliknięcie wszystkich kart (raport: zrzut 390 px i 1280 px do pliku w `.superpowers/`).
- [ ] **Step 5:** Commit „Powłoka: router, układ, nawigacja B z etykietami”.

---

### Task 6: Ekran Ustawień
**Model:** Sonnet 5.5

**Files:** Create `src/screens/SettingsScreen.tsx`, `src/screens/settings/*.tsx` (sekcje, jeśli plik przekroczy ~200 linii), `src/screens/SettingsScreen.test.tsx`; Modify `src/app/router.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:** Consumes: `useRepos().settings.update(changes, Date.now())`, `useSettings()`, `exportBackup`, `importBackup`, `ImportResult` (etap 1a), `seedDefaults`.

Sekcje i kontrolki (w tej kolejności; reszta pozycji z §5 przyjdzie z etapami 1d–4):
1. **Wygląd:** Język (Polski / English / Systemowy — radio), Widok listy (Bloki — domyślnie / Oś czasu — radio), Rozmiar tekstu (Normalny / Duży / Bardzo duży — radio z podglądem zdania w danej skali), Spokojny widok (switch, opis: mniej animacji).
2. **Fokus:** Długość sesji (5–180 min, krok 5), Przerwa (1–60 min), Karencja przy wyjściu z karty (0–60 s, krok 5), Dźwięk (switch). Pola liczbowe: stepper −/+ (44 px) z wartością; wartości spoza zakresu przycinane przed zapisem.
3. **Dane:** „Zapisano lokalnie na tym urządzeniu” (status), Eksportuj kopię (pobranie `rytm-kopia-YYYY-MM-DD.json` z `exportBackup`), Importuj kopię (input pliku → `AlertDialog` „Import zastąpi wszystkie dane” → `importBackup`; komunikaty dla `invalid-format`, `newer-schema`, `not-rytm` i sukcesu przez `sonner`), Usuń wszystkie dane (`AlertDialog` → wyczyść wszystkie tabele w jednej transakcji, potem `seedDefaults`).
4. **O aplikacji:** wersja (`import.meta.env` / `__APP_VERSION__` z `package.json` przez `define`), zdanie o prywatności: dane zostają na urządzeniu.

- [ ] **Step 1: Testy** `SettingsScreen.test.tsx` (fake-indexeddb, `DataProvider` z bazą testową): wybór „Duży” zapisuje `textScale:'large'` w bazie; stepper sesji przy 180 i kliknięciu „+” zostaje 180; import pliku `{"app":"inna"}` po potwierdzeniu pokazuje komunikat `not-rytm` i nie zmienia ustawień.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „Ustawienia: wygląd, fokus, kopia zapasowa, usuwanie danych”.

---

### Task 7: PWA — manifest, ikony, service worker, monit aktualizacji
**Model:** Sonnet 5.5

**Files:** Create `public/icons/source.svg` (roślina z doniczką na polu `#55735A`, kolory z `docs/design/README.md` „na polu”), wygenerowane `public/icons/*.png`, `public/favicon.svg`, `src/app/UpdatePrompt.tsx`, `src/app/UpdatePrompt.test.tsx`; Modify `vite.config.ts`, `index.html`, `src/app/AppLayout.tsx`, `tsconfig.app.json` (typy `vite-plugin-pwa/react`).

**Interfaces:** Consumes: `useActiveSession()` (Task 4).

- Manifest: `name: 'Rytm'`, `short_name: 'Rytm'`, `lang: 'pl'`, `start_url: '/'`, `display: 'standalone'`, `theme_color: '#55735A'`, `background_color: '#F6F1E7'`, ikony 192, 512 i 512 `maskable` (z `@vite-pwa/assets-generator`, preset minimal-2023). `index.html`: `<meta name="theme-color">`, `apple-touch-icon`, `viewport-fit=cover`.
- Workbox: precache całego builda (w tym fonty `woff2`), `navigateFallback: '/index.html'`.
- `UpdatePrompt`: `useRegisterSW` z `virtual:pwa-register/react`; gdy `needRefresh` i **brak** aktywnej sesji → toast `pwa.updateTitle` z akcją `pwa.updateAction` (`updateServiceWorker(true)`); gdy aktywna sesja — toast wstrzymany do jej zakończenia. `offlineReady` → jednorazowy toast `pwa.offlineReady`.
- [ ] **Step 1: Test** `UpdatePrompt.test.tsx` (mock modułu `virtual:pwa-register/react` przez `vi.mock`): `needRefresh=true` + brak sesji → widoczny przycisk aktualizacji; `needRefresh=true` + sesja `running` → brak przycisku; po zmianie sesji na `completed` → przycisk się pojawia.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja. **Step 4:** Run → PASS; `npm run build` tworzy `dist/sw.js` i `dist/manifest.webmanifest`.
- [ ] **Step 5:** Commit „PWA: manifest, ikony, praca offline, monit aktualizacji poza sesją”.

---

### Task 8: E2E, axe i CI
**Model:** Sonnet 5.5

**Files:** Create `e2e/shell.spec.ts`; Modify `package.json` (dev-dep `@axe-core/playwright`), `.github/workflows/ci.yml` (jeśli trzeba).

- [ ] **Step 1: Testy** w `e2e/shell.spec.ts` (wszystkie projekty z `playwright.config.ts`, chyba że zaznaczono):
  - *smoke PL*: `locale: 'pl-PL'` → `/` pokazuje tytuł Dziś po polsku, `html[lang=pl]`; klik każdej z 5 kart zmienia URL i nagłówek.
  - *smoke EN*: `locale: 'en-US'` → etykiety paska po angielsku, `html[lang=en]`.
  - *ustawienia trwałe*: Ustawienia → Rozmiar tekstu „Bardzo duży” → przeładowanie → `html[data-text-scale=xlarge]` i radio zaznaczone.
  - *360 px, xlarge*: `viewport 360×740`, skala xlarge → na każdym ekranie `document.documentElement.scrollWidth <= 360`, każda etykieta paska ma `scrollWidth <= clientWidth`.
  - *import/usuń*: import pliku z `schemaVersion: 999` → komunikat o nowszej wersji, ustawienia bez zmian; „Usuń wszystkie dane” → potwierdź → skala wraca do `normal`.
  - *axe*: 0 naruszeń (`wcag2a`, `wcag2aa`) na 5 ekranach i 404, w PL.
  - *offline* (tylko chromium): po pierwszym wejściu i aktywacji SW `context.setOffline(true)` → przeładowanie `/ustawienia` działa.
- [ ] **Step 2:** Run `npm run build && npm run e2e` → PASS (WebKit/Firefox: jeśli brak przeglądarki w środowisku, uruchom chromium i Pixel 7 i zapisz to w raporcie; CI instaluje wszystkie).
- [ ] **Step 3:** Commit „E2E: powłoka, ustawienia, axe, offline”.
- [ ] **Step 4:** Aktualizacja `docs/superpowers/plans/2026-12-18-roadmap.md` (1b: zrobione) i `CLAUDE.md` (krótko: trasy, alias `@/`, `src/styles/theme.css` źródłem tokenów); commit „Docs: etap 1b”.
