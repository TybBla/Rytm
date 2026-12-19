# Etap 1c: Dziś / Tydzień, Terminy, dodawanie zadań, „Do przeniesienia” — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Działający ekran Dziś (nagłówek z rośliną i przełącznikiem Dziś|Tydzień, karta „Teraz”, „Następne” w widoku bloków lub osi czasu, odhaczanie z cofnięciem przez 5 s, „Do przeniesienia”, najbliższy termin), widok Tydzień (pasek dni, bloki dnia, „Terminy”, „Przesuń na jutro”) oraz arkusz dodawania i edycji zadania z sugestią szacunku (ukrytą w fazie A badania).

**Architecture:** Cała logika „co pokazać” to czyste funkcje w `src/domain/today.ts` i `src/domain/estimate.ts` (czas i strefa przekazywane parametrem, testy jednostkowe). Ekrany czytają Dexie przez `useLiveQuery` (nowe zapytania repozytoriów na indeksach `plannedFor` i `date`), a „teraz/dziś” pochodzi z jednego hooka `useClock(timeZone)`, który tyka na granicy minuty i przy powrocie karty — dzięki temu ekran sam przechodzi przez północ. Komponenty w `src/screens/today/`, nagłówek jako osobny, wymienialny komponent.

**Tech Stack:** React 19, React Router 7 (parametry wyszukiwania przez Zod 4), Dexie 4 + dexie-react-hooks, Tailwind 4 + shadcn/ui (nowe: `sheet`, `checkbox`, `toggle-group`, `input`), sonner, i18next, date-fns 4 + @date-fns/tz, `Intl` (nazwy dni, `RelativeTimeFormat`, `PluralRules`), Vitest (+ fake timers, Testing Library, fake-indexeddb), Playwright (`page.clock`).

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (§5 z „Dodawanie zadania (bottom sheet)”, §6 z „Do przeniesienia”, §7.2, §12, §17, §18), roadmapa `docs/superpowers/plans/2026-12-18-roadmap.md` (1c), design `docs/design/README.md` + `src/styles/theme.css`, makiety: R8-6-Dzis (wybrana, nagłówek w wersji 2), F-Dzis-os (widok osi czasu), R8-sheet-c (arkusz).

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; **zakaz `any`**; `as` tylko z komentarzem `// cast: <powód>`. `npm run typecheck && npm run lint && npm test` = 0 błędów po każdym zadaniu.
- `src/domain/**` bez React, Dexie, DOM i `Date.now()` — czas (`nowMs`) i strefa (`timeZone`) zawsze parametrem. Pokrycie `src/domain` ≥ 90%.
- „Dziś” i godzina liczone w **`settings.timeZone`**, nie w strefie urządzenia/procesu.
- Zapisy wyłącznie przez repozytoria z `now = Date.now()` (outbox, `fieldClock`). Usuwanie = tombstone (`remove`).
- Zasady UX (§5): stan nigdy tylko kolorem (zrobione = przekreślenie + ikona/`aria-checked`), cele dotykowe ≥ 44 px (segmenty pigułki Dziś|Tydzień ≥ 44 px wysokości), tekst ≥ 13 px, kontrast ≥ 4,5:1, cofnięcie odhaczenia przez **5 s**, łagodny ton, **bez czerwieni** w „Do przeniesienia”, puste stany z jednym przyciskiem.
- Nagłówek = wersja 2 z R8-6: roślina z pierścieniem listków **po lewej** („Etap N z 5” ≥ 14 px, „N dni z rzędu” ≥ 13 px), pigułka Dziś|Tydzień **po prawej**, jednowierszowa data „Czwartek, 18 grudnia” fontem Fraunces (`font-display`).
- i18n: każdy tekst przez `t()`, zbiory kluczy PL i EN identyczne (test z 1b). Liczba mnoga **bez** sufiksów i18next (`_few` itp. łamałyby test równości kluczy): klucze `…​.one/.few/.many/.other` w obu językach + helper z `Intl.PluralRules`. Względne dni przez `Intl.RelativeTimeFormat`.
- Bez przycisku AI w arkuszu (AI = etap 4, YAGNI).
- Bez nowej wersji Dexie: zapytania korzystają z istniejących indeksów `tasks.plannedFor` i `deadlines.date` (`done` jako boolean nie jest indeksowalny w IndexedDB, więc indeks złożony nic by nie dał).
- Repo publiczne: żadnych danych osobowych w fixturach i testach (tytuły neutralne, np. „Zadanie A”).
- Gałąź `etap-1c` z `main` po scaleniu 1b; na koniec fast-forward do `main` i push. Każdy commit kończy się stopką:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018xPgkJKWLwhMqQWv9exhey
  ```

## Review Focus

1. **Północ przy otwartej aplikacji** (karta otwarta przez noc albo uśpiona i wybudzona rano) — klucz „dziś” zmienia się sam: wczorajsze niezrobione przechodzą do „Do przeniesienia”, nagłówek pokazuje nową datę (test fake timers + `visibilitychange` w Task 4; e2e z `page.clock` w Task 9).
2. **„Teraz” w nietypowym dniu** — zadania nakładające się, zadanie bez szacunku, wszystkie z godziną już minione, tylko zadania bez godziny, wszystko zrobione → przewidywalny wybór lub pusty stan (testy w Task 1).
3. **Faza A badania** — sugestia niewidoczna ani w arkuszu, ani w karcie „Teraz”, a mimo to `suggestedMin` zapisany i `suggestionDecision: 'none'`; zapis z przyszłą datą (`studyDay < 1`) i po końcu badania nie wywraca ekranu (testy w Task 2 i Task 7).
4. **Odhaczenie i cofnięcie** — po „Cofnij” zadanie ma `done: false` i **nie ma** `doneAt`; odhaczenie zadania z karty „Teraz” od razu pokazuje następne (test w Task 6).
5. **Strefa ustawień ≠ strefa urządzenia, DST i granica roku** — `settings.timeZone = 'Pacific/Auckland'` przy procesie w UTC daje dzień i godzinę Auckland; 29.03.2026 w `Europe/Warsaw` liczy minuty zegara ściennego; tydzień ISO z 31.12.2026 to 28.12.2026–03.01.2027; blok 23:30 + 60 min kończy się „00:30” (testy w Task 1 i Task 4).

---

## Struktura plików

```
src/domain/today.ts (+ today.test.ts)        # wallMinutes, addMinutesToTime, selectTeraz, orderNext, isoWeek, daysBetween, activeDays
src/domain/estimate.ts (+ estimate.test.ts)  # suggestionHidden, buildEstimateFields
src/data/repositories.ts (+ test)            # tasks.overdue, tasks.between, deadlines.nearest
src/app/routes.ts (+ routes.test.ts)         # TodaySearchSchema, FocusSearchSchema, focusHref
src/app/useClock.ts (+ useClock.test.tsx)    # zegar minutowy + północ + visibilitychange
src/app/format.ts (+ format.test.ts)         # data nagłówka, minuty, liczba mnoga, „za 3 dni”
src/components/ui/{sheet,checkbox,toggle-group,input}.tsx
src/screens/TodayScreen.tsx                  # przełącza Dziś / Tydzień wg ?widok=
src/screens/today/TodayHeader.tsx, PlantRing.tsx, NowCard.tsx, NextList.tsx,
                  TaskBlock.tsx, OverdueRow.tsx, DeadlineRow.tsx, useTaskActions.ts,
                  TaskSheet.tsx (+ TaskSheet.test.tsx), WeekView.tsx, DeadlineSheet.tsx,
                  TodayView.test.tsx
