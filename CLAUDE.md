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
Pełny projekt: `docs/superpowers/specs/2026-12-18-rytm-design.md` (zatwierdzony; §17 = uwagi z etapu 1a). Plany: `docs/superpowers/plans/` (roadmapa: etapy 0, 1a–1f, 2–6).
- PWA, mobile-first, local-first z **opcjonalnym kontem** (sync telefon↔komputer). Bez reklam, subskrypcji i zakupów. Budżet 0 zł, bez własnej domeny (pages.dev/workers.dev). Dane w IndexedDB (Dexie), eksport/import JSON (import zastępuje dane).
- Konta: Supabase (EU/Frankfurt), e-mail + hasło i Google; maile przez Gmail SMTP (hasło aplikacji tylko w panelu Supabase, nigdy w repo).
- Sync: outbox w Dexie, LWW per pole (`fieldClock`), tombstony (`deletedAt`) 90 dni, kopia konfliktu dla notatek, jedna aktywna sesja na konto. Id tekstowe (UUIDv7), stałe id: `category-study/work/reading`, singletony `settings`/`plant`/`research`; w Postgresie PK (owner_id, id).
- Oś dnia: **lista blokowa** (karta „Teraz" + następne bloki). Makiety: `docs/mockups/`. Design: wariant 2 „Ogród o świcie”, tokeny i zasady w `docs/design/` (ciemny motyw później, na bazie jasnego).
- Nawigacja (wariant B): Dziś (przełącznik Dziś|Tydzień, Terminy; „Do przeniesienia" jest w widoku Tydzień, nad paskiem dni) / Fokus / Notatki / Statystyki / Ustawienia. Tryb skupienia pełnoekranowy, bez powiadomień w trakcie.
- Kategorie domyślne: Nauka, Praca, Czytanie (edytowalne, opcjonalne przy zadaniu).
- Rdzeń naukowy: współczynnik realizmu r = actual/estimate, odrzucić poza [0,2; 5], k = mediana z ostatnich 10, **min. 3 próbki**, najpierw kategoria, potem globalnie; sugestia zaokrąglona do 5 min; |k−1| ≤ 0,1 → „trafnie". Pole „pierwszy krok" (intencje wdrożeniowe).
- Personalizacja: sugestia szacunku, współczynnik per kategoria, sugestia długości sesji, podsumowanie tygodnia. Sesje < 1 min nie liczą się.
- Timer ze znaczników czasu (`Date.now()` źródłem prawdy, `performance.now()` do wykrywania skoków → `clockSuspect`); każde przejęcie sesji przez `recoverSession`; `navigator.locks` + BroadcastChannel.
- Roślina: 5 etapów, bez kary domyślnie, „tryb ścisły" opcjonalny, streak z 1 naprawą na tydzień ISO.
- Powiadomienia: lokalne (koniec sesji/przerwy) w etapie 1, Web Push w etapie 6. Eksport do kalendarza: ICS.
- AI: Cloudflare Workers AI przez Worker-proxy (Whisper + LLM): „rozbij zadanie na kroki" i „plan dnia z głosu/tekstu" z podglądem przed zapisem. Domyślnie wyłączone, wymaga konta i zgody (przetwarzanie nie gwarantowane w EOG), automatycznie wyłączone w trybie badania.
- Tryb badania (pilotaż ≤10 osób, studenci i dorośli; aplikacja ogólna): kod badania 8 znaków ze znakiem kontrolnym, faza A (dni 1–2, sugestie ukryte, ale liczone i logowane) / B (dni 3–7) / koniec, SUS w dniach 6–7. Dane przez konto (`research_events`, token uczestnika) albo plik. Eksport bez wolnego tekstu i dat, `event_id` = hash FNV-1a-64. Zgoda uczestników.
- Stos: React 19, Vite 8, TypeScript 6 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), React Router 7 (parametry przez Zod), Zustand + `useLiveQuery`, Dexie 4, Tailwind 4 + shadcn/ui, vite-plugin-pwa (`registerType: 'prompt'`, bez pytania o aktualizację w trakcie sesji), TipTap 3 (JSON; eksport HTML/Markdown, druk/PDF), Recharts, date-fns 4 + @date-fns/tz, Zod 4, i18next PL+EN, Cloudflare Pages.
- Powłoka (1b): trasy `/`, `/fokus`, `/notatki`, `/statystyki`, `/ustawienia` (inne → 404); alias importów `@/` → `src/`; tokeny motywu tylko w `src/styles/theme.css` (źródło prawdy); etykiety nawigacji mają stałe 13 px (bez skali tekstu).
- Dziś/Tydzień (1c): „dziś” zawsze z `useClock(settings.timeZone)` (odświeża się na granicy minuty, przy `visibilitychange` i focusie, więc ekran sam przechodzi przez północ); nagłówek w wariancie 1 (pigułka Dziś|Tydzień po lewej, roślina z pierścieniem po prawej); bloki zadań białe z kolorową plakietką godziny; widok w URL (`?widok=dzis|tydzien`); link do Fokusu `?zadanie=<id>[&czas=zmien]` (czyta 1d); wybrany dzień tygodnia i arkusz to stan lokalny; cofnięcie odhaczenia przez 5 s; sugestia szacunku ukryta w fazie A badania (`suggestedMin` zapisywane mimo to).
- Fokus (1d): `FocusRuntime` zamontowany w `AppLayout` (sesja trwa także poza `/fokus`, blokada karty `navigator.locks` + BroadcastChannel); podsumowanie pod `/fokus?sesja=<id>`; `deviceId` w `localStorage['rytm.deviceId']` (nie synchronizowany); przerwa w `localStorage['rytm.break']`; sesje < 1 min nie liczą się; `versionchange` Dexie zamyka bazę i pokazuje „Odśwież”.
- Notatki (1e): trasy `/notatki`, `/notatki/:id` (`?nowa=1` = szkic bez rekordu) i `/notatki/:id/druk`; autozapis 800 ms (maks. 5 s) + szkic `localStorage['rytm.noteDraft.<id>']`, jedna karta edytuje (`rytm-note:<id>`); TipTap/ProseMirror/DOMPurify tylko w `src/screens/notes/{editor,export}/**`, `NoteEditorScreen`, `NotePrintScreen` (ESLint `no-restricted-imports`); leniwe chunki: Notatki, Ustawienia, edytor, druk (główny ≤ 895 kB od 1f, bez `ProseMirror`); przejścia zakładek i przesuwanie palcem (`useTabSwipe`, szczegóły w spec §21).
- Statystyki (1f): `/statystyki?tydzien=YYYY-MM-DD` (poniedziałek ISO, strefa ustawień); liczby z `buildWeekStats` (`src/domain/stats.ts`); Recharts tylko w `src/screens/stats/charts/**` (ESLint + `npm run check:bundle`); leniwe: Statystyki, Fokus (prefetch), Notatki, Ustawienia, edytor, druk; główny chunk ≤ 895 kB, precache ≤ 2,75 MB; faza A ukrywa trafność i współczynniki; tryb ścisły w Ustawieniach › Fokus (wyłączenie przywraca zdrowie); Lighthouse CI (`npm run lhci`), NFR1 (`npm run e2e:nfr`) i zrzuty wizualne (`npm run e2e:visual:update`, tylko Linux); definicje zmiennych w metodologii §7.9.
- Kod: `src/domain` czysta logika (bez React, Dexie, DOM, `Date.now`; czas przekazywany parametrem), `src/data` schematy/repozytoria/backup.
- Testy proporcjonalnie (~¼ pracy, nie priorytet): Vitest, fast-check 5 (zawsze `await fc.assert`), fake-indexeddb, Testing Library, Playwright (+`page.clock`), axe, pgTAP, Lighthouse CI; Stryker ręcznie na domenie. Pokrycie `src/domain` ≥ 90%.
- Proces: superpowers (brainstorming → writing-plans → subagent-driven-development), praca na gałęzi etapu, potem fast-forward do `main` i push (bez PR). Modele: Opus do architektury/domeny/przeglądów końcowych, Sonnet do UI/e2e, Haiku do prac mechanicznych.
- Struktura pracy: wg szablonu UG (wstęp, rozdział narzędziowy, rozdział projektowy, zakończenie, literatura, spis rysunków i tabel); rozdział empiryczny (pilotaż) do uzgodnienia.

## Wymogi UG (skrót)
Min. 15 pozycji naukowych (w tym 3 obcojęzyczne, bez stron www), >25 stron, Times New Roman 12, interlinia 1,5, marginesy 2,5 cm (wewn. 3,5 cm), przypisy z numerem strony, oświadczenia o samodzielności i AI w eUczelni, JSA. Szczegóły w Notion.

## Otwarte pytania
Nazwa produktu (roboczo „Rytm"), urządzenia do testów ręcznych, ankiety wbudowane w aplikację, styl cytowań (Harvard vs przypisy dolne), dopuszczalność klasyków starszych niż 10 lat, dokumentowanie kodu z AI, czy pilotaż wymaga potwierdzenia promotora w sprawie etyki.
