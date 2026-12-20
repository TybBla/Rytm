# Rytm — postęp prac (stan na 20.12.2026)

## 1. Plan pracy

Kolejność etapów pochodzi z `docs/superpowers/plans/2026-12-18-roadmap.md`, a całościowy projekt jest w `docs/superpowers/specs/2026-12-18-rytm-design.md`.

| Etap | Zakres | Stan |
|---|---|---|
| 0 | Projekt i makiety (warianty ekranów) | zrobione |
| 1a | Szkielet repo, domena, warstwa danych (Dexie, Zod) | zrobione, na main |
| 1b | Powłoka: router, i18n PL/EN, PWA, tokeny, nawigacja, Ustawienia | zrobione, na main |
| 1c | Dziś / Tydzień, Terminy, dodawanie zadań | zrobione, na main |
| 1d | Fokus: sesja, blokada kart, powiadomienia, podsumowanie | zrobione, na main |
| Dziś v1 | Przeprojektowanie Dziś (wariant 1, białe bloki, kolorowe godziny) | zrobione, na main (0d3ebe3) |
| **1e** | **Notatki: TipTap, `[[linki]]`, backlinki, eksport MD/HTML, druk + animacje zakładek** | zrobione, na main (przegląd końcowy + fala poprawek) |
| 1f | Statystyki, roślina, podsumowanie tygodnia; NFR1, axe, Lighthouse, code-splitting | zrobione, scalone do `main` |

## 2. Jak pracuję

Każdy etap przechodzi przez te kroki:

1. **Plan etapu.** Plan powstaje w `docs/superpowers/plans/…`. Zawiera zadania, dokładne wartości, ograniczenia globalne i „Rulingi”, czyli decyzje podjęte bez Ciebie wraz z uzasadnieniem i kosztem pomyłki.
2. **Gałąź etapu.** Prace idą na gałęzi `etap-1x`, którą regularnie wypycham na GitHub.
3. **Zadanie po zadaniu.** Każde zadanie robi osobny agent-implementer. Sonnet dostaje zadania mechaniczne, Opus zadania trudne, np. współbieżność albo edytor. Implementer pisze kod i testy, potem commituje.
4. **Przegląd każdego zadania.** Osobny agent-recenzent sprawdza zgodność ze specyfikacją i jakość, a szczególnie ścieżki utraty danych. Znalezione błędy wracają do implementera w rundach poprawek. Po każdej rundzie jest krótki ponowny przegląd.
5. **Przegląd końcowy.** Na koniec etapu Opus przegląda całą gałąź. Potem jest jedna fala poprawek, ponowny przegląd, fast-forward do `main` i push.
6. **Testy.** W każdym zadaniu działają Vitest (jednostkowe, właściwościowe przez fast-check, jsdom), typecheck i lint, a e2e (Playwright + axe) w zadaniach UI. Testy są ważne, ale nie są celem samym w sobie.
7. **Dziennik.** Lokalny dziennik etapu (`.superpowers/sdd/…/progress.md`, poza repo) zapisuje commity, decyzje i odłożone drobiazgi.

## 3. Co zrobiono w etapie 1e (gałąź `etap-1e`)