src/i18n/pl.ts, en.ts                         # sekcje today, week, taskSheet, deadlines
e2e/today.spec.ts                             # UC1 + północ
```

---

### Task 1: Selektory dnia i tygodnia (domena)
**Model:** Opus 5.5

**Files:** Create `src/domain/today.ts`, `src/domain/today.test.ts`.

**Interfaces:**
- Consumes: `Task`, `FocusSession` (`src/data/schemas.ts`), `DayKey`, `toDayKey`, `addDays` (`src/domain/day.ts`), `MIN_COUNTED_MS` (`src/domain/session.ts`).
- Produces:
  - `wallMinutes(epochMs: number, timeZone: string): number` — minuty od północy zegara ściennego (0–1439).
  - `timeToMinutes(hhmm: string): number`; `addMinutesToTime(hhmm: string, min: number): string` (modulo 24 h, `HH:mm`).
  - `type TerazReason = 'current' | 'upcoming' | 'untimed' | 'missed'`; `selectTeraz(tasks: readonly Task[], nowMin: number, defaultMin: number): { task: Task; reason: TerazReason } | null` — `tasks` w kolejności `byDay`; `defaultMin` (= `settings.sessionMin`) to długość bloku bez `estimateMin`.
  - `orderNext(tasks: readonly Task[], teraz: Task | null, nowMin: number): Task[]` — niezrobione bez „Teraz”: (1) z godziną `start ≥ nowMin`, (2) bez godziny, (3) z godziną minioną; w grupach kolejność wejścia.
  - `sumEstimates(tasks: readonly Task[], defaultMin: number): number`.
  - `isoWeek(day: DayKey): DayKey[]` — 7 dni, poniedziałek–niedziela.
  - `daysBetween(from: DayKey, to: DayKey): number` (całkowite, ze znakiem, niezależne od DST).
  - `activeDays(sessions: readonly FocusSession[], timeZone: string): Set<DayKey>` — dni `startedAt` sesji `completed` z `accumulatedActiveMs ≥ MIN_COUNTED_MS` (wejście do `streak` z `plant.ts`).

Reguła „Teraz” (kolejność, pierwsza pasująca): **current** — pierwsze niezrobione z godziną, dla którego `start ≤ nowMin < start + (estimateMin ?? defaultMin)`; **upcoming** — pierwsze niezrobione z `start > nowMin`; **untimed** — pierwsze niezrobione bez godziny; **missed** — najwcześniejsze niezrobione z godziną już minioną (dzień późnym wieczorem nie jest pusty); inaczej `null`.

- [ ] **Step 1: Testy** (`today.test.ts`, helper `task({ plannedStart?, estimateMin?, done? })`):
  - `selectTeraz` z 09:30/50 min i 12:00, `nowMin=10*60` → 09:30, `reason:'current'`; `nowMin=10*60+20` (koniec przedziału, półotwarty) → 12:00 `'upcoming'`.
  - nakładające się 09:00/120 i 10:00/30, `nowMin=10*60+10` → 09:00 (pierwsze w kolejności).
  - zadanie 09:00 bez szacunku, `defaultMin=25`, `nowMin=9*60+24` → `'current'`; `9*60+25` → nie current.
  - tylko minione 08:00 i 09:00 + jedno bez godziny, `nowMin=15*60` → bez godziny `'untimed'`; bez niego → 08:00 `'missed'`.
  - wszystkie `done` → `null`; pusta lista → `null`.
  - `orderNext([08:00, 16:00, bez godziny], teraz=null, nowMin=12*60)` → `[16:00, bez godziny, 08:00]`; „Teraz” i zrobione wykluczone.
  - `wallMinutes(Date.parse('2026-03-29T01:30:00Z'), 'Europe/Warsaw') === 3*60+30`; `wallMinutes(Date.parse('2026-12-18T12:00:00Z'), 'Pacific/Auckland') === 1*60` (13 h różnicy latem na płd.).
  - `addMinutesToTime('23:30', 60) === '00:30'`; `addMinutesToTime('09:30', 50) === '10:20'`.
  - `isoWeek('2026-12-31')` → pierwszy `'2026-12-28'`, ostatni `'2027-01-03'`, długość 7; `isoWeek('2026-12-28')[0] === '2026-12-28'`.
  - `daysBetween('2026-03-28','2026-03-30') === 2`; `daysBetween('2026-12-19','2026-12-18') === -1`.
  - `activeDays`: sesja `completed` 30 s → brak dnia; `abandoned` 20 min → brak; `completed` 20 min o 23:30 UTC w `Europe/Warsaw` → dzień następny.
- [ ] **Step 2:** Run `npx vitest run src/domain/today.test.ts` → FAIL (moduł nie istnieje).
- [ ] **Step 3:** Implementacja w `src/domain/today.ts` (`TZDate` dla `wallMinutes`, `startOfISOWeek` z date-fns na dniu w UTC dla `isoWeek`).
- [ ] **Step 4:** Run `npx vitest run src/domain && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit „Domena: selektory Teraz, Następne, tydzień ISO, dni aktywne”.

