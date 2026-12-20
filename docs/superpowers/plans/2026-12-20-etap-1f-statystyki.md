# Etap 1f: Statystyki (Recharts), roślina, podsumowanie tygodnia; NFR1, axe, Lighthouse, zrzuty wizualne — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Działający ekran Statystyki dla wybranego tygodnia ISO: łączny czas skupienia, słupki minut na dzień, ukończone i zakończone wcześniej sesje, trafność szacunków z ostatnich 8 tygodni, współczynnik realizmu per kategoria, sugestia długości sesji, podsumowanie tygodnia z szablonów i panel rośliny (5 etapów, seria z naprawą, opcjonalny tryb ścisły ze stanem „Zaniedbana”). Do tego zamknięcie etapu 1: Recharts tylko w leniwym chunku, nowy budżet bundla pilnowany skryptem, NFR1 dla 1000 zadań i 500 notatek (także przy dławieniu CPU), axe na wszystkich ekranach i stanach, Lighthouse CI, zrzuty wizualne kluczowych ekranów i triaż odłożonych drobiazgów z 1d–1e.

**Architecture:** Wszystkie liczby ekranu wylicza czysta funkcja `buildWeekStats` w `src/domain/stats.ts` z sesji, historii zadań, dnia, `nowMs` i strefy (bez React, Dexie i `Date.now`). Funkcja korzysta z tych samych reguł co sugestia szacunku: `ratioOf`/`medianOf` wydzielone z `realism.ts`, `MIN_COUNTED_MS`, `MIN_SAMPLES`. Ekran (`StatsScreen`, `React.lazy`) czyta dane jednym `useKeyedLiveQuery` po kluczu tygodnia. Wykresy Recharts żyją wyłącznie w `src/screens/stats/charts/**`, co pilnuje ESLint `no-restricted-imports` (wzorzec TipTapa z 1e) i skrypt `scripts/check-bundle.ts` uruchamiany po buildzie. Dostępność wykresów zapewnia tabela (zawsze w DOM dla czytników ekranu i z przyciskiem „Pokaż tabelę”); SVG ma `aria-hidden`. Roślina dostaje jeden komponent rysunku `PlantArt` (5 etapów + „Zaniedbana”) używany w nagłówku Dziś, na Fokusie i w Statystykach; tryb ścisły włącza się w Ustawieniach › Fokus.