| Zadanie | Co powstało | Jak sprawdzone |
|---|---|---|
| T1 Model dokumentu | `src/domain/noteDoc.ts`: biała lista węzłów i znaczników (`normalizeDoc`), wyciąganie linków, tekst do wyszukiwania, limity głębokości i pracy (ochrona przed złośliwym importem) | testy właściwościowe, przegląd z poprawkami |
| T2 Markdown i wyszukiwanie | `noteMarkdown.ts` (eksport MD, nazwy plików), `noteSearch.ts` (wyszukiwanie bez polskich znaków, lista, podpowiedzi `[[`); licznik linków w eksporcie badawczym liczy tylko żywe notatki | testy, przegląd |
| T3 Repozytorium notatek | zapis z kontrolą wersji (CAS), kopia konfliktowa zamiast cichego nadpisania, przywracanie po usunięciu, notatka z sesji | testy + testy NFR, przegląd z poprawkami |
| T4 Autozapis | zapis 800 ms po pisaniu (maks. 5 s), szkic awaryjny w localStorage przy chowaniu i zamykaniu karty, blokada notatki między kartami, zapis przed aktualizacją bazy, obsługa klawiatur z kompozycją (IME) | 2 rundy poprawek: usunięta ścieżka, w której starszy nieudany zapis nadpisywał nowszy szkic; szkic przy wyjściu z notatki |
| T5 Trasy i lista | `/notatki/:id`, `/notatki/:id/druk`, lista z wyszukiwaniem i filtrem statusu; edytor i druk ładowane leniwie; błąd ładowania offline nie zabija sesji Fokus | przegląd z poprawką |
| T6 TipTap | zależności, schemat zgodny z białą listą z T1, znaczniki, callout, link `[[…]]`, filtr wklejania, reguła ESLint trzymająca edytor poza głównym chunkiem, paleta kolorów | testy, przegląd z poprawkami |
| T7 Ekran edytora | wczytanie, autozapis, odczyt w drugiej karcie z „Edytuj tutaj”, backlinki, usuwanie z cofnięciem, stan błędu | testy, przegląd z poprawkami |
| T8 Paski i menu | pływający pasek, pasek nad klawiaturą, menu `/`, wyszukiwarka `[[`, martwe linki | testy, przegląd z poprawkami |
| T9 Eksport i druk | Markdown, HTML (DOMPurify), widok druku `/notatki/:id/druk` | testy, przegląd z poprawkami |
| T10 Wejścia | „Nowa notatka z tej sesji” i „…z tego zadania” | testy, przegląd |
| T11 E2E i dokumentacja | `e2e/notes.spec.ts` (autozapis, zamknięcie w oknie debounce, cofanie, IME, linki, wklejka, dwie karty, aktualizacja bazy, eksport, druk, NFR1, telefon, axe, 360 px, przesuwanie palcem), poprawione dwa niestabilne testy Fokusu, dokumentacja | Vitest, typecheck, lint, build, e2e (Chromium + Pixel 7) |
| T12 Animacje zakładek | przejście 220 ms po kliknięciu zakładki, przesuwanie palcem do sąsiedniej (próg 30% szerokości albo szybki ruch), wyłączone w dialogach, polach tekstowych, podczas sesji Fokus i na szerokim ekranie; bez animacji przy „ograniczonym ruchu” | przegląd (zatwierdzony) + runda drobnych poprawek |

Stan: Vitest 1209/1209, e2e (Chromium + Pixel 7) 72 przeszło, typecheck i lint czyste. Główny chunk 911,21 kB przy limicie 916 kB (1e); Notatki, Ustawienia, edytor i druk ładują się dopiero po wejściu w zakładkę. Firefox i WebKit nie były uruchamiane lokalnie.

Pomiar NFR1 (500 notatek po 10 linków, Chromium, czas w stronie):

| Operacja | Wynik | Budżet |
|---|---|---|
| lista: 500 wierszy od nawigacji | ≈ 0,63–0,66 s | 1,5 s |
| wyszukiwanie od ostatniego znaku | ≈ 0,21 s (z debounce 150 ms) | 0,3 s |
| otwarcie notatki z 10 linkami | ≈ 0,09–0,11 s | 1,5 s |

## 4. Gdzie jestem teraz

Etap 1e jest skończony i scalony do `main`.

Etap 1f jest skończony i scalony do `main` (przegląd końcowy Opus: gotowe po 2 poprawkach; fala poprawek przejrzana i zatwierdzona). Plan: `docs/superpowers/plans/2026-12-20-etap-1f-statystyki.md` (12 zadań, 31 rulingów).

