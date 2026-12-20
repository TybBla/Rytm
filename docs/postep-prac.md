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
| **1e** | **Notatki: TipTap, `[[linki]]`, backlinki, eksport MD/HTML, druk + animacje zakładek** | zadania T1–T12 zrobione na gałęzi `etap-1e`; czeka przegląd końcowy i scalenie |
| 1f | Statystyki, roślina, podsumowanie tygodnia; NFR1, axe, Lighthouse, code-splitting | do zrobienia |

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

Stan: Vitest 1209/1209, e2e (Chromium + Pixel 7) 72 przeszło, typecheck i lint czyste. Główny chunk 911,21 kB przy limicie 916 kB; Notatki, Ustawienia, edytor i druk ładują się dopiero po wejściu w zakładkę. Firefox i WebKit nie były uruchamiane lokalnie.

Pomiar NFR1 (500 notatek po 10 linków, Chromium, czas w stronie):

| Operacja | Wynik | Budżet |
|---|---|---|
| lista: 500 wierszy od nawigacji | ≈ 0,63–0,66 s | 1,5 s |
| wyszukiwanie od ostatniego znaku | ≈ 0,21 s (z debounce 150 ms) | 0,3 s |
| otwarcie notatki z 10 linkami | ≈ 0,09–0,11 s | 1,5 s |

## 4. Gdzie jestem teraz

Wszystkie zadania etapu 1e (T1–T12) są zrobione i zacommitowane na gałęzi `etap-1e`. Zostały: przegląd końcowy całej gałęzi, jedna fala poprawek z odłożonych drobiazgów i scalenie do `main`.

## 5. Co zostało

**Etap 1e:** przegląd końcowy, fala poprawek (m.in. `hourCycle h23`, klucz `taskSheet.newNoteError`, `TaskSheet` gubi niezapisane zmiany formularza przy „Nowa notatka z tego zadania”, drobiazgi z testów FocusSummary), fast-forward do `main` i push.

**Etap 1f:** Statystyki (Recharts), roślina, podsumowanie tygodnia, Lighthouse, dalszy podział kodu, odłożone drobiazgi z dzienników.

**Do Twojej decyzji (lub promotora):**
- Ruling 3: kolory tekstu, zakreślaczy i calloutów są dobrane pod kontrast AA, ale nikt jeszcze nie ocenił ich wizualnie. Zrzuty pasków narzędzi pokazałem po T8; paleta nadal czeka na Twoją ocenę wizualną.
- Ruling 29: „liczba linków” w eksporcie badawczym liczy tylko żywe notatki. Trzeba to zapisać w metodologii.
- Ruling 10 (1d, potwierdzony przez Ciebie): przerwane sesje od 1 minuty liczą się do czasu faktycznego. To też trzeba opisać w metodologii.
- Ruling 19: pominąłem filtr „Do powtórki” z makiety, bo nie ma go w specyfikacji.
- Do ręcznego sprawdzenia w Safari i Firefoksie: animacje zakładek i przesuwanie palcem (testowane tylko w Chromium); lista w `docs/manual-checklist.md` (Notatki 1e).