---

### Task 2: Szacunek przy zapisie i faza A (domena)
**Model:** Opus 5.5

**Files:** Create `src/domain/estimate.ts`, `src/domain/estimate.test.ts`.

**Interfaces:**
- Consumes: `suggestEstimate`, `Suggestion`, `CompletedEstimate` (`realism.ts`), `studyDay`, `studyPhase` (`research.ts`), `ResearchState`, `Task`.
- Produces:
  - `suggestionHidden(research: ResearchState | undefined, nowMs: number, timeZone: string): boolean` — `true` tylko gdy `enrolledAt` i `consentAt` ustawione, `studyDay ≥ 1` i `studyPhase === 'A'` (dzień < 1 → `false`, bez wyjątku).
  - `type EstimateFields = Pick<Task, 'estimateInitialMin' | 'estimateMin' | 'suggestedMin' | 'suggestionDecision'>`
  - `buildEstimateFields(input: { ownMin: number | undefined; accepted: boolean; suggestion: Suggestion | undefined; existing?: EstimateFields }): EstimateFields`

Reguły `buildEstimateFields` (pola `undefined` = brak klucza w wyniku):
- `ownMin` brak → wszystkie cztery puste (przy edycji: wyczyszczenie szacunku czyści tylko `estimateMin`).
- Tworzenie (lub edycja zadania bez `existing.estimateInitialMin`): `estimateInitialMin = ownMin`.
  - `suggestion.kind === 'suggest'`: `suggestedMin = suggestion.suggestedMin`; `accepted` → `estimateMin = suggestedMin`, `'accepted'`; inaczej `estimateMin = ownMin`, `'rejected'`.
  - `kind === 'none'` z `reason:'research-phase-a'` i `hidden?.kind === 'suggest'` → `suggestedMin = hidden.suggestedMin`, `estimateMin = ownMin`, `'none'`.
  - pozostałe (`accurate`, brak danych) → `estimateMin = ownMin`, `'none'`, bez `suggestedMin`.
- Edycja z `existing.estimateInitialMin`: `estimateInitialMin`, `suggestedMin`, `suggestionDecision` z `existing` bez zmian; `estimateMin = accepted && existing.suggestedMin !== undefined ? existing.suggestedMin : ownMin` (pierwszy szacunek zostaje do PB2).

- [ ] **Step 1: Testy** (`estimate.test.ts`):
  - `suggestionHidden`: brak rekordu → `false`; `enrolledAt` dziś, `consentAt` ustawione → `true`; dzień 3 → `false`; dzień 8 → `false`; `enrolledAt` jutro (zegar cofnięty) → `false` bez wyjątku; bez `consentAt` → `false`.
  - `buildEstimateFields({ ownMin: 45, accepted: true, suggestion: { kind:'suggest', k:1.4, scope:'global', suggestedMin:65 } })` → `{ estimateInitialMin:45, estimateMin:65, suggestedMin:65, suggestionDecision:'accepted' }`; to samo z `accepted:false` → `estimateMin:45`, `'rejected'`.
  - faza A: `suggestEstimate(45, history≥3, undefined, { hidden:true })` → wynik `{ estimateInitialMin:45, estimateMin:45, suggestedMin:<hidden.suggestedMin>, suggestionDecision:'none' }`; faza A bez danych → bez `suggestedMin`, `'none'`.
  - `accurate` → `'none'`, `!('suggestedMin' in result)`.
  - `ownMin: undefined` → `{}` (żadnego klucza, `exactOptionalPropertyTypes`).
  - edycja: `existing = { estimateInitialMin:45, estimateMin:65, suggestedMin:65, suggestionDecision:'accepted' }`, `ownMin:30, accepted:false` → `estimateInitialMin:45`, `estimateMin:30`, `'accepted'` bez zmian.