**Tech Stack:** React 19, React Router 7 (Zod w parametrach), Dexie 4 + dexie-react-hooks, **Recharts 3 (nowa zależność `recharts@^3` + peer `react-is@^19`)**, date-fns 4 + @date-fns/tz, Zod 4, i18next, Tailwind 4 (tokeny `theme.css`), Vitest (+ fake-indexeddb, Testing Library, fast-check 5), Playwright (+ `page.clock`, CDP), @axe-core/playwright, **@lhci/cli (nowa, dev)**.

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md`:
- §1 (anty-cele: kary, zawstydzanie);
- §4 (Recharts lazy + ukryta tabela);
- §5 ekran 4 Statystyki i zasady UX;
- §6 `PlantState`, indeksy;
- §7.2 (realizm, faza A);
- §7.3 p. 4–5 (długość sesji, podsumowanie tygodnia);
- §7.4 (roślina, tryb ścisły, streak z naprawą);
- §9 (fazy badania);
- §12 (axe na każdym ekranie, zrzuty wizualne, Lighthouse CI, NFR1 1000 zadań / 500 notatek, Stryker ręcznie);
- §17, §18 (roślina „Etap N z 5”), §19, §20 (`actualMin` z sesji porzuconych ≥ 1 min, wpływ sesji na roślinę), §21 (NFR1 notatek).

Inne źródła: roadmapa `docs/superpowers/plans/2026-12-18-roadmap.md` (wiersz 1f), `CLAUDE.md` (rdzeń naukowy, 1b–1e), design `docs/design/README.md` (zasady, sekcja „Roślina” z kolorami) + `src/styles/theme.css`, makiety `docs/mockups/wybrany/R2-2-Statystyki.png`, `R2-2-Roslina.png`, `docs/mockups/ekran_Ja.html` (tekst rośliny), `docs/mockups/ekran_PlanFakt.html` (objaśnienie mediany), dzienniki odłożonych pozycji 1d/1e (przegląd końcowy 1e, „Deferred items triage”).

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. **Zakaz `any`**. `as` tylko z komentarzem `// cast: <powód>`. Po każdym zadaniu `npm run typecheck && npm run lint && npm test` daje 0 błędów.
- `src/domain/**` nie importuje React, Dexie, DOM ani Recharts i nie woła `Date.now()`; czas przychodzi parametrem (`nowMs`, `today`, `timeZone`). Pokrycie `src/domain` ≥ 90%. fast-check: zawsze `await fc.assert(...)`.
- Testy jsdom z fake-indexeddb fałszują **tylko `Date`** (`vi.useFakeTimers({ toFake: ['Date'] })`). Pełne fałszywe timery tylko w testach bez IndexedDB. Geometrii wykresów nie testujemy w jsdom (tabela, teksty i logika tak; SVG w e2e i zrzutach).
- Rdzeń naukowy bez zmian: r = actual/estimate, odrzucane poza [0,2; 5]; k = mediana z ostatnich 10 ważnych, **min. 3 próbki**; najpierw kategoria, potem globalnie (w sugestii); |k−1| ≤ 0,1 → „trafnie”; sesje < 1 min (`MIN_COUNTED_MS = 60_000`) się nie liczą; **sesje porzucone ≥ 1 min liczą się do czasu faktycznego i do minut skupienia** (decyzja autora z 1d, Ruling 1, do metodologii).
- Faza A badania (`suggestionHidden(research, nowMs, timeZone) === true`): żadnego komunikatu o szacunkach (Ruling 10). Sugestia długości sesji zostaje widoczna (§7.2).
- Spokojny design „Ogród o świcie”: bez czerwieni, bez strzałek w dół, bez „0 minut”, bez słów „porzucone”, „nie udało się”, „stracone”. Roślina domyślnie bez kary; etap nigdy nie spada. Polskie teksty bez form rodzajowych w 2. osobie czasu przeszłego („skupiałeś/aś” → zdania bezosobowe).
- Recharts (`recharts`, `recharts/*`, `victory-vendor`, `victory-vendor/*`, `d3-*`) importowany **tylko** w `src/screens/stats/charts/**`. Moduły `src/screens/stats/**` importuje statycznie tylko `src/screens/StatsScreen.tsx` i pliki z `src/screens/stats/**`; router ładuje `StatsScreen` dynamicznym `import()`. Po buildzie `scripts/check-bundle.ts` sprawdza, że główny chunk nie zawiera `ProseMirror` ani `recharts-`, a chunk Statystyk zawiera `recharts-`.
- Budżety bundla (raw, `scripts/check-bundle.ts`, Ruling 18): główny chunk ≤ **895 kB** (dziś 911,5 kB), chunki Statystyk łącznie ≤ **450 kB**, chunk edytora ≤ **520 kB**, precache ≤ **2,7 MB**.
- Tokeny tylko w `src/styles/theme.css`; w komponentach i w propsach Recharts klasy Tailwind albo `var(--color-…)`, bez hex. Każdy token `--color-*` musi być użyty (test w Task 7).
- UX: cele dotykowe ≥ 44 px, tekst ≥ 13 px, kontrast tekstu ≥ 4,5:1, stan nigdy tylko kolorem. W 360 px przy `textScale: 'xlarge'` strona nie przewija się poziomo (`scrollWidth ≤ 360`). Etykiety nawigacji mają stałe 13 px. `prefers-reduced-motion`/`calmView` → bez animacji wykresów. Liczby w kolumnach i osiach z `tabular-nums`.
- i18n: każdy tekst przez `t()`; klucze PL i EN identyczne (test z 1b); liczba mnoga przez `pluralKey`; minuty przez `formatMinutes`.
- Playwright: lokalnie tylko Chromium (`/opt/pw-browsers/chromium-1243/real/chrome-linux64/chrome`, projekty `chromium` i `Pixel 7`); Firefox i WebKit lokalnie niedostępne (w CI zostają). Zapisz to w raportach.
- Repo publiczne: w testach neutralne nazwy („Zadanie A”, „Notatka 001”), bez danych osobowych. Lighthouse nigdy nie wysyła raportów na zewnątrz (`upload.target: 'filesystem'`).
- Gałąź `etap-1f` z `main` (c3c9401). Na koniec fast-forward do `main` i push. Każdy commit kończy się stopką:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018xPgkJKWLwhMqQWv9exhey
  ```

## Rulings (decyzje podjęte bez autora)

Format: decyzja — dlaczego — koszt, jeśli błędna.

### Definicje liczb

1. **Minuty skupienia:** liczą się sesje liczone (`isCountedSession`), czyli żywe (`deletedAt === undefined`), terminalne (`completed` lub `abandoned`) i z `accumulatedActiveMs ≥ MIN_COUNTED_MS`. Wartość = `accumulatedActiveMs / 60 000`, niezaokrąglona do sumy; zaokrąglenie dopiero w UI (`formatMinutes`). Sesje `running` i `paused` się nie liczą, dopóki się nie skończą. `clockSuspect` się liczy (czas jest i tak obcięty do `plannedMs` ≤ 180 min).
   - Dlaczego: to ta sama reguła, która zasila `actualMin` (§20). Autor zdecydował w 1d, że porzucone ≥ 1 min się liczą, więc statystyki i eksport badawczy mówią to samo.
   - Koszt: trwająca sesja pojawia się w statystykach dopiero po końcu (`useLiveQuery` odświeży ekran). Do opisu w metodologii (Task 12).
2. **Dzień i tydzień:** sesja należy do dnia swojego `startedAt` w `settings.timeZone` (`toDayKey`), także gdy przekracza północ. Tydzień to tydzień ISO poniedziałek–niedziela (`isoWeek`). Zmiana strefy w Ustawieniach przelicza historię w nowej strefie.
   - Dlaczego: strefa i dzień startu jak w `activeDays`/`streak` z 1c. Uwaga: seria liczy tylko sesje `completed`, a „dni z sesją” w podsumowaniu także porzucone ≥ 1 min (metodologia §7.9 pkt 8).
   - Koszt: sesja 23:50–00:15 cała trafia na dzień startu.
3. **Wybór tygodnia:** w URL jako `?tydzien=YYYY-MM-DD` (`StatsSearchSchema`). Dowolny dzień normalizuje się do poniedziałku (`weekStart`). Wartość niepoprawna albo z przyszłości daje bieżący tydzień (`replace`). Brak parametru = bieżący tydzień. Przyciski „‹ Poprzedni” / „Następny ›” (44 px, `aria-label` z zakresem dat). „Następny” jest wyłączony na bieżącym tygodniu. „Poprzedni” jest wyłączony na tygodniu najstarszej sesji liczonej lub ukończonego zadania; bez danych jest wyłączony.
   - Dlaczego: URL jak w 1c (`?widok=`), działa „wstecz” przeglądarki.
   - Koszt: brak widoku „Miesiąc” z makiety (patrz „Do decyzji”).
4. **Bieżący tydzień porównujemy z tym samym odcinkiem poprzedniego.** Do `focusMinLastWeek` wchodzą sesje poprzedniego tygodnia ze `startedAt < lastWeekCutoff`, gdzie `lastWeekCutoff = dayRange(addDays(today, −7), tz).startMs + (nowMs − dayRange(today, tz).startMs)`. Tydzień miniony porównujemy z pełnym poprzednim.
   - Dlaczego: w środę rano pełny poprzedni tydzień zawsze „wygrywa”, a komunikat „mniej niż tydzień temu” w połowie tygodnia byłby nieuczciwy i zniechęcający.
   - Koszt: przy zmianie czasu (DST) odcięcie przesuwa się o godzinę.
5. **Wynik sesji:** licznik „Ukończone sesje: N” i „Zakończone wcześniej: M” (tylko sesje liczone, w wybranym tygodniu). Liczby bez wykresu, bez koloru statusu, bez procentu porażek.
   - Dlaczego: §5 wymaga tej informacji, a §1 zabrania zawstydzania; „zakończone wcześniej” opisuje fakt bez oceny.
   - Koszt: brak.
6. **Trafność szacunków w czasie:** dla każdego z 8 tygodni ISO kończących się wybranym liczymy medianę ważnych r (`ratioOf`) zadań z `doneAt` w tym tygodniu. Punkt powstaje przy n ≥ `MIN_SAMPLES` (3), inaczej jest przerwa (`connectNulls={false}`).
   - Dlaczego: te same progi co k.
   - Koszt: przy rzadkim używaniu wykres bywa pusty. Wtedy pokazujemy tekst zamiast wykresu (Task 4).
7. **Współczynnik per kategoria w Statystykach:** dla każdej żywej kategorii liczymy k **tylko z jej zadań** (ostatnie 10 ważnych, ≥ 3). Bez tego k wiersz pokazuje „za mało danych (n z 3)”. Ostatni wiersz „Wszystkie” to k globalne. Wartość k nie zależy od wybranego tygodnia: to stan „teraz”, który widzi sugestia. Kategoria bez żadnego ważnego zadania jest pomijana.
   - Dlaczego: sugestia spada do k globalnego (§7.2), ale w tabeli kategorii k globalne podpisane nazwą kategorii wprowadzałoby w błąd.
   - Koszt: brak.
8. **Słowa przy k** (`realismTrend`, ten sam `ACCURATE_BAND` + EPS co `planVsActual`):
   - `accurate` → „trafnie”;
   - `longer` (k > 1,1) → „zwykle trwa dłużej niż plan”;
   - `shorter` (k < 0,9) → „zwykle krócej niż plan”.

   k formatowane jako „×1,4” (`formatRatio`, 1 miejsce po przecinku, locale). Objaśnienie pod sekcją: „Mediana z ostatnich 10 ukończonych zadań z szacunkiem. To podpowiedź, nie ocena.”
   - Dlaczego: makieta mówi „niedoszacowujesz”, czyli ocenia osobę. Opis zadania zamiast osoby jest spokojniejszy.
   - Koszt: brak.
9. **Podsumowanie tygodnia** to `weeklySummary` z 1a (klucze bez zmian), liczone dla wybranego tygodnia. Teksty PL (EN analogicznie), `{{focus}}` = `formatMinutes(focusMin)`:
   - `empty`: „Na razie bez sesji w tym tygodniu. Jedna krótka sesja wystarczy na start.”
   - `firstSessions`: „{{focus}} skupienia, dni z sesją: {{activeDays}}. Dobry początek.”
   - `steady`: „{{focus}} skupienia — podobnie jak tydzień wcześniej. Stały rytm.”
   - `moreThanLastWeek`: „{{focus}} skupienia, o {{deltaPct}}% więcej niż tydzień wcześniej.”
   - `lessThanLastWeek`: „{{focus}} skupienia. Spokojniejszy tydzień też się liczy.” (bez procentu)
   - `estimatesImproving`: „Szacunki były bliżej faktycznego czasu niż tydzień wcześniej.”

   Wejście `medianAbsLogRatio*` liczy `medianAbsLogRatio` (≥ 3 próbki, inaczej `null`). Pod dużą liczbą nie ma linii z deltą (makieta ma „+12%”).
   - Dlaczego: §7.3 każe mówić łagodnie i bez ocen, a procent spadku jest oceną. Delta przy dużej liczbie powtarzałaby zdanie.
   - Koszt: „Najlepszy dzień” z makiety pominięty (YAGNI). Teksty do akceptacji autora.
10. **Faza A w Statystykach:** `hideEstimates = suggestionHidden(...)` ukrywa całe sekcje „Trafność szacunków” i „Współczynnik realizmu” (nie renderują się, bez komunikatu „ukryte”). `buildWeekStats` dostaje wtedy `medianAbsLogRatio* = null`, więc `estimatesImproving` nie wypada. Minuty, sesje, roślina, sugestia długości sesji i reszta podsumowania zostają.
    - Dlaczego: §7.2 ukrywa w fazie A wszystkie komunikaty o szacunkach, a k per kategoria z „zwykle dłużej” to właśnie taki komunikat (PB2).
    - Koszt: uczestnik w dniach 1–2 widzi krótszy ekran. **Do opisu w metodologii (promotor).**
11. **Sugestia długości sesji w Statystykach:** `suggestSessionLength(sessions.recent(10), settings.sessionMin)`. Pokazujemy ją tylko, gdy ≠ `null`: „Ostatnio część sesji kończyła się wcześniej. Krótsza sesja, np. {{min}} min, może być łatwiejsza.” Bez przycisku zmiany ustawień.
    - Dlaczego: makieta pokazuje „Sugerowaną długość”, a §7.3 p. 4 określa regułę.
    - Koszt: brak.
12. **Puste stany:**
    - brak sesji liczonych i brak ukończonych zadań w całej historii → `EmptyState` (istniejące `screens.stats.emptyTitle/emptyBody`) z jednym przyciskiem „Zacznij sesję” (`/fokus`);
    - tydzień bez sesji → słupki puste (dni z 0 nie mają słupka), duża liczba „0 min” **nie** jest pokazywana, zamiast niej tekst `empty` z Rulingu 9.
    - Dlaczego: §5 (pusty stan z jednym przyciskiem), §7.3 („zero → zachęta, nie „0 minut””).
    - Koszt: brak.

### Wykresy i bundle

13. **Słupki minut (WeekBarChart):** jedna seria. Słupki mają kolor `var(--color-chart-bar)`, a wyróżniony `var(--color-field)`: jest nim dzień z największą liczbą minut (remis → wcześniejszy), z etykietą wartości nad słupkiem („95 min”) i pogrubioną etykietą dnia. Dni z 0 nie mają słupka. `barSize` 32, zaokrąglenie góry 10 px, dół prosty. Bez osi Y i siatki (jak makieta). Oś X ma skróty dni (`formatWeekday(…, 'short')`). Tooltip po dotknięciu/najechaniu pokazuje „czw. · 95 min”.
    - Dlaczego: design „jedna zielona plama”, dataviz „etykiety selektywnie”.
    - Koszt: jasne słupki mają kontrast < 3:1 z papierem (WCAG 1.4.11). Rekompensują to etykiety dni, wartość wyróżnionego słupka, tooltip i tabela (Ruling 15).
14. **Trafność (AccuracyChart):** linia 2 px `var(--color-field-deep)`, kropki r = 4 z obwódką 2 px `var(--color-paper)`, oś Y logarytmiczna (`scale="log"`, domena `[min(0.5, dataMin), max(2, dataMax)]` ograniczona do [0,2; 5], ticki 0,5 / 1 / 2). Pas „trafnie” to `ReferenceArea` y ∈ [0,9; 1,1] w `var(--color-field-tint)`. `ReferenceLine` y = 1 jest przerywana (6/4), w `var(--color-muted)`, z etykietą „plan”. Oś X ma etykiety „8 gru”. Tooltip: „×1,3 · 5 zadań”.
    - Dlaczego: stosunek jest symetryczny w skali log (×2 i ×0,5 tak samo daleko od planu).
    - Koszt: oś log trzeba objaśnić, dlatego pas „trafnie” i podpis.
15. **Dostępność wykresów:** kontener SVG ma `aria-hidden="true"` i `accessibilityLayer={false}`. Obok stoi `<ChartTable>`: `<table>` z `<caption>`, zawsze w DOM jako `sr-only`. Przycisk „Pokaż tabelę” / „Ukryj tabelę” (`aria-expanded`, `aria-controls`) zdejmuje `sr-only`. Wartości w tabeli są sformatowane jak w UI (`formatMinutes`, `formatRatio`, „—” dla braku punktu).
    - Dlaczego: §4 wymaga ukrytej tabeli, a dataviz wymaga widoku tabeli. Warstwa klawiatury Recharts dublowałaby tabelę w czytniku.
    - Koszt: użytkownik klawiatury bez czytnika dostaje wartości z tabeli, nie z tooltipa.
16. **Szerokość i ruch:** wykresy dostają `width` z własnego `useElementWidth(ref)` (ResizeObserver, zaokrąglone px, 0 → nie renderujemy) zamiast `ResponsiveContainer`, a wysokość jest stała (słupki 200 px, trafność 180 px). `isAnimationActive = !useMotionReduced()`, `animationDuration` 300 ms.
    - Dlaczego: w jsdom `ResponsiveContainer` ma szerokość 0, a test może podać `width` wprost. Ruch ograniczamy wg §5.
    - Koszt: brak.
17. **Leniwe ekrany i prefetch:** `StatsScreen` i `FocusScreen` przechodzą na `React.lazy` w `LazyRouteBoundary` + `Suspense(RouteLoading)`. Oba komponenty przenosimy z `src/screens/notes/` do `src/app/lazy/`, bo są wspólne. `FocusRuntime`, `ActiveSessionBanner` i `UpdatePrompt` zostają w `AppLayout` (eager), więc sesja trwa bez chunka Fokusu. Po pierwszym renderze `prefetchFocus()` woła `import('@/screens/FocusScreen')` w `requestIdleCallback` (fallback `setTimeout` 2 s, pominięte przy `navigator.connection?.saveData === true`), żeby „Start fokusu” z Dziś nie czekał. Inne chunki ładują się na żądanie: po instalacji SW są w precache.
    - Dlaczego: dziennik 1d (M6) i 1e (budżet 911,5/916 kB).
    - Koszt: pierwsze wejście na Fokus przed prefetchem pokazuje „Wczytywanie…” ≤ 300 ms.
18. **Budżety** (Global Constraints) sprawdza `scripts/check-bundle.ts`, uruchamiany przez `npm run check:bundle` (`node scripts/check-bundle.ts`, Node ≥ 22.18 usuwa typy bez flagi; plik używa tylko składni wymazywalnej) po `npm run build` w CI. Logika to eksportowana funkcja `checkBundle(distDir, opts)`, a wywołanie CLI jest strzeżone `import.meta.main`, więc test importuje funkcję bez uruchamiania procesu. Główny chunk znajdujemy przez `<script type="module" src>` w `dist/index.html`, chunki Statystyk po nazwach `StatsScreen-*.js` i chunkach, które importują, chunk edytora po `extensions-*.js`. Jeśli po Task 2 główny chunk ma > 895 kB, implementer najpierw szuka eager importu, który można przenieść (raport z `vite build --sourcemap` + agregacja źródeł z mapy), i **nie** podnosi limitu bez wpisu w raporcie.
    - Dlaczego: budżet ma zapas ≥ 16 kB na etap 2 (Supabase będzie leniwy).
    - Koszt: limit może wymagać korekty, gdy Recharts przyniesie więcej niż 450 kB (wtedy zapis w raporcie i Ruling w dzienniku).
19. **Granica ESLint:** w bloku `files: ['src/**/*.{ts,tsx}']` z 1e dochodzą grupy `recharts`, `recharts/*`, `victory-vendor`, `victory-vendor/*`, `d3-*` oraz `@/screens/stats/*`, `**/stats/*`, `./stats/*`. Nowy blok `ignores` obejmuje `src/screens/stats/**` i `src/screens/StatsScreen.tsx`. W `src/screens/StatsScreen.tsx` i w `src/screens/stats/**` poza `charts/**` (osobny blok) zakazane są `recharts*`, `victory-vendor*` i `d3-*`. Testem tych granic jest `src/test/eslintBoundaries.test.ts` (ESLint Node API `lintText`), który pokrywa też krawędzie wzorców z 1e (Minor 7 z przeglądu końcowego 1e): `./notes/editor/x` z `src/screens/Foo.tsx` i `../editor/x` z `src/screens/notes/sub/Foo.tsx` mają być błędem. Jeśli nie są, poprawiamy wzorzec.
    - Dlaczego: to wzorzec 1e. Dynamiczny `import()` routera nie podlega regule.
    - Koszt: allowlistę trzeba trzymać w zgodzie z kodem; zapasowo działa skrypt bundla.

### Roślina

20. **Tryb ścisły** to przełącznik `SwitchRow` w Ustawieniach › Fokus: „Tryb ścisły” z podpowiedzią „Sesja zakończona wcześniej (od 1 min) osłabia roślinę. Etap nigdy nie spada. Możesz go wyłączyć w każdej chwili.” Zapis idzie przez `repos.plant.setStrictMode(on, now)`. **Wyłączenie ustawia `health = MAX_HEALTH`** w tej samej transakcji, a włączenie nie zmienia `health`.
    - Dlaczego: §7.4 mówi o „wyjściu awaryjnym w każdej chwili”, więc po wyjściu nie zostaje żaden ślad kary.
    - Koszt: wyłączenie i ponowne włączenie „leczy” roślinę (świadoma furtka, tryb jest dobrowolny).
21. **„Zaniedbana”** to `isNeglected(p) = p.strictMode && p.health <= MIN_HEALTH`. Rysunek ma przygaszone kolory z design README, a podpis brzmi: „Roślina czeka na ukończoną sesję. Etap zostaje.” Przy wyłączonym trybie ścisłym ten stan nie występuje.
    - Dlaczego: design README („tylko tryb ścisły, bez dramatyzmu”).
    - Koszt: stan pośredni (health 2) nie ma osobnego rysunku.
22. **Postęp rośliny:** `plantProgress(p)` daje `{ stage, current, needed }` (`needed = null` na etapie 5). Tekst: „Jeszcze {{n}} sesji do etapu „{{next}}”” (`pluralKey`), a na etapie 5: „Kwitnie — najwyższy etap.” Stały opis: „Rośnie za ukończone sesje od 10 min. Dzień bez sesji niczego nie psuje.” Nazwy etapów: Kiełek, Pierwsze liście, Młoda roślina, Krzew, Kwitnie (design README).
    - Dlaczego: liczba sesji jest konkretniejsza niż „62%” z makiety, a jednostka jest ta sama co próg (`STAGE_THRESHOLDS`).
    - Koszt: brak.
23. **Seria w Statystykach:** `streak(activeDays(...), today)` jak na Dziś. Przy `repairUsedThisWeek` dochodzi linijka „W tym tygodniu jeden dzień przerwy został wybaczony.” Bez komunikatów o utracie serii; zero → istniejące `today.streakZero`.
    - Dlaczego: §7.4, spójność z nagłówkiem Dziś.
    - Koszt: brak.
24. **Rysunek:** `PlantArt({ stage, neglected, variant: 'paper' | 'field' | 'hero' })` w `src/components/PlantArt.tsx` rysuje 5 etapów jak w `R2-2-Roslina.png` (liście przybywają, na etapie 4 boczne gałązki, na etapie 5 kwiaty). Zastępuje wewnętrzny `Plant` w `PlantRing` (pierścień 5 segmentów zostaje). Nowe tokeny w `theme.css` (wartości z design README): `--color-plant-petal: #d9895f`, `--color-plant-petal-center: #f3ddae`, `--color-plant-neglect-stem: #6f7564`, `--color-plant-neglect-leaf-a: #a4a98e`, `--color-plant-neglect-leaf-b: #8f977e`. `--color-plant-flower` usuwa Task 6, jeśli po zmianie nie ma użyć (pilnuje tego test tokenów z Task 7). Doniczka „Zaniedbanej” ma `opacity-70` na istniejącym `plant-pot`.
    - Dlaczego: komentarz w `PlantRing` („dopracuje go 1f”), a wartości pochodzą z README.
    - Koszt: ocena wizualna autora (Do decyzji).

### Jakość i drobiazgi

25. **NFR1 w 1f** (Chromium, czas mierzony w stronie, `e2e/nfr.spec.ts`). Kopia zapasowa ma 1000 zadań (100 dni × 10, 70% ukończonych z szacunkiem, 3 kategorie), 1500 sesji (zakończonych, 1–60 min, 15% zakończonych wcześniej) i 500 notatek po 10 linków. Budżety:
    - Dziś: treść ≤ 1,5 s od nawigacji;
    - przełączenie na Tydzień ≤ 0,5 s;
    - Statystyki na zimno (z chunkiem Recharts) ≤ 1,5 s;
    - zmiana tygodnia ≤ 0,5 s;
    - lista notatek ≤ 1,5 s (bez zmian).

    Przy dławieniu CPU ×4 (CDP `Emulation.setCPUThrottlingRate`): pierwsza lista notatek na zimno ≤ 3 s, Statystyki na zimno ≤ 3 s. Wyszukiwanie notatek liczymy jako **medianę z 5 pomiarów** ≤ 0,3 s (debounce 150 ms bez zmian).
    - Dlaczego: §12 (1000 zadań / 500 notatek); dziennik 1e (zimne budowanie listy na wolnym telefonie, margines wyszukiwania 0,21/0,3 s).
    - Koszt: dławienie CPU nie oddaje wiernie słabego telefonu, a pomiar telefonu jest na liście ręcznej.
26. **Lighthouse CI:** `@lhci/cli` w devDependencies i `lighthouserc.cjs`:
    - `collect`: `staticDistDir: './dist'` (serwer LHCI, SPA fallback przez `isSinglePageApplication: true`), adresy `/`, `/statystyki`, `/notatki`, `/fokus`, `numberOfRuns: 3`, preset mobilny (domyślny);
    - `assert`: `categories:accessibility ≥ 0.95` (error), `categories:best-practices ≥ 0.9` (error), `categories:performance ≥ 0.8` (error), `cumulative-layout-shift ≤ 0.1` (error), `largest-contentful-paint ≤ 2500` (warn), `total-blocking-time ≤ 300` (warn);
    - `upload`: `{ target: 'filesystem', outputDir: '.lighthouseci' }` (dopisane do `.gitignore`).

    Lighthouse 12 nie ma kategorii PWA, dlatego instalowalność sprawdza e2e (manifest i SW, Task 9). Lokalnie `CHROME_PATH` wskazuje Chromium z Global Constraints.
    - Dlaczego: §12 („Lighthouse CI (PWA, perf)”); raporty nie wychodzą z maszyny.
    - Koszt: wynik perf w CI waha się, ale 3 przebiegi i mediana LHCI to łagodzą.
27. **Zrzuty wizualne:** osobny projekt Playwright `visual` (Chromium, 390×844, `deviceScaleFactor: 1`, `locale: 'pl-PL'`, `timezoneId: 'Europe/Warsaw'`) uruchamia tylko `e2e/visual.spec.ts`; pozostałe projekty mają `testIgnore` na ten plik. Każdy test:
    - ustawia `page.clock.setFixedTime(VISUAL_NOW)` (stała chwila: środa, 10:30 czasu warszawskiego, w `e2e/fixtures/visualData.ts`);
    - zasiewa dane przez import kopii zapasowej;
    - woła `await page.evaluate(() => document.fonts.ready)`;
    - robi `expect(page).toHaveScreenshot(name, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01, fullPage: true })`.

    Wzorce trzymamy w repo (`e2e/visual.spec.ts-snapshots/`, sufiks `-visual-linux`). Aktualizuje je `npm run e2e:visual:update`.
    - Dlaczego: §12 („po ustaleniu designu”, design jest ustalony). Fonty są w paczce (fontsource), więc render w CI na Linuksie jest stabilny.
    - Koszt: zmiana UI wymaga świadomej aktualizacji wzorców w tym samym commicie.
28. **Testy czasu w Vitest:** asercje czasu w testach jsdom/fake-indexeddb (`src/data/notesNfr.test.ts`, testy czasu w `src/domain/noteSearch*.test.ts`) uruchamiamy przez `itTiming` z `src/test/timing.ts`, który pomija test, gdy `process.env.RYTM_SKIP_TIMING === '1'`. `test:cov` ustawia tę zmienną (instrumentacja spowalnia kod 2–5×). Prawdziwy NFR1 mierzy e2e (Ruling 25).
    - Dlaczego: dziennik 1e (T2: „timing tests flaky under coverage”).
    - Koszt: w przebiegu z pokryciem nie ma sygnału regresji czasu, ale dają go `npm test` i e2e.
29. **Drobiazgi przyjęte do 1f** (Task 7):
    - (a) `TaskSheet`: zadanie bez `plannedFor` jest „zmienione” od samego otwarcia, bo `day !== task.plannedFor` przy `day = defaultDay`. W efekcie „Nowa notatka z tego zadania” cicho planuje je na dziś. Poprawka: porównanie z `task.plannedFor ?? defaultDay`, a `persist` przy edycji zadania bez `plannedFor` z nieruszonym dniem nie zapisuje `plannedFor`;
    - (b) `toCompleted` ×3 (`TaskSheet`, `FocusSummary`, `TodayView`) zastąpione domenowym `toCompletedEstimates` (Task 1);
    - (c) druk pustej notatki utworzonej w tej wizycie jest blokowany toastem `notes.print.empty` „Pusta notatka — nie ma czego drukować.” (przegląd 1e, Minor 5);
    - (d) Prettier: skrypt `format:check` (`prettier --check .`) w CI po lincie i poprawione `e2e/today.spec.ts`. To jedyny plik z ostrzeżeniem na `main`; `ActiveSessionBanner`, `TimerRing` i `NextList` z dziennika są już czyste;
    - (e) test użycia tokenów (Ruling 24). Dziś nieużyte są `--color-cat-study-tint`, `--color-cat-work-tint`, `--color-cat-reading-tint` i `--color-chart-bar`; zużywają je Task 4 i 5;
    - (f) przegląd niestabilności: `npx vitest run --sequence.shuffle` 3×; każdy znaleziony flaky test naprawiamy (warunek zamiast stałego `waitFor` timeoutu) i odnotowujemy w raporcie.
    - Dlaczego: pozycje z dzienników 1d/1e, małe i dotykające użytkownika albo CI.
    - Koszt: brak.
30. **Drobiazgi dostępności z 1d** (Task 9):
    - pytanie `DistractionPrompt` jest ogłaszane przez istniejący uprzejmy region z `AppLayout` (`announcement` w `useFocusStore`), raz na pojawienie się pytania; sama sekcja z przyciskami **nie** dostaje `role="status"` (region na żywo z przyciskami czytałby je ponownie);
    - okruszek z `aria-label` na `<p>` w `FocusSessionView` zamieniamy na widoczny tekst albo `<nav aria-label>`;
    - axe obejmuje też stany obserwatora („Sesja trwa w innej karcie”), `RecoveryPrompt` i `DistractionPrompt`.
    - Dlaczego: rekomendacja przeglądu końcowego 1d.
    - Koszt: brak.
31. **Odłożone dalej** (bez zmian w 1f, zostają w dzienniku z celem):
    - **etap 2 (sync, przebudowa zapisu notatek):** szkic zapisany w trakcie zapisu ma bazę sprzed zapisu (1e Minor 3, wynik to kopia, nic nie ginie); seedowanie `myRaw` przy błędzie limitu pamięci; mrugnięcie paska czytelnika przy ponowieniu;
    - **etap 5 (dopracowanie eksportu):** krawędzie Markdown (język płotka, `|` w linku w tabeli, numer listy rozbity na węzły, 4+ spacje), moduł `docCache` i licznik pracy w domknięciu, budżet `normalizeDoc` bez sygnału;
    - **kosmetyka bez wpływu na dane:** `useLayoutEffect` dla zmiennych CSS pasków, safe-area od 840 px, `canTakeOver` po `close`, kanał-atrapa na mikrozadaniach, nierozłączone oscylatory, `matchAll()[0]`, Enter na „Własna”, `aria-describedby` „Pierwszy krok”, skok gałki pierścienia;
    - **ręczna checklista:** WebKit/Firefox (View Transitions, gest), iPhone (druk, pobieranie).
    - Dlaczego: żadna z tych pozycji nie gubi danych użytkownika ani nie psuje danych pilotażu, a część zmieni się i tak w etapie 2 lub 5.
    - Koszt: dłuższa lista w dzienniku.

## Review Focus

1. **Granica tygodnia i strefa:**
   - przypadki: sesja w niedzielę 23:50, weekend zmiany czasu, zmiana strefy w Ustawieniach, podróż między strefami;
   - oczekiwane: minuty trafiają na dzień startu w strefie ustawień, suma słupków = duża liczba, a seria na Dziś zgadza się z dniami ze słupkiem;
   - testy: Task 1 (jednostkowe + fast-check po strefach), Task 9 (e2e w Europe/Warsaw z `page.clock`).
2. **Uczestnik w fazie A otwiera Statystyki:**
   - przypadki: zapisany do badania, dni 1–2;
   - oczekiwane: nigdzie żadnego komunikatu o szacunkach (brak sekcji trafności i współczynnika, brak zdania „Szacunki były bliżej…”), a minuty, sesje i roślina są widoczne; od dnia 3 sekcje się pojawiają;
   - testy: Task 1 (`hideEstimates`), Task 3 (jsdom), Task 9 (e2e z zasianym `research`).
3. **Mało danych:**
   - przypadki: nowa osoba, jedna sesja, same sesje zakończone wcześniej, tydzień zerowy, kategoria z 1–2 zadaniami, zadania z r poza [0,2; 5], minuty < 0,5;
   - oczekiwane: spokojny tekst, nigdy „0 min”, `NaN`, `∞` ani pusty wykres bez wyjaśnienia;
   - testy: Task 1 (property: wartości skończone), Task 3 i Task 4 (puste stany).
4. **Recharts w głównym chunku albo pierwsze wejście w Statystyki offline po aktualizacji:**
   - oczekiwane: główny chunk bez Recharts; ekran ładuje się z precache bez sieci; błąd chunka kończy się „Odśwież”, a sesja Fokus trwa;
   - testy: Task 2 (skrypt bundla, test ESLint), Task 9 (e2e offline po aktywacji SW, w trakcie sesji).
5. **Przełączanie trybu ścisłego:**
   - przypadki: wyłączenie przy „Zaniedbanej”, sesja < 1 min w trybie ścisłym, wiele sesji zakończonych wcześniej z rzędu;
   - oczekiwane: etap nigdy nie spada, `health` nie schodzi poniżej 1, po wyłączeniu roślina od razu wygląda normalnie, a krótka sesja nic nie zmienia;
   - testy: Task 6 (repozytorium + jsdom), Task 9 (e2e).

---

## Struktura plików

```
src/domain/realism.ts (+ test)                 # ratioOf, medianOf, toCompletedEstimates (wydzielone, bez zmiany wyników)
src/domain/stats.ts (+ stats.test.ts, stats.property.test.ts)   # isCountedSession, weekStart, focusMinutesByDay, sessionOutcomes,
                                               #   weekAccuracy, medianAbsLogRatio, coefficientRows, realismTrend, buildWeekStats
src/domain/plant.ts (+ test)                   # STAGE_KEYS, plantProgress, isNeglected
src/data/repositories.ts (+ test)              # plant.setStrictMode
src/app/format.ts (+ test)                     # formatRatio
src/app/routes.ts (+ test)                     # StatsSearchSchema, statsHref
src/app/lazy/LazyRouteBoundary.tsx, RouteLoading.tsx, prefetch.ts (+ test)   # przeniesione z screens/notes + prefetchFocus
src/app/router.tsx (+ router.test.tsx)         # lazy StatsScreen, FocusScreen
src/screens/StatsScreen.tsx (+ StatsScreen.test.tsx)            # leniwy ekran
src/screens/stats/useStatsData.ts, WeekNav.tsx, FocusTotal.tsx, SessionOutcomes.tsx, WeeklySummaryText.tsx,
       SessionLengthHint.tsx, StatsSection.tsx, ChartTable.tsx, useElementWidth.ts,
       CoefficientList.tsx, RealismScale.tsx (+ RealismScale.test.tsx), PlantPanel.tsx (+ test)
src/screens/stats/charts/WeekBarChart.tsx, AccuracyChart.tsx (+ charts.test.tsx)   # jedyne miejsce z Recharts
src/components/PlantArt.tsx (+ test)           # 5 etapów + Zaniedbana; używany przez PlantRing, NowCard, PlantPanel
src/screens/today/PlantRing.tsx, TodayView.tsx, TaskSheet.tsx (+ testy); src/screens/focus/FocusSummary.tsx, FocusSessionView.tsx, DistractionPrompt.tsx
src/screens/settings/FocusSection.tsx (+ test)                 # Tryb ścisły
src/screens/notes/NoteEditorScreen.tsx (+ test)                # blokada druku pustej notatki
src/styles/theme.css, src/styles/theme.test.ts                 # tokeny rośliny, test użycia tokenów
src/test/eslintBoundaries.test.ts, src/test/timing.ts
src/i18n/pl.ts, en.ts                                          # stats.*, plant.*, settings.focus.strict*
eslint.config.js, package.json, .github/workflows/ci.yml, .gitignore, lighthouserc.cjs, playwright.config.ts
scripts/check-bundle.ts (+ scripts/check-bundle.test.ts; oba w `tsconfig.node.json`, test w projekcie `node` Vitest)
e2e/stats.spec.ts, e2e/nfr.spec.ts, e2e/visual.spec.ts (+ visual.spec.ts-snapshots/)
e2e/fixtures/statsBackup.ts, loadBackup.ts, visualData.ts
docs/research/metodologia.md (§7.9), docs/superpowers/specs/2026-12-18-rytm-design.md (§22), CLAUDE.md, roadmapa, docs/manual-checklist.md, docs/postep-prac.md
```

Kolejność wykonania: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 (Task 6 może iść równolegle z 4–5; dotyka tylko `PlantPanel`, nie wykresów).

---

### Task 1: Domena statystyk, realizm i roślina
**Model:** Opus 5.5

**Files:** Create `src/domain/stats.ts`, `src/domain/stats.test.ts`, `src/domain/stats.property.test.ts`; Modify `src/domain/realism.ts` (+ `realism.test.ts`), `src/domain/plant.ts` (+ `plant.test.ts`), `src/test/arbitraries.ts` (`statsSessionArb`, `completedEstimateArb`).

**Interfaces:**
- Consumes: `isoWeek`, `activeDays` (`today.ts`), `toDayKey`, `dayRange`, `addDays`, `DayKey` (`day.ts`), `MIN_COUNTED_MS` (`session.ts`), `R_MIN`, `R_MAX`, `MIN_SAMPLES`, `WINDOW`, `ACCURATE_BAND`, `realismCoefficient` (`realism.ts`), `weeklySummary`, `WeeklySummary` (`personalization.ts`), `STAGE_THRESHOLDS`, `MIN_HEALTH`, `plantStage`, `PlantState` (`plant.ts`), typy `FocusSession`, `Task` (`data/schemas`).
- Produces:
  - `realism.ts`:
    - `ratioOf(t: CompletedEstimate): number | null`, czyli r albo `null` (brak/≤ 0 szacunku, actual ≤ 0, r ∉ [R_MIN, R_MAX]); `recentRatios` korzysta z niej;
    - `medianOf(values: readonly number[]): number | null` (sortuje kopię, pusta → `null`);
    - `toCompletedEstimates(tasks: readonly Task[]): CompletedEstimate[]` (tylko `done && doneAt !== undefined && deletedAt === undefined`).
  - `stats.ts`:
    - `type StatsSession = Pick<FocusSession, 'status' | 'accumulatedActiveMs' | 'startedAt' | 'deletedAt'>`;
    - `isCountedSession(s: StatsSession): boolean` (Ruling 1);
    - `weekStart(day: DayKey): DayKey` (poniedziałek ISO);
    - `focusMinutesByDay(sessions: readonly StatsSession[], days: readonly DayKey[], timeZone: string, before?: number): number[]` (wyrównane z `days`; `before` = wyłączne górne ograniczenie `startedAt`);
    - `sessionOutcomes(sessions, days, timeZone): { completed: number; abandoned: number }`;
    - `weekAccuracy(history: readonly CompletedEstimate[], weekStarts: readonly DayKey[], timeZone: string): { weekStart: DayKey; medianRatio: number | null; n: number }[]` (Ruling 6);
    - `medianAbsLogRatio(history, days, timeZone): number | null` (mediana |ln r| zadań z `doneAt` w `days`, n ≥ `MIN_SAMPLES`, inaczej `null`);
    - `type CoefficientRow = { scope: 'category'; categoryId: string; k: number | null; n: number } | { scope: 'global'; k: number | null; n: number }`;
    - `coefficientRows(history, categoryIds: readonly string[]): CoefficientRow[]` (Ruling 7: kategorie z n = 0 pominięte, wiersz globalny zawsze ostatni);
    - `type RealismTrend = 'accurate' | 'longer' | 'shorter'`, `realismTrend(k: number): RealismTrend` (Ruling 8);
    - `interface WeekStats { days: DayKey[]; minutesByDay: number[]; totalMin: number; highlightIndex: number | null; outcomes: { completed: number; abandoned: number }; activeDays: number; summary: WeeklySummary; accuracy: { weekStart: DayKey; medianRatio: number | null; n: number }[] | null }`;
    - `buildWeekStats(input: { sessions: readonly StatsSession[]; history: readonly CompletedEstimate[]; week: DayKey; today: DayKey; nowMs: number; timeZone: string; hideEstimates: boolean }): WeekStats`. Pola: `highlightIndex` = indeks maksimum > 0 (remis → wcześniejszy), `null` przy samych zerach; `accuracy` = 8 tygodni kończących się `week`, `null` gdy `hideEstimates`; porównanie z poprzednim tygodniem wg Rulingu 4 (odcięcie tylko gdy `weekStart(week) === weekStart(today)`); `medianAbsLogRatio*` = `null` gdy `hideEstimates` (Ruling 10).
  - `plant.ts`:
    - `STAGE_KEYS = ['sprout','firstLeaves','young','shrub','blooming'] as const`;
    - `plantProgress(p: PlantState): { stage: 1|2|3|4|5; current: number; needed: number | null }`;
    - `isNeglected(p: PlantState): boolean` (Ruling 21).
- [ ] **Step 1: Testy jednostkowe** (`stats.test.ts`, `realism.test.ts`, `plant.test.ts`; strefa `Europe/Warsaw`, tydzień z poniedziałkiem `W`):
  - sesje w tygodniu: ukończona 25 min (pon 09:00), porzucona 2 min (wt), porzucona 30 s (wt, pomijana), `running` 40 min (śr, pomijana), usunięta 50 min (czw, pomijana), ukończona 20 min (nd 23:50) → `minutesByDay` `[25, 2, 0, 0, 0, 0, 20]`, `outcomes` `{ completed: 2, abandoned: 1 }`, `totalMin` 47, `highlightIndex` 0, `activeDays` 3 (`WeekStats.activeDays` = dni z dowolną sesją liczoną, także zakończoną wcześniej — to „dni z sesją” w podsumowaniu; seria rośliny dalej liczy tylko ukończone, `activeDays` z 1c);
  - zmiana czasu: sesja 02:30 czasu lokalnego w ostatnią niedzielę października → na niedzielę; sesja ze `startedAt` w UTC w niedzielę 23:30, a w Warszawie w poniedziałek 00:30 → poniedziałek następnego tygodnia;
  - Ruling 4: `today` = środa, `nowMs` = 10:00; w poprzednim tygodniu pon 30 min, śr 09:00 30 min, śr 11:00 30 min, czw 30 min → `focusMinLastWeek` 60 (widać po `summary`: ten tydzień 60 min → `steady`; bez odcięcia poprzedni miałby 120 min i wyszłoby `lessThanLastWeek`). Tydzień miniony porównujemy z pełnym poprzednim;
  - `weekAccuracy`: tydzień z r `[1.2, 1.4, 1.6]` → `{ medianRatio: 1.4, n: 3 }`; tydzień z 2 zadaniami → `{ medianRatio: null, n: 2 }`; zadanie z r = 6 pomijane; zadanie bez `doneAt` pomijane;
  - `coefficientRows`: nauka 3 zadania r 1.4 → `{ k: 1.4, n: 3 }`; praca 2 zadania → `{ k: null, n: 2 }`; czytanie 0 zadań → brak wiersza; globalny = mediana z ostatnich 10 wszystkich, na końcu; k kategorii równe `realismCoefficient(h, cat).k`, gdy scope `category`;
  - `realismTrend(1.1) === 'accurate'`, `realismTrend(1.11) === 'longer'`, `realismTrend(0.9) === 'accurate'`, `realismTrend(0.89) === 'shorter'`;
  - `hideEstimates: true` przy medianach |ln r| 0,1 (ten) i 0,5 (poprzedni) → `summary.key !== 'estimatesImproving'`, `accuracy === null`;
  - same zera → `summary.key === 'empty'`, `highlightIndex === null`; tydzień z 0,4 min → `empty` (reguła z 1a);
  - `weekStart` dla niedzieli → poniedziałek tego tygodnia ISO; dla poniedziałku → ten sam dzień;
  - `plantProgress({ growthPoints: 10 })` → `{ stage: 3, current: 2, needed: 7 }`; `25` → `{ stage: 5, current: 0, needed: null }`; `0` → `{ stage: 1, current: 0, needed: 3 }`; `isNeglected` dla (`strict`, health 1) → `true`, (`strict`, 2) → `false`, (bez strict, 1) → `false`;
  - `ratioOf` i `medianOf` dają te same wyniki co dotychczasowe `realismCoefficient` (testy 1a zielone bez zmian); `toCompletedEstimates` pomija niezrobione, bez `doneAt` i usunięte.
- [ ] **Step 2: Testy własności** (`stats.property.test.ts`; `statsSessionArb`: status ze wszystkich 4, `accumulatedActiveMs` 0–3 h, `startedAt` w zakresie ±60 dni, `deletedAt` czasem; strefa z `['Europe/Warsaw','America/New_York','Pacific/Auckland','UTC']`):
  - `sum(minutesByDay) === totalMin`, a `totalMin` = suma minut sesji liczonych, których `toDayKey(startedAt)` ∈ tygodnia (z tolerancją 1e-9);
  - każda wartość skończona i ≥ 0; `outcomes.completed + outcomes.abandoned` = liczba sesji liczonych w tygodniu;
  - `weekAccuracy`: `medianRatio === null` ⇔ `n < 3`, inaczej `medianRatio ∈ [0.2, 5]`;
  - `hideEstimates` ⇒ `summary.key !== 'estimatesImproving' && accuracy === null`;
  - `weekStart(weekStart(d)) === weekStart(d)`; `isoWeek(weekStart(d))[0] === weekStart(d)`.
- [ ] **Step 3:** Run `npx vitest run src/domain/stats src/domain/realism src/domain/plant` → FAIL (brak modułu i funkcji).
- [ ] **Step 4:** Implementacja. Kolejność: najpierw `ratioOf`/`medianOf` w `realism.ts` (bez zmiany zachowania), potem `stats.ts`, potem `plant.ts`.
- [ ] **Step 5:** Run `npx vitest run src/domain && npm run test:cov` → PASS, `src/domain` ≥ 90%.
- [ ] **Step 6:** Commit „Domena: statystyki tygodnia, trafność szacunków, postęp rośliny”.

---

### Task 2: Podział kodu, granica Recharts i budżet bundla
**Model:** Opus 5.5

**Files:** Create `src/app/lazy/LazyRouteBoundary.tsx`, `src/app/lazy/RouteLoading.tsx` (przeniesione z `src/screens/notes/`, testy też), `src/app/lazy/prefetch.ts` (+ `prefetch.test.ts`), `scripts/check-bundle.ts`, `scripts/check-bundle.test.ts`, `src/test/eslintBoundaries.test.ts`, `src/screens/stats/charts/.gitkeep`; Modify `src/app/router.tsx` (+ `router.test.tsx`), `src/app/AppLayout.tsx`, `eslint.config.js`, `tsconfig.node.json` (`include` + `scripts/**/*.ts`), `vitest.config.ts` (projekt `node`: `include` + `scripts/**/*.test.ts`), `package.json` (`recharts@^3`, `react-is@^19`, skrypt `check:bundle`), `.github/workflows/ci.yml`, importy w `src/screens/notes/*`.

**Interfaces:**
- Consumes: `LazyRouteBoundary`, `RouteLoading` (1e), `ROUTES`, `FocusRuntime` (zostaje w `AppLayout`).
- Produces:
  - `src/app/lazy/prefetch.ts`: `prefetchFocus(env?: { idle?: (cb: () => void) => void; saveData?: boolean; load?: () => Promise<unknown> }): void`. Funkcja działa raz na stronę (flaga modułu) i nigdy nie rzuca (błąd `load` połknięty, bo następna nawigacja i tak pokaże `LazyRouteBoundary`).
  - Router: `StatsScreen` i `FocusScreen` leniwie (Ruling 17); `AppLayout` woła `prefetchFocus()` w `useEffect` po montażu.
  - `checkBundle(distDir: string, opts: { expectRecharts: boolean }): { ok: boolean; errors: string[]; rows: { chunk: string; bytes: number; limit: number | null }[] }` w `scripts/check-bundle.ts`; CLI `node scripts/check-bundle.ts [distDir=dist] [--expect-recharts]` wypisuje tabelę rozmiarów i kończy się kodem 1 z czytelnym komunikatem przy przekroczeniu budżetu (Global Constraints) albo przy zakazanym znaczniku (`ProseMirror`, `recharts-` w głównym chunku). Przy braku chunka `StatsScreen-*.js` kończy się kodem 1. Sprawdzenie, że chunk Statystyk **zawiera** `recharts-`, jest aktywne dopiero przy fladze `--expect-recharts`, którą Task 4 dopisuje do skryptu `check:bundle`.
  - ESLint (Ruling 19).
- [ ] **Step 1: Testy:**
  - `router.test.tsx`: `/statystyki` i `/fokus` pokazują najpierw `RouteLoading`, potem ekran; odrzucony `import()` ekranu Fokus → „Odśwież” z `LazyRouteBoundary`, a `FocusRuntime` dalej zamontowany (atrapa runtime z licznikiem montowań = 1);
  - `prefetch.test.ts`: `idle` wywołany raz także przy dwóch wywołaniach; `saveData: true` → `load` nie wołany; `load` odrzucony → bez nieobsłużonego odrzucenia;
  - `eslintBoundaries.test.ts` (`new ESLint({ cwd: process.cwd(), overrideConfig: [tseslint.configs.disableTypeChecked, { languageOptions: { parserOptions: { projectService: false, project: null } } }] }).lintText(code, { filePath })`, timeout testu 60 s; pliki z `filePath` nie muszą istnieć. **Każdy przypadek najpierw sprawdza `messages.filter((m) => m.fatal)` = `[]`**, potem liczy wiadomości z `ruleId === 'no-restricted-imports'`):
    - `import { BarChart } from 'recharts'` w `src/screens/TodayScreen.tsx` → 1 błąd;
    - to samo w `src/screens/stats/charts/WeekBarChart.tsx` → 0;
    - to samo w `src/screens/stats/WeekNav.tsx` → 1; to samo w `src/screens/StatsScreen.tsx` → 1;
    - `import { WeekBarChart } from '@/screens/stats/charts/WeekBarChart'` w `src/screens/TodayScreen.tsx` → 1;
    - `import { X } from '@/screens/stats/WeekNav'` w `src/screens/TodayScreen.tsx` → 1;
    - to samo w `src/screens/StatsScreen.tsx` → 0;
    - `import 'd3-scale'` w `src/app/format.ts` → 1;
    - `import { a } from './notes/editor/extensions'` w `src/screens/Foo.tsx` → 1;
    - `import { a } from '../editor/extensions'` w `src/screens/notes/sub/Foo.tsx` → 1;
  - `check-bundle.test.ts` (katalog tymczasowy z `index.html` i plikami, wołamy `checkBundle`): główny chunk z `ProseMirror` → `ok: false` i błąd zawiera „ProseMirror”; główny 896 kB → `ok: false`; poprawny układ → `ok: true`; brak chunka Statystyk → `ok: false`; `expectRecharts: true` i chunk Statystyk bez `recharts-` → `ok: false`.
- [ ] **Step 2:** Run `npx vitest run src/app/router.test.tsx src/app/lazy src/test/eslintBoundaries.test.ts scripts` → FAIL.
- [ ] **Step 3:** Implementacja. Po przeniesieniu `LazyRouteBoundary`/`RouteLoading` aktualizujemy importy (Notatki, Ustawienia). `.gitkeep` w `charts/` zostaje do Task 4. Wzorce ESLint poprawiamy, jeśli przypadki z notatkami nie dają błędu.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test && npm run build && npm run check:bundle` → PASS. Zapisz w raporcie rozmiar głównego chunka (oczekiwane ≤ 895 kB) i nowych chunków `FocusScreen-*.js`/`StatsScreen-*.js`. Jeśli limit nie wyszedł, wykonaj procedurę z Rulingu 18.
- [ ] **Step 5:** Run `npm run build && npx playwright test e2e/focus.spec.ts e2e/shell.spec.ts --project=chromium` → PASS (Fokus leniwy nie psuje sesji, powiadomień ani offline).
- [ ] **Step 6:** Commit „Bundle: leniwe Statystyki i Fokus, granica Recharts w ESLint, skrypt budżetu”.

---

### Task 3: Ekran Statystyki — dane, układ, podsumowanie
**Model:** Sonnet 5.5

**Files:** Modify `src/screens/StatsScreen.tsx` (+ `StatsScreen.test.tsx`), `src/app/routes.ts` (+ test), `src/app/format.ts` (+ test), `src/domain/today.ts` (+ test), `src/screens/today/TodayView.tsx`, `src/i18n/{pl,en}.ts`; Create `src/screens/stats/useStatsData.ts`, `WeekNav.tsx`, `FocusTotal.tsx`, `SessionOutcomes.tsx`, `WeeklySummaryText.tsx`, `SessionLengthHint.tsx`, `StatsSection.tsx`.

**Interfaces:**
- Consumes: Task 1 (`buildWeekStats`, `weekStart`, `coefficientRows`, `toCompletedEstimates`), `suggestionHidden` (`estimate.ts`), `suggestSessionLength`, `useClock`, `useKeyedLiveQuery`, `useSettings`, `repos.sessions.recent`, `repos.tasks.completedHistory(10_000)`, `repos.categories.all`, `repos.research.get`, `repos.plant.get`, `formatMinutes`, `formatDayMonth`, `pluralKey`, `EmptyState`.
- Produces:
  - `StatsSearchSchema = z.object({ tydzien: z.string().optional() })` + `statsWeekFromParam(raw: string | undefined, today: DayKey): DayKey` (Ruling 3) i `statsHref(week?: DayKey): string`;
  - `formatRatio(k: number, lang: Lang): string` → „×1,4” / „×1.4”;
  - `STREAK_LOOKBACK_DAYS = 60` i `streakWindowStartMs(today: DayKey): number` (= `Date.parse(`${addDays(today, −(STREAK_LOOKBACK_DAYS + 1))}T00:00:00Z`)`) przeniesione z `TodayView` do `src/domain/today.ts`. `TodayView` i `useStatsData` liczą serię z tego samego okna **względem `today`**, nie wybranego tygodnia, więc Statystyki i nagłówek Dziś pokazują tę samą serię;
  - `useStatsData(week: DayKey, settings: Settings): StatsData | undefined`. Klucz `${week}|${today}|${timeZone}`. Sesje: `db.sessions.where('startedAt').between(start − 1 dzień, end + 1 dzień)` dla 9 tygodni (8 tygodni trafności + poprzedni do porównania). Historia: `completedHistory(10_000)`. Osobno sesje od `streakWindowStartMs(today)` do serii. Oprócz tego plant, kategorie, research, `recent(10)` i `earliest` (najmniejsze `startedAt` sesji liczonej albo `doneAt`, przez `orderBy(...).first()`, potrzebne do blokady „Poprzedni”);
  - `interface StatsData { stats: WeekStats; coefficients: CoefficientRow[] | null; categories: Category[]; plant: PlantStateRecord | undefined; streak: { length: number; repairUsedThisWeek: boolean }; sessionHint: number | null; earliestWeek: DayKey | null; hasAnyData: boolean }`; `coefficients === null` w fazie A;
  - `StatsSection({ id, title, children, aside? })`: `<section aria-labelledby>` z nagłówkiem `h2` (Fraunces `text-h2`), bez kart z ramkami (design);
  - układ ekranu (makieta `R2-2-Statystyki.png`), od góry:
    1. `h1` „Statystyki” i `WeekNav`;
    2. `FocusTotal` (duża liczba `text-stat` Fraunces z `formatMinutes` oraz podpis „czasu skupienia w tym tygodniu” albo „… w tygodniu 8–14 gru”);
    3. miejsce na `WeekBarChart` (Task 4);
    4. `SessionOutcomes`;
    5. `WeeklySummaryText` (Fraunces kursywą, zwykły `<p>` bez `role="status"`);
    6. sekcja „Trafność szacunków” (miejsce na Task 4);
    7. sekcja „Współczynnik realizmu” (miejsce na Task 5);
    8. `SessionLengthHint`;
    9. sekcja „Roślina” (miejsce na Task 6);
  - i18n `stats.*`: `title`, `weekLabel`, `prevWeek`, `nextWeek`, `totalThisWeek`, `totalWeek`, `outcomes.completed`, `outcomes.endedEarly`, `summary.<6 kluczy>` (Ruling 9), `accuracy.title`, `accuracy.empty`, `realism.*`, `sessionHint`, `plant.*`, `startSession`.
- [ ] **Step 1: Testy** (`StatsScreen.test.tsx`, jsdom + fake-indexeddb, fałszywe tylko `Date` ustawione na środę 10:30 Europe/Warsaw, `settings.timeZone` Europe/Warsaw; w Task 3 wykresów jeszcze nie ma, a od Task 4 w jsdom renderują się puste, bo `useElementWidth` daje 0, więc atrapy nie są potrzebne):
  - pusta baza → `EmptyState` „Jeszcze nic do pokazania” i jeden przycisk „Zacznij sesję” → `/fokus`;
  - sesje 25 + 2 + 20 min w bieżącym tygodniu → duża liczba „47 min”, „Ukończone sesje: 2”, „Zakończone wcześniej: 1”; brak tekstu „0 min” na ekranie;
  - `?tydzien=<poniedziałek poprzedniego tygodnia>` → podpis „w tygodniu …”, „Następny ›” aktywny; `?tydzien=xyz` i przyszła data → bieżący tydzień, URL poprawiony (`replace`); „Poprzedni” wyłączony na tygodniu najstarszej sesji;
  - tydzień bez sesji przy istniejącej historii → tekst `stats.summary.empty`, brak dużej liczby;
  - `research` zapisany i zgoda wczoraj (dzień 2) → brak nagłówków „Trafność szacunków” i „Współczynnik realizmu”; ten sam stan przy zapisie 3 dni temu (dzień 4) → oba widoczne;
  - 5 z 10 ostatnich sesji zakończonych wcześniej przed 60% przy `sessionMin` 25 → tekst z „20 min”;
  - seria: 3 dni z ukończoną sesją do wczoraj, oglądany tydzień sprzed 10 tygodni → panel serii pokazuje 3 dni, tak samo jak nagłówek Dziś;
  - zmiana `settings.timeZone` na `America/New_York` → minuty przeliczone (sesja w poniedziałek 01:00 w Warszawie ląduje w niedzielę poprzedniego tygodnia).
  - `routes.test.ts`: `statsWeekFromParam` (niedziela → poniedziałek, przyszłość → bieżący, śmieci → bieżący); `format.test.ts`: `formatRatio(1.44,'pl') === '×1,4'`, `formatRatio(1,'en') === '×1.0'`.
- [ ] **Step 2:** Run `npx vitest run src/screens/StatsScreen.test.tsx src/app/routes.test.ts src/app/format.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test && npm run build && npm run check:bundle` → PASS.
- [ ] **Step 5:** Commit „Statystyki: dane tygodnia, nawigacja, czas skupienia, sesje, podsumowanie”.

---

### Task 4: Wykresy Recharts z tabelą
**Model:** Sonnet 5.5

**Files:** Create `src/screens/stats/charts/WeekBarChart.tsx`, `src/screens/stats/charts/AccuracyChart.tsx`, `src/screens/stats/charts/charts.test.tsx`, `src/screens/stats/charts/charts.motion.test.tsx`, `src/screens/stats/ChartTable.tsx`, `src/screens/stats/useElementWidth.ts` (+ test); Modify `src/screens/StatsScreen.tsx`, `src/i18n/{pl,en}.ts`, `package.json` (`check:bundle` z `--expect-recharts`); Delete `src/screens/stats/charts/.gitkeep`.

**Interfaces:**
- Consumes: Task 1 (`WeekStats`), Task 3 (`StatsSection`, `formatRatio`), `formatWeekday`, `formatDayMonth`, `formatMinutes`, `useMotionReduced`.
- Produces:
  - `WeekBarChart({ days, minutesByDay, highlightIndex, width, lang })` (Ruling 13, 16) i `AccuracyChart({ points, width, lang })` (Ruling 14). Oba mają `aria-hidden="true"`, `accessibilityLayer={false}` i kolory wyłącznie jako `var(--color-…)`;
  - `ChartTable({ id, caption, columns: [string, string], rows: { label: string; value: string }[] })` z przyciskiem przełączającym `sr-only` (Ruling 15);
  - `useElementWidth(ref: RefObject<HTMLElement | null>): number`;
  - w `StatsScreen`: słupki pod `FocusTotal`; trafność w swojej sekcji z `ChartTable` „Tydzień | Mediana faktyczny/plan” („—” dla `null`). Gdy wszystkie punkty są `null`, zamiast wykresu stoi tekst `stats.accuracy.empty`: „Wykres pojawi się, gdy w tygodniu będą co najmniej 3 ukończone zadania z szacunkiem.”
- [ ] **Step 1: Testy** (`charts.test.tsx`, jsdom, bez IndexedDB, `width={360}`):
  - `WeekBarChart` z `[25,2,0,0,0,0,20]`: kontener ma `aria-hidden="true"`; etykieta „25 min” obecna dokładnie raz (wyróżniony słupek); elementy `.recharts-bar-rectangle path` mają `fill` zaczynające się od `var(` (bez hex);
  - `AccuracyChart` z punktami `[null, 1.4, 0.8]`: renderuje się bez błędu; tekst „plan” obecny;
  - `ChartTable`: 7 wierszy z „pon.”…„niedz.” i wartościami `formatMinutes`; domyślnie `sr-only`; klik „Pokaż tabelę” → bez `sr-only`, `aria-expanded="true"`;
  - `useElementWidth`: atrapa `ResizeObserver` podaje 359,6 → 360; przed pomiarem 0 → wykres nie renderuje SVG;
  - osobny plik `charts.motion.test.tsx` (bo `vi.mock` działa na cały plik): `vi.mock('recharts', …)` z atrapami `Bar`/`Line` zapisującymi propsy; przy `useMotionReduced() === true` (atrapa `matchMedia`) `isAnimationActive === false`, inaczej `true` i `animationDuration === 300`.
- [ ] **Step 2:** Run `npx vitest run src/screens/stats` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test && npm run build && npm run check:bundle` → PASS. `grep -c "recharts-" dist/assets/index-*.js` → `0`. Zapisz w raporcie rozmiar chunków Statystyk (≤ 450 kB) i głównego (≤ 895 kB). Chunki Statystyk są w `dist/sw.js` (precache).
- [ ] **Step 5:** Commit „Statystyki: wykresy Recharts (minuty, trafność) z tabelą dla czytników”.

---

### Task 5: Współczynnik realizmu per kategoria
**Model:** Sonnet 5.5

**Files:** Create `src/screens/stats/CoefficientList.tsx`, `src/screens/stats/RealismScale.tsx`, `src/screens/stats/RealismScale.test.tsx`; Modify `src/screens/StatsScreen.tsx`, `src/styles/theme.css` (jeśli potrzebny token skali), `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: Task 1 (`CoefficientRow`, `realismTrend`), Task 3 (`StatsSection`, `formatRatio`), `categoryName`, `categoryStyle` (`src/screens/today/categoryName.ts`).
- Produces:
  - `RealismScale({ k, tone })`: własne SVG, bez Recharts. Szerokość 120 px i wysokość 16 px. Oś log od ×0,5 do ×2 rysuje kropkowana linia `stroke-axis`. Pionowa kreska przy ×1 ma `stroke-muted`. Kropka r = 5 stoi przy `clamp(k, 0.5, 2)`, z obwódką 2 px `stroke-paper`. Odcinek od 1 do k jest w tincie kategorii: `--color-cat-*-tint`, a dla „Wszystkie” i kategorii własnych `field-tint`. Komponent ma `aria-hidden="true"`, bo wartość i słowo są tekstem obok;
  - `CoefficientList({ rows, categories, lang })`: wiersze ≥ 46 px. Tekst wiersza: „**Nauka ×1,4** — zwykle trwa dłużej niż plan”; przy `k === null` „Praca — za mało danych (2 z 3)”, bez skali. Nagłówek pomocniczy „plan = ×1,0” i objaśnienie z Rulingu 8;
  - kategorie własne (`key: 'custom'`) mają kropkę `bg-control` (jak `NEUTRAL`).
- [ ] **Step 1: Testy** (`RealismScale.test.tsx`): dla k 1,4 kropka ma `cx` większy niż kreska ×1; dla k 0,8 mniejszy; dla k 3 (poza osią ×0,5–×2) kropka przy krawędzi (`cx` = szerokość − promień); `CoefficientList` z wierszami z Task 1 → teksty „Nauka ×1,4 — zwykle trwa dłużej niż plan”, „Praca — za mało danych (2 z 3)”, „Wszystkie ×1,2 — zwykle trwa dłużej niż plan”, „×1,0 — trafnie” dla k 1,04; EN: „Study ×1.4 — usually takes longer than planned”.
- [ ] **Step 2:** Run `npx vitest run src/screens/stats/RealismScale.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja; podłączenie w `StatsScreen` (sekcja ukryta przy `coefficients === null` lub pustej liście).
- [ ] **Step 4:** Run `npm test && npm run lint` → PASS.
- [ ] **Step 5:** Commit „Statystyki: współczynnik realizmu per kategoria”.

---

### Task 6: Roślina — rysunek 5 etapów, panel, tryb ścisły
**Model:** Sonnet 5.5

**Files:** Create `src/components/PlantArt.tsx` (+ `PlantArt.test.tsx`), `src/screens/stats/PlantPanel.tsx` (+ `PlantPanel.test.tsx`); Modify `src/screens/today/PlantRing.tsx`, `src/screens/today/NowCard.tsx`, `src/screens/today/TodayView.tsx`, `src/screens/focus/FocusSessionView.tsx`, `src/data/repositories.ts` (+ `repositories.test.ts`), `src/screens/settings/FocusSection.tsx` (+ test), `src/screens/StatsScreen.tsx`, `src/styles/theme.css`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: Task 1 (`plantProgress`, `isNeglected`, `STAGE_KEYS`), Task 3 (`StatsData.plant`, `StatsData.streak`, `StatsSection`), `MAX_HEALTH`, `SwitchRow`, `pluralKey`.
- Produces:
  - `repos.plant.setStrictMode(on: boolean, now: number): Promise<PlantStateRecord>`, czyli jedna transakcja `rw` [`plant`, `outbox`] (Ruling 20);
  - `PlantArt({ stage, neglected, variant })` (Ruling 24), `PlantRing` z nowym propem `neglected?: boolean`;
  - `PlantPanel({ plant, streak })`. Zawiera duży `PlantArt variant="hero"` (`aria-hidden`), nazwę etapu jako „Krzew · Etap 4 z 5”, postęp (Ruling 22), serię (Ruling 23) i stan „Zaniedbana” (Ruling 21);
  - nagłówek Dziś, karta „Teraz” i Fokus przekazują `neglected = plant !== undefined && isNeglected(plant)`;
  - `FocusSection`: wiersz „Tryb ścisły” (Ruling 20), wartość z `useLiveQuery(repos.plant.get)`;
  - i18n `plant.stage.<STAGE_KEYS>`, `plant.progress.{one,few,many,other}`, `plant.top`, `plant.grows`, `plant.neglected`, `plant.repairUsed`, `settings.focus.strict`, `settings.focus.strictHint`.
- [ ] **Step 1: Testy:**
  - `repositories.test.ts`: `setStrictMode(false)` przy health 1 → health 3, `strictMode false`, jeden wpis outboxu z polami `strictMode`, `health`; `setStrictMode(true)` przy health 3 → health bez zmian. (Zachowania `sessions.end` w trybie ścisłym nie testujemy ponownie: pokrywają je testy 1d w `repositories.test.ts` i `plant.test.ts`.)
  - `PlantArt.test.tsx`: liczba liści/gałązek rośnie z etapem (np. `[data-part="leaf"]`: 1, 2, 3, 4, ≥ 6); etap 5 ma `[data-part="flower"]`; `neglected` → klasy `*-plant-neglect-*` i brak kwiatów; brak hex w atrybutach `fill`/`stroke`;
  - `PlantPanel.test.tsx`: `growthPoints` 10 → „Młoda roślina · Etap 3 z 5” i „Jeszcze 7 sesji do etapu „Krzew””; 25 → „Kwitnie — najwyższy etap.”; strict + health 1 → „Roślina czeka na ukończoną sesję. Etap zostaje.”; `repairUsedThisWeek` → linijka o wybaczonym dniu; seria 0 → „Zacznij serię dziś”;
  - `FocusSection.test.tsx`: przełącznik „Tryb ścisły” wyłączony domyślnie; klik → rekord `strictMode: true`; ponowny klik przy health 1 → health 3.
- [ ] **Step 2:** Run `npx vitest run src/components src/screens/stats/PlantPanel.test.tsx src/screens/settings src/data/repositories.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja (kształty wg `R2-2-Roslina.png`; viewBox 64×80 jak dotąd, żeby `PlantRing` i `NowCard` nie zmieniły rozmiaru).
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS; istniejące testy Dziś i Fokusa zielone.
- [ ] **Step 5:** Commit „Roślina: rysunek pięciu etapów, panel w Statystykach, tryb ścisły w Ustawieniach”.

---

### Task 7: Drobiazgi odłożone z 1d–1e
**Model:** Sonnet 5.5

**Files:** Create `src/test/tokens.ts`; Modify `src/screens/today/TaskSheet.tsx` (+ test), `src/screens/focus/FocusSummary.tsx`, `src/screens/today/TodayView.tsx` (`toCompletedEstimates`), `src/screens/notes/NoteEditorScreen.tsx` (+ test), `src/styles/theme.test.ts`, `src/data/notesNfr.test.ts`, `src/domain/noteSearch*.test.ts`, `package.json` (`format:check`, `test:cov` z `RYTM_SKIP_TIMING=1`), `.github/workflows/ci.yml`, `e2e/today.spec.ts` (Prettier), `src/i18n/{pl,en}.ts`; Create `src/test/timing.ts`.

**Interfaces:**
- Consumes: Task 1 (`toCompletedEstimates`), `isDocEmpty`, `useNoteSession` (1e).
- Produces:
  - `itTiming(name: string, fn: () => Promise<void> | void, timeoutMs?: number): void` (Ruling 28);
  - `unusedColorTokens(themeCss: string, sources: readonly string[]): string[]` w `src/test/tokens.ts` i test w `theme.test.ts` (Ruling 29e). Funkcja czyta `src/styles/theme.css` przez `node:fs`. Dla każdego `--color-<x>` szuka w `src/**/*.{ts,tsx,css}` poza `theme.css` wzorca `(bg|text|fill|stroke|border|ring|outline|decoration|divide|accent|from|to|via)-<x>\b` albo `var(--color-<x>)`. Lista nieużytych ma być pusta;
  - `notes.print.empty` (PL/EN).
- [ ] **Step 1: Testy:**
  - `TaskSheet.test.tsx`: zadanie bez `plannedFor` w trybie edycji → przycisk „Nowa notatka z tego zadania” aktywny, a po kliknięciu zadanie w bazie **nadal** bez `plannedFor` i notatka o tytule zadania; zmiana dnia na jutro + „Zapisz” → `plannedFor` = jutro;
  - `NoteEditorScreen.test.tsx`: notatka utworzona w tej wizycie, pusty tytuł i pusty dokument → „Drukuj / PDF” pokazuje toast „Pusta notatka — nie ma czego drukować.”, brak nawigacji na `/druk`, rekord nieusunięty;
  - `theme.test.ts`: `unusedColorTokens` na danych testowych (`--color-a`, `--color-b`; źródła z `bg-a` i `var(--color-b)` → `[]`; bez `var(--color-b)` → `['b']`; `bg-ab` nie liczy się jako użycie `a`); potem straż na prawdziwych plikach: lista pusta (po Task 4–6 to od razu PASS, bo to straż, nie nowa funkcja);
  - `RYTM_SKIP_TIMING=1 npx vitest run src/data/notesNfr.test.ts` → testy czasu `skipped`.
- [ ] **Step 2:** Run `npx vitest run src/screens/today/TaskSheet.test.tsx src/screens/notes/NoteEditorScreen.test.tsx src/styles/theme.test.ts` → FAIL na nowych przypadkach (TaskSheet, druk, `unusedColorTokens`).
- [ ] **Step 3:** Implementacja (Ruling 29a–f); `npx prettier --write e2e/today.spec.ts`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm run format:check && npm test && npm run test:cov` → PASS. Potem `npx vitest run --sequence.shuffle` ×3 → PASS; flaki naprawione i opisane w raporcie.
- [ ] **Step 5:** Commit „Porządki: plannedFor w arkuszu, wspólne toCompletedEstimates, druk pustej notatki, tokeny, Prettier w CI, testy czasu poza pokryciem”.

