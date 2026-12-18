# Etap 1a: szkielet repo, logika domenowa i warstwa danych — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repozytorium z działającym CI oraz przetestowaną, niezależną od UI logiką domenową (dzień, timer, rozproszenia, współczynnik realizmu, personalizacja, roślina, faza badania) i lokalną warstwą danych (Dexie, schematy Zod, eksport/import).

**Architecture:** `src/domain/` — czyste funkcje TS bez importów z przeglądarki/Reacta (czas wstrzykiwany jako argument `now: number`). `src/data/` — schematy Zod (źródło typów), baza Dexie, repozytoria, eksport/import. UI powstaje w etapie 1b+.

**Tech Stack:** Vite + React 19 + TypeScript (6.0.x, strict), Vitest, fast-check, fake-indexeddb, Dexie 4, Zod 4, date-fns 4 (+ `@date-fns/tz`), ESLint (typescript-eslint strict-type-checked) + Prettier, Playwright (konfiguracja), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (sekcje 4, 6, 7, 9, 12).

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; **zakaz `any`** (`@typescript-eslint/no-explicit-any: error`); `as` tylko z komentarzem `// cast: <powód>`.
- `src/domain/**` nie importuje `react`, `dexie`, `window`, `document`, `Date.now` — czas zawsze z parametru `now: number` (epoch ms).
- Dzień = lokalna strefa użytkownika (`timeZone: string`, IANA), klucz `YYYY-MM-DD`.
- Pokrycie `src/domain/**` ≥ 90% (linie i gałęzie) — próg w `vitest.config.ts`.
- Typy encji wyprowadzane z Zod (`z.infer`), nie pisane ręcznie drugi raz.
- Repo publiczne: żadnych danych osobowych w kodzie, fixturach, commitach.
- Commity na `main`, stopka commitów zgodna z instrukcją sesji.
- Wersje pakietów: najnowsze stabilne w dniu instalacji, `typescript@~6.0` (typescript-eslint wymaga < 6.1), przypięte w `package-lock.json`.

## Review Focus

1. **Skok zegara / uśpienie laptopa w trakcie sesji** — pozostały czas nigdy ujemny, czas aktywny nigdy nie maleje, sesja oznaczona `clockSuspect` (test w Task 4).
2. **Sesja przez północ i zmiana czasu (DST)** — sesja należy do dnia startu w strefie lokalnej; dzień 30 III / 26 X 2026 w `Europe/Warsaw` ma 23/25 h (test w Task 2).
3. **Import pliku z nowszą `schemaVersion` lub uszkodzonego** — odrzucony w całości z czytelnym błędem, baza nietknięta (test w Task 10).
4. **Szacunek 0 / brak / rzeczywisty 0** — zadanie pominięte w k; sugestia nigdy < 5 i zawsze wielokrotność 5 (test w Task 5).
5. **Eksport badawczy z wolnym tekstem** — tytuły, pierwszy krok, kroki, treść notatek **i nazwy kategorii użytkownika** nie trafiają do eksportu (tylko klucze domyślnych kategorii `study|work|reading` albo `custom`) (test w Task 9).

---

## Struktura plików

```
package.json, tsconfig.json, tsconfig.node.json, vite.config.ts, vitest.config.ts,
eslint.config.js, .prettierrc, playwright.config.ts, .github/workflows/ci.yml, index.html
src/main.tsx, src/App.tsx                       # placeholder (1b zastąpi)
src/domain/day.ts            (+ day.test.ts)
src/domain/session.ts        (+ session.test.ts, session.property.test.ts)
src/domain/distraction.ts    (+ distraction.test.ts)
src/domain/realism.ts        (+ realism.test.ts, realism.property.test.ts)
src/domain/personalization.ts(+ personalization.test.ts)
src/domain/plant.ts          (+ plant.test.ts)
src/domain/research.ts       (+ research.test.ts)
src/data/schemas.ts          (+ schemas.test.ts)
src/data/meta.ts             (+ meta.test.ts)
src/data/db.ts, src/data/repositories.ts (+ repositories.test.ts)
src/data/backup.ts           (+ backup.test.ts, backup.property.test.ts)
src/test/arbitraries.ts      # generatory fast-check współdzielone
src/test/setup.ts            # fake-indexeddb/auto
```

