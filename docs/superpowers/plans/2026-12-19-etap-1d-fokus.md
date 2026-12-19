# Etap 1d: Fokus — sesja pełnoekranowa, strażnik, blokada kart, powiadomienia lokalne, plan vs fakt — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Działający ekran Fokus: wybór zadania i długości (z linku `?zadanie=&czas=zmien`), sesja pełnoekranowa (timer ze znaczników czasu, pauza, +5 min, zakończenie), strażnik rozproszeń z pytaniem „To było do nauki?”, jedna aktywna sesja na urządzenie (`navigator.locks` + BroadcastChannel, przejęcie przez `recoverSession`), lokalne powiadomienie i dźwięk na koniec sesji/przerwy, podsumowanie „plan vs fakt” z zapisem `actualMin` i wzrostem rośliny. Do tego trzy długi z 1b/1c: `versionchange` Dexie, `pageshow` w `useClock`, mignięcie starego dnia w `useLiveQuery`.

**Architecture:** Rekord `FocusSession` w Dexie jest jedynym źródłem prawdy; zapisywany tylko przy przejściach stanu (start/pauza/wznów/+5/koniec, zmiana `clockSuspect`), nigdy co tyknięcie. Czysta logika (przejścia, strażnik przyrostowy, plan vs fakt) w `src/domain/focus.ts` obok istniejących `session.ts` i `distraction.ts`. W aplikacji jeden niewidoczny `FocusRuntime` zamontowany w `AppLayout` (więc sesja trwa także, gdy ktoś zajrzy na Dziś): trzyma blokadę karty, sprawdza koniec czasu, słucha `visibilitychange`/`blur`, wysyła powiadomienie, ustawia tytuł i Wake Lock; stan widoku (rola karty, oczekujące pytanie) w małym store Zustand. Ekran `/fokus` wybiera widok: podsumowanie (`?sesja=`), sesja, przerwa albo ustawienie sesji.