| Zadanie | Co powstało | Stan |
|---|---|---|
| T1 Domena statystyk | statystyki tygodnia, trafność szacunków, współczynnik per kategoria, postęp rośliny; pokrycie domeny 99,6% | gotowe |
| T2 Podział kodu | leniwe Statystyki i Fokus (prefetch), granica Recharts w ESLint, `npm run check:bundle` | gotowe po poprawkach |
| T3 Ekran Statystyk | `/statystyki?tydzien=…`, nawigacja tygodni, minuty skupienia, sesje, podsumowanie tygodnia | gotowe po poprawkach |
| T4 Wykresy | słupki minut i trafność w Recharts, ukryta tabela dla czytników | gotowe po poprawkach |
| T5 Współczynniki | współczynnik per kategoria, skala SVG, słowo „trafnie” zgodne z liczbą | gotowe |
| T6 Roślina | `PlantArt` (5 etapów + „Zaniedbana”), panel w Statystykach, tryb ścisły w Ustawieniach | gotowe (z uwagami) |
| T7 Odłożone drobiazgi | `plannedFor` w arkuszu zadania, wspólne `toCompletedEstimates`, druk pustej notatki, Prettier w CI, straż tokenów, stabilne testy czasu | gotowe |
| T8 NFR1 | 1000 zadań / 1500 sesji / 500 notatek, dławienie CPU ×4, mediana wyszukiwania | gotowe |
| T9 E2E i axe | Statystyki, faza A, tryb ścisły, offline, manifest i SW, axe na wszystkich ekranach i stanach Fokusu | gotowe po poprawkach |
| T10 Lighthouse CI | `lighthouserc.cjs`, `npm run lhci`, krok w workflow | gotowe |
| T11 Zrzuty wizualne | projekt Playwright `visual` (390 px), wzorce tylko z Linuksa, krok CI nieblokujący | gotowe (z uwagami) |
| T12 Dokumentacja | metodologia §7.9, spec §22, `CLAUDE.md`, roadmapa, checklista, ten plik | gotowe |

Stan: Vitest 1414, e2e (Chromium + Pixel 7) 104 przeszło, 20 pominiętych; Firefox i WebKit tylko w CI. Główny chunk 893,37 kB (limit 895), Statystyki 447,85 kB (450), edytor 504,38 kB (520), precache 2718 kB (limit podniesiony z 2,7 do 2,75 MB, bo Recharts musi być w precache dla offline). Lighthouse lokalnie: dostępność 1, best-practices 1, wydajność 0,83–0,92 (próg 0,8), CLS 0; wynik to najlepszy z 3 przebiegów, nie mediana. CI działa tylko na push do `main` i PR, więc pierwszy prawdziwy przebieg Lighthouse CI, zrzutów i NFR będzie po scaleniu.

Pomiar NFR1 w 1f (Chromium, czas w stronie; budżet w nawiasie):

| Operacja | Wynik |
|---|---|
| Dziś | ≈ 0,22–0,28 s (1,5 s) |
| Tydzień | ≈ 0,10 s (0,5 s) |
| Statystyki na zimno | ≈ 0,65 s (1,5 s) |
| Poprzedni tydzień | ≈ 0,26 s (0,5 s) |
| lista notatek | ≈ 0,56 s (1,5 s) |
| wyszukiwanie (mediana z 5) | ≈ 0,16 s (0,3 s) |
| otwarcie notatki | ≈ 0,10 s (1,5 s) |
| CPU ×4: lista notatek / Statystyki | ≈ 1,6–1,7 s / ≈ 1,5–1,6 s (3 s) |

### Pierwszy przebieg CI po scaleniu 1f

Krok Playwright na GitHubie: 63 błędy, prawie wszystkie w Firefoksie (lokalnie nieuruchamiany do tej pory). Przyczyny i poprawki:
- **Błąd aplikacji (Firefox):** start czekał na `navigator.storage.persist()`, a Firefox pyta o zgodę i obietnica potrafi się nie rozstrzygnąć → pusty ekran ładowania także u użytkowników. Teraz prośba idzie w tle (`DataProvider`), test regresji w Vitest.
- **Ograniczenia narzędzi:** gesty przez CDP tylko w Chromium (WebKit/Firefox pominięte), syntetyczna wklejka nie działa w Firefoksie (pominięta tam).
- **Niestabilne testy:** prośba o powiadomienia zależała od stanu zgody przeglądarki headless (teraz atrapa `Notification` w teście); w skanach axe toast „gotowa offline” z SW pojawiał się w trakcie animacji (bloki axe bez SW; offline sprawdza `shell.spec`).
- CI zapisuje `test-results/` jako artefakt `e2e-results` przy błędzie.
Lokalnie: Firefox 50/50 (12 pominiętych), Chromium całość zielona.
Dodatkowo przejęcie sesji w dwóch kartach pcha sztuczny zegar (niestabilne w Firefoksie na runnerze). **CI na `main` zielone w całości** (run 50653342771): Playwright w 4 przeglądarkach, zrzuty wizualne, NFR1, Lighthouse CI. Etap 1f zamknięty; następny: plan etapu 2.