- [ ] **Step 2:** Run `npx vitest run src/domain/estimate.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npx vitest run src/domain` → PASS; `npm run test:cov` → `src/domain` ≥ 90%.
- [ ] **Step 5:** Commit „Domena: pola szacunku przy zapisie, ukrycie sugestii w fazie A”.

---

### Task 3: Zapytania repozytoriów i parametry tras
**Model:** Sonnet 5.5

**Files:** Modify `src/data/repositories.ts`, `src/data/repositories.test.ts`, `src/app/routes.ts`; Create `src/app/routes.test.ts`.

**Interfaces:**
- Consumes: `DayKey`, `addDays`; istniejące `isLive`, `cmp`.
- Produces:
  - `repos.tasks.overdue(today: DayKey): Promise<Task[]>` — `where('plannedFor').below(today)`, tylko niezrobione i nieusunięte, sortowane po `plannedFor`, potem `plannedStart ?? '~'`, potem `id`.
  - `repos.tasks.between(from: DayKey, to: DayKey): Promise<Task[]>` — `where('plannedFor').between(from, to, true, true)`, nieusunięte, ten sam porządek.
  - `repos.deadlines.nearest(from: DayKey, horizonDays: number): Promise<Deadline | undefined>` — pierwszy termin z `between(from, addDays(from, horizonDays))` po dacie, potem `id`.
  - `routes.ts`: `TodaySearchSchema = z.object({ widok: z.enum(['dzis','tydzien']).catch('dzis') })`; `FocusSearchSchema = z.object({ zadanie: z.string().min(1).optional().catch(undefined), czas: z.literal('zmien').optional().catch(undefined) })`; `parseSearch<S extends z.ZodType>(schema: S, params: URLSearchParams): z.output<S>`; `focusHref(taskId: string, opts?: { changeTime?: boolean }): string` → `/fokus?zadanie=<id>` (`&czas=zmien`). Ekran Fokus (1d) czyta `FocusSearchSchema`; w 1c nie zmieniamy `FocusScreen`.
- [ ] **Step 1: Testy:**
  - `repositories.test.ts`: zadania na `2026-12-17` (niezrobione), `2026-12-18` (zrobione), `2026-12-19` (niezrobione), usunięte z `2026-12-16`, bez `plannedFor` → `overdue('2026-12-19')` zwraca tylko to z 17.; `between('2026-12-14','2026-12-20')` zwraca 17., 18., 19.; `deadlines.nearest('2026-12-19', 14)` pomija termin z 18. i z 2027-01-10, zwraca z 22.
  - `routes.test.ts`: `parseSearch(TodaySearchSchema, new URLSearchParams('widok=xyz')).widok === 'dzis'`; `'widok=tydzien'` → `'tydzien'`; `focusHref('abc', { changeTime: true }) === '/fokus?zadanie=abc&czas=zmien'`; `parseSearch(FocusSearchSchema, new URLSearchParams('zadanie=&czas=x'))` → `{}` (oba odrzucone, bez wyjątku).
- [ ] **Step 2:** Run `npx vitest run src/data/repositories.test.ts src/app/routes.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja (bez zmiany wersji Dexie).
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit „Dane: zaległe zadania, zadania tygodnia, najbliższy termin; parametry tras przez Zod”.

---

### Task 4: Zegar aplikacji i formatowanie
**Model:** Opus 5.5

**Files:** Create `src/app/useClock.ts`, `src/app/useClock.test.tsx`, `src/app/format.ts`, `src/app/format.test.ts`.

**Interfaces:**
- Consumes: `toDayKey`, `dayRange`, `DayKey`, `wallMinutes` (Task 1).
- Produces:
  - `useClock(timeZone: string): { nowMs: number; nowMin: number; today: DayKey }` — stan odświeżany: `setTimeout` do następnej pełnej minuty (ponawiany po każdym tyknięciu, więc obejmuje też północ, bo `dayRange(today).endMs` jest granicą minuty), przy `visibilitychange` → `visible` i `focus` okna (timery w tle są dławione), przy zmianie `timeZone`. Sprzątanie timera i nasłuchów w cleanup.
  - `formatDayHeader(day: DayKey, lang: 'pl'|'en'): string` — `Intl.DateTimeFormat(lang, { weekday:'long', day:'numeric', month:'long', timeZone:'UTC' })` na `Date.UTC` dnia, pierwsza litera wielka.
  - `formatWeekday(day: DayKey, lang, style: 'short'|'narrow'): string`.
  - `formatMinutes(min: number, t: TFunction): string` — „50 min”, „1 h”, „1 h 40 min” (klucze `units.min`, `units.h`).
  - `pluralKey(lang: 'pl'|'en', n: number): 'one'|'few'|'many'|'other'` — `new Intl.PluralRules(lang).select(n)` (inne kategorie → `'other'`).
  - `formatRelativeDay(days: number, lang): string` — `Intl.RelativeTimeFormat(lang, { numeric:'auto' }).format(days, 'day')`.
- [ ] **Step 1: Testy:**
  - `useClock.test.tsx` (`vi.useFakeTimers()`, `vi.setSystemTime(new Date('2026-12-18T22:59:30Z'))`, strefa `Europe/Warsaw` = 23:59:30): `today === '2026-12-18'`; `act(() => vi.advanceTimersByTime(31_000))` → `today === '2026-12-19'`, `nowMin === 0`.
  - tamże: `vi.setSystemTime` o 8 h później **bez** przesuwania timerów, potem `document.dispatchEvent(new Event('visibilitychange'))` przy `visibilityState='visible'` (mock gettera) → `today` i `nowMin` zaktualizowane.
  - strefa ustawień ≠ procesu: proces w UTC, `useClock('Pacific/Auckland')` o `2026-12-18T12:00:00Z` → `today === '2026-12-19'`.
  - po `unmount()` `vi.getTimerCount() === 0`.
  - `format.test.ts`: `formatDayHeader('2026-12-18','pl') === 'Piątek, 18 grudnia'`, `('2026-12-18','en') === 'Friday, December 18'`; `pluralKey('pl',1)==='one'`, `(4)==='few'`, `(5)==='many'`, `(22)==='few'`; `pluralKey('en',4)==='other'`; `formatRelativeDay(3,'pl') === 'za 3 dni'`, `(1,'pl') === 'jutro'`, `(0,'en') === 'today'`; `formatMinutes(100, t) === '1 h 40 min'`.
- [ ] **Step 2:** Run `npx vitest run src/app/useClock.test.tsx src/app/format.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja; dodaj klucze `units.{min,h}` w `pl.ts`/`en.ts`.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit „Aplikacja: zegar minutowy z przejściem przez północ, formatowanie dat i liczby mnogiej”.