**Tech Stack:** React 19, React Router 7 (Zod w parametrach), Dexie 4 + dexie-react-hooks, **Zustand 5 (nowa zależność)**, Tailwind 4 + shadcn/ui (`alert-dialog`, `toggle-group`, `sheet` już są), i18next, Web Locks API, BroadcastChannel, Notification API + `ServiceWorkerRegistration.showNotification`, Web Audio (`OscillatorNode`), Screen Wake Lock API, vite-plugin-pwa (`workbox.importScripts`), Vitest (+ fake timers, fake-indexeddb, Testing Library, fast-check), Playwright (`context.clock`, dwie karty), @axe-core/playwright.

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (§2 ograniczenia przeglądarek, §5 Fokus i zasady UX, §6 `FocusSession`, §7.1 timer i rozproszenia, §7.2 sugestia i faza A, §7.3 p. 4 długość sesji, §7.4 roślina, §9 dane badania, §12, §12a powiadomienia, §17, §19), roadmapa `docs/superpowers/plans/2026-12-18-roadmap.md` (1d), `CLAUDE.md` (decyzje: timer, `recoverSession`, blokady, powiadomienia, < 1 min, PWA bez monitu w sesji), design `docs/design/README.md` + `src/styles/theme.css`, makiety: `F-Fokus.png` (wybrana — okruszek „Fokus / Nauka / 09:30–10:20”, pierścień wokół rośliny, „Etap 3 z 5”, „Pierwszy krok” w tabeli), `docs/mockups/wybrany/R2-2-Fokus.png`, `docs/mockups/ekran_PlanFakt.html` (podsumowanie), `docs/mockups/ekran_Skupienie.html`.

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; **zakaz `any`**; `as` tylko z komentarzem `// cast: <powód>`. `npm run typecheck && npm run lint && npm test` = 0 błędów po każdym zadaniu.
- `src/domain/**` bez React, Dexie, DOM, `Date.now()` i `performance.now()` — `now` (epoch ms) i `perf` zawsze parametrem. Pokrycie `src/domain` ≥ 90%.
- Timer: `remaining = plannedMs − activeMs(state, Date.now())` (istniejące `activeMs`/`remainingMs`/`applyCommand` z `src/domain/session.ts` — nie pisać od nowa). `setInterval` tylko do odświeżania widoku (250 ms). `performance.now()` wyłącznie do wykrywania skoków → `clockSuspect`. **Każde** przejęcie zapisanej sesji (odczyt po otwarciu, inna karta) przez `recoverSession`; `lastResumePerf` z rekordu nigdy nie jest używany w innej karcie niż ta, która go zapisała.
- Zapisy wyłącznie przez repozytoria z `now = Date.now()` (outbox, `fieldClock`); operacje wielotabelowe w jednej transakcji `rw` obejmującej `outbox`.
- Sesje z `accumulatedActiveMs < MIN_COUNTED_MS` (60 000) nie liczą się: brak `actualMin`, brak zmian rośliny, pomijane w sugestii długości i eksporcie (już w 1a).
- Powiadomienia: tylko lokalne, tylko koniec sesji i koniec przerwy, **nic w trakcie sesji**, max 1 na zdarzenie (`tag`), bez ponawiania; prośba o zgodę **wyłącznie w obsłudze kliknięcia**, po własnym ekranie wyjaśniającym; odmowa/brak API → tylko dźwięk i UI, bez komunikatów błędu.
- Monit aktualizacji PWA nie pojawia się w trakcie sesji (już: `UpdatePrompt` z `session === null`) — nie zmieniać tego warunku.
- UX (§5, design): stan nigdy tylko kolorem (pauza = etykieta „Wstrzymano” + zmiana przycisku), cele dotykowe ≥ 44 px (przyciski Fokusu 52 px), tekst ≥ 13 px, kontrast ≥ 4,5:1 (`text-on-field` na `bg-field` = 4,9:1), łagodny ton, bez zawstydzania; układ trzyma się w 360 px przy `textScale: 'xlarge'`; `prefers-reduced-motion` i `calmView` → bez przejść CSS i animacji pierścienia.
- Tokeny tylko z `src/styles/theme.css` (klasy Tailwind, `var(--…)`); żadnych wartości hex w komponentach.
- i18n: każdy tekst przez `t()`, zbiory kluczy PL i EN identyczne (test z 1b); liczba mnoga przez `pluralKey` z `src/app/format.ts` (bez sufiksów i18next).
- Repo publiczne: tytuły w testach neutralne („Zadanie A”).
- Gałąź `etap-1d` z `main` po scaleniu 1c; na koniec fast-forward do `main` i push. Każdy commit kończy się stopką:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018xPgkJKWLwhMqQWv9exhey
  ```

## Rulings (decyzje podjęte bez autora)

Format: decyzja — dlaczego — koszt, jeśli błędna.

1. **Ruling:** Rekord Dexie jest jedynym stanem sesji; tyknięcia liczone w pamięci i zapisywane tylko przy zmianie `status`/`clockSuspect`; lokalny `perfMark = { epoch, perf }` ważny tylko, gdy `epoch === record.lastResumeEpoch` — spec §7.1 („zapis przy każdej zmianie stanu”), §17 (`lastResumePerf` lokalny dla strony); jedno źródło prawdy eliminuje rozjazd karta↔baza — koszt: przy bardzo długich sesjach (> 2 h) dryf NTP może zapalić `clockSuspect` fałszywie (≈ 1,8 s/h przy 500 ppm); w analizie i tak traktowany jako „podejrzany”, nie jako manipulacja.
2. **Ruling:** Właściciel sesji = karta trzymająca blokadę `rytm-focus-owner`; pozostałe karty są obserwatorami (tylko odczyt z `useLiveQuery`, przycisk „Przejmij tutaj”). Blokada brana tylko, gdy istnieje sesja `running|paused`, i zwalniana po jej końcu — CLAUDE.md (`navigator.locks` + BroadcastChannel), §7.1 „jedna aktywna sesja na urządzenie” — koszt: karta bez sesji nie „rezerwuje” Fokusu; dwa równoczesne starty rozstrzyga transakcja (Ruling 7), więc nic nie ginie.
3. **Ruling:** Przejęcie od żywej karty (odpowiedziała `released`) → `recoverSession` i, jeśli zwraca `needsDecision` dla sesji `running`, wznowienie bez pytania (przebazowany `lastResumePerf`); pytanie „Wznów / Zakończ” (UC 3d) tylko, gdy blokada była wolna przy otwarciu (zamknięta karta, przeładowanie, awaria) albo sesja była `paused`; w trakcie pytania sesja `running` liczy dalej — spec §7.1 pyta o sesję „przerwaną (zamkniętą kartę)”, a przekazanie między żywymi kartami nie jest przerwą; każde przejęcie i tak przechodzi przez `recoverSession` — koszt: jeśli autor chce pytania także przy przekazaniu, to jedna gałąź `if` w Task 5.
4. **Ruling:** Gdy właściciel nie odpowie w 3 s (karta zamrożona/odrzucona przez przeglądarkę), przejmujący bierze blokadę z `steal: true` — zamrożona karta w tle nie może zablokować sesji na zawsze — koszt: wybudzona stara karta traci blokadę (`AbortError` w jej `request`) i przechodzi w obserwatora; jej niezapisane tyknięcia i tak nie istnieją (Ruling 1).
5. **Ruling:** Brak `navigator.locks` (stare przeglądarki) → karta zawsze właścicielem, BroadcastChannel nadal ogłasza przejęcia; brak BroadcastChannel → brak przycisku „Przejmij” (obserwator może tylko przeładować) — degradacja zamiast blokady funkcji; Safari ≥ 15.4 ma oba API — koszt: na bardzo starych przeglądarkach dwie karty mogą sterować sesją; transakcyjne `end` (Ruling 9) i tak nie podwoi `actualMin`.
6. **Ruling:** `FocusRuntime` montowany w `AppLayout`, nie w ekranie Fokus; nawigacja w aplikacji (np. zajrzenie na Dziś) **nie jest** rozproszeniem — liczy się tylko `visibilitychange`/`blur` (§7.1); na innych ekranach pasek „Sesja trwa · zostało 18 min · Wróć” — sesja nie może zniknąć ani się zatrzymać przez kliknięcie w nawigację; strażnik mierzy wyjście z aplikacji, nie z ekranu — koszt: osoba „ucieka” w Notatki bez śladu w danych; jeśli to ważne dla PB3, dodanie zdarzenia `route` do strażnika jest lokalne.
7. **Ruling:** Start sesji w jednej transakcji `rw` (`sessions`, `outbox`): istnieje `running|paused` → zwróć istniejącą, nie twórz drugiej; rekord z innym `deviceId` traktowany jak lokalny (pytanie „Sesja trwa na innym urządzeniu — przejmij?” dopiero w etapie 2, gdy sync może go przynieść) — transakcje IndexedDB na tym samym magazynie są szeregowane, więc dwie karty nie utworzą dwóch sesji — koszt: po imporcie kopii z innego urządzenia z trwającą sesją ta sesja „trwa” tu; `recoverSession` od razu ją zakończy, jeśli czas minął.
8. **Ruling:** `deviceId` = UUIDv7 w `localStorage['rytm.deviceId']` (tworzony przy pierwszym starcie sesji), nie w Dexie i nie synchronizowany — §6 wymaga `deviceId`, a rekord ustawień jest synchronizowany (to samo id na dwóch urządzeniach byłoby błędem) — koszt: wyczyszczenie `localStorage` daje nowe id; skutki dopiero w etapie 2 (jedna sesja na konto), tam do przeglądu.
9. **Ruling:** `sessions.end` w jednej transakcji (`sessions`, `tasks`, `plant`, `outbox`) i idempotentne: jeśli rekord już jest `completed|abandoned` → nic nie zapisuje i zwraca `alreadyEnded: true` — dwie karty, ponowne kliknięcie i automatyczne zakończenie w tym samym momencie nie mogą podwoić `actualMin` ani punktów rośliny — koszt: brak.
10. **Ruling:** Do `task.actualMin` dodajemy czas aktywny sesji **ukończonych i porzuconych** (porzucona też jest pracą nad zadaniem), zaokrąglony do 0,1 min, tylko gdy ≥ `MIN_COUNTED_MS`; roślina (`onSessionEnded`) też tylko dla sesji ≥ 1 min — inaczej przypadkowy start w trybie ścisłym zabierałby zdrowie — r = actual/estimate ma mierzyć cały czas spędzony nad zadaniem (§7.2); §7.1 „krótsze odrzucane” — koszt: jeśli promotor uzna, że porzucone nie powinny wchodzić do `actualMin`, zmiana jednego warunku w `countedActiveMin` i ponowne przeliczenie nie jest możliwe wstecz (dane pilotażu) — dlatego decyzja trafia do rozdziału metodologii.
11. **Ruling:** Koniec sesji **nie** odhacza zadania; podsumowanie ma przycisk „Zadanie zrobione” (`done: true, doneAt`) — jedno zadanie bywa rozłożone na kilka sesji, a `completedHistory` (wejście k) musi zawierać tylko naprawdę skończone zadania — koszt: jedno dodatkowe dotknięcie; jeśli ludzie zapominają, k ma mniej próbek (widać w pilotażu).
12. **Ruling:** „Plan vs fakt” porównuje `task.estimateMin` z łącznym `task.actualMin` po tej sesji (nie `plannedMs` sesji, bo +5 min go zmienia); bez zadania lub bez szacunku → tylko „Skupienie: N min”, bez współczynnika — współczynnik realizmu z §7.2 jest zdefiniowany na zadaniu — koszt: przy pierwszej z kilku sesji zadania „fakt” jest jeszcze mały (tekst „Do tej pory”, gdy zadanie nie jest zrobione).
13. **Ruling:** W fazie A badania podsumowanie pokazuje tylko liczby („Zaplanowano 25 min · Faktycznie 33 min”), ukrywa zdanie o współczynniku („1,3× więcej niż plan”) i sugestię („zwykle potrzebujesz ok. 35 min”); sugestia długości sesji (§7.3 p. 4) zostaje widoczna — §7.2: w fazie A ukryte są wszystkie komunikaty o szacunkach; surowe minuty i tak widać na timerze — koszt: jeśli metodolog uzna również liczby za feedback, ukrycie wiersza to jeden warunek w Task 9.
14. **Ruling:** `?zadanie=<id>` nie startuje sesji automatycznie: ekran ustawienia z zadaniem zaznaczonym i fokusem na „Start” (2 dotknięcia z Dziś: „Start fokusu” → „Start”); `czas=zmien` przenosi fokus na wybór długości; nieistniejące/usunięte/zrobione id → „Bez zadania” bez komunikatu; z aktywną sesją parametry są ignorowane i widać sesję — §5 „start w ≤ 2 dotknięciach”, §12a „AudioContext odblokowany przy Start” wymaga gestu na tej stronie — koszt: jedno dotknięcie więcej niż auto-start.
15. **Ruling:** Długości: chip `settings.sessionMin` (domyślnie 25), „Mini · 10 min”, „Własna” (całkowite 1–180); gdy zadanie ma `estimateMin` różny od obu, pierwszy chip „Szacunek · 50 min” zaznaczony domyślnie (przycięty do 1–180); „+5 min” niedostępne, gdy `plannedMs ≥ 180 min` — §5 (25 / 10 Mini / własna), zakres jak w Ustawieniach (5–180) rozszerzony w dół do 1 — koszt: sesje > 3 h niemożliwe (świadomie).
16. **Ruling:** „Zakończ” przed czasem otwiera `AlertDialog`: „Skończone” (`finish` → `completed`), „Przerywam” (`abandon`) i „Wróć”; po upływie czasu sesja kończy się sama jako `completed` — maszyna stanów z 1a ma oba przejścia, a dane o porzuceniach (sugestia długości §7.3 p. 4, tryb ścisły) wymagają uczciwej etykiety od osoby — koszt: dane zależą od deklaracji; jeśli autor woli „przed czasem = porzucona”, to usunięcie jednego przycisku.
17. **Ruling:** Timer biegnie w czasie nieobecności (czas ścienny); rozproszenie zapisywane po powrocie, gdy nieobecność > `graceSeconds`; pytanie „To było do nauki?” jest nieblokującą kartą (bez odpowiedzi → brak `reason`), znika z końcem sesji; nieobecność trwająca przez koniec sesji jest przycinana do `endedAt` i zapisywana bez pytania — §7.1 (karencja, pytanie po powrocie); pauza wymuszona strażnikiem byłaby karą — koszt: ktoś, kto odchodzi od biurka bez pauzy, ma zawyżony czas aktywny (widoczne jako długie rozproszenia w danych).
18. **Ruling:** Systemowe powiadomienie tylko, gdy `document.visibilityState === 'hidden'` w chwili końca; dźwięk zawsze, gdy `soundOn`; tytuł dokumentu: w trakcie „25:00 · Rytm” (co tyknięcie runtime), po końcu w tle „Sesja zakończona · Rytm” do powrotu — §12a (Notification + dźwięk + tytuł); powiadomienie przy widocznym ekranie dublowałoby UI — koszt: ktoś z widocznym oknem obok innej aplikacji (bez `blur`) nie dostanie powiadomienia, tylko dźwięk.
19. **Ruling:** Powiadomienie przez `navigator.serviceWorker.getRegistration()?.showNotification(title, { body, tag, icon, lang })`, zapasowo `new Notification(...)`; kliknięcie obsługuje `public/notify-sw.js` dołączony przez `workbox.importScripts` (focus okna i przejście na `/fokus`) — Chrome na Androidzie nie wspiera konstruktora `Notification` („Illegal constructor”); `generateSW` nie ma własnego kodu SW — koszt: jeden mały plik JS poza TypeScriptem (lintowany z globalami `serviceworker`).
20. **Ruling:** Prośba o zgodę: po pierwszym podsumowaniu **ukończonej** sesji karta „Dać znać, gdy sesja lub przerwa się skończy?” z „Włącz powiadomienia” (gest → `Notification.requestPermission()`) i „Nie teraz”; pytamy raz (`localStorage['rytm.notify.asked']`, stan urządzenia, bo zgoda jest per przeglądarka); potem tylko wiersz „Powiadomienia” w Ustawieniach › Fokus (stan + przycisk przy `default`, wskazówka przy `denied`) — §12a „opt-in po pierwszym użyciu, własny ekran przed systemowym, bez ponawiania” — koszt: kto kliknie „Nie teraz”, musi sam znaleźć Ustawienia.
21. **Ruling:** iOS: w karcie Safari (brak `Notification`) stan `unsupported` i wskazówka „Na iPhonie powiadomienia działają po dodaniu Rytmu do ekranu głównego”; w PWA na iOS JS jest wstrzymywany w tle, więc powiadomienie przyjdzie dopiero po powrocie — wtedy `recoverSession` kończy sesję we właściwej chwili (`endedAt` = faktyczny koniec), a w Ustawieniach stały dopisek o tym ograniczeniu — §2, §12a (Web Push dopiero w etapie 6) — koszt: na iPhonie nie ma prawdziwego „dzwonka” w tle do etapu 6; uczciwie opisane, testowane ręcznie z checklisty.
22. **Ruling:** Tekst stopki sesji „Rytm nie przeszkodzi do 10:20” zamiast „Powiadomienia wyciszone” z makiety — PWA nie może wyciszyć powiadomień systemu/innych aplikacji; obietnica musi być prawdziwa — koszt: odejście od słowa z makiety.
23. **Ruling:** Wake Lock (`navigator.wakeLock.request('screen')`) w trakcie sesji `running`, zwalniany przy pauzie/końcu, ponawiany po powrocie karty; błąd/brak API ignorowany; bez Fullscreen API (pełny ekran = brak nawigacji, nie tryb przeglądarki) — §2 wymienia Wake Lock (iOS PWA ≥ 18.4); Fullscreen nie działa na iPhonie i myli przez Esc — koszt: większe zużycie baterii przy długich sesjach.
24. **Ruling:** Sesja (także wstrzymana) jest pełnoekranowa: `AppLayout` nie renderuje `NavBar` na `/fokus`, gdy jest sesja `running|paused`; wyjście bez kończenia możliwe wstecz/adresem (bez pułapki), wtedy pasek z Ruling 6 — §5 „pełny ekran bez nawigacji”; zakaz dark patterns — koszt: brak.
25. **Ruling:** Podsumowanie pod `/fokus?sesja=<id>` (nowy klucz `sesja` w `FocusSearchSchema`), z nawigacją, przeżywa przeładowanie; przerwa nie jest `FocusSession`: `localStorage['rytm.break'] = { endsAt }`, oferowana tylko po ukończonej sesji, „Pomiń” zawsze dostępne, nieliczona i nielogowana — §12a wymaga tylko powiadomienia o końcu przerwy; „przerwa jest sugestią” (makieta Skupienie) — koszt: przerwy nie ma w statystykach/eksporcie (YAGNI do decyzji w 1f/3).
26. **Ruling:** Dźwięk syntezowany (`OscillatorNode`, dwa tony 660/880 Hz po 0,18 s, `gain` 0,15), `AudioContext` tworzony i `resume()` w kliknięciu „Start”/„Wznów”/„Przerwa” — bez pliku audio w precache, odblokowanie wymaga gestu (§12a) — koszt: dźwięk prosty; po przeładowaniu w trakcie sesji kontekst jest zablokowany do pierwszego kliknięcia (np. „Wznów” w pytaniu UC 3d je odblokowuje).
27. **Ruling:** Zegar `mm:ss` (sekundy w górę: `Math.ceil(ms/1000)`), od 60 min `h:mm:ss`; `role="timer"` z `aria-live="off"` i osobny region `aria-live="polite"` ogłaszający tylko zmiany stanu (wstrzymano/wznowiono/1 minuta/koniec); rozmiar `min(var(--text-timer), 21vw)` — czytnik ekranu nie może czytać co sekundę; 360 px × xlarge (`68 × 1,25 = 85 px`) nie zmieści „1:05:00” — koszt: brak.
28. **Ruling:** `versionchange` z innej karty → `db.close()`, ekran „Rytm został zaktualizowany w innej karcie” z „Odśwież” (`location.reload()`), także w trakcie sesji; `blocked` → tekst „Zamknij inne karty Rytmu, aby dokończyć aktualizację” na ekranie ładowania — po zamknięciu połączenia zapisy i tak by nie przeszły; stan sesji jest zapisany przy każdym przejściu, a po przeładowaniu wraca przez `recoverSession` — koszt: przerwany widok sesji na kilka sekund (czas biegnie dalej).
29. **Ruling:** Mignięcie starego dnia: generyczny `useKeyedLiveQuery(key, querier, deps)` zwraca `undefined`, dopóki wynik nie należy do bieżącego `key` (`today`); `TodayView` z niego korzysta — `useLiveQuery` oddaje poprzedni wynik przy zmianie zależności — koszt: przez jedną klatkę po północy widać stan ładowania zamiast wczorajszych zadań (zamierzone).
30. **Ruling:** Tryb badania w 1d nie dostaje nowego kanału zapisu: sesja zapisuje komplet pól (`plannedMs`, `accumulatedActiveMs`, `status`, `distractions[].reason`, `clockSuspect`), a eksport z 1a je przenosi; 1d dodaje test integracyjny „sesja z UI → `buildResearchExport`” — §9 (kanały w etapie 3), YAGNI — koszt: brak; błąd pola wyszedłby w teście.
31. **Ruling:** Zustand 5 jako nowa zależność dla stanu widoku sesji (rola karty, oczekujące pytania, ostatnio zakończona sesja) — stos ze spec §4 („Zustand: stan UI, timer-view”); `FocusRuntime` i ekrany są w różnych poddrzewach — koszt: ~1 kB; kontekst Reacta zrobiłby to samo.

## Review Focus

1. **Koniec sesji przy karcie w tle lub uśpionym urządzeniu** (telefon w kieszeni, laptop zamknięty, iOS wstrzymuje JS) — po powrocie sesja jest `completed` z `endedAt` = faktyczny koniec (nie chwila powrotu), `actualMin` = zaplanowane minuty, jedno powiadomienie najwyżej, od razu podsumowanie (testy w Task 5).
2. **Dwie karty lub podwójne zakończenie** (auto-koniec i klik „Skończone” w tej samej sekundzie, obserwator i właściciel) — `actualMin` i punkty rośliny dodane dokładnie raz, druga karta pokazuje podsumowanie zamiast drugiej sesji (testy w Task 2 i Task 4, e2e w Task 10).
3. **Przeładowanie / zamknięcie karty w trakcie** — pytanie „Wznów / Zakończ”, czas sesji `running` nie przepada i nie staje; sesja `paused` zostaje wstrzymana z tym samym czasem (testy w Task 5, e2e w Task 10).
4. **Przypadkowy start < 1 min** (także w trybie ścisłym i z zadaniem) — brak `actualMin`, zdrowie rośliny bez zmian, łagodne „Za krótka, by się liczyć”, bez prośby o powiadomienia (testy w Task 2 i Task 9).
5. **Skok zegara w trakcie** (ręczna zmiana czasu w przód/tył, NTP, uśpienie) — pozostały czas nigdy ujemny ani > zaplanowanego, `clockSuspect: true` zapisane w rekordzie, cofnięty zegar nie kończy ani nie „cofa” sesji (testy w Task 1 i Task 5).

---

## Struktura plików

```
src/domain/focus.ts (+ focus.test.ts, focus.property.test.ts)  # perfMark, needsPersist, guardReduce, clipAbsence, countedActiveMin, planVsActual, długości
src/data/repositories.ts (+ test)        # sessions.start/saveState/end/addDistraction/setDistractionReason/recent
src/data/focusResearch.test.ts           # sesja → eksport badawczy
src/app/DataProvider.tsx (+ test)        # versionchange, blocked
src/app/useClock.ts (+ test)             # pageshow
src/app/useKeyedLiveQuery.ts (+ test)    # bez mignięcia starego dnia
src/app/routes.ts (+ test)               # FocusSearchSchema.sesja, focusSummaryHref
src/app/format.ts (+ test)               # formatClock
src/app/focus/deviceId.ts                # localStorage deviceId
src/app/focus/tabCoordinator.ts (+ test) # navigator.locks + BroadcastChannel
src/app/focus/store.ts                   # Zustand: rola, pytania, ostatni koniec
src/app/focus/FocusRuntime.tsx (+ test)  # tyknięcia, koniec, strażnik, recover, tytuł, Wake Lock
src/app/focus/notify.ts (+ test), chime.ts, breakTimer.ts
public/notify-sw.js                      # notificationclick
src/app/AppLayout.tsx                    # FocusRuntime, bez NavBar w sesji, ActiveSessionBanner
src/screens/FocusScreen.tsx              # wybór widoku
src/screens/focus/FocusSetup.tsx, FocusSessionView.tsx, TimerRing.tsx, EndDialog.tsx,
                  DistractionPrompt.tsx, RecoveryPrompt.tsx, ObserverPanel.tsx,
                  FocusSummary.tsx, NotifyOptIn.tsx, BreakView.tsx, ActiveSessionBanner.tsx,
                  *.test.tsx