---

### Task 8: NFR1 dla 1000 zadań i 500 notatek
**Model:** Sonnet 5.5

**Files:** Create `e2e/nfr.spec.ts`, `e2e/fixtures/loadBackup.ts`; Modify `e2e/notes.spec.ts` (pomiar NFR1 przeniesiony do `nfr.spec.ts`, bez duplikatu).

**Interfaces:**
- Consumes: `buildNotesBackup(n, linksPerNote)`, `noteId`, `noteTitle` (`e2e/fixtures/notes500.ts`); import kopii zapasowej w Ustawieniach (1b); pomiar w stronie z 1e (`performance.now()` + polling 10 ms).
- Produces: `buildLoadBackup(opts: { tasks: number; sessions: number; notes: number; linksPerNote: number; today: string }): string` — kopia `schemaVersion` 1, deterministyczna (bez `Math.random`; generator LCG z ziarnem 1), zadania „Zadanie 0001”… według Rulingu 25, sesje powiązane z ukończonymi zadaniami, `actualMin` zgodne z sesjami.
- [ ] **Step 1: Testy** (`e2e/nfr.spec.ts`, Chromium, `locale: 'pl-PL'`, `page.clock.setFixedTime` na dzień `today` z fixtury, 10:30). Wyniki zapisuj w `test.info().annotations` (`nfr:<nazwa>=<ms>`):
  - import `buildLoadBackup({ tasks: 1000, sessions: 1500, notes: 500, linksPerNote: 10, today })`;
  - Dziś: od `page.goto('/')` do widocznej karty „Teraz” ≤ 1500 ms; klik „Tydzień” → pasek dni i bloki ≤ 500 ms;
  - Statystyki: od klik w zakładkę do widocznej dużej liczby i słupków (`.recharts-bar-rectangle`) ≤ 1500 ms; „‹ Poprzedni” → nowa liczba ≤ 500 ms;
  - Notatki: lista 500 wierszy ≤ 1500 ms; wyszukiwanie „Notatka 250” — 5 pomiarów (wyczyszczenie pola między nimi), **mediana** ≤ 300 ms;
  - dławienie (`const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })`, nowa karta, zimny start): lista notatek ≤ 3000 ms, Statystyki ≤ 3000 ms. `test.skip(browserName !== 'chromium', 'CDP tylko w Chromium')`.
