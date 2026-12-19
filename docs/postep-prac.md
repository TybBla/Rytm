# Rytm — postęp prac (stan na 19.12.2026, wieczór)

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
| **1e** | **Notatki: TipTap, `[[linki]]`, backlinki, eksport MD/HTML, druk + animacje zakładek** | **w toku** (gałąź `etap-1e`) |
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

## 3. Co zrobiono w etapie 1e (gałąź `etap-1e`, 15 commitów ponad main)

| Zadanie | Co powstało | Jak sprawdzone |
|---|---|---|
| T1 Model dokumentu | `src/domain/noteDoc.ts`: biała lista węzłów i znaczników (`normalizeDoc`), wyciąganie linków, tekst do wyszukiwania, limity głębokości i pracy (ochrona przed złośliwym importem) | testy właściwościowe, przegląd z poprawkami |
| T2 Markdown i wyszukiwanie | `noteMarkdown.ts` (eksport MD, nazwy plików), `noteSearch.ts` (wyszukiwanie bez polskich znaków, lista, podpowiedzi `[[`); licznik linków w eksporcie badawczym liczy tylko żywe notatki | testy, przegląd |
| T3 Repozytorium notatek | zapis z kontrolą wersji (CAS), kopia konfliktowa zamiast cichego nadpisania, przywracanie po usunięciu, notatka z sesji | testy + testy NFR, przegląd z poprawkami |
| T4 Autozapis | zapis 800 ms po pisaniu (maks. 5 s), szkic awaryjny w localStorage przy chowaniu i zamykaniu karty, blokada notatki między kartami, zapis przed aktualizacją bazy, obsługa klawiatur z kompozycją (IME) | 2 rundy poprawek: usunięta ścieżka, w której starszy nieudany zapis nadpisywał nowszy szkic; szkic przy wyjściu z notatki |
| T5 Trasy i lista | `/notatki/:id`, `/notatki/:id/druk`, lista z wyszukiwaniem i filtrem statusu; edytor i druk ładowane leniwie; błąd ładowania offline nie zabija sesji Fokus | przegląd z poprawką |
| T12 Animacje zakładek | przejście 220 ms po kliknięciu zakładki, przesuwanie palcem do sąsiedniej (próg 30% szerokości albo szybki ruch), wyłączone w dialogach, polach tekstowych, podczas sesji Fokus i na szerokim ekranie; bez animacji przy „ograniczonym ruchu” | przegląd (zatwierdzony) + runda drobnych poprawek |

Stan testów: 1091/1091 Vitest, typecheck i lint czyste, e2e Chromium 24/24.

Rozmiar startowego kodu: 900,79 kB przy limicie 916 kB. Notatki i Ustawienia ładują się dopiero po wejściu w zakładkę.

## 4. Gdzie jestem teraz

**Task 6 — TipTap**: zależności, schemat zgodny z białą listą z T1, znaczniki, callout, link `[[…]]`, filtr wklejania z Worda i WWW, reguła ESLint pilnująca, żeby edytor nie trafił do kodu startowego, paleta kolorów notatek.

Agent został przerwany przez limit użycia, zanim cokolwiek zacommitował (drzewo robocze jest czyste). Wznawiam go od tego miejsca.

## 5. Co zostało

**Etap 1e:**
- T6 TipTap (w toku)
- T7 Ekran edytora: wczytanie, autozapis (używa T4), tryb tylko do odczytu w drugiej karcie, backlinki, usuwanie z cofnięciem
- T8 Paski narzędzi, menu `/`, wyszukiwarka `[[`
- T9 Eksport Markdown/HTML i widok druku
- T10 Wejścia „Nowa notatka z tego zadania/sesji”
- T11 E2E (w tym przesuwanie palcem), NFR1 (50 ms), axe, dokumentacja, CLAUDE.md
- Przegląd końcowy całej gałęzi, poprawki, scalenie do main

**Etap 1f:** Statystyki (Recharts), roślina, podsumowanie tygodnia, NFR1, Lighthouse, dalszy podział kodu, odłożone drobiazgi z dzienników.

**Do Twojej decyzji (lub promotora):**
- Ruling 3: kolory tekstu, zakreślaczy i calloutów są dobrane pod kontrast AA, ale nikt jeszcze nie ocenił ich wizualnie. Pokażę zrzuty po T8.
- Ruling 29: „liczba linków” w eksporcie badawczym liczy tylko żywe notatki. Trzeba to zapisać w metodologii.
- Ruling 10 (1d, potwierdzony przez Ciebie): przerwane sesje od 1 minuty liczą się do czasu faktycznego. To też trzeba opisać w metodologii.
- Ruling 19: pominąłem filtr „Do powtórki” z makiety, bo nie ma go w specyfikacji.
- Do ręcznego sprawdzenia w Safari i Firefoksie: animacje zakładek i przesuwanie palcem (testowane tylko w Chromium).