src/screens/settings/FocusSection.tsx    # wiersz Powiadomienia
src/screens/today/TodayView.tsx, NowCard.tsx   # useKeyedLiveQuery, „Wróć do sesji”
src/i18n/pl.ts, en.ts                    # focus.*, settings.focus.notify*, errors.dbOutdated*
e2e/focus.spec.ts
```

---

### Task 1: Logika sesji w rekordzie, strażnik przyrostowy, plan vs fakt (domena)
**Model:** Opus 5.5

**Files:** Create `src/domain/focus.ts`, `src/domain/focus.test.ts`, `src/domain/focus.property.test.ts`.

**Interfaces:**
- Consumes: `SessionState`, `applyCommand`, `activeMs`, `MIN_COUNTED_MS` (`session.ts`); `Absence`, `AbsenceEvent`, `collapseAbsences` (`distraction.ts`); `Task`.
- Produces:
  - `MAX_SESSION_MIN = 180`, `MINI_SESSION_MIN = 10`, `EXTEND_MS = 300_000`.
  - `interface PerfMark { epoch: number; perf: number }`; `withLocalPerf(s: SessionState, mark: PerfMark | null): SessionState` — `lastResumePerf = mark.perf` tylko gdy `mark.epoch === s.lastResumeEpoch`, inaczej `null` (brak detekcji skoku dla cudzego znacznika).
  - `pickState(s: SessionState): SessionState` — tylko 8 pól `SessionState` (do `update` w repo, bez `distractions` itd.).
  - `needsPersist(prev: SessionState, next: SessionState): boolean` — `true` gdy różni się `status` lub `clockSuspect` (tyknięcie bez tych zmian nie trafia do bazy).
  - `interface GuardState { hidden: boolean; blurred: boolean; since: number | null }`; `GUARD_IDLE: GuardState`; `guardReduce(g: GuardState, e: AbsenceEvent): { guard: GuardState; ended: Absence | null }` — ta sama semantyka co `collapseAbsences` (start przy pierwszym hidden/blur, koniec, gdy visible **i** focused).
  - `clipAbsence(a: Absence, endedAt: number | null): Absence | null` — przycina do `endedAt`; `null`, gdy zaczęła się po końcu.
  - `countedActiveMin(activeMs: number): number` — `0` poniżej `MIN_COUNTED_MS`, inaczej `Math.round(activeMs / 6000) / 10`.
  - `type PlanVsActual = { kind: 'noEstimate'; actualMin: number } | { kind: 'onPlan' | 'longer' | 'shorter'; plannedMin: number; actualMin: number; ratio: number }` ; `planVsActual(estimateMin: number | undefined, actualMin: number): PlanVsActual` — `ratio = round1(actual/estimate)`; `|actual/estimate − 1| ≤ 0,1` → `onPlan`, > → `longer`, < → `shorter`; `actualMin` zaokrąglone do całych minut do wyświetlenia (`Math.round`).
  - `defaultSessionMin(task: Pick<Task,'estimateMin'> | undefined, sessionMin: number): number` — `estimateMin` przycięty do [1, 180] (zaokrąglony), inaczej `sessionMin`.
  - `isValidSessionMin(n: number): boolean` — całkowite 1–180.
  - `canExtend(s: SessionState): boolean` — nieterminalna i `plannedMs + EXTEND_MS ≤ MAX_SESSION_MIN·60 000`.
- [ ] **Step 1: Testy** (`focus.test.ts`):
  - `withLocalPerf` z `mark.epoch === lastResumeEpoch` → `lastResumePerf === mark.perf`; inny `epoch` → `null`; `mark === null` → `null`.
  - `applyCommand(withLocalPerf(s, mark), { type:'tick', now: start+60_000, perf: mark.perf+60_000 })` → `needsPersist === false`; ten sam z `now` przesuniętym o +10 min przy `perf` +1 min → `clockSuspect: true`, `needsPersist === true`; `now` cofnięte o 5 min → `remainingMs` niezmienione, `clockSuspect: true`, status `running`.
  - `guardReduce`: hidden@0, blur@1000, visible@5000, focus@12000 → jedno `ended = { at:0, durationMs:12000 }` przy ostatnim zdarzeniu, wcześniej `null`.
  - `clipAbsence({at:100, durationMs:1000}, 600)` → `{at:100, durationMs:500}`; `endedAt:50` → `null`; `endedAt:null` → bez zmian.
  - `countedActiveMin(59_999) === 0`; `(60_000) === 1`; `(1_983_000) === 33.1`.
  - `planVsActual(25, 33)` → `{ kind:'longer', ratio:1.3, plannedMin:25, actualMin:33 }`; `(50, 52)` → `onPlan`; `(50, 30)` → `shorter`, `ratio:0.6`; `(undefined, 12)` → `noEstimate`.
  - `defaultSessionMin({ estimateMin: 240 }, 25) === 180`; `({ estimateMin: 0.4 }, 25) === 1`; `(undefined, 25) === 25`.
  - `canExtend` przy `plannedMs = 176 min` → `false`, `175 min` → `true`; przy `completed` → `false`.
- [ ] **Step 2: Test własności** (`focus.property.test.ts`, `await fc.assert`): dla dowolnego ciągu `AbsenceEvent` (rosnące `at`) złożenie `guardReduce` zbiera dokładnie `collapseAbsences(events)`.
- [ ] **Step 3:** Run `npx vitest run src/domain/focus` → FAIL (moduł nie istnieje).
- [ ] **Step 4:** Implementacja w `src/domain/focus.ts`.
- [ ] **Step 5:** Run `npx vitest run src/domain && npm run test:cov` → PASS, `src/domain` ≥ 90%.
- [ ] **Step 6:** Commit „Domena: sesja w rekordzie, strażnik przyrostowy, plan vs fakt”.

---

### Task 2: Repozytorium sesji (start, zapis stanu, koniec w transakcji) i eksport badawczy
**Model:** Opus 5.5

**Files:** Modify `src/data/repositories.ts`, `src/data/repositories.test.ts`; Create `src/data/focusResearch.test.ts`, `src/app/focus/deviceId.ts`.

**Interfaces:**
- Consumes: `startSession` (`session.ts`); `pickState`, `countedActiveMin` (Task 1); `onSessionEnded` (`plant.ts`); `buildResearchExport` (`research.ts`); istniejące `insertIn`, `updateIn`, `contexts`, `isLive`.
- Produces (w `repos.sessions`):
  - `start(input: { taskId?: string; plannedMs: number; deviceId: string }, now: number, perf: number): Promise<{ kind: 'started' | 'existing'; session: FocusSession }>` — transakcja `rw` (`sessions`, `outbox`): `active()` niepuste → `existing` (pierwsza); inaczej `insertIn` z `startSession(...)` + `distractions: []` (+ `taskId`, jeśli podane).
  - `saveState(id: string, state: SessionState, now: number): Promise<FocusSession>` — `update(id, pickState(state))`, ale gdy zapisany rekord jest terminalny → zwraca go bez zapisu (nie wskrzesza zakończonej sesji).
  - `end(id: string, state: SessionState, now: number): Promise<{ session: FocusSession; alreadyEnded: boolean; counted: boolean; plantGrew: boolean }>` — `state.status` musi być `completed|abandoned` (inaczej `TypeError`); jedna transakcja (`sessions`, `tasks`, `plant`, `outbox`): zapisany terminalny → `alreadyEnded: true`, nic nie zapisuje; inaczej zapis stanu; gdy `countedActiveMin(state.accumulatedActiveMs) > 0`: zadanie (żywe) `actualMin += min` (zaokrąglenie do 0,1 po dodaniu), roślina `onSessionEnded(plant, { status, activeMs })` (zapis tylko przy zmianie), `plantGrew = growthPoints wzrósł`.
  - `addDistraction(id: string, d: { at: number; durationMs: number }, now: number): Promise<void>`; `setDistractionReason(id: string, at: number, reason: 'study' | 'other', now: number): Promise<void>` — oba w transakcji odczyt→zapis całej tablicy `distractions`; brak wpisu o `at` → bez zmian.
  - `recent(limit: number): Promise<FocusSession[]>` — `orderBy('startedAt').reverse()`, tylko żywe terminalne, `limit`, potem odwrócone (od najstarszej — wejście `suggestSessionLength`).
- `src/app/focus/deviceId.ts`: `getDeviceId(storage: Pick<Storage,'getItem'|'setItem'>): string` — klucz `rytm.deviceId`, brak → `newId()` i zapis; wyjątek storage (tryb prywatny) → nowe id w pamięci modułu.
- [ ] **Step 1: Testy** (`repositories.test.ts`, fake-indexeddb):
  - `start` dwa razy (`Promise.all`) → jeden rekord, wyniki `started` + `existing` z tym samym id.
  - `start` po `end` poprzedniej → nowa sesja.
  - `end` sesji 33 min z zadaniem `actualMin: 10` → zadanie `actualMin: 43`; roślina `growthPoints + 1`; `counted: true, plantGrew: true`; wpisy outbox dla `sessions`, `tasks`, `plant`.
  - `Promise.all([end(id, completed), end(id, completed)])` → `actualMin` dodane raz, jedno `alreadyEnded: true`.
  - `end` 30 s, `abandoned`, tryb ścisły, `health: 3` → `health: 3`, `actualMin` bez zmian, `counted: false`.
  - `end` 20 min `abandoned` → `actualMin += 20`, w trybie ścisłym `health − 1`, `plantGrew: false`.
  - `end` z zadaniem usuniętym (tombstone) → sesja zapisana, brak `NotFoundError`.
  - `saveState` na zakończonej → rekord bez zmian, brak wpisu outbox.
  - `addDistraction` + `setDistractionReason(at,'study')` → `distractions[0].reason === 'study'`.
  - `recent(10)` przy 12 terminalnych i 1 `running` → 10 najnowszych terminalnych, od najstarszej.
- [ ] **Step 2: Test** `focusResearch.test.ts`: rekord badania (`studyCode` poprawny z `makeStudyCode`, `enrolledAt` dziś, zgoda), zadanie „Zadanie A” z kategorią, `start` → `addDistraction(15 s)` → `setDistractionReason('other')` → `end(completed, 25 min)`; druga sesja 40 s `completed` → `buildResearchExport(...)`: dokładnie jedno zdarzenie `session` z `planned_min: 25`, `active_min: 25`, `distractions: [{ duration_s: 15, reason: 'other' }]`, `clock_suspect: false`, `phase: 'A'`; `JSON.stringify(export)` nie zawiera „Zadanie A”.
- [ ] **Step 3:** Run `npx vitest run src/data` → FAIL.
- [ ] **Step 4:** Implementacja (bez nowej wersji Dexie: indeksy `startedAt`, `status` wystarczają).
- [ ] **Step 5:** Run `npm test` → PASS.
- [ ] **Step 6:** Commit „Dane: start i koniec sesji w transakcji, actualMin, roślina, rozproszenia”.

---

### Task 3: Długi z 1b/1c — `versionchange`, `pageshow`, mignięcie starego dnia
**Model:** Sonnet 5.5

**Files:** Modify `src/app/DataProvider.tsx`, `src/app/DataProvider.test.tsx`, `src/app/useClock.ts`, `src/app/useClock.test.tsx`, `src/screens/ErrorScreen.tsx`, `src/screens/today/TodayView.tsx`, `src/i18n/{pl,en}.ts`; Create `src/app/useKeyedLiveQuery.ts`, `src/app/useKeyedLiveQuery.test.tsx`.

**Interfaces:**
- Produces:
  - `DataProvider`: `db.on('versionchange', () => { db.close(); setPhase('outdated'); return false; })` i `db.on('blocked', () => setBlocked(true))`; faza `'outdated'` → `<ErrorScreen kind="outdated" />` (tytuł `errors.dbOutdatedTitle` „Rytm został zaktualizowany w innej karcie”, treść `errors.dbOutdatedBody` „Odśwież, aby dalej pracować. Trwająca sesja zostanie zachowana.”, przycisk `errors.reload` „Odśwież” → `window.location.reload()`); `blocked` → na ekranie ładowania `errors.dbBlocked`. Subskrypcje zdejmowane w cleanupie (`db.on(...).unsubscribe`).
  - `ErrorScreenProps` += `{ kind: 'outdated' }`.
  - `useClock`: `window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); })` + sprzątanie.
  - `useKeyedLiveQuery<T>(key: string, querier: () => Promise<T>, deps: readonly unknown[]): T | undefined` — wewnątrz `useLiveQuery(async () => ({ key, value: await querier() }), [key, ...deps])`, zwraca `value` tylko gdy `result.key === key`.
  - `TodayView`: `useKeyedLiveQuery(today, …)` zamiast `useLiveQuery`.
- [ ] **Step 1: Testy:**
  - `DataProvider.test.tsx`: wstrzyknięta baza `rytm-test-vc`; druga instancja `new Dexie('rytm-test-vc').version(3).stores({...})` + `open()` → pierwsza pokazuje „Rytm został zaktualizowany w innej karcie” i przycisk „Odśwież”; `db.isOpen() === false`; druga otwiera się bez `blocked`.
  - `useClock.test.tsx`: `vi.setSystemTime` +3 h bez timerów, `window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))` → `nowMin` zaktualizowane; `persisted: false` → bez zmian (jsdom: jeśli brak `PageTransitionEvent`, `Object.assign(new Event('pageshow'), { persisted })`).
  - `useKeyedLiveQuery.test.tsx`: querier zwraca `day` z opóźnieniem (deferred); `rerender` z `key` `'2026-12-19'` → natychmiast `undefined` (nie wynik `'2026-12-18'`), po rozwiązaniu → nowy wynik.
- [ ] **Step 2:** Run `npx vitest run src/app` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `errors.{dbOutdatedTitle,dbOutdatedBody,reload,dbBlocked}`.
- [ ] **Step 4:** Run `npm test` → PASS (testy `TodayView` z 1c bez zmian).
- [ ] **Step 5:** Commit „Aplikacja: versionchange Dexie, pageshow w zegarze, bez mignięcia starego dnia”.

---

### Task 4: Koordynacja kart (`navigator.locks` + BroadcastChannel)
**Model:** Opus 5.5

**Files:** Create `src/app/focus/tabCoordinator.ts`, `src/app/focus/tabCoordinator.test.ts`.

**Interfaces:**
- Produces:
  - `LOCK_NAME = 'rytm-focus-owner'`, `CHANNEL_NAME = 'rytm-focus'`, `TAKEOVER_TIMEOUT_MS = 3000`.
  - `FocusMessageSchema = z.discriminatedUnion('type', [z.object({ type: z.literal('takeover'), from: z.string() }), z.object({ type: z.literal('released'), to: z.string() })])` — wiadomości spoza schematu ignorowane.
  - `interface TabCoordinator { readonly tabId: string; tryAcquire(): Promise<boolean>; takeOver(): Promise<'handoff' | 'stolen'>; release(): void; onLost(cb: () => void): () => void; readonly canTakeOver: boolean; close(): void }`.
  - `createTabCoordinator(deps: { locks: LockManager | undefined; openChannel: ((name: string) => BroadcastChannel) | undefined; tabId: string; setTimeout: typeof setTimeout }): TabCoordinator`.
  - Zachowanie: `tryAcquire` = `locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => lock === null ? false : new Promise(trzymaj do release))`; brak `locks` → `true` (Ruling 5). Właściciel po `takeover` od innej karty: woła słuchaczy `onLost`, zwalnia blokadę, wysyła `released`. `takeOver`: wysyła `takeover`, czeka na blokadę (`request` bez `ifAvailable`, z `AbortSignal`); po `TAKEOVER_TIMEOUT_MS` bez blokady → `request(..., { steal: true })` → `'stolen'`. Utrata przez `steal` (odrzucona obietnica `AbortError` w trzymającym) → `onLost`. `canTakeOver = openChannel !== undefined`.
- [ ] **Step 1: Testy** (`tabCoordinator.test.ts`; fałszywy `LockManager` w pamięci obsługujący `ifAvailable`, `steal`, `signal`; para fałszywych kanałów dzielących szynę):
  - A `tryAcquire() === true`, B `tryAcquire() === false`.
  - B `takeOver()` → A dostaje `onLost`, B rozwiązuje `'handoff'`, A `tryAcquire() === false`.
  - A nie odpowiada (kanał A zamknięty) → po `advanceTimersByTime(3000)` B `'stolen'`, A `onLost`.
  - wiadomość `{ type: 'xyz' }` i `'tekst'` → brak wyjątku i reakcji.
  - `locks: undefined` → `tryAcquire() === true` w obu kartach.
  - `close()` zwalnia blokadę i kanał.
- [ ] **Step 2:** Run `npx vitest run src/app/focus/tabCoordinator.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit „Fokus: jedna karta właścicielem sesji (Web Locks + BroadcastChannel)”.