- [ ] **Step 2:** Run `npm run build && npx playwright test e2e/nfr.spec.ts --project=chromium` → PASS. Uruchom 2× i zapisz w raporcie wyniki obu przebiegów. Gdy budżet nie wychodzi, raport mówi, gdzie leży koszt (profil Performance), a poprawka trafia do tego zadania: na przykład zadania „Do przeniesienia” i historia czytane indeksem zamiast pełnego skanu.
- [ ] **Step 3:** Commit „E2E: NFR1 — 1000 zadań, 1500 sesji, 500 notatek, dławienie CPU, mediana wyszukiwania”.

---

### Task 9: E2E Statystyk, axe na wszystkich ekranach i stanach
**Model:** Sonnet 5.5

**Files:** Create `e2e/stats.spec.ts`, `e2e/fixtures/statsBackup.ts`; Modify `e2e/focus.spec.ts` (axe stanów), `src/screens/focus/DistractionPrompt.tsx`, `src/app/focus/store.ts` (jeśli ogłoszenie potrzebuje akcji), `src/screens/focus/FocusSessionView.tsx` (+ testy), `e2e/shell.spec.ts` (manifest + SW).

**Interfaces:**
- Consumes: wszystko z Task 1–7; technika SW/offline z `e2e/shell.spec.ts`; technika dwóch kart i `RecoveryPrompt` z `e2e/focus.spec.ts`.
- Produces: `buildStatsBackup(opts: { today: string; phaseADay?: 1 | 2 | 4; strict?: { health: number } }): string`. Bieżący tydzień ma sesje 25 + 2 + 20 min (jak w Task 1), poprzedni 3 sesje, a historia 5 zadań nauki z r 1,4 i 2 zadania pracy. Opcjonalnie dochodzi rekord `research` z zapisem `phaseADay − 1` dni wcześniej.
- [ ] **Step 1: Testy** (`e2e/stats.spec.ts`, `locale: 'pl-PL'`, `timezoneId: 'Europe/Warsaw'`, `page.clock.setFixedTime` na środę 10:30):
  - *widok tygodnia*: duża liczba „47 min”, „Ukończone sesje: 2”, „Zakończone wcześniej: 1”; „Pokaż tabelę” → 7 wierszy, „pon.” = „25 min”, „niedz.” = „20 min”; tekst podsumowania z kluczy Rulingu 9 (nie „0 min”);
  - *nawigacja*: „‹ Poprzedni” → URL `?tydzien=<pon.>`, inna liczba; „wstecz” przeglądarki → bieżący tydzień; „Następny ›” na bieżącym `disabled`;
  - *faza A*: `phaseADay: 2` → brak nagłówków „Trafność szacunków”, „Współczynnik realizmu”; `phaseADay: 4` → oba widoczne, „Nauka ×1,4 — zwykle trwa dłużej niż plan”, „Praca — za mało danych (2 z 3)”;
  - *roślina i tryb ścisły*: Ustawienia › „Tryb ścisły” → wł.; z `strict: { health: 1 }` w Statystykach tekst „Roślina czeka na ukończoną sesję. Etap zostaje.”, a w nagłówku Dziś etap bez zmian; wyłączenie → tekst znika od razu (bez przeładowania);
  - *offline*: po aktywacji SW `context.setOffline(true)` → `/statystyki` i `/fokus` renderują się; w trakcie trwającej sesji przejście na Statystyki i z powrotem → sesja trwa (czas biegnie);
  - *ruch*: `emulateMedia({ reducedMotion: 'reduce' })` → wysokość pierwszego `.recharts-bar-rectangle path` (z `getBBox()`) jest niezerowa w pierwszej klatce po pojawieniu się i taka sama 100 ms później (Recharts animuje przez JS, więc `document.getAnimations()` nic by nie wykazało); bez `reduce` druga wartość różni się od pierwszej;
  - *360 px, xlarge*: Statystyki (wykresy, lista współczynników, panel rośliny) — `scrollWidth <= 360`; etykiety nawigacji `font-size: 13px`;
  - *axe* (`wcag2a`, `wcag2aa`, 0 naruszeń): Statystyki pełne, puste, w fazie A, z widoczną tabelą, z tooltipem po dotknięciu słupka, „Zaniedbana”; Ustawienia z trybem ścisłym; Fokus: obserwator („Sesja trwa w innej karcie”), `RecoveryPrompt`, `DistractionPrompt` (Ruling 30), podsumowanie; Dziś i Tydzień z danymi;
  - *shell*: `link[rel=manifest]` wskazuje manifest z `display: standalone` i ikoną 512; `navigator.serviceWorker.controller !== null` po przeładowaniu (zastępstwo dla kategorii PWA Lighthouse, Ruling 26).