---

### Task 1: Szkielet repo i CI
**Model:** Sonnet 5.5

**Files:** Create: wszystkie pliki konfiguracyjne z listy wyżej, `src/main.tsx`, `src/App.tsx`, `src/domain/smoke.test.ts`, `src/test/setup.ts`.

**Interfaces:** Produces: skrypty npm `dev`, `build`, `typecheck` (`tsc -b --noEmit`), `lint` (`eslint . --max-warnings 0`), `test` (`vitest run`), `test:cov` (`vitest run --coverage`), `e2e` (`playwright test --trace off`), `format`.

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` w repo (bez nadpisywania `docs/`, `CLAUDE.md`, `README.md`), instalacja dev-deps: `vitest @vitest/coverage-v8 fast-check fake-indexeddb @playwright/test eslint typescript-eslint eslint-plugin-react-hooks prettier`; `typescript@~6.0`.
- [ ] **Step 2:** `tsconfig` z flagami z Global Constraints; `eslint.config.js` z `tseslint.configs.strictTypeChecked`, `no-explicit-any: error`, `consistent-type-assertions: ['error', { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' }]`, oraz `no-restricted-imports`/`no-restricted-globals` dla `src/domain/**` (react, dexie, window, document) i `no-restricted-properties` dla `Date.now` w `src/domain/**`.
- [ ] **Step 3:** `vitest.config.ts`: `environment: 'node'`, `setupFiles: ['src/test/setup.ts']`, coverage `include: ['src/domain/**']`, `thresholds: { lines: 90, branches: 90 }`. `playwright.config.ts`: projekty chromium, firefox, webkit, `Pixel 7`; `webServer: npm run preview`.
- [ ] **Step 4: Test dymny** `src/domain/smoke.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 5: Weryfikacja zakazu `any`:** tymczasowo dodaj `const x: any = 1` w `src/domain/tmp.ts` → `npm run lint` musi zwrócić błąd `no-explicit-any`; usuń plik.
- [ ] **Step 6:** `.github/workflows/ci.yml`: Node LTS, `npm ci` → `typecheck` → `lint` → `test:cov` → `build` → (`npx playwright install --with-deps` + `e2e`, dopiero gdy istnieją testy e2e — warunek `hashFiles('e2e/**')`).
- [ ] **Step 7:** Run `npm run typecheck && npm run lint && npm run test && npm run build` → wszystko zielone.
- [ ] **Step 8:** Commit „Szkielet: Vite, TS strict, ESLint, Vitest, Playwright, CI”, push.

---

### Task 2: Dzień lokalny
**Model:** Opus 5.5

**Files:** Create `src/domain/day.ts`, `src/domain/day.test.ts`.

**Interfaces:** Produces:
- `type DayKey = string` (format `YYYY-MM-DD`; brand `string & { __day: true }`)
- `toDayKey(epochMs: number, timeZone: string): DayKey`
- `dayRange(day: DayKey, timeZone: string): { startMs: number; endMs: number }` (półotwarty)
- `addDays(day: DayKey, n: number): DayKey`
- `isDayKey(s: string): s is DayKey`

- [ ] **Step 1: Testy:**
  - `toDayKey(Date.UTC(2026,11,17,23,30), 'Europe/Warsaw') === '2026-12-18'`
  - `toDayKey(Date.UTC(2026,11,17,22,59,59,999), 'Europe/Warsaw') === '2026-12-17'`
  - `dayRange('2026-03-29','Europe/Warsaw')` trwa 23 h; `'2026-10-25'` trwa 25 h
  - `addDays('2026-12-31', 1) === '2027-01-01'`; `addDays('2026-03-01', -1) === '2026-02-28'`
  - `isDayKey('2026-02-30') === false`, `isDayKey('2026-1-05') === false`
- [ ] **Step 2:** Run `npx vitest run src/domain/day.test.ts` → FAIL (brak modułu).
- [ ] **Step 3:** Implementacja przez `@date-fns/tz` (`TZDate`) + `date-fns` (`format`, `addDays`, `startOfDay`).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „Domena: dzień lokalny (strefa, DST)”.

---

### Task 3: Rozproszenia (strażnik karty)
**Model:** Opus 5.5

**Files:** Create `src/domain/distraction.ts`, `.test.ts`.

**Interfaces:** Produces:
- `type AbsenceEvent = { kind: 'hidden' | 'blur'; at: number } | { kind: 'visible' | 'focus'; at: number }`
- `interface Distraction { at: number; durationMs: number; reason?: 'study' | 'other' }`
- `collapseAbsences(events: readonly AbsenceEvent[]): { at: number; durationMs: number }[]` — scala nakładające się `hidden`/`blur` (deduplikacja), nieskończona nieobecność na końcu pomijana.
- `toDistractions(absences, graceMs: number): Omit<Distraction,'reason'>[]` — tylko `durationMs > graceMs`.
- `DEFAULT_GRACE_MS = 10_000`

- [ ] **Step 1: Testy:** nieobecność 10 000 ms → brak wpisu; 10 001 ms → 1 wpis; `blur@0, hidden@100, visible@15000, focus@15050` → jedna nieobecność `{at:0, durationMs:15050}`; dwie rozłączne nieobecności → dwa wpisy; `hidden` bez powrotu → brak wpisu.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementacja. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „Domena: rozproszenia z karencją”.

---

### Task 4: Sesja skupienia — maszyna stanów i timer
**Model:** Opus 5.5

**Files:** Create `src/domain/session.ts`, `session.test.ts`, `session.property.test.ts`, `src/test/arbitraries.ts`.

**Interfaces:**
- Consumes: `Distraction` (Task 3).
- Produces:
```ts
type SessionStatus = 'running' | 'paused' | 'completed' | 'abandoned';
interface SessionState {
  status: SessionStatus; plannedMs: number; accumulatedActiveMs: number;
  lastResumeEpoch: number | null; lastResumePerf: number | null;
  startedAt: number; endedAt: number | null; clockSuspect: boolean;
}
type SessionCommand =
  | { type: 'pause'; now: number; perf: number } | { type: 'resume'; now: number; perf: number }
  | { type: 'extend'; ms: number } | { type: 'finish'; now: number; perf: number }
  | { type: 'abandon'; now: number; perf: number } | { type: 'tick'; now: number; perf: number };
startSession(plannedMs: number, now: number, perf: number): SessionState
applyCommand(s: SessionState, c: SessionCommand): SessionState   // niedozwolone przejście → ten sam obiekt
activeMs(s: SessionState, now: number): number
remainingMs(s: SessionState, now: number): number                  // ≥ 0
recoverSession(s: SessionState, now: number): SessionState | { needsDecision: true; state: SessionState }
MIN_COUNTED_MS = 60_000; CLOCK_JUMP_TOLERANCE_MS = 2_000
```
- [ ] **Step 1: Testy przykładowe:**
  - start 25 min @0, `remainingMs(s, 60_000) === 24*60_000`
  - pause @60s, resume @120s → `activeMs(s, 180_000) === 120_000`
  - `extend 5 min` dodaje 300 000 do `plannedMs` tylko w `running|paused`
  - `tick` po upływie czasu → `completed`, `endedAt = lastResumeEpoch + (plannedMs − accumulatedActiveMs)` (nie `now`)
  - `abandon` w `paused`/`running` → `abandoned`; `pause` w `completed` → bez zmian (ten sam obiekt)
  - skok zegara: `tick{now: +3h, perf: +60s}` → `clockSuspect: true`, aktywny czas przyrasta o czas z `perf` (60 s), nie 3 h
  - zegar cofnięty (`now` mniejsze niż `lastResumeEpoch`) → `remainingMs` nie rośnie ponad `plannedMs`, `clockSuspect: true`
  - `recoverSession`: `running` i czas minął → `completed`; `running` i czas nie minął → `{ needsDecision: true }` (UC 3d); `paused` → `needsDecision`
- [ ] **Step 2: Testy właściwości (fast-check):** dla losowych ciągów komend z rosnącym `now`/`perf`: (a) `activeMs` nie maleje; (b) `0 ≤ remainingMs ≤ plannedMs`; (c) czas w stanie `paused` nie zwiększa `activeMs`; (d) stany końcowe są absorbujące.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implementacja: przy skoku |Δnow − Δperf| > tolerancja przyrost liczony z Δperf. **Step 5:** Run → PASS.
- [ ] **Step 6:** Commit „Domena: maszyna stanów sesji i timer ze znaczników czasu”.

---

### Task 5: Współczynnik realizmu i sugestia
**Model:** Opus 5.5

**Files:** Create `src/domain/realism.ts`, `realism.test.ts`, `realism.property.test.ts`.

**Interfaces:** Produces:
```ts
interface CompletedEstimate { estimateMin: number | undefined; actualMin: number; doneAt: number; categoryId: string | undefined }
type Suggestion =
  | { kind: 'none'; reason: 'insufficient-data' | 'research-phase-a' }
  | { kind: 'accurate'; k: number; scope: 'category' | 'global' }
  | { kind: 'suggest'; k: number; scope: 'category' | 'global'; suggestedMin: number };
realismCoefficient(history: readonly CompletedEstimate[], categoryId: string | undefined):
  { k: number; scope: 'category' | 'global'; n: number } | null
suggestEstimate(estimateMin: number, history: readonly CompletedEstimate[], categoryId: string | undefined,
  opts?: { hidden?: boolean }): Suggestion
roundTo5(min: number): number      // min 5
WINDOW = 10; MIN_SAMPLES = 3; R_MIN = 0.2; R_MAX = 5; ACCURATE_BAND = 0.1
```
- [ ] **Step 1: Testy:**
  - 2 zadania → `none/insufficient-data`; 3 zadania r = [1.2, 1.4, 1.6] → k = 1.4, `suggestEstimate(30,…)` → `suggestedMin: 40` (42 → 40)
  - r = 6 i r = 0.1 odrzucone; zadania z `estimateMin` 0/undefined lub `actualMin` 0 pominięte
  - 12 zadań → brane 10 najnowszych po `doneAt`
  - kategoria ma 3 → `scope: 'category'`; kategoria ma 2, globalnie 5 → `scope: 'global'`
  - k = 1.08 → `accurate`; k = 1.11 → `suggest`
  - `hidden: true` → `none/research-phase-a`
  - `roundTo5(2) === 5`, `roundTo5(42.5) === 45`, `roundTo5(42.4) === 40`
- [ ] **Step 2: Właściwości:** `suggestedMin % 5 === 0 && suggestedMin >= 5`; permutacja historii z tymi samymi `doneAt` nie zmienia k; k ∈ [0.2, 5].
- [ ] **Step 3–5:** FAIL → implementacja (mediana: średnia dwóch środkowych przy parzystej liczbie) → PASS.
- [ ] **Step 6:** Commit „Domena: współczynnik realizmu i sugestia szacunku”.

---

### Task 6: Personalizacja — długość sesji i podsumowanie tygodnia
**Model:** Opus 5.5

**Files:** Create `src/domain/personalization.ts`, `.test.ts`.

**Interfaces:**
- Consumes: `SessionState` (Task 4), `DayKey`, `toDayKey` (Task 2).
- Produces:
```ts
suggestSessionLength(recent: readonly Pick<SessionState,'status'|'plannedMs'|'accumulatedActiveMs'>[], currentMin: number): number | null
// ≥5 z ostatnich 10 porzuconych przed 60% planu → następna niższa z [10,15,20,25,30,45,60]; inaczej null; min 10
type WeeklySummaryKey = 'empty' | 'firstSessions' | 'steady' | 'moreThanLastWeek' | 'lessThanLastWeek' | 'estimatesImproving';
interface WeeklySummary { key: WeeklySummaryKey; params: Record<string, number> }
weeklySummary(input: { focusMinThisWeek: number; focusMinLastWeek: number; activeDays: number;
  medianAbsLogRatioThisWeek: number | null; medianAbsLogRatioLastWeek: number | null }): WeeklySummary
```
(teksty komunikatów to klucze i18n w 1b — domena zwraca tylko klucz i liczby).
- [ ] **Step 1: Testy:** 5/10 porzuconych przy 50% planu, current 25 → 20; 4/10 → null; current 10 → null; summary: 0 min → `empty`; |ln ratio| mediana spadła ≥ 10% → `estimatesImproving` (priorytet nad pozostałymi); bez zeszłego tygodnia i > 0 min → `firstSessions`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS. **Step 5:** Commit „Domena: personalizacja długości sesji i podsumowanie tygodnia”.

---

### Task 7: Roślina, dni aktywne i streak z naprawą
**Model:** Opus 5.5

**Files:** Create `src/domain/plant.ts`, `.test.ts`.

**Interfaces:**
- Consumes: `DayKey`, `addDays` (Task 2).
- Produces:
```ts
interface PlantState { growthPoints: number; health: number; strictMode: boolean }
STAGE_THRESHOLDS = [0, 3, 8, 15, 25] // etap 1..5 (decyzja wykonawcy wolno zmienić wartości, nie liczbę etapów)
MAX_HEALTH = 3; MIN_HEALTH = 1; MIN_GROWTH_SESSION_MS = 600_000
onSessionEnded(p: PlantState, s: { status: 'completed' | 'abandoned'; activeMs: number }): PlantState
plantStage(p: PlantState): 1 | 2 | 3 | 4 | 5
streak(activeDays: ReadonlySet<DayKey>, today: DayKey): { length: number; repairUsedThisWeek: boolean }
```
- [ ] **Step 1: Testy:** completed ≥ 10 min → +1 punkt i health +1 (max 3); completed 9 min → bez zmian; abandoned, strict off → bez zmian; abandoned, strict on → health −1, nigdy < 1, `growthPoints` nie maleje; streak: dni pon–śr + pt (brak czw) → długość 5 z naprawą; dwie luki w tym samym tygodniu ISO → przerwany na drugiej luce; dziś nieaktywny nie przerywa serii do wczoraj.
- [ ] **Step 2–4:** FAIL → implementacja → PASS. **Step 5:** Commit „Domena: roślina i streak z naprawą”.

---

### Task 8: Schematy danych i metadane synchronizacji
**Model:** Opus 5.5

**Files:** Create `src/data/schemas.ts`, `schemas.test.ts`, `src/data/meta.ts`, `meta.test.ts`.

**Interfaces:**
- Consumes: `DayKey`/`isDayKey` (Task 2), `SessionState` (Task 4), `Distraction` (Task 3), `PlantState` (Task 7).
- Produces: schematy Zod i typy `z.infer` dla **wszystkich encji ze spec §6**: `Category`, `Task` (z `estimateInitialMin`, `estimateMin`, `suggestedMin`, `suggestionDecision`, `steps`, `source`), `Deadline`, `FocusSession` (= `SessionState` + `id`, `taskId?`, `deviceId`, `distractions`, `noteId?`), `Note` (`doc: unknown` walidowany jako obiekt z `type: 'doc'`; pełny schemat TipTap w 1e), `PlantStateRecord`, `Settings`, `ResearchState`. Wspólny `RecordMeta` = `{ id, createdAt, updatedAt, deletedAt?, fieldClock: Record<string, number>, ownerId? }`.
  - `DEFAULT_CATEGORIES`: `[{ key: 'study' }, { key: 'work' }, { key: 'reading' }]` (nazwy przez i18n; kategoria użytkownika ma `key: 'custom'` i `name`).
  - `newId(): string` (UUID v7, `crypto.randomUUID` niewystarcza — v7 przez małą implementację lub pakiet `uuidv7`).
  - `touch<T extends RecordMeta>(rec: T, changes: Partial<Omit<T, keyof RecordMeta>>, now: number): T` — aktualizuje `updatedAt` i `fieldClock[pole] = now` tylko dla pól faktycznie zmienionych.
  - `softDelete<T extends RecordMeta>(rec: T, now: number): T`
- [ ] **Step 1: Testy:** poprawny `Task` przechodzi `TaskSchema.parse`; `plannedFor: '2026-02-30'` odrzucone; `estimateMin: -5` odrzucone; `touch` z tą samą wartością pola nie zmienia `fieldClock`; `softDelete` ustawia `deletedAt` i `fieldClock.deletedAt`; `newId()` dwa razy → różne, sortowalne czasowo.
- [ ] **Step 2–4:** FAIL → implementacja → PASS. **Step 5:** Commit „Dane: schematy Zod i metadane rekordów”.

---

### Task 9: Faza badania, kody i eksport badawczy
**Model:** Opus 5.5

**Files:** Create `src/domain/research.ts`, `.test.ts`.

**Interfaces:**
- Consumes: `toDayKey`, `DayKey` (Task 2); typy z Task 8.
- Produces:
```ts
studyDay(enrolledAt: number, now: number, timeZone: string): number      // 1-based, wg dni kalendarzowych lokalnie
studyPhase(day: number): 'A' | 'B' | 'ended'                              // 1–2 A, 3–7 B, >7 ended
surveyDue(day: number, completed: boolean): boolean                       // dzień ≥ 6 i nieukończona
isValidStudyCode(code: string): boolean    // 8 znaków z alfabetu 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' + cyfra kontrolna (mod 31 sumy ważonej)
makeStudyCode(random: () => number): string
buildResearchExport(input: { code: string; enrolledAt: number; timeZone: string; appVersion: string;
  tasks: Task[]; sessions: FocusSession[]; notes: Note[]; categories: Category[] }): ResearchExport
RESEARCH_SCHEMA_VERSION = 1
```
`ResearchExport` (Zod) wg `docs/research/metodologia.md` §7.7: `schema_version`, `app_version`, `study_code`, `events[]` z `event_id`, `study_day`, `local_hour`, `phase`; zadania: `estimate_initial_min`, `estimate_final_min`, `suggested_min`, `suggestion_decision`, `actual_min`, `category: 'study'|'work'|'reading'|'custom'|null`, `source`; sesje: `planned_min`, `active_min`, `status`, `distractions: {duration_s, reason}[]`, `clock_suspect`; notatki: tylko liczniki (`count`, `by_status`, `links`).
- [ ] **Step 1: Testy:** zapis 23:50, `now` następnego dnia 00:10 → dzień 2; dzień 3 → `B`; dzień 8 → `ended`; `makeStudyCode` → `isValidStudyCode === true`, zamiana jednego znaku → `false`; **eksport z zadaniem „Wizyta u dr Kowalskiego”, pierwszym krokiem, krokami, notatką z treścią i kategorią własną „Terapia” → `JSON.stringify(export)` nie zawiera żadnego z tych napisów**, kategoria = `'custom'`; brak pól z datą kalendarzową (żaden string nie pasuje do `/\d{4}-\d{2}-\d{2}/`); `ResearchExportSchema.parse(export)` przechodzi.
- [ ] **Step 2–4:** FAIL → implementacja → PASS. **Step 5:** Commit „Domena: tryb badawczy — fazy, kody, eksport bez treści”.

---

### Task 10: Baza Dexie, repozytoria, kopia zapasowa
**Model:** Opus 5.5 (implementacja), Haiku 5.5 (fixtury wzorcowe: 1000 zadań / 500 notatek / 300 sesji w `src/test/fixtures.ts`)

**Files:** Create `src/data/db.ts`, `src/data/repositories.ts`, `repositories.test.ts`, `src/data/backup.ts`, `backup.test.ts`, `backup.property.test.ts`, `src/test/fixtures.ts`.

**Interfaces:**
- Consumes: schematy, `touch`, `softDelete`, `newId` (Task 8).
- Produces:
```ts
class RytmDB extends Dexie  // tabele: categories, tasks, deadlines, sessions, notes, plant, settings, research, outbox
// v1 indeksy: tasks: 'id, plannedFor, doneAt, categoryId, updatedAt'; sessions: 'id, startedAt, status, taskId';
// notes: 'id, title, *linkedNoteIds, updatedAt'; deadlines: 'id, date'; outbox: 'id, at'
createDb(name?: string): RytmDB
repo.tasks.create(input, now), .update(id, changes, now), .remove(id, now), .byDay(day), .completedHistory(limit)
// analogicznie categories, deadlines, sessions (.active()), notes (.backlinks(noteId))
// każda mutacja w tej samej transakcji dopisuje wpis do outbox { id, table, recordId, changedFields, at }
exportBackup(db, now): Promise<BackupFile>      // { app: 'rytm', schemaVersion: 1, exportedAt, tables: {...} }
importBackup(db, file: unknown): Promise<{ ok: true; counts: Record<string, number> } | { ok: false; error: 'invalid-format' | 'newer-schema' | 'not-rytm' }>
seedDefaults(db, now): Promise<void>            // 3 domyślne kategorie, ustawienia, roślina; idempotentne
```
- [ ] **Step 1: Testy (fake-indexeddb, nowa baza per test):** `create` + ponowne otwarcie bazy → rekord odczytany (FR1); `remove` → `byDay` go nie zwraca, rekord ma `deletedAt`; każda mutacja tworzy 1 wpis outbox z właściwymi `changedFields`; `notes.backlinks(B)` zwraca A, gdy A.`linkedNoteIds` zawiera B; `seedDefaults` dwa razy → 3 kategorie; `sessions.active()` zwraca tylko `running|paused`.
- [ ] **Step 2: Testy kopii:** `importBackup(db, { app:'rytm', schemaVersion: 2, … })` → `newer-schema`, baza bez zmian; `importBackup(db, 'śmieci')` → `invalid-format`; plik z jednym błędnym rekordem → `invalid-format`, **zero** zapisanych rekordów (transakcja). **Właściwość:** dla losowej bazy (arbitraries z Task 4/8) `export → import do pustej bazy → export` daje identyczne `tables` (FR12).
- [ ] **Step 3:** Test wydajności: fixtury 1000 zadań/500 notatek → `tasks.byDay` i `notes.backlinks` < 50 ms w fake-indexeddb (sygnał regresji; właściwy NFR1 mierzony w przeglądarce w 1f).
- [ ] **Step 4–6:** FAIL → implementacja → PASS.
- [ ] **Step 7:** `npm run test:cov` → próg 90% dla `src/domain/**` spełniony; `typecheck` i `lint` zielone.
- [ ] **Step 8:** Commit „Dane: Dexie, repozytoria z outboxem, kopia zapasowa”, push.

---

## Po zakończeniu etapu
Przegląd całości (Opus 5.5, superpowers:requesting-code-review) pod kątem Review Focus i spec §7; potem plan 1b (wymaga wybranego designu z etapu 0).