---

### Task 5: `FocusRuntime` — tyknięcia, koniec czasu, przejęcie, strażnik, tytuł, Wake Lock
**Model:** Opus 5.5

**Files:** Create `src/app/focus/store.ts`, `src/app/focus/FocusRuntime.tsx`, `src/app/focus/FocusRuntime.test.tsx`; Modify `src/app/AppLayout.tsx`, `src/app/format.ts`, `src/app/format.test.ts`, `package.json` (`zustand@^5`).

**Interfaces:**
- Consumes: Task 1 (`withLocalPerf`, `needsPersist`, `guardReduce`, `clipAbsence`, `canExtend`, `EXTEND_MS`, `PerfMark`), Task 2 (`repos.sessions.*`, `getDeviceId`), Task 4 (`createTabCoordinator`); `applyCommand`, `recoverSession`, `remainingMs` (`session.ts`); `useActiveSession`, `useSettings`; Task 6 (`Notifier`, `Chime`) — w tym zadaniu przez interfejsy i atrapy; prawdziwe implementacje podpina Task 6.
- Produces:
  - `formatClock(ms: number): string` w `src/app/format.ts` — Ruling 27: `0 → '00:00'`, `1_500_000 → '25:00'`, `59_001 → '01:00'`, `3_900_000 → '1:05:00'`.
  - `store.ts` (`create` z Zustand): `type FocusRole = 'none' | 'owner' | 'observer' | 'deciding'`; stan `{ role; sessionId: string | null; pendingDistraction: { at: number; durationMs: number } | null; lastEndedId: string | null; announcement: string | null }`; akcje tylko wewnętrzne (`set*`).
  - `useFocusActions(): { start(input: { taskId?: string; plannedMin: number }): Promise<string>; pause(): Promise<void>; resume(): Promise<void>; extend(): Promise<void>; finish(): Promise<void>; abandon(): Promise<void>; takeOver(): Promise<void>; resolveRecovery(choice: 'resume' | 'finish'): Promise<void>; answerDistraction(reason: 'study' | 'other' | null): Promise<void>; unlockAudio(): void }` — każda komenda: `applyCommand(withLocalPerf(record, perfMark), { type, now: Date.now(), perf: performance.now() })` → wynik terminalny → `sessions.end`, inaczej `sessions.saveState`; po zapisie nowego `lastResumeEpoch` → `perfMark = { epoch, perf }`. Komendy no-op, gdy rola ≠ `owner` (oprócz `takeOver`, `resolveRecovery` przy `deciding`). `start`: `unlockAudio()`, `tryAcquire()`, `sessions.start(...)`; `existing` → rola wg Ruling 2.
  - `<FocusRuntime deps?: { coordinator?: TabCoordinator; notifier?: Notifier; chime?: Chime; perf?: () => number } />` (render `null`) w `AppLayout`:
    - Gdy pojawia się aktywna sesja, a rola `none`: `tryAcquire()` → `true` → `recoverSession(record, now, perf)`: terminalny → `sessions.end` (bez powiadomienia, `lastEndedId`); `needsDecision` → rola `deciding` (Ruling 3; `running` liczy dalej); `false` → `observer`.
    - Po `takeOver()` (`handoff` lub `stolen`): `recoverSession` → `needsDecision` z `running` → zapis przebazowanego stanu, rola `owner` bez pytania; z `paused` → `owner` (pauza zostaje).
    - `onLost` → rola `observer`, strażnik i Wake Lock wyłączone.
    - Właściciel + `running`: `setInterval(check, 1000)` + `check` przy `visibilitychange→visible`, `focus`, `pageshow`; `check` = komenda `tick`; `needsPersist` → zapis; terminalny → `sessions.end` → jeśli `!alreadyEnded`: `chime.play()` (gdy `soundOn`), `notifier.sessionEnded(...)` gdy `document.visibilityState === 'hidden'` (Ruling 18), `lastEndedId`.
    - Strażnik (właściciel + `running`): `visibilitychange`, `blur`, `focus` → `guardReduce`; `ended` → `clipAbsence(…, record.endedAt)`; `durationMs > graceSeconds·1000` → `addDistraction`, a jeśli sesja nadal trwa → `pendingDistraction`; koniec sesji czyści `pendingDistraction`.
    - Tytuł: właściciel + aktywna → `${formatClock(remaining)} · Rytm` przy każdym `check`; koniec w tle → `t('focus.titleDone')` do `visible`; brak sesji → tytuł pierwotny.
    - Wake Lock: `navigator.wakeLock?.request('screen')` przy `running` + `visible`, `release()` przy pauzie/końcu/utracie roli; wyjątki połykane.
    - Ogłoszenia (`announcement`): wstrzymano / wznowiono / 1 minuta do końca / koniec.
  - `AppLayout`: `<FocusRuntime />`; brak `NavBar` i dolnego odstępu, gdy `pathname === ROUTES.focus` i `useActiveSession()` niepuste (Ruling 24).