- [ ] **Step 2:** Implementacja drobiazgów z Rulingu 30; test jsdom: pojawienie się `DistractionPrompt` ustawia `announcement.text` na tekst pytania dokładnie raz (także po ponownym renderze).
- [ ] **Step 3:** Run `npm run build && npx playwright test --project=chromium --project="Pixel 7"` (wszystkie specy oprócz `visual`) → PASS ×2; zapisz w raporcie, że Firefox/WebKit nie były uruchamiane lokalnie.
- [ ] **Step 4:** Commit „E2E: Statystyki, faza A, tryb ścisły, offline; axe na wszystkich ekranach i stanach Fokusu”.

---

### Task 10: Lighthouse CI
**Model:** Sonnet 5.5

**Files:** Create `lighthouserc.cjs`; Modify `package.json` (`@lhci/cli` dev, skrypt `lhci`: `lhci autorun`), `.github/workflows/ci.yml`, `.gitignore` (`.lighthouseci/`).

**Interfaces:**
- Consumes: `dist/` z `npm run build`; adresy tras (`ROUTES`).
- Produces: konfiguracja wg Rulingu 26; krok CI „Lighthouse” po e2e (`npm run lhci`; Chrome z obrazu runnera, `CHROME_PATH` z `which google-chrome`).
- [ ] **Step 1:** Konfiguracja i skrypt.
- [ ] **Step 2:** Run `npm run build && CHROME_PATH=/opt/pw-browsers/chromium-1243/real/chrome-linux64/chrome npm run lhci` → asercje error PASS. Zapisz w raporcie medianę wyników 4 kategorii i LCP/TBT/CLS dla każdego adresu. Gdy perf < 0,8, raport wskazuje główną przyczynę z raportu Lighthouse (np. czcionki Fraunces bez `font-display`, nieużyty JS). Tanie poprawki (preload fontu, `font-display: swap`, podzbiór `latin-ext`) wchodzą do tego zadania, a droższe trafiają do raportu jako propozycja.
- [ ] **Step 3:** Commit „CI: Lighthouse (dostępność, dobre praktyki, wydajność) bez wysyłania raportów”.