## 5. Co zostało

**Etap 1f:** zrobione. Następny krok: plan etapu 2 (zaczyna od odchudzenia głównego chunka).

**Decyzje 1f do Twojej oceny:** Ruling 1 (porzucone sesje ≥ 1 min liczą się do minut skupienia; opisane w metodologii §7.9), Ruling 10 (w fazie A ukryte trafność i współczynniki; metodologia §7.9), Ruling 3 (tylko widok tygodnia, bez miesiąca), Rulingi 9 i 22 (bez „Najlepszego dnia” i delty +12%), Ruling 24 (grafika rośliny do oceny wizualnej), Ruling 13 (jasne słupki mają kontrast < 3:1, wartości są w tekście i tabeli), Ruling 20 (wyłączenie trybu ścisłego przywraca pełne zdrowie rośliny).

**Do Twojej decyzji (lub promotora):**
- Kolor kropki „Czytanie” na skali współczynnika (#b08a3e z makiety) ma kontrast ok. 2,85:1; kropka ma etykietę tekstową, ale kolor czeka na decyzję.
- Opadanie liści w stanie „Zaniedbana” jest słabo widoczne; do oceny, czy wzmocnić.
- Ocena rysunku rośliny (Ruling 24), zrzuty w `docs/mockups/1f-roslina/`.
- W zainstalowanej PWA na iOS nie ma linku wyjścia z trwającej sesji Fokus (zweryfikowane w kodzie: `FocusSessionView` bez linku i `navigate`, `AppLayout` ukrywa `NavBar` w trybie immersyjnym).
- „Dzień aktywny” ujednolicony po przeglądzie końcowym 1f: seria i „dni z sesją” liczą sesje `completed` i `abandoned` ≥ 1 min (`isCountedSession`, zgodnie z Rulingiem 1 z 1d); roślina rośnie nadal tylko z `completed` ≥ 10 min. Koszt: seria w nagłówku Dziś jest łagodniejsza; autor może to cofnąć.
- Plan etapu 2 zaczyna się od audytu głównego chunka: zapas ok. 1,6 kB (893,37/895 kB), Statystyki ok. 2,2 kB (447,85/450). Widok „Miesiąc” nie zmieści się w budżecie Statystyk bez oszczędności.
- CI działa tylko po scaleniu do `main` albo na PR. Pierwszy przebieg Lighthouse (perf) lub NFR na runnerze GitHuba może wyjść czerwony; jeśli przyczyną jest wolny runner, te kroki przechodzą na `continue-on-error` decyzją (Ruling), a progi zostają.
- Budżet precache podniesiony do 2,75 MB (Recharts w precache dla offline).
- Pomiary w CI (Lighthouse, zrzuty, NFR) pojawią się dopiero po scaleniu; zrzuty wizualne mają krok nieblokujący, do czasu pierwszego stabilnego przebiegu.
- Ruling 3 (1e): kolory tekstu, zakreślaczy i calloutów są dobrane pod kontrast AA, ale nikt jeszcze nie ocenił ich wizualnie. Zrzuty pasków narzędzi pokazałem po T8; paleta nadal czeka na Twoją ocenę wizualną.
- Ruling 29 (1e): „liczba linków” w eksporcie badawczym liczy tylko żywe notatki; zapisane w metodologii §7.9.
- Ruling 10 (1d, potwierdzony przez Ciebie): przerwane sesje od 1 minuty liczą się do czasu faktycznego; zapisane w metodologii §7.9.
- Ruling 19: pominąłem filtr „Do powtórki” z makiety, bo nie ma go w specyfikacji.
- Do ręcznego sprawdzenia w Safari i Firefoksie: animacje zakładek i przesuwanie palcem (testowane tylko w Chromium); lista w `docs/manual-checklist.md` (Notatki 1e).