- [ ] **Step 1: Testy** (`format.test.ts`: `formatClock` dla wartości z Interfaces; `FocusRuntime.test.tsx`; fake-indexeddb, `vi.useFakeTimers()`, atrapy koordynatora/notifiera/chime, `perf` sterowany ręcznie, `renderHook(useFocusActions)` w tym samym drzewie):
  - `start({ plannedMin: 25 })` → rekord `running`, rola `owner`; `advanceTimersByTime(25*60_000)` → rekord `completed`, `endedAt === startedAt + 1_500_000`, `chime.play` raz, `notifier.sessionEnded` 0 razy (widoczna).
  - karta ukryta (`visibilityState='hidden'`), systemowy czas +40 min **bez** tyknięć, potem `visibilitychange` → `completed`, `endedAt === startedAt + 25 min` (nie chwila powrotu), `notifier.sessionEnded` dokładnie raz, `accumulatedActiveMs === 1_500_000`.
  - przeładowanie: rekord `running` od 10 min w bazie, `tryAcquire → true` → rola `deciding`; `resolveRecovery('resume')` → `owner`, `remainingMs` = 15 min (czas nie przepadł); rekord `paused` → `deciding`, po `resume` pozostało tyle, ile w chwili pauzy.
  - rekord `running`, czas minął w trakcie zamknięcia → po montażu `completed` bez pytania i bez powiadomienia, `lastEndedId` ustawione.
  - `tryAcquire → false` → `observer`; `pause()` jako obserwator → rekord bez zmian; `takeOver()` (`handoff`) → `owner` bez pytania; `onLost` → `observer`.
  - skok zegara: `vi.setSystemTime(+10 min)` przy `perf` +1 s → po `check` rekord `clockSuspect: true`; cofnięcie zegara o 5 min → `remainingMs` nie rośnie, status `running`.
  - strażnik (`graceSeconds: 10`): hidden 5 s → brak rozproszenia; hidden 30 s → `distractions.length === 1`, `pendingDistraction` ustawione; `answerDistraction('study')` → `reason: 'study'`, `pendingDistraction === null`; nieobecność przez koniec sesji → rozproszenie przycięte do `endedAt`, `pendingDistraction === null`.
  - `pause()` → `announcement` = „Wstrzymano”; Wake Lock atrapa: `request` przy starcie, `release` przy pauzie.
  - `unmount()` → `vi.getTimerCount() === 0`.