---

### Task 11: Zrzuty wizualne kluczowych ekranów
**Model:** Sonnet 5.5

**Files:** Create `e2e/visual.spec.ts`, `e2e/fixtures/visualData.ts`, `e2e/visual.spec.ts-snapshots/*`; Modify `playwright.config.ts` (projekt `visual`, `testIgnore` w pozostałych), `package.json` (`e2e:visual`, `e2e:visual:update`), `.github/workflows/ci.yml` (projekt `visual` w kroku e2e).

**Interfaces:**
- Consumes: `buildStatsBackup` (Task 9), `buildLoadBackup` (Task 8) dla listy notatek (20 notatek), import kopii zapasowej.
- Produces: `VISUAL_NOW` (epoch środa 10:30 Europe/Warsaw) i `buildVisualBackup(): string` w `e2e/fixtures/visualData.ts`; wzorce zrzutów (Ruling 27).
- [ ] **Step 1: Testy** (`e2e/visual.spec.ts`), zrzuty:
  - `dzis.png`, `tydzien.png`;
  - `fokus-wybor.png`, `fokus-sesja.png` (sesja wstrzymana, żeby licznik stał), `fokus-podsumowanie.png`;
  - `notatki-lista.png`, `notatka-edytor.png` (notatka z nagłówkiem, listą, calloutem i tabelą; kursor ukryty);
  - `statystyki.png`, `statystyki-pusto.png`, `statystyki-faza-a.png`;
  - `roslina-etapy.png`: strona testowa z 5 etapami i „Zaniedbaną” przez zmianę `growthPoints` w kolejnych importach; zrzut samego panelu `locator.screenshot`;
  - `ustawienia.png`;
  - `dzis-xlarge.png`, `statystyki-xlarge.png` (`textScale: 'xlarge'`).
