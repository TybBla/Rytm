# Projekt licencjacki: aplikacja webowa (PWA) wspierająca planowanie dnia i skupienie

Praca licencjacka, Uniwersytet Gdański, Wydział Zarządzania, kierunek Informatyka i ekonometria (specjalność Aplikacje Informatyczne w Biznesie). Typ: projekt + pilotaż. Promotor: dane w Notion (obszary: systemy klient/serwer, badania akceptacji i adopcji oprogramowania, modele AI w aplikacjach). Rozmowa po polsku.

## Źródło prawdy
Główna notatka Notion „Licencjat v2 – Prokrastynacja i harmonogram dnia: projekt i implementacja aplikacji webowej" (https://app.notion.com/p/439dc09f3931812c9792cd46614eb92a) i jej podstrony: wymagania UG/WZ, materiały z UG, spis treści, analiza wymagań i projekt systemu, wygląd aplikacji, rynek i biznes, technologia i AI, literatura (2 strony), prawo i ryzyka. Przeczytaj je najpierw. Surowe raporty z researchu są w `docs/research/`. Przy rozbieżnościach wygrywa nowszy dokument UG i podstrony Notion nad starszą notatką.

## Reguły pracy
- Odpowiadaj zwięźle, bez owijania. Podawaj tylko zmienione fragmenty kodu lub pełne funkcje.
- TypeScript strict, **nigdy `any`** (używaj `unknown`, type guards, Zod).
- Przed kodem przemyśl przypadki brzegowe (zegar, uśpienie karty, wiele kart, utrata danych, puste stany).
- Nie podawaj danych osobowych użytkownika ani uczestników pilotażu usługom zewnętrznym i narzędziom AI.
- Źródła: bez Wikipedii. Każde źródło sprawdzone w Crossref/PubMed/oficjalnej stronie. ✔ = rekord zgodny, ✔✔ = przeczytany abstrakt; liczby sprawdzać w pełnym tekście.
- Użycie AI w pracy (tekst) tylko po zgodzie promotora, z przypisem (prompt, link do konwersacji). Kod z AI i dokumentowanie go: do uzgodnienia z promotorem; prowadź rejestr użycia AI (narzędzie, cel, data).
- Nie zwracaj uwagi na terminy i czas wykonania; skup się na kolejności zadań. Potwierdzaj z użytkownikiem decyzje, które zmieniają zakres.
- „git" w wiadomościach użytkownika bywa potwierdzeniem, nie prośbą o GitHub.

## Decyzje projektowe
- PWA, mobile-first, local-first, bez kont i chmury, bez reklam, subskrypcji i zakupów w aplikacji. Dane w IndexedDB, eksport/import JSON.
- Oś dnia: **lista blokowa** (karta „Teraz" + następne bloki), siatka godzinowa opcjonalnie później. Makiety: `docs/mockups/`.
- Nawigacja: Dziś / Plan / Notatki / Ja. Tryb skupienia pełnoekranowy, bez powiadomień w trakcie.
- Rdzeń naukowy: współczynnik realizmu (r = actual/estimate, odrzucić poza [0,2; 5], k = mediana z ostatnich N=10 (min. 5), sugestia = zaokrąglenie do 5 min); pole „pierwszy krok" (intencje wdrożeniowe).
- Timer ze znaczników czasu (`Date.now()`), nie z liczby tyknięć; stan w IndexedDB; `navigator.locks` + BroadcastChannel.
- Pet/roślina: bez kary domyślnie; „tryb ścisły" opcjonalny z wyjściem awaryjnym; streak z naprawą.
- Moduł AI (Gemini): opcjonalny, poza MVP i poza pilotażem, domyślnie wyłączony, BYOK. Darmowy plan Gemini nie nadaje się do aplikacji dla użytkowników z EOG (warunki Google).
- Pilotaż: ≤10 osób, układ A/B (2 dni bez sugestii, potem z sugestią), SUS + logi + wywiad, dane pseudonimizowane, zgoda uczestników.
- Stos: React 19, Vite, TypeScript strict, Dexie, Zustand, vite-plugin-pwa/Workbox, unified/remark, CodeMirror 6 (lazy), Chart.js (lazy), Vitest, Playwright, fast-check, Cloudflare Pages.
- Struktura pracy: wg szablonu UG (wstęp, rozdział narzędziowy, rozdział projektowy, zakończenie, literatura, spis rysunków i tabel); rozdział empiryczny (pilotaż) do uzgodnienia.

## Wymogi UG (skrót)
Min. 15 pozycji naukowych (w tym 3 obcojęzyczne, bez stron www), >25 stron, Times New Roman 12, interlinia 1,5, marginesy 2,5 cm (wewn. 3,5 cm), przypisy z numerem strony, oświadczenia o samodzielności i AI w eUczelni, JSA. Szczegóły w Notion.

## Otwarte pytania
Nazwa produktu (roboczo „Rytm"), kategorie zadań, ankiety wbudowane w aplikację, styl cytowań (Harvard vs przypisy dolne), dopuszczalność klasyków starszych niż 10 lat, dokumentowanie kodu z AI, czy pilotaż wymaga potwierdzenia promotora w sprawie etyki, zakres modułu AI.