- [ ] **Step 2:** Run `npx vitest run src/app/focus/FocusRuntime.test.tsx src/app/format.test.ts` → FAIL.
- [ ] **Step 3:** `npm i zustand@^5`; implementacja.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Fokus: runtime sesji — koniec w tle, przejęcie przez recoverSession, strażnik”.

---

### Task 6: Powiadomienia lokalne, dźwięk i zgoda
**Model:** Sonnet 5.5

**Files:** Create `src/app/focus/notify.ts`, `src/app/focus/notify.test.ts`, `src/app/focus/chime.ts`, `public/notify-sw.js`; Modify `vite.config.ts` (`workbox.importScripts: ['notify-sw.js']`), `eslint.config.*` (globale `serviceworker` dla `public/notify-sw.js`), `src/app/focus/FocusRuntime.tsx` (domyślne `notifier`/`chime`), `src/screens/settings/FocusSection.tsx`, `src/screens/SettingsScreen.test.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Produces:
  - `type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported'`; `notificationPermission(win?: Window): NotifyPermission` (`'Notification' in win` → `Notification.permission`).
  - `requestNotificationPermission(): Promise<NotifyPermission>` — **tylko z obsługi kliknięcia**; wyjątek → `'denied'`; zapisuje `rytm.notify.asked = '1'`.
  - `notifyAsked(storage): boolean`; `markNotifyAsked(storage): void` (wyjątki storage połykane).
  - `isIosBrowserTab(nav: Navigator): boolean` — iOS/iPadOS (`/iPhone|iPad|iPod/` lub `MacIntel` + `maxTouchPoints > 1`) i nie `standalone`.
  - `interface Notifier { sessionEnded(text: { title: string; body: string }): Promise<boolean>; breakEnded(text): Promise<boolean> }`; `createNotifier(deps: { permission: () => NotifyPermission; getRegistration: () => Promise<ServiceWorkerRegistration | undefined>; NotificationCtor: typeof Notification | undefined; lang: () => string }): Notifier` — tylko przy `granted`; `showNotification(title, { body, tag: 'rytm-session-end' | 'rytm-break-end', icon: '/icons/pwa-192x192.png', lang })`, zapasowo konstruktor; wyjątki → `false`.
  - `interface Chime { unlock(): void; play(): void }`; `createChime(AudioCtx: typeof AudioContext | undefined): Chime` — Ruling 26; `play` przed `unlock` → nic.
  - `public/notify-sw.js`: `notificationclick` → `event.notification.close()`; `clients.matchAll({ type: 'window', includeUncontrolled: true })` → pierwsze okno `focus()` + `navigate('/fokus')`, brak → `clients.openWindow('/fokus')`.
  - `FocusSection`: wiersz „Powiadomienia o końcu sesji i przerwy” — `granted` „Włączone”; `default` przycisk „Włącz” (≥ 44 px) → `requestNotificationPermission`; `denied` „Zablokowane w przeglądarce — możesz je włączyć w ustawieniach strony”; `unsupported` + iOS → „Na iPhonie powiadomienia działają po dodaniu Rytmu do ekranu głównego”; zawsze drobny dopisek `settings.focus.notifyLimit` „Przychodzą, gdy Rytm jest otwarty (także w tle). Na iPhonie — po powrocie do aplikacji.”
- [ ] **Step 1: Testy** (`notify.test.ts`):
  - `permission: 'granted'`, rejestracja-atrapa → `sessionEnded` woła `showNotification` z `tag: 'rytm-session-end'`, zwraca `true`; `'default'`/`'denied'` → nie woła, `false`.
  - brak rejestracji → konstruktor-atrapa wywołany; konstruktor rzuca → `false` bez wyjątku.
  - `requestNotificationPermission` z `Notification.requestPermission` rzucającym → `'denied'`, `notifyAsked === true`.
  - `isIosBrowserTab`: UA iPhone + `standalone:false` → `true`; `standalone:true` → `false`; Android → `false`.
  - `createChime(undefined).play()` → bez wyjątku; z atrapą `AudioContext`: `play` przed `unlock` → `createOscillator` nie wołane, po `unlock` → wołane 2 razy.
  - `SettingsScreen.test.tsx`: `Notification.permission='default'` → przycisk „Włącz”; klik → `requestPermission` wołane w obsłudze kliknięcia; `'denied'` → tekst „Zablokowane w przeglądarce”; brak `Notification` + UA iPhone → tekst o ekranie głównym.