- [ ] **Step 2:** Run `npm run build && npm run e2e:visual:update` → wzorce zapisane. Obejrzyj każdy zrzut (Read) i potwierdź w raporcie brak nachodzących etykiet, obciętego tekstu i przewijania poziomego. Potem `npm run e2e:visual` ×2 → PASS bez zmian.
- [ ] **Step 3:** Commit „E2E: zrzuty wizualne kluczowych ekranów (390 px, normalny i bardzo duży tekst)”.

---

### Task 12: Dokumentacja, metodologia, zamknięcie etapu
**Model:** Haiku 5.5 (przepisanie gotowych treści z Rulingów; bez nowych decyzji)

**Files:** Modify `docs/research/metodologia.md` (nowy §7.9), `docs/superpowers/specs/2026-12-18-rytm-design.md` (§22), `CLAUDE.md`, `docs/superpowers/plans/2026-12-18-roadmap.md`, `docs/manual-checklist.md`, `docs/postep-prac.md`.

**Interfaces:**
- Consumes: Rulingi 1, 2, 4, 6, 7, 10, 17, 18, 20–22, 25–27 i liczby z raportów Task 2, 4, 8, 10.
- Produces: dokumenty. Treść:
  - `metodologia.md` §7.9 „Definicje zmiennych w aplikacji” (lista):
    - (1) `actual_min` zadania i minuty skupienia obejmują sesje ukończone i zakończone wcześniej od 1 min (decyzja autora), sesje < 1 min pominięte;
    - (2) dzień = dzień startu sesji w strefie ustawień;
    - (3) k = mediana r z ostatnich 10 ważnych zadań, r ∈ [0,2; 5], min. 3, kategoria przed globalnym;
    - (4) trafność tygodnia = mediana r zadań ukończonych w tygodniu, min. 3;
    - (5) w fazie A ukryte są także sekcje „Trafność szacunków” i „Współczynnik realizmu” w Statystykach oraz zdanie o szacunkach w podsumowaniu tygodnia;
    - (6) `notes.links` liczy tylko żywe notatki (Ruling 29 z 1e);
    - (7) tryb ścisły: wyłączenie przywraca zdrowie rośliny.
  - spec §22 „Uwagi z etapu 1f”: krótko Rulingi 1, 4, 7, 9, 10, 13–15, 17–18, 20–21, 25–27 + zmierzone wartości.
  - `CLAUDE.md`, jedna linia w stylu 1b–1e: „Statystyki (1f): `/statystyki?tydzien=YYYY-MM-DD` (poniedziałek ISO, strefa ustawień); liczby z `buildWeekStats` (`src/domain/stats.ts`); Recharts tylko w `src/screens/stats/charts/**` (ESLint + `npm run check:bundle`); leniwe: Statystyki, Fokus (prefetch), Notatki, Ustawienia, edytor, druk; główny chunk ≤ 895 kB; faza A ukrywa trafność i współczynniki; tryb ścisły w Ustawieniach › Fokus (wyłączenie przywraca zdrowie); Lighthouse CI i zrzuty wizualne (`npm run e2e:visual:update`).”
  - roadmapa 1f: „**zrobione** (plan: `2026-12-20-etap-1f-statystyki.md`)” + krótki opis;
  - `manual-checklist.md` — Statystyki (1f):
    - iPhone: dotknięcie słupka pokazuje tooltip, a przewijanie strony po wykresie działa;
    - Android: pomiar wejścia w Statystyki na słabym telefonie (stoper, ≤ 3 s);
    - oba: roślina „Zaniedbana” wygląda spokojnie, nie alarmująco.
  - `postep-prac.md`: stan 1f i lista „Do decyzji” z tego planu.