---

### Task 5: Nagłówek i karta „Teraz”
**Model:** Sonnet 5.5

**Files:** Create `src/screens/today/TodayHeader.tsx`, `src/screens/today/PlantRing.tsx`, `src/screens/today/NowCard.tsx`; Modify `src/screens/TodayScreen.tsx`, `src/i18n/{pl,en}.ts`; Add shadcn `toggle-group`.

**Interfaces:**
- Consumes: `useClock`, `formatDayHeader`, `pluralKey` (Task 4); `selectTeraz`, `addMinutesToTime`, `activeDays` (Task 1); `plantStage`, `streak` (`plant.ts`); `realismCoefficient` (`realism.ts`), `suggestionHidden` (Task 2); `TodaySearchSchema`, `parseSearch`, `focusHref` (Task 3); `useSettings`, `useRepos`.
- Produces:
  - `<TodayHeader mode: 'dzis'|'tydzien' onModeChange(m) day: DayKey stage: 1|2|3|4|5 streakDays: number />` — samodzielny komponent (do podmiany). Pigułka = `ToggleGroup type="single"` z `aria-label`, segmenty `min-h-11`; zmiana ustawia `?widok=` (`setSearchParams`, `replace`).
  - `<PlantRing stage size: 'header'|'card' />` — prosty SVG rośliny wg etapu (kolory z `docs/design/README.md`), pierścień z 5 listków, wypełnione = etap; `aria-hidden`, bo podpis „Etap N z 5” jest tekstem. Rysunek dopracuje 1f.
  - `<NowCard task category reason suggestionRow: { k: number; min: number } | null onDone() />` — `bg-field text-on-field rounded-field`; okruszek „Teraz / {kategoria} / 09:30–10:20 · 50 min” (bez godziny: „Teraz / {kategoria} · 50 min”); tytuł `font-display`; tabela etykiet: „Pierwszy krok” (gdy jest), „Sugestia” — „Zwykle potrzebujesz ×1,4 więcej czasu — proponuję 70 min” (gdy `suggestionRow`); duży link-przycisk „Start fokusu” → `focusHref(id)` (≥ 48 px), mały link „Zmień czas” → `focusHref(id, { changeTime:true })`, mały przycisk „Zrobione” → `onDone`. Gdy `selectTeraz` zwraca `null` → w miejscu karty `EmptyState` z jednym przyciskiem „Dodaj zadanie” (otwiera arkusz z Task 7; do tego czasu `onAdd` no-op).
  - `TodayScreen`: `widok` z `TodaySearchSchema`; `'dzis'` → `<TodayView/>`, `'tydzien'` → `<WeekView/>` (Task 8; do tego czasu `EmptyState`).
- Wiersz „Sugestia” w karcie: tylko gdy `!suggestionHidden(...)`, `task.suggestedMin !== undefined`, `task.suggestionDecision !== 'accepted'` i `task.suggestedMin !== task.estimateMin`; `k` z `realismCoefficient(completedHistory(10_000), categoryId)` (pomiń wiersz, gdy `null`). Nie licz sugestii od nowa od `estimateMin` (przyjęta sugestia dałaby podwójne mnożenie).
- Streak: `streak(activeDays(sessions z ostatnich 60 dni, tz), today).length`; sesji jeszcze nie ma (1d), więc w 1c zwykle 0 → „0 dni z rzędu” zastąpione łagodnym „Zacznij serię dziś” (klucz `today.streakZero`).
- [ ] **Step 1: Testy** (`src/screens/today/TodayView.test.tsx`, jsdom + fake-indexeddb + `createMemoryRouter`, `vi.setSystemTime` 2026-12-18 10:00 Warszawa) — tylko logika warunkowa:
  - zadanie 09:30/50 min z `firstStep` → `getByRole('heading', { name: <tytuł> })` w karcie, tekst „09:30–10:20 · 50 min”, link „Start fokusu” z `href="/fokus?zadanie=<id>"`.
  - brak zadań → widoczny przycisk „Dodaj zadanie”, brak linku „Start fokusu”.
  - zadanie z `suggestedMin:70, estimateMin:50, suggestionDecision:'rejected'` + rekord badania w fazie A → brak tekstu „proponuję”; ten sam bez badania → tekst zawiera „70 min”.
  - `/?widok=tydzien` → przycisk „Tydzień” ma `aria-pressed="true"` (lub `data-state="on"`), kliknięcie „Dziś” zmienia URL na `/?widok=dzis`.