- [ ] **Step 2:** Run `npx vitest run src/app/focus/notify.test.ts src/screens/SettingsScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `notify.{sessionEndTitle,sessionEndBody,breakEndTitle,breakEndBody}`, `settings.focus.{notify,notifyOn,notifyEnable,notifyDenied,notifyIos,notifyUnsupported,notifyLimit}`.
- [ ] **Step 4:** Run `npm run build` → `dist/sw.js` zawiera `importScripts("notify-sw.js")`; `npm test` → PASS.
- [ ] **Step 5:** Commit „Fokus: lokalne powiadomienia i dźwięk na koniec, zgoda z ustawień”.

---

### Task 7: Ekran ustawienia sesji (wybór zadania i długości)
**Model:** Sonnet 5.5

**Files:** Create `src/screens/focus/FocusSetup.tsx`, `src/screens/focus/FocusSetup.test.tsx`; Modify `src/screens/FocusScreen.tsx`, `src/app/routes.ts`, `src/app/routes.test.ts`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: `FocusSearchSchema`, `parseSearch`; `defaultSessionMin`, `isValidSessionMin`, `MINI_SESSION_MIN` (Task 1); `suggestSessionLength` (`personalization.ts`), `repos.sessions.recent(10)` (Task 2); `repos.tasks.byDay(today)`, `useClock`; `useFocusActions().start` (Task 5); `categoryName` (`src/screens/today/categoryName.ts`).
- Produces:
  - `FocusSearchSchema` += `sesja: z.string().min(1).optional().catch(undefined)`; `focusSummaryHref(sessionId: string): string` → `/fokus?sesja=<id>`.
  - `FocusScreen` (wybór widoku, kolejność): `?sesja=` z rekordem terminalnym → `FocusSummary` (Task 9); aktywna sesja → `FocusSessionView` (Task 8); przerwa trwa → `BreakView` (Task 9); inaczej `FocusSetup`. Do czasu Task 8/9 brakujące widoki = `EmptyState`.
  - `<FocusSetup taskId?: string changeTime: boolean />`: nagłówek „Fokus” (`font-display text-h1`); „Zadanie” — `RadioGroup` z niezrobionymi zadaniami dnia (`byDay(today)`, tytuł + „Kategoria · 25 min”) i opcją „Bez zadania”; zaznaczone wg `taskId` (nieistniejące/zrobione → „Bez zadania”, Ruling 14); pod zaznaczonym zadaniem „Pierwszy krok: …”, jeśli jest. „Długość” — `ToggleGroup` wg Ruling 15 + `input type=number` dla „Własna” (błąd zakresu: „Od 1 do 180 minut”, Start `disabled`). Podpowiedź długości: `suggestSessionLength(recent, wybrana)` ≠ `null` → „Ostatnio sesje często kończyły się wcześniej. Spróbować {n} min?” z „Użyj {n} min” i „Nie teraz” (ukrywa do odmontowania). Przycisk „Start” (`bg-field text-on-field rounded-button`, h-14) → `start(...)`; fokus na „Start” po załadowaniu, a przy `changeTime` na grupie długości.
- [ ] **Step 1: Testy** (`FocusSetup.test.tsx` + `routes.test.ts`):
  - `parseSearch(FocusSearchSchema, new URLSearchParams('sesja=abc')).sesja === 'abc'`; `focusSummaryHref('a b') === '/fokus?sesja=a%20b'`.
  - `/fokus?zadanie=<id>` (zadanie 50 min) → radio zadania `checked`, chip „Szacunek · 50 min” wciśnięty, `document.activeElement` = „Start”.
  - `&czas=zmien` → fokus w grupie długości.
  - `?zadanie=nieznane` → „Bez zadania” zaznaczone, brak komunikatu błędu.
  - „Własna” 0 i 181 → komunikat zakresu, Start `disabled`; 45 → Start aktywny.
  - 5 z 10 ostatnich sesji porzuconych < 60% (25 min) → podpowiedź „Spróbować 20 min?”; „Użyj 20 min” → wybrana „Własna” 20; rekord badania w fazie A → podpowiedź nadal widoczna.
  - Start → rekord `running` z `taskId`, `plannedMs: 50*60_000`.
- [ ] **Step 2:** Run `npx vitest run src/screens/focus src/app/routes.test.ts` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `focus.setup.{title,task,noTask,firstStep,length,lengthDefault,lengthMini,lengthEstimate,lengthCustom,customRange,suggestLength,useLength,notNow,start}`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Fokus: wybór zadania i długości, link z Dziś, sugestia długości sesji”.

---

### Task 8: Sesja pełnoekranowa (timer, pauza, +5 min, zakończenie, pytania, obserwator)
**Model:** Sonnet 5.5

**Files:** Create `src/screens/focus/FocusSessionView.tsx`, `TimerRing.tsx`, `EndDialog.tsx`, `DistractionPrompt.tsx`, `RecoveryPrompt.tsx`, `ObserverPanel.tsx`, `ActiveSessionBanner.tsx`, `src/screens/focus/FocusSessionView.test.tsx`; Modify `src/app/AppLayout.tsx`, `src/screens/today/NowCard.tsx`, `src/screens/today/TodayView.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: store, `useFocusActions`, `formatClock` (Task 5); `activeMs`, `remainingMs`; `canExtend` (Task 1); `PlantRing`, `plantStage`; `addMinutesToTime`, `wallMinutes`; `useActiveSession`, `useSettings`.
- Produces:
  - `useNow(intervalMs: number, active: boolean): number` (w `FocusSessionView.tsx` lub `src/app/useNow.ts`) — `setInterval` 250 ms tylko gdy `active` i karta widoczna.
  - `<FocusSessionView session: FocusSession />` na `bg-field text-on-field min-h-dvh`, odstępy 26/24/22 (design): okruszek „Fokus / {kategoria} / 09:30–10:20” (godziny: start sesji w `settings.timeZone` + `plannedMs`); tytuł zadania (`font-display text-title`) lub „Sesja bez zadania”; `TimerRing` (SVG, łuk postępu `activeMs/plannedMs`, roślina `PlantRing stage size="card"` w `bg-field-blob`, `aria-hidden`); zegar `role="timer" aria-live="off"`, `font-display tabular-nums`, `text-[length:min(var(--text-timer),21vw)]`; „z 50:00”; „Etap 3 z 5 · Roślina rośnie, gdy kończysz sesje”; tabela „Pierwszy krok”, gdy jest; przyciski (h-13 = 52 px, `flex-wrap`): „Pauza”/„Wznów” (`bg-on-field text-ink rounded-button-lg`), „+5 min” (obrys `border-on-field`, `disabled` gdy `!canExtend`), link-przycisk „Zakończ”; paused → etykieta „Wstrzymano” nad zegarem; stopka „Rytm nie przeszkodzi do {HH:mm}” (Ruling 22; przy pauzie ukryta); region `aria-live="polite"` z `announcement`.
  - `<EndDialog>` (`AlertDialog`) — Ruling 16: przed końcem „Skończyć wcześniej?” z „Skończone”, „Przerywam”, „Wróć”; aktywne < 1 min → dopisek „Sesja krótsza niż minuta nie będzie liczona.”
  - `<DistractionPrompt>` — nieblokująca karta (tekst bez form rodzajowych): „Nie było Cię {n} min. To było do nauki/zadania?” z „Tak”, „Nie”, „Pomiń” (`answerDistraction('study' | 'other' | null)`).
  - `<RecoveryPrompt>` (rola `deciding`) — „Sesja nadal trwa. Wznowić?” (dla `paused`: „Sesja jest wstrzymana.”) + „Wznów” / „Zakończ”; klik odblokowuje dźwięk.
  - `<ObserverPanel>` (rola `observer`) — zegar tylko do odczytu + „Sesja trwa w innej karcie” + „Przejmij tutaj” (gdy `canTakeOver`), bez przycisków sterujących.
  - `<ActiveSessionBanner>` w `AppLayout` poza `/fokus`: „Sesja trwa · zostało {n} min” (`useClock`) / „Sesja wstrzymana” + link „Wróć” (≥ 44 px); po `lastEndedId` → „Sesja zakończona · Zobacz podsumowanie” (`focusSummaryHref`).
  - `NowCard`: prop `activeSession: FocusSession | null`; gdy `activeSession.taskId === task.id` → link „Wróć do sesji” do `/fokus` zamiast „Start fokusu”; inna aktywna sesja → „Start fokusu” prowadzi do `/fokus` (pokaże trwającą).
  - Spokój: `calmView` lub `prefers-reduced-motion` → łuk bez `transition`, bez animacji (`motion-reduce:transition-none` + warunek `calmView`).
- [ ] **Step 1: Testy** (`FocusSessionView.test.tsx`, fake timers, store ustawiony bezpośrednio):
  - właściciel, `running` 25 min, +7 min 46 s → tekst `role="timer"` = „17:14”; brak `NavBar` (`queryByRole('navigation', { name: 'Główna nawigacja' }) === null`) na `/fokus`.
  - „Pauza” → widoczne „Wstrzymano” i przycisk „Wznów”; `advanceTimersByTime(60_000)` → zegar bez zmian.
  - „+5 min” → „z 30:00”; przy `plannedMs = 176 min` przycisk `disabled`.
  - „Zakończ” → dialog; „Przerywam” → rekord `abandoned`; drugi przypadek „Skończone” → `completed`; < 1 min → tekst o nieliczeniu.
  - `pendingDistraction` → karta z „Tak/Nie/Pomiń”; „Tak” → `reason: 'study'`.
  - rola `observer` → brak „Pauza”, jest „Przejmij tutaj”; `canTakeOver: false` → brak przycisku.
  - rola `deciding` → „Wznów” i „Zakończ”.
  - `/` z aktywną sesją → baner „Sesja trwa · zostało 18 min” z linkiem do `/fokus`; NowCard zadania sesji → „Wróć do sesji”.
- [ ] **Step 2:** Run `npx vitest run src/screens/focus` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `focus.session.{crumb,noTask,of,stage,growHint,firstStep,pause,resume,paused,extend,end,quiet,announcePaused,announceResumed,announceOneMinute,announceDone}`, `focus.end.{title,body,done,abandon,back,tooShort}`, `focus.distraction.{text,yes,no,skip}`, `focus.recovery.{running,paused,resume,end}`, `focus.observer.{text,takeOver}`, `focus.banner.{running,paused,ended,back,summary}`, `focus.titleDone`, `today.backToSession`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS; zrzut 390 px porównany z `F-Fokus.png` i 360 px × xlarge bez poziomego przewijania zapisane w `.superpowers/`.
- [ ] **Step 5:** Commit „Fokus: sesja pełnoekranowa, pauza, +5 min, zakończenie, strażnik w UI, obserwator”.

---

### Task 9: Podsumowanie plan vs fakt, przerwa, zgoda na powiadomienia
**Model:** Sonnet 5.5