- [ ] **Step 1:** Edycja dokumentów.
- [ ] **Step 2:** Run `npm run format:check && npm run lint` → PASS.
- [ ] **Step 3:** Commit „Docs: etap 1f — metodologia (definicje zmiennych), spec §22, CLAUDE.md, roadmapa, checklista”.
- [ ] **Step 4:** Po przeglądzie końcowym i fali poprawek: fast-forward `etap-1f` → `main`, `git push origin main etap-1f`.

---

## Do decyzji autora / promotora

- **Ruling 1 + metodologia (promotor):** sesje zakończone wcześniej od 1 min liczą się do minut skupienia w Statystykach, tak samo jak do `actual_min` (decyzja autora z 1d). Trzeba to opisać w rozdziale metodologicznym (Task 12 przygotowuje §7.9).
- **Ruling 10 (promotor):** w fazie A Statystyki ukrywają trafność szacunków, współczynniki per kategoria i zdanie o szacunkach w podsumowaniu. Ukrycie poszerza manipulację fazy A poza samą sugestię, więc trzeba je zapisać w metodologii.
- **Ruling 3 (autor):** makieta ma przełącznik „Tydzień | Miesiąc”, a spec mówi tylko o tygodniu. Plan robi tydzień z nawigacją wstecz, bez widoku miesiąca. Widok miesiąca to rozszerzenie zakresu.
- **Rulingi 9 i 22 (autor):** teksty podsumowania tygodnia i rośliny mają łagodne brzmienie bez form rodzajowych. Pominięto „Najlepszy dzień” i deltę „+12%” pod dużą liczbą z makiety.
- **Ruling 24 (autor):** rysunek pięciu etapów i „Zaniedbanej” oraz nowe kolory płatków (z design README) wymagają oceny wizualnej. Zrzuty z Task 11.
- **Ruling 13 (autor):** jasne słupki z makiety mają kontrast < 3:1 wobec papieru. Rekompensuje to tabela, tooltip i etykieta wyróżnionego słupka; alternatywą są ciemniejsze słupki, co odchodzi od makiety.
- **Ruling 20 (autor):** wyłączenie trybu ścisłego przywraca pełne zdrowie rośliny.
- **Przeniesione z 1e, nadal otwarte:** Ruling 3 z 1e (paleta notatek, ocena wizualna), Ruling 29 z 1e (definicja `notes.links`, metodologia; ujęte w §7.9), Ruling 19 z 1e (brak filtra „Do powtórki”).