- [ ] **Step 2:** Run `npx vitest run src/screens/today` → FAIL.
- [ ] **Step 3:** Implementacja + klucze i18n `today.{teraz,firstStep,suggestion,suggestionText,startFocus,changeTime,done,stage,streak.{one,few,many,other},streakZero,modeLabel,modeToday,modeWeek,emptyTitle,emptyBody,add}`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS; zrzut 390 px porównany z R8-6 (wersja 2 nagłówka) zapisany w `.superpowers/`.
- [ ] **Step 5:** Commit „Dziś: nagłówek z rośliną i przełącznikiem, karta Teraz”.

---

### Task 6: Następne, odhaczanie z cofnięciem, „Do przeniesienia”, termin
**Model:** Sonnet 5.5

**Files:** Create `src/screens/today/NextList.tsx`, `TaskBlock.tsx`, `OverdueRow.tsx`, `DeadlineRow.tsx`, `useTaskActions.ts`; Modify `src/screens/today/TodayView` (w `TodayScreen.tsx` lub osobnym pliku), `TodayView.test.tsx`, `src/i18n/{pl,en}.ts`; Add shadcn `checkbox`.

**Interfaces:**
- Consumes: `orderNext`, `sumEstimates`, `daysBetween` (Task 1); `tasks.byDay`, `tasks.overdue`, `deadlines.nearest(today, 14)` (Task 3); `formatMinutes`, `formatRelativeDay`, `pluralKey` (Task 4); `settings.listView`, `settings.sessionMin`.
- Produces:
  - `useTaskActions(): { toggleDone(task: Task): Promise<void>; moveTo(task: Task, day: DayKey): Promise<void>; remove(task: Task): Promise<void> }` — `toggleDone` na niezrobionym: `update(id, { done:true, doneAt:now })`, potem `toast(t('today.doneToast'), { duration: 5000, action: { label: t('today.undo'), onClick: () => update(id, { done:false, doneAt: undefined }) } })`; na zrobionym: od razu cofa (bez toastu). `moveTo` = `update(id, { plannedFor: day })` (godzina zostaje). `remove` = `tasks.remove`.
  - `<TaskBlock task category view: 'blocks'|'timeline' onToggle onOpen />` — `blocks`: kafelek w tle kategorii (`bg-block-study/work/reading`, bez kategorii `bg-paper-2`/hairline), kolumna godziny `tabular-nums`, tytuł, „Kategoria · 25 min” w `cat-*-text`; `timeline`: wiersz przy kropkowanej osi (F-Dzis-os), kropka w kolorze kategorii. W obu: okrągły `Checkbox` (`aria-label` z tytułem, cel 44 px), zrobione = przekreślenie + `text-muted` + ikona `Check`; klik w resztę → `onOpen` (edycja, Task 7).
  - `<NextList>`: nagłówek „Następne {n} bloki · 1 h 40 min” (liczba mnoga przez `pluralKey`), domyślnie 2 pierwsze z `orderNext`, przycisk „Pokaż wszystkie” (`aria-expanded`) pokazuje wszystkie zadania dnia w kolejności `byDay`, łącznie ze zrobionymi; pod listą przerywany kafelek „Dodaj zadanie” (min. 64 px wysokości, pełna szerokość).
  - `<OverdueRow tasks>` — „Do przeniesienia ({n}): {tytuł 1}, {tytuł 2}…” (bez czerwieni, `text-ink`), klik rozwija listę z akcjami **Na dziś** / **Na jutro** / **Usuń** (Usuń przez `AlertDialog`); brak zaległych → nic.
  - `<DeadlineRow deadline today>` — „Termin: {tytuł} — za 3 dni” (`formatRelativeDay(daysBetween(today, date))`); link do `/?widok=tydzien`; brak → nic.
- [ ] **Step 1: Testy** (dopisz w `TodayView.test.tsx`):
  - odhaczenie: klik checkboxa przy zadaniu „Teraz” → w bazie `done:true` i `doneAt` liczba; karta „Teraz” pokazuje następne zadanie; klik „Cofnij” w toaście → `done:false` i `'doneAt' in rec === false`.
  - po `vi.advanceTimersByTime(5_000)` przycisku „Cofnij” nie ma, zadanie zostaje `done:true`.
  - 4 niezrobione → widoczne 2 bloki w „Następne”, po „Pokaż wszystkie” 4 (+ zrobione z przekreśleniem i `aria-checked="true"`).
  - `listView:'timeline'` → lista ma `data-view="timeline"`; `'blocks'` → `data-view="blocks"`.
  - zaległe z wczoraj → „Do przeniesienia (1)”; „Na dziś” → zadanie znika z wiersza i pojawia się w „Następne”; wiersz znika.
  - termin za 3 dni → tekst „za 3 dni”; termin za 20 dni → brak wiersza.