**Files:** Create `src/screens/focus/FocusSummary.tsx`, `NotifyOptIn.tsx`, `BreakView.tsx`, `src/app/focus/breakTimer.ts`, `src/screens/focus/FocusSummary.test.tsx`; Modify `src/app/focus/FocusRuntime.tsx` (koniec przerwy), `src/screens/FocusScreen.tsx` (przejście na `?sesja=` po `lastEndedId`, gdy ekran Fokus jest otwarty — `navigate(..., { replace: true })`), `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: `planVsActual`, `countedActiveMin` (Task 1); `suggestEstimate`, `completedHistory(10_000)`; `suggestionHidden` (`src/domain/estimate.ts`); `repos.tasks.update`; `notifyAsked`, `requestNotificationPermission`, `notificationPermission` (Task 6); `Notifier`, `Chime` (Task 5/6); `settings.breakMin`.
- Produces:
  - `breakTimer.ts`: `startBreak(storage, now: number, breakMin: number): number` (zapis `{ endsAt }` pod `rytm.break`), `readBreak(storage, now): { endsAt: number } | null` (Zod; przeterminowana → `null` i usunięcie), `clearBreak(storage)`. `FocusRuntime` sprawdza `readBreak` w tym samym `check` (co 1 s) → koniec: `chime.play()`, `notifier.breakEnded` gdy ukryta (`tag` zapobiega dublom), `clearBreak`.
  - `<FocusSummary session: FocusSession />` (z nawigacją, na papierze, jedna zielona plama = karta wyniku): nagłówek „Sesja zakończona” / dla `abandoned` „Sesja przerwana — to też się liczy”; tytuł zadania; gdy `!counted` (< 1 min) — tylko „Za krótka, by się liczyć. Nic się nie stało.” i przycisk „Wróć do planu dnia”.
    - z zadaniem i `estimateMin`: „Zaplanowano {plannedMin} min” / „Faktycznie {actualMin} min” (+ „do tej pory”, gdy zadanie niezrobione); poza fazą A zdanie wg `planVsActual.kind`: `longer` „Ten blok zajął {ratio}× więcej niż plan.”, `shorter` „Poszło szybciej niż plan ({ratio}×).”, `onPlan` „Zgodnie z planem.”; poza fazą A sugestia `suggestEstimate(estimateMin, history, categoryId)`: `suggest` → „Przy takich zadaniach zwykle potrzebujesz ok. {n} min.” + objaśnienie „Sugestia wynika z mediany Twoich ostatnich 10 ukończonych zadań. To podpowiedź, nie ocena.”; `accurate` → „Twoje szacunki są trafne”. Ruling 12–13.
    - bez zadania/szacunku: „Skupienie: {n} min”.
    - rozproszenia: „{n} przerw w skupieniu” (liczba mnoga przez `pluralKey`), bez oceny; roślina: `status === 'completed' && accumulatedActiveMs ≥ MIN_GROWTH_SESSION_MS` → „Roślina urosła” (wyliczalne z rekordu, więc przeżywa przeładowanie).
    - akcje: „Zadanie zrobione” (gdy zadanie niezrobione; `update({ done: true, doneAt: now })`, potem znika), „Przerwa {breakMin} min” (tylko `completed`; gest → `chime.unlock()`, `startBreak`), „Następny blok” → `/`.
    - `<NotifyOptIn>` pod wynikiem, gdy `completed && counted && !notifyAsked() && permission === 'default'` (Ruling 20): „Dać znać, gdy sesja lub przerwa się skończy? Tylko wtedy — nigdy w trakcie.” + „Włącz powiadomienia” / „Nie teraz” (oba ustawiają `asked`).
  - `<BreakView endsAt />` — na papierze: „Przerwa” + zegar `formatClock(endsAt − now)` + „Pomiń przerwę” (`clearBreak`) i „Start kolejnej sesji” (do `FocusSetup`); „Przerwa jest sugestią, nie przymusem.”
- [ ] **Step 1: Testy** (`FocusSummary.test.tsx`; fake-indexeddb, 3 ukończone zadania w historii z k = 1,4):
  - zadanie `estimateMin: 25`, `actualMin: 33` po sesji → „Zaplanowano 25 min”, „Faktycznie 33 min”, „1,3× więcej niż plan”, „ok. 35 min” (25 × 1,4 = 35).
  - ten sam przy rekordzie badania w fazie A → liczby widoczne, brak „więcej niż plan” i „ok. 35 min”.
  - sesja 40 s → „Za krótka, by się liczyć”, brak „Faktycznie”, brak karty powiadomień.
  - sesja bez zadania 20 min → „Skupienie: 20 min”.
  - „Zadanie zrobione” → rekord `done: true`, `doneAt` liczba; przycisk znika.
  - `Notification.permission='default'`, `asked` brak → karta; „Nie teraz” → karta znika, `localStorage['rytm.notify.asked'] === '1'`; ponowny render → brak karty; `'denied'` → brak karty.
  - `abandoned` → brak „Przerwa 5 min”; `completed` → „Przerwa 5 min” → `BreakView` z „05:00”; `advanceTimersByTime(5*60_000)` → `chime.play` raz, przerwa zniknęła.
  - `readBreak` z uszkodzonym JSON → `null` bez wyjątku.
- [ ] **Step 2:** Run `npx vitest run src/screens/focus/FocusSummary.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja + klucze `focus.summary.{done,abandoned,planned,actual,soFar,longer,shorter,onPlan,suggestion,suggestionWhy,accurate,focusOnly,tooShort,distractions.{one,few,many,other},plantGrew,markDone,break,next,backToPlan}`, `focus.notifyOptIn.{text,enable,later}`, `focus.break.{title,skip,nextSession,hint}`.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Fokus: podsumowanie plan vs fakt, przerwa, prośba o powiadomienia”.

---

### Task 10: E2E Fokus, dwie karty, aktualizacja bazy, axe i dokumentacja
**Model:** Sonnet 5.5

**Files:** Create `e2e/focus.spec.ts`; Modify `docs/superpowers/plans/2026-12-18-roadmap.md`, `docs/superpowers/specs/2026-12-18-rytm-design.md` (nowa §20 „Uwagi z etapu 1d”), `CLAUDE.md`, `docs/manual-checklist.md` (utwórz, jeśli brak).

- [ ] **Step 1: Testy** w `e2e/focus.spec.ts` (`locale:'pl-PL'`, `timezoneId:'Europe/Warsaw'`, `context.clock.install({ time: new Date('2026-12-18T09:00:00+01:00') })` — zegar kontekstu, wspólny dla kart; helper `addTask` jak w `today.spec.ts`):
  - *UC sesji*: „Zadanie A”, 25 min, 09:00 → „Start fokusu” → `/fokus?zadanie=…`, fokus na „Start” → Start → brak nawigacji, zegar „25:00”; `clock.runFor('10:00')` → „15:00”; Pauza → `runFor('05:00')` → „15:00”, „Wstrzymano”; Wznów; „+5 min” → „z 30:00”; `runFor('20:00')` → URL `?sesja=`, „Zaplanowano 25 min”, „Faktycznie 30 min”, „1,2× więcej niż plan”.
  - *przeładowanie*: start 25 min, `runFor('05:00')`, `page.reload()` → „Sesja nadal trwa. Wznowić?” → Wznów → zegar „20:00” (± 1 s).
  - *dwie karty*: karta A startuje; karta B `/fokus` → „Sesja trwa w innej karcie” → „Przejmij tutaj” → B ma „Pauza”, A pokazuje „Sesja trwa w innej karcie”; B „Zakończ” → „Skończone” → obie karty pokazują podsumowanie lub ustawienie (bez drugiej sesji); w bazie (`page.evaluate` przez `indexedDB`) jedna sesja `completed`.
  - *< 1 min*: Start → `runFor('00:30')` → Zakończ → „Skończone” → „Za krótka, by się liczyć”.
  - *powiadomienia*: `context.grantPermissions(['notifications'])` nie wywołane przed pytaniem; po pierwszej ukończonej sesji karta „Dać znać…” → `grantPermissions` + „Włącz powiadomienia” → Ustawienia › Fokus pokazują „Włączone”.
  - *versionchange*: druga karta `page.evaluate(() => new Promise(r => { const q = indexedDB.open('rytm', 999); q.onsuccess = () => { q.result.close(); r(null); }; }))` → pierwsza karta „Rytm został zaktualizowany w innej karcie” + „Odśwież”.
  - *axe*: 0 naruszeń `wcag2a`, `wcag2aa` na ustawieniu sesji, sesji (running i paused, z otwartym dialogiem „Zakończ”) i podsumowaniu.
  - *360 px, xlarge*: sesja z `plannedMs` 65 min (zegar „1:05:00”) i podsumowanie bez poziomego przewijania (`scrollWidth <= 360`).
- [ ] **Step 2:** Run `npm run build && npx playwright test e2e/focus.spec.ts e2e/today.spec.ts e2e/shell.spec.ts` → PASS (brak WebKit/Firefox lokalnie → chromium i Pixel 7, zapisz w raporcie; WebKit bez `navigator.locks` w starszych wersjach → test dwóch kart oznaczony `test.skip` z powodem tylko, jeśli API brak).
- [ ] **Step 3:** Commit „E2E: sesja fokusu, przeładowanie, dwie karty, aktualizacja bazy, axe”.
- [ ] **Step 4:** Dokumentacja: roadmapa 1d zrobione; spec §20 (krótko: Rulings 1, 3, 10, 12–13, 17, 20–21, 25); `CLAUDE.md` jedna linia o `FocusRuntime` w `AppLayout`, `?sesja=`, `deviceId` w `localStorage`; `docs/manual-checklist.md` — iPhone (PWA z ekranu głównego): koniec sesji po powrocie z tła, Wake Lock, brak `Notification` w karcie Safari; Android Chrome: powiadomienie przy zablokowanym ekranie, klik otwiera `/fokus`. Commit „Docs: etap 1d”.
- [ ] **Step 5:** Fast-forward `etap-1d` → `main`, `git push origin main etap-1d`.