- [ ] **Step 2:** Run `npx vitest run src/screens/today` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `today.{next.{one,few,many,other},showAll,showLess,addTask,doneToast,undo,overdue,toToday,toTomorrow,delete,deleteConfirmTitle,deleteConfirmBody,cancel,deadline}`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Dziś: następne bloki i oś czasu, odhaczanie z cofnięciem, do przeniesienia, najbliższy termin”.

---

### Task 7: Arkusz dodawania i edycji zadania
**Model:** Sonnet 5.5

**Files:** Create `src/screens/today/TaskSheet.tsx`, `src/screens/today/TaskSheet.test.tsx`; Modify `NextList.tsx`, `NowCard`/pusty stan (otwieranie), `TaskBlock` (`onOpen`), `src/i18n/{pl,en}.ts`; Add shadcn `sheet` (`side="bottom"`), `input`.

**Interfaces:**
- Consumes: `buildEstimateFields`, `suggestionHidden` (Task 2); `suggestEstimate`, `CompletedEstimate`; `repos.tasks.completedHistory(10_000)` (§17: duży limit, bo k per kategoria wymaga 10 ostatnich zadań tej kategorii), `repos.research.get()`, `repos.categories.all()`; `useClock`; `addDays`.
- Produces: `<TaskSheet open onOpenChange task?: Task defaultDay: DayKey />` — bez `task` tworzy, z `task` edytuje (te same pola wypełnione) i pokazuje „Usuń” (`AlertDialog`).

Pola (kolejność z §5): **Tytuł** (`autoFocus`, wymagany, `trim`, maks. 200 znaków; pusty → przycisk „Zapisz” `disabled`); **Czas** — `ToggleGroup` 15/25/45/60/Własny (Własny → `input type=number`, całkowite 1–600, poza zakresem komunikat i brak zapisu); **Data** — Dziś/Jutro/Wybierz (`input type=date`); **Godzina** — opcjonalna `input type=time` z przyciskiem wyczyszczenia; **Kategoria** — opcjonalna, chipy z `categories.all()` + „Bez kategorii” (nazwy domyślnych z i18n `categories.<key>`); **Pierwszy krok** — opcjonalne pole tekstowe. Sugestia obok czasu: po wyborze czasu `suggestEstimate(ownMin, history, categoryId, { hidden: suggestionHidden(...) })`; `suggest` → „Zwykle potrzebujesz ×1,4 — proponuję 65 min” + przycisk „Przyjmij” (przełącza `accepted`; ponowny klik cofa); `accurate` → „Twoje szacunki są trafne”; faza A / brak danych → nic. Zmiana czasu lub kategorii zeruje `accepted`. Zapis: `tasks.create({ title, done:false, source:'user', plannedFor, plannedStart?, categoryId?, firstStep?, ...buildEstimateFields(...) }, Date.now())` lub `update` z różnicą pól (puste opcjonalne → `undefined`, czyli usunięcie klucza). Po zapisie arkusz się zamyka, toast „Zapisano”.

- [ ] **Step 1: Testy** (`TaskSheet.test.tsx`; fake-indexeddb z 3 zadaniami ukończonymi, `estimateMin:20, actualMin:28`, bez kategorii):
  - otwarcie → pole tytułu ma fokus; „Zapisz” `disabled` przy pustym tytule i przy samych spacjach.
  - tytuł „Zadanie A”, czas 45, „Przyjmij”, Zapisz → rekord `{ estimateInitialMin:45, estimateMin:65, suggestedMin:65, suggestionDecision:'accepted', plannedFor:<dziś>, done:false, source:'user' }` (k = 1,4).
  - bez „Przyjmij” → `estimateMin:45`, `'rejected'`, `suggestedMin:65`.
  - rekord badania w fazie A (zapis dziś, zgoda) → brak tekstu „proponuję” i przycisku „Przyjmij”; po zapisie `suggestedMin:65`, `suggestionDecision:'none'`, `estimateMin:45`.
  - tylko 2 zadania w historii → brak sugestii, zapis z `'none'` i bez `suggestedMin`.
  - „Jutro” + godzina 14:00 → `plannedFor = addDays(dziś,1)`, `plannedStart:'14:00'`; „Własny” 700 → komunikat zakresu, brak rekordu.
  - edycja: otwarcie z zadaniem → pola wypełnione; wyczyszczenie godziny i Zapisz → `'plannedStart' in rec === false`; „Usuń” → potwierdzenie → rekord ma `deletedAt`.
- [ ] **Step 2:** Run `npx vitest run src/screens/today/TaskSheet.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `taskSheet.{titleNew,titleEdit,title,titlePlaceholder,duration,custom,customRange,date,today,tomorrow,pick,time,clearTime,category,noCategory,firstStep,firstStepPlaceholder,suggestion,accept,accurate,save,saved,delete}` i `categories.{study,work,reading}` (jeśli brak).
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Zadania: arkusz dodawania i edycji z sugestią szacunku i fazą A”.

---

### Task 8: Widok Tydzień i Terminy
**Model:** Sonnet 5.5

**Files:** Create `src/screens/today/WeekView.tsx`, `src/screens/today/DeadlineSheet.tsx`, `src/screens/today/WeekView.test.tsx`; Modify `src/screens/TodayScreen.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: `isoWeek`, `daysBetween` (Task 1); `tasks.between`, `tasks.byDay`, `deadlines.between` (Task 3); `formatWeekday`, `formatDayHeader` (Task 4); `TaskBlock`, `useTaskActions` (Task 6); `TaskSheet` (Task 7); `addDays`.
- Produces:
  - `<WeekView today: DayKey />` — stan `selected` (domyślnie `today`) i `weekStart`; strzałki poprzedni/następny tydzień (`aria-label`); pasek 7 przycisków (`aria-pressed`, ≥ 44 px): skrót dnia (`formatWeekday(…,'short')`), numer dnia, kropka gdy dzień ma niezrobione zadania (plus tekst dla czytników „{n} zadań” w `sr-only`); dziś oznaczone obwódką + `aria-current="date"`. Pod paskiem: data wybranego dnia, bloki dnia (`TaskBlock`, widok wg `settings.listView`) z akcją „Przesuń na jutro” przy każdym niezrobionym (`moveTo(task, addDays(task.plannedFor, 1))`), kafelek „Dodaj zadanie” z `defaultDay = selected`.
  - Sekcja „Terminy”: `deadlines.between(weekStart, weekEnd)` — wiersz „{tytuł} · {dzień tygodnia}, {relatywnie}”, przycisk „Dodaj termin” → `<DeadlineSheet open onOpenChange deadline? defaultDay />` (tytuł wymagany, data, kategoria opcjonalna; edycja i usuwanie z potwierdzeniem jak w Task 7). Termin w przeszłości: zwykły tekst `text-muted` z „minął” (bez czerwieni).
- [ ] **Step 1: Testy** (`WeekView.test.tsx`, dziś = czwartek 2026-12-17):
  - pasek: 7 przycisków, pierwszy „pon”/„Mon” 14, ostatni 20; dziś ma `aria-current="date"`.
  - klik w piątek → widoczne zadania z 18.; „Przesuń na jutro” → rekord ma `plannedFor:'2026-12-19'` i znika z listy piątku.
  - następny tydzień → pierwszy przycisk 21; termin z 22. widoczny w „Terminy”, z 14. nie.
  - „Dodaj termin” z tytułem „Termin A” i datą 19. → rekord w `deadlines`; pusty tytuł → „Zapisz” `disabled`.
- [ ] **Step 2:** Run `npx vitest run src/screens/today/WeekView.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `week.{prev,next,tasksCount.{one,few,many,other},moveTomorrow,deadlines,addDeadline,noDeadlines,passed}`, `deadlineSheet.{titleNew,titleEdit,title,date,category,save,delete}`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Tydzień: pasek dni, bloki dnia, przesuwanie na jutro, Terminy”.

---

### Task 9: E2E UC1, północ, axe i dokumentacja
**Model:** Sonnet 5.5

**Files:** Create `e2e/today.spec.ts`; Modify `docs/superpowers/plans/2026-12-18-roadmap.md`, `CLAUDE.md`, `docs/design/README.md` (krótko).

- [ ] **Step 1: Testy** w `e2e/today.spec.ts` (`locale:'pl-PL'`, `timezoneId:'Europe/Warsaw'`, `page.clock.install({ time: new Date('2026-12-18T08:00:00+01:00') })` przed `goto`):
  - *UC1 — plan dnia*: pusty stan → „Dodaj zadanie” → tytuł „Zadanie A”, 25 min, godzina 09:00 → Zapisz; drugie „Zadanie B”, 45 min, bez godziny → karta „Teraz” pokazuje „Zadanie A” i „09:00–09:25 · 25 min”; „Następne” zawiera „Zadanie B”.
  - *odhaczenie i cofnięcie*: checkbox „Zadanie A” → karta pokazuje „Zadanie B”; „Cofnij” → znów „Zadanie A”.
  - *do przeniesienia + północ*: `page.clock.runFor('16:00:00')` (do 00:00 19.12) bez przeładowania → nagłówek „Sobota, 19 grudnia”, wiersz „Do przeniesienia (2)”; rozwinięcie → „Na dziś” przy „Zadanie A” → „Do przeniesienia (1)”, „Zadanie A” w karcie lub „Następne”.
  - *tydzień*: przełącznik „Tydzień” → URL `?widok=tydzien`, pasek 7 dni; „Dodaj termin” → wiersz w „Terminy”.
  - *axe*: 0 naruszeń `wcag2a`, `wcag2aa` na Dziś (z zadaniami, rozwiniętym „Do przeniesienia”), Tydzień i otwartym arkuszu.
  - *360 px, xlarge*: Dziś i otwarty arkusz bez poziomego przewijania (`scrollWidth <= 360`).
- [ ] **Step 2:** Run `npm run build && npx playwright test e2e/today.spec.ts` → PASS (brak WebKit/Firefox lokalnie → chromium i Pixel 7, zapisz w raporcie).
- [ ] **Step 3:** Commit „E2E: plan dnia (UC1), cofnięcie, północ, tydzień, axe”.
- [ ] **Step 4:** Roadmapa: 1c zrobione; `CLAUDE.md`: jedna linia o `useClock` (dziś zawsze z `settings.timeZone`) i `?widok=`/`?zadanie=`; `docs/design/README.md`: wersja 2 nagłówka (roślina z lewej, pigułka z prawej). Commit „Docs: etap 1c”.
- [ ] **Step 5:** Fast-forward `etap-1c` → `main`, `git push origin main etap-1c`.
