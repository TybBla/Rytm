# Rytm — dokument projektowy (design)

Stan: 2026-12-18. Ustalone w rozmowie z autorem; uzupełnia i **zastępuje tam, gdzie się różni** notatki Notion (rozdział 5, „Jak ma wyglądać”, „Technologia”) i `CLAUDE.md`. Zmiany względem Notion są oznaczone **[ZMIANA]**. Decyzje podjęte przez projektanta (nie przez autora) oznaczone **[decyzja projektanta]**.

## 1. Cel i uzasadnienie

Rytm to PWA wspierająca planowanie dnia i skupienie: pętla *zaplanuj → skup się → zapisz wnioski*, z feedbackiem „plan vs fakt” (współczynnik realizmu) i polem „pierwszy krok”. Jest przedmiotem pracy licencjackiej (projekt + implementacja + pilotaż) i ma wyglądać profesjonalnie w CV/portfolio.

- **[ZMIANA] Grupa docelowa: ogólna** (studenci i dorośli, także nietechniczni), nie tylko studenci. Konsekwencja dla pracy: tytuł bez „studentów” — do uzgodnienia z promotorem.
- Personalizacja: aplikacja uczy się z danych konkretnej osoby (sekcja 7).

### Cele
- Działająca, dopracowana PWA mobile-first (telefon + komputer), offline, instalowalna.
- Rzetelne dane do pytań badawczych PB1–PB3 z pilotażu.
- Kod obronny technicznie: TypeScript strict, testy proporcjonalne do ryzyka, CI.

### Nie-cele (pierwsza wersja)
Obrazki/załączniki w notatkach, scalanie notatek na żywo (CRDT), subskrybowany kalendarz, siatka godzinowa, graf notatek, LoFi/szum, powtórki rozłożone, logowanie Apple, aplikacje sklepowe.

### Anty-cele (porażka, nawet jeśli działa)
Kary i zawstydzanie domyślnie, dark patterns, reklamy/subskrypcje/IAP, utrata pracy użytkownika (timer, notatki, konflikty sync), wysyłanie danych do AI bez wyraźnej zgody, dane uczestników pilotażu w AI, wymuszone konto, testy zajmujące większość pracy.

## 2. Ograniczenia

- Koszt utrzymania: **0 zł** (darmowe plany usług), **bez własnej domeny** — adres na subdomenie Cloudflare (`*.pages.dev` / `*.workers.dev`).
- Dane w UE (RODO art. 5 ust. 1 lit. c, art. 25). Repo publiczne: żadnych danych osobowych (promotor, uczestnicy) w repo i commitach.
- TypeScript strict, **zakaz `any`** (wymuszony linterem), `as` tylko z komentarzem uzasadniającym.
- Aplikacja w pełni działa **bez konta i bez sieci** (po pierwszym załadowaniu).
- Ograniczenia przeglądarek (zweryfikowane w Notion „Technologia”): throttling ukrytych kart w Chrome (~1 min), Wake Lock w iOS PWA od 18.4, Web Push w iOS tylko z ekranu głównego, Safari kasuje dane po 7 dniach bez interakcji (poza PWA z ekranu głównego).

## 3. Podejścia rozważone (kluczowe decyzje „jak”)

| Obszar | Rozważone | Wybór autora | Dlaczego |
|---|---|---|---|
| Model danych | local-only / local-first + opcjonalne konto / cloud-first | **local-first + opcjonalne konto [ZMIANA]** | sync telefon↔komputer, profesjonalny wygląd, zachowana prywatność i offline |
| Backend | Supabase / Cloudflare Workers+D1 / Firebase / PocketBase / Dexie Cloud | **Supabase (region UE)** | darmowy, auth gotowy, Postgres+RLS (CV), sync jako własna praca do opisania |
| Framework | React / Svelte / Vue | **React 19** | ekosystem, CV |
| Router | TanStack / React Router | **React Router 7** | wybór autora; parametry walidowane Zodem |
| Edytor notatek | CodeMirror (Markdown) / TipTap (WYSIWYG) / textarea | **TipTap 3 [ZMIANA]** | nietechniczni użytkownicy, bogate formatowanie klikane |
| Wykresy | Chart.js / Recharts / SVG | **Recharts [ZMIANA]** | SVG stylowany Tailwindem, testowalny w DOM |
| AI | Gemini / WebLLM / Chrome built-in / Mistral / Workers AI | **Cloudflare Workers AI [ZMIANA]** | darmowy limit, polski, klucz na serwerze, telefon OK |
| Konflikty sync | LWW / kopia konfliktowa / CRDT | **pole-LWW + kopia konfliktowa dla notatek** | zero utraty pracy, umiarkowana złożoność |

## 4. Stos technologiczny (zamknięty)

| Warstwa | Wybór |
|---|---|
| Język | TypeScript strict (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| UI | React 19, Vite |
| Routing | React Router 7 (tryb SPA / data router); parametry i search params walidowane Zod |
| Stan | Zustand (stan UI, timer-view), `dexie-react-hooks` `useLiveQuery` (dane trwałe — jedno źródło prawdy) |
| Lokalna baza | Dexie 4 (IndexedDB), wersjonowane migracje |
| Style | Tailwind 4 + shadcn/ui (Radix pod spodem); tokeny design systemu — **ustalane w osobnym etapie (sekcja 13)** |
| PWA | vite-plugin-pwa (Workbox), `registerType: 'prompt'` |
| Notatki | TipTap 3, dokument jako JSON; eksport Markdown (stratny) i HTML; druk/PDF przez widok do druku + `window.print()` |
| Wykresy | Recharts (lazy) + ukryta tabela dla czytników ekranu |
| Daty | date-fns 4 (locale pl/en), dzień = lokalna strefa |
| Walidacja | Zod 4 — wszystko, co z zewnątrz (import, serwer, URL, AI, eksport badawczy) |
| i18n | i18next + react-i18next, **PL i EN od startu [ZMIANA]**, typowane klucze, pluralizacja PL |
| Backend | Supabase: Auth (e-mail+hasło, Google), Postgres + RLS, region UE (Frankfurt); e-maile auth przez SMTP Gmaila (osobne konto Gmail projektu, hasło aplikacji, limit ~500/dzień) — bez własnej domeny |
| AI | Cloudflare Worker (proxy) → Workers AI: Whisper (mowa→tekst) + model LLM (tekst→struktura); weryfikacja JWT Supabase w Workerze |
| Hosting | Cloudflare (Workers static assets lub Pages — wg aktualnej rekomendacji Cloudflare), CSP przez `_headers` |
| Jakość | ESLint + typescript-eslint strict-type-checked, Prettier |
| Testy | Vitest, fast-check, fake-indexeddb, Testing Library, Playwright (+ `page.clock`), @axe-core/playwright, pgTAP (Supabase CLI), Lighthouse CI, Stryker (domena, ręcznie) |
| CI | GitHub Actions: typecheck → lint → unit/integration → build → e2e (Chromium, Firefox, WebKit) |
| Repo | `github.com/TybBla/Rytm`, gałąź `main`, push bezpośrednio na `main` |

## 5. Produkt: ekrany i nawigacja

**[ZMIANA] Nawigacja (wariant B):** dolny pasek (mobile) / boczny (≥ 840 px), 5 pozycji, ikona + etykieta:

1. **Dziś** — przełącznik u góry **Dziś | Tydzień**. Dziś: karta „Teraz” + max 2 kolejne bloki, „Pokaż wszystkie”, FAB „+”. Tydzień: pasek dni, bloki, sekcja „Terminy” (zaliczenia, egzaminy, terminy), „Przesuń na jutro”.
2. **Fokus** — wybór zadania / „bez zadania”, długość (25 / 10 Mini / własna), start. Sama sesja = pełny ekran bez nawigacji.
3. **Notatki** — lista, wyszukiwarka, filtr statusu (Nasiono/Krzew/Drzewo), edytor TipTap, backlinki.
4. **Statystyki** — tydzień: minuty skupienia/dzień, ukończone/porzucone sesje, trafność szacunków w czasie, współczynniki per kategoria, roślina, podsumowanie tygodnia.
5. **Ustawienia** — konto (opcjonalne), język, motyw, **widok listy** (Bloki — domyślnie / Oś czasu), **rozmiar tekstu** (Normalny / Duży / Bardzo duży), długości sesji/przerw, karencja, tryb ścisły, kategorie, dźwięk, powiadomienia, eksport/import/druk, tryb badawczy, AI (wł./wył.), usuń dane, prywatność.

Zasady UX (z Notion „Jak ma wyglądać”, bez zmian): start w ≤ 2 dotknięciach, bez konta i onboardingu (≤ 1 ekran), puste stany z jednym przyciskiem, łagodny ton, stan nigdy tylko kolorem, cele dotykowe ≥ 44 px, `prefers-reduced-motion` + „Spokojny widok”, cofnięcie odhaczenia przez 5 s, kopia zapasowa widoczna.

### Dodawanie zadania (bottom sheet)
Pole tytułu (autofocus); chipy: czas (15/25/45/60/własny), data (Dziś/Jutro/Wybierz), godzina (opcjonalna), kategoria (opcjonalna), pierwszy krok (opcjonalny), „Rozbij na kroki (AI)” gdy AI włączone. Sugestia szacunku pokazywana obok, wybór użytkownika; zapisujemy szacunek, sugestię i decyzję.

### Notatki — zakres formatowania
Pogrubienie, kursywa, podkreślenie, przekreślenie, kolor tekstu (~8, kontrast AA w obu motywach), zakreślacz (~6), H1–H3, listy (punkt., numer., zadania), cytat, linia, wyrównanie, callout z emoji i kolorem, tabela, blok kodu, link www, `[[notatka]]` (wyszukiwarka po `[[` i przycisk), menu `/`, pływający pasek przy zaznaczeniu, pasek nad klawiaturą na mobile, cofnij/ponów, „Nowa notatka z tego zadania/sesji”. Bez obrazków.

## 6. Model danych (lokalny, Dexie; odwzorowany w Postgres)

Wszystkie rekordy synchronizowane mają: `id: string` (UUID v7), `createdAt`, `updatedAt` (epoch ms), `deletedAt?: number` (tombstone), `fieldClock: Record<string, number>` (znacznik czasu zmiany każdego pola — do LWW per pole), `ownerId?: string` (gdy zalogowany).

```ts
type NoteStatus = 'seedling' | 'shrub' | 'tree';
type SessionStatus = 'running' | 'paused' | 'completed' | 'abandoned';

interface Category { id; name; color; icon; isDefault: boolean } // domyślne: Nauka, Praca, Czytanie
interface Task {
  id; title; firstStep?: string; categoryId?: string;
  plannedFor?: string;         // YYYY-MM-DD (lokalnie)
  plannedStart?: string;       // HH:mm (opcjonalnie)
  estimateInitialMin?: number;   // pierwszy szacunek użytkownika (przed sugestią) — do PB2
  estimateMin?: number;          // szacunek końcowy (po decyzji)
  suggestedMin?: number;
  suggestionDecision?: 'accepted' | 'rejected' | 'none';
  actualMin: number; done: boolean; doneAt?: number;
  steps?: { id: string; text: string; done: boolean; source: 'user' | 'ai' }[];
  source: 'user' | 'ai';
}
interface Deadline { id; title; date: string; categoryId?: string }       // [NOWE] sekcja „Terminy”
interface FocusSession {
  id; taskId?: string; deviceId: string;
  plannedMs: number; accumulatedActiveMs: number; lastResumeEpoch?: number;
  startedAt: number; endedAt?: number; status: SessionStatus;
  clockSuspect: boolean;       // wykryty skok zegara
  distractions: { at: number; durationMs: number; reason?: 'study' | 'other' }[];
  noteId?: string;
}
interface Note { id; title; doc: TipTapJSON; status: NoteStatus; linkedNoteIds: string[] } // linki = węzły z noteId
interface PlantState { stage: number; health: number; strictMode: boolean }
interface Settings { /* język, motyw, długości, karencja, kategorie, AI on/off, research */ }
interface ResearchState { studyCode?: string; enrolledAt?: number; consentAt?: number; uploadMode: 'auto' | 'file' }
interface SyncOutboxEntry { id; table; recordId; changedFields: string[]; at: number }
```

Niezrobione zadania z minionych dni zostają na swoim dniu (`plannedFor` bez zmian) i pokazują się na Dziś w sekcji **„Do przeniesienia”** (bez czerwieni) z akcjami „Na dziś” / „Na jutro” / „Usuń” — zgodnie z Notion „Jak ma wyglądać” [decyzja projektanta].

Indeksy: `plannedFor`, `startedAt`, `doneAt`, `categoryId`, `title` (case-insensitive, bez unikalności — duplikaty tytułów dozwolone, link idzie po `noteId`). Migracje: `db.version(n).upgrade()` + test każdej migracji.

## 7. Algorytmy (logika domenowa, czyste funkcje)

### 7.1 Timer
`remaining = plannedMs − (accumulatedActiveMs + (running ? Date.now() − lastResumeEpoch : 0))`. `setInterval` ~250 ms tylko do odświeżania widoku. Zapis stanu w Dexie przy każdej zmianie stanu (start/pauza/wznów/koniec). `performance.now()` vs `Date.now()` do wykrywania skoku zegara → `clockSuspect = true`. Po ponownym otwarciu: sesja `running`, której czas minął → `completed` z `endedAt = lastResumeEpoch + pozostały`; przerwana (zamknięta karta) → pytanie „wznów / zakończ” (UC 3d). Minimalna sesja liczona: 1 min (krótsze odrzucane). `+5 min` zwiększa `plannedMs`.
Maszyna stanów jak w rozdziale 5 Notion. **Jedna aktywna sesja na urządzenie** (`navigator.locks` + BroadcastChannel) **i na konto** (rekord sesji `running|paused` z innym `deviceId` → „Sesja trwa na innym urządzeniu — przejmij?”).
Rozproszenia: `visibilitychange` (hidden) jako główne, `blur` pomocniczo z deduplikacją; karencja 10 s (konfigurowalna); > karencji → po powrocie „To było do nauki?”.

### 7.2 Współczynnik realizmu i sugestia **[ZMIANA progów]**
- Wejście: ukończone zadania z `estimateMin > 0`, `actualMin > 0`; r = actual/estimate; odrzuć r ∉ [0,2; 5].
- k_kat = mediana r z ostatnich 10 zadań **danej kategorii**, jeśli jest ich ≥ **3**; inaczej k_glob = mediana z ostatnich 10 wszystkich, jeśli ≥ **3**; inaczej brak sugestii.
- Sugestia = round-to-5(estimate × k), min 5 min. |k − 1| ≤ 0,1 → komunikat „Twoje szacunki są trafne”, bez sugestii.
- W fazie A trybu badawczego ukryte są wszystkie komunikaty o szacunkach (sugestia i „szacunki trafne”), ale liczone i logowane w tle; sugestia długości sesji (7.3 p. 4) pozostaje widoczna, bo nie dotyczy PB2 [decyzja projektanta].
- Historia sprzed zapisu do badania wlicza się do k (to ta sama osoba) [decyzja projektanta].

### 7.3 Personalizacja (wybrane: 1, 2, 4, 5)
1–2. Sugestia jak wyżej (globalnie i per kategoria).
4. **Długość sesji:** jeśli z ostatnich 10 sesji ≥ 5 porzucono przed upływem 60% czasu → propozycja krótszej długości (np. 25 → 15), jako sugestia w Fokus, odrzucalna.
5. **Podsumowanie tygodnia:** jedno-dwa zdania z szablonów (bez AI), łagodny ton, bez ocen; zero → zachęta, nie „0 minut”.

### 7.4 Roślina
Rośnie z ukończonych sesji ≥ 10 min wg progów etapów (5 etapów). Tryb ścisły (domyślnie wył.): porzucona sesja → brak wzrostu i `health − 1`, nigdy poniżej 1, bez utraty etapu; wyjście awaryjne (wyłączenie trybu w każdej chwili). Dni aktywne + streak z naprawą (1 dzień „naprawy” na tydzień).

### 7.5 Notatki
Linki to węzły TipTap `wikiLink { noteId, label }`; `linkedNoteIds` wyliczane przy zapisie; backlinki = zapytanie po indeksie multiEntry `linkedNoteIds`. Zmiana nazwy nie psuje linków (etykieta aktualizowana przy renderze). Link do nieistniejącej notatki → „Utwórz notatkę X”. Usunięcie notatki z backlinkami → ostrzeżenie; linki stają się „martwe” (wyszarzone). Treść renderuje ProseMirror — żadnego `innerHTML`; wklejany HTML filtrowany schematem; eksport HTML sanityzowany (DOMPurify).

## 8. Konta i synchronizacja

- Konto **opcjonalne**. Rejestracja: e-mail + hasło (min. 8 znaków, potwierdzenie adresu, reset przez e-mail) lub Google. Pierwsze logowanie: dane lokalne wysyłane na konto (merge z kontem, jeśli ma już dane, przez te same reguły konfliktów).
- **Wylogowanie:** pytanie „zostaw dane na tym urządzeniu / usuń z urządzenia”. **Usunięcie konta:** kasuje dane na serwerze (RODO art. 17), dane lokalne zostają, chyba że użytkownik wybierze inaczej.
- **Protokół [decyzja projektanta]:** outbox w Dexie (każda zmiana → wpis), push partiami do Supabase (upsert z `fieldClock`), pull zmian `updatedAt > lastPulledAt`; scalanie po stronie klienta: per pole, wyższy `fieldClock` wygrywa, remis → leksykograficznie wyższy `deviceId`. Tombstony przechowywane 90 dni. Wyzwalacze: start aplikacji, powrót online, co 60 s gdy widoczna, po zapisie (debounce 2 s). Supabase Realtime — nie w pierwszej wersji (polling wystarcza).
- **Notatki:** jeśli oba urządzenia zmieniły `doc` od ostatniej synchronizacji → zachowana wersja nowsza w miejscu, starsza jako nowa notatka „<tytuł> (wersja z <urządzenie>, <data>)” + komunikat w UI. Nic nie ginie.
- **RLS:** każda tabela `owner_id = auth.uid()` dla select/insert/update/delete; testy pgTAP.
- Status w UI: „Zapisano lokalnie” / „Zsynchronizowano” / „Offline — zsynchronizuje się później”.

## 9. Tryb badawczy (pilotaż)

- **Kody badania [decyzja projektanta]:** badacz generuje kody skryptem (`scripts/research-codes.ts`): 8 znaków z alfabetu bez mylących liter + cyfra kontrolna (walidacja offline). Kody zapisane w tabeli `research_codes` (tylko badacz). Kanał (a): Edge Function sprawdza kod i wydaje uczestnikowi losowy token; insert/delete do `research_events` wymaga tokenu, nie samego kodu. Odczyt danych przez badacza: SQL/panel Supabase (bez ekranu badacza w aplikacji).
- `ResearchState` synchronizowany z kontem, więc dzień badania liczy się per konto; w kanale (b) każdy wpis ma unikalne `event_id`, więc kilka plików z tym samym kodem scala się bez duplikatów.
- Pytania o stan (2 pozycje): tylko w ankiecie końcowej, nie codziennie [decyzja projektanta; zmienia `survey_state` z §7.7 na jednorazowe].
- Uczestnik (z kontem lub bez) wpisuje **kod badania** (losowy, nadany przez badacza), czyta informację i wyraża zgodę w aplikacji (+ zgoda pisemna poza aplikacją — wymóg z Notion).
- **Fazy automatyczne wg dnia badania** (dzień 1 = dzień zapisu, lokalnie): dni 1–2 faza A (sugestie ukryte), dni 3–7 faza B (sugestie widoczne), dzień 6–7: SUS (polskie tłumaczenie — treść do weryfikacji wg Borkowska & Jach 2016; wersja EN — oryginał Brooke) + krótka ankieta końcowa (TAM 3 pozycje, 2 pozycje stanu, 3 pytania otwarte — treść dostarczy autor). Wywiad poza aplikacją.
- **AI automatycznie wyłączone** w trybie badawczym (Zarz. 109/R/26).
- **Dane (schemat z `docs/research/metodologia.md` §7.7):** `schema_version`, `app_version`, kod badania, numery dni badania zamiast dat (opcjonalnie lokalna godzina), metadane sesji (planowany/rzeczywisty czas, status, rozproszenia: liczba/długość/powód), zadania (szacunek, sugestia, decyzja, czas rzeczywisty, kategoria — **bez tytułów i treści**), faza A/B, liczba notatek/statusów/linków, wyniki SUS/ankiety. Brak e-maila, UA, IP, ID urządzenia. Walidacja JSON Schema (generowana z Zod).
- **Dwa kanały, ten sam format:** (a) konto → automatyczne przesyłanie do tabeli `research_events` w Supabase, oddzielonej od danych konta (wiersze bez `owner_id`, tylko kod badania; insert-only przez RLS/Edge Function, odczyt tylko badacz); (b) bez konta → „Eksport badawczy” z podglądem i plikiem JSON.
- Rezygnacja: „Zakończ udział” zatrzymuje zbieranie; „Usuń moje dane badawcze” (kanał a) przez kod badania.

## 10. AI (etap 4)

- Domyślnie **wyłączone**; włączenie w Ustawieniach; **wymaga konta** (limit na użytkownika, np. N żądań/dzień [decyzja projektanta: wartość ustalona po sprawdzeniu darmowego limitu Workers AI]).
- Architektura: klient → Cloudflare Worker `/ai/*` (weryfikacja JWT Supabase, limit, walidacja wejścia) → Workers AI. Interfejs `AiProvider` w kliencie z adapterem `workers` i `mock` (testy). Nazwy modeli konfigurowalne (zmieniają się).
- Funkcje:
  1. **Rozbij zadanie na kroki:** tytuł (+ opcjonalnie pierwszy krok) → 3–5 kroków + propozycja pierwszego kroku.
  2. **Plan dnia z głosu lub tekstu:** MediaRecorder → Whisper → transkrypcja (edytowalna) → LLM → lista bloków {tytuł, godzina?, szacunek?, kategoria?, pierwszy krok?} → podgląd z edycją/odznaczaniem → „Dodaj do planu”. Nagranie nieprzechowywane. Szacunki AI przechodzą przez współczynnik realizmu.
- Workers AI nie gwarantuje przetwarzania w UE → podstawą jest wyraźna zgoda przy włączaniu AI + informacja w polityce prywatności; dane konta i synchronizacji pozostają w UE (Supabase) [decyzja projektanta; do potwierdzenia z promotorem].
- Przed każdą wysyłką: podgląd, co zostanie wysłane. Wynik oznaczony `source: 'ai'`. Odpowiedź walidowana Zod; błąd/429/model niedostępny → czytelny komunikat, aplikacja działa dalej. Aplikacja w pełni funkcjonalna bez AI.

## 11. Kalendarz i druk (etap 5)

- **ICS:** „Dodaj do kalendarza” przy bloku, „Eksportuj dzień/tydzień” → plik `.ics` (RFC 5545, `VEVENT` z `DTSTART/DTEND` w strefie lokalnej z `VTIMEZONE` lub UTC, stabilny `UID` = id zadania → ponowny import aktualizuje zamiast duplikować tam, gdzie kalendarz to wspiera). Bloki bez godziny → wydarzenie całodniowe. Subskrybowany kalendarz — później.
- **Druk/PDF:** widok `/notatki/:id/druk` z arkuszem `@media print`, `window.print()`. [ZMIANA: wcześniej „eksport PDF usunięty”.]

## 12. Testy (proporcjonalne do ryzyka, ~¼ pracy)

- **TDD (pełne):** timer i maszyna stanów, współczynnik realizmu, personalizacja, przypisanie do dnia (północ, DST, strefa), sync (scalanie per pole, tombstony, kopie konfliktowe), migracje Dexie, eksport/import, eksport badawczy (brak tytułów/treści), RLS, Worker AI (walidacja, limity, mock).
- **fast-check:** timer nie liczy pauz; eksport→import = identyczne dane; doc→Markdown stabilność dla obsługiwanego podzbioru; scalanie sync przemienne i idempotentne; sugestia zawsze wielokrotność 5 i ≥ 5.
- **Komponenty:** tylko logika warunkowa (sugestia od 3 zadań, puste stany, faza A/B, przycisk AI ukryty gdy wyłączone).
- **E2E Playwright:** UC1–UC8 + timer w tle/uśpienie (`page.clock`), północ, offline, dwie karty, logowanie i sync dwóch kontekstów przeglądarki na lokalnym Supabase, tryb badawczy fazy, druk widoku; smoke PL i EN; brak klucza i18n = błąd CI.
- **axe** na każdym ekranie; **zrzuty wizualne** kluczowych ekranów **po ustaleniu designu**; **Lighthouse CI** (PWA, perf); **NFR1** test wydajności z 1000 zadań / 500 notatek; **Stryker** na `src/domain` ręcznie przed oddaniem rozdziału.
- Progi CI: 0 błędów typów i lintu, wszystkie testy zielone, pokrycie `src/domain` ≥ 90%, 0 naruszeń axe.
- Ręczne testy na prawdziwym iPhonie/Androidzie (instalacja PWA, timer w tle, ICS, mikrofon) — checklista przed pilotażem; urządzenia do ustalenia z autorem.

## 12a. Powiadomienia
- Opt-in po pierwszym użyciu (własny ekran wyjaśniający przed oknem systemowym), max 1 na blok, bez ponawiania, nic w trakcie sesji skupienia.
- **Etap 1 (bez serwera):** koniec sesji i koniec przerwy — Notification API + dźwięk (AudioContext odblokowany przy „Start”) + tytuł dokumentu; działa, gdy aplikacja jest otwarta (także w tle; w Chrome możliwe opóźnienie do ~1 min). Brak zgody → tylko dźwięk i UI.
- **Etap 6 (po pilotażu): Web Push** — start bloku, terminy, przypomnienia pilotażu, opcjonalny poranny „Zaplanuj dzień”; Worker z harmonogramem, klucze VAPID, subskrypcje przy koncie; iOS tylko PWA z ekranu głównego. Przypomnienia w pilotażu do tego czasu wysyła badacz ręcznie.

## 13. Etapy (kolejność, bez terminów)

0. **Design:** kilka różnych wariantów wizualnych (makiety klikalne) → autor wybiera → tokeny (kolory, typografia, promienie) w Tailwind `@theme` + roślina/maskotka.
1. **Rdzeń lokalny:** szkielet (Vite, TS, lint, CI, PWA, i18n, router), model danych + migracje, domena (timer, realizm, personalizacja, dzień), Dziś/Tydzień, Terminy, dodawanie zadań, Fokus + sesja + podsumowanie, notatki TipTap + backlinki, roślina, Statystyki, Ustawienia, eksport/import JSON.
2. **Konta i sync:** Supabase (schemat, RLS, auth, SMTP), outbox/pull/scalanie, logowanie/wylogowanie/usunięcie konta, jedna sesja na konto.
3. **Tryb badawczy → pilotaż:** kod badania, zgoda, fazy, SUS/ankieta, oba kanały danych; checklista urządzeń; pilotaż startuje, budowa trwa dalej.
4. **AI:** Worker, rozbijanie zadań, plan z głosu/tekstu.
5. **Kalendarz ICS, druk/PDF**, eksport Markdown/HTML.
6. **Web Push** (sekcja 12a).

## 14. Organizacja pracy (agent swarm) [decyzja projektanta]

- **Opus 5.5:** architektura, logika domenowa (timer, realizm, sync, migracje), schemat Supabase + RLS, Worker AI, przeglądy kodu i bezpieczeństwa po każdym zadaniu.
- **Sonnet 5.5:** ekrany i komponenty, i18n, e2e, integracja bibliotek (TipTap, Recharts, PWA).
- **Haiku 5.5:** konfiguracje, fixtury testowe, dane wzorcowe, proste refaktory.
- Koordynator (główna sesja) rozdziela zadania z planu, weryfikuje wyniki (testy, typy) przed commitem; zatwierdzenia i decyzje zakresu — wyłącznie autor.

## 15. Do uzgodnienia poza kodem
- Z promotorem: tytuł bez „studentów”; zgoda uczestników obejmująca Supabase jako podmiot przetwarzający; AI jako funkcja produktu; dokumentowanie kodu tworzonego z AI (rejestr użycia AI prowadzony w `docs/ai-log.md`).
- Z autorem: treść ankiety końcowej i polskiego SUS; urządzenia do testów ręcznych; aktualizacja stron Notion (nawigacja B, progi sugestii, konta, AI, edytor) po zatwierdzeniu tego dokumentu.

## 16. Pozostawione wykonawcy
Struktura katalogów, nazwy plików, dokładne progi etapów rośliny, teksty komunikatów (łagodny ton), wybór modelu LLM/Whisper w Workers AI, szczegóły ikon kategorii, kształt endpointów Workera.

## 17. Uwagi z etapu 1a
- **Identyfikatory to tekst, nie uuid.** Rekordy dostają UUIDv7 jako string, ale kategorie domyślne mają stałe id (`category-study`, `category-work`, `category-reading`), a singletony — `settings`, `plant`, `research` (seed na wielu urządzeniach bez duplikatów). W Postgres kolumna `id` typu `text`, klucz główny `(owner_id, id)`.
- **`lastResumePerf` jest lokalny dla strony** (`performance.now()` startuje od 0 w każdej karcie). Każde przekazanie stanu sesji — odczyt z Dexie, inna karta, inne urządzenie — przechodzi przez `recoverSession`; `lastResumePerf` nie jest synchronizowany.
- **`clock_suspect`** zapala się także po uśpieniu laptopa (czas ścienny biegnie, `performance.now()` nie). W analizie pilotażu traktowany jako „podejrzany zegar lub uśpienie", nie jako manipulacja.
- **`completedHistory(limit)`** trzeba wołać z dostatecznie dużym limitem (lub bez ograniczenia), bo k per kategoria wymaga ostatnich 10 zadań *danej kategorii*, a nie 10 ogółem.
- **`MIN_SAMPLES = 3`** (decyzja autora; zastępuje 5 z notatki Notion/CLAUDE.md).
- **Faza A:** `suggestEstimate(…, { hidden: true })` zwraca `{ kind: 'none', reason: 'research-phase-a', hidden }`, gdzie `hidden` to wyliczona sugestia (lub `null` przy braku danych) — do logowania w tle (`suggested_min`).
- **Minimalna sesja (1 min, `MIN_COUNTED_MS`):** zakończone sesje krótsze są pomijane w eksporcie badawczym i w sugestii długości sesji; trwające (`running`/`paused`) eksport zachowuje.

## 18. Uwagi z etapu 0 (design)

- Wybrany design: wariant 2 „Ogród o świcie”, finał rundy 5 (wariacja 7). Zasady, tokeny i makiety: `docs/design/`, `docs/mockups/wybrany/`.
- Z testów z osobami: czytelność ważniejsza od ozdobników. Duży tekst (podstawowy 16–17 px, minimum 13 px), większa interlinia w zielonej karcie, każda karta paska nawigacji zawsze z nazwą (bez samych ikon), bez fali, informacje „Teraz” zawsze wewnątrz jednej zielonej karty.
- Nowe ustawienia do `SettingsSchema` w etapie 1b: `listView: 'blocks' | 'timeline'` (domyślnie `blocks` — osobne bloki są czytelniejsze m.in. dla osób z ADHD), `textScale: 'normal' | 'large' | 'xlarge'` (skaluje tokeny `--text-*`).
- Etap rośliny podpisany „Etap 3 z 5” (nie „3/5”), z pierścieniem postępu wokół rośliny.
- Ciemny motyw: później, wyprowadzony z jasnych tokenów.

## 19. Uwagi z etapu 1b
- **Etykiety nawigacji mają stałe 13 px** i nie skalują się z `textScale` (inaczej pięć kart nie mieści się w 360 px przy „Bardzo dużym”).
- **Kopie zapasowe zostają w `schemaVersion` 1.** Nowe pola ustawień (`listView`, `textScale`) mają wartości domyślne w schemacie, a przy imporcie brakujące `fieldClock` są normalizowane do `updatedAt` rekordu; po imporcie `seedDefaults` dopełnia brakujące singletony.
- **`useActiveSession`:** `undefined` = ładowanie, `null` = brak aktywnej sesji.
- **Obsługa `versionchange` bazy Dexie** (zamknięcie połączenia przy aktualizacji z innej karty) odłożona do etapu 1d.
- **React Router 7** — trzymamy się linii 7.x (zakres `^7.18.8`); aktualizacja major tylko świadomie.

## 20. Uwagi z etapu 1d
- **Stan sesji** żyje wyłącznie w rekordzie Dexie, zapisywanym przy zmianie stanu; `lastResumePerf` ważny tylko w karcie, która go zapisała. Przy bardzo długich sesjach dryf zegara może fałszywie zapalić `clockSuspect`.
- **Przejęcie sesji:** przekazanie między żywymi kartami wznawia bez pytania; pytanie „Wznów / Zakończ” tylko po zamknięciu karty, przeładowaniu lub sesji wstrzymanej. Przy przeładowaniu z drugą otwartą kartą pytanie trafia do przeładowanej karty: karta, która dopiero co dostała blokadę i jeszcze nie rozstrzygnęła pytania, oddaje ją na `claim` nowo montowanej karty (żywy właściciel `claim` ignoruje). Każde przejęcie idzie przez `recoverSession`.
- **`actualMin`** zasilają sesje ukończone i porzucone ≥ 1 min. Na roślinę wpływają tylko sesje ≥ 1 min (krótsze nie mają żadnego efektu, także w trybie ścisłym); wzrost daje tylko sesja ukończona z czasem aktywnym ≥ 10 min (`MIN_GROWTH_SESSION_MS`), a porzucona ≥ 1 min obniża zdrowie tylko w trybie ścisłym.
- **Plan vs fakt** porównuje `estimateMin` z łącznym `actualMin` zadania; w fazie A widać same liczby, bez zdania o współczynniku i sugestii.
- **Rozproszenie** liczy się tylko po wyjściu z aplikacji (nie z ekranu), po karencji; pytanie „To było do nauki?” nie blokuje.
- **Powiadomienia:** prośba o zgodę raz, po pierwszej ukończonej sesji, własnym ekranem; później tylko w Ustawieniach.
- **iOS:** bez Web Push (etap 6) powiadomienie przyjdzie dopiero po powrocie do aplikacji; sesja kończy się wtedy z właściwym `endedAt`.
- **Przerwa** nie jest `FocusSession` (`localStorage`), nie wchodzi do statystyk ani eksportu.

## 21. Uwagi z etapu 1e
- **Dokument zawsze przez `normalizeDoc`** (biała lista węzłów, znaczników i atrybutów); `NoteDocSchema` zostaje luźny, więc kopie zapasowe z dowolnym JSON-em nadal się importują. Bez nowej wersji Dexie (Ruling 1).
- **Kolory** tekstu i zakreślaczy to klucze palety (`note-c-*`, `note-hl-*`), nie hex; kolory wklejone z Worda/WWW odpadają (Ruling 2). Wartości palety do akceptacji autora wizualnie.
- **`wikiLink { noteId, label }`** wyświetla bieżący tytuł celu; cel usunięty → link „martwy” (przekreślenie, ikona, `title`). `linkedNoteIds` liczy wyłącznie repozytorium, bez własnego id (Rulingi 5, 6).
- **Nowa notatka nie istnieje w bazie, dopóki nie ma treści** (`?nowa=1`); pusta, porzucona w tej wizycie notatka jest usuwana (Ruling 9).
- **Autozapis i szkic awaryjny:** 800 ms debounce, maks. 5 s ciągłego pisania; przy ukryciu karty, `pagehide`, odmontowaniu, oddaniu karty i `versionchange` najpierw synchronicznie szkic w `localStorage['rytm.noteDraft.<id>']`, potem zapis do Dexie (Ruling 11); kompozycja IME odkłada zapis z timera (Ruling 16).
- **Jedna karta edytuje notatkę** (`rytm-note:<id>`), druga widzi odczyt na żywo z „Edytuj tutaj”; zapis to compare-and-set na `fieldClock.doc`, a wyścig kończy się kopią „(wersja z innej karty, …)”, nigdy cichą utratą (Rulingi 12, 13).
- **Wklejanie:** schemat ProseMirrora filtruje HTML; linki tylko `http(s)`/`mailto`; `text/plain` > 100 000 znaków odrzucany w całości z komunikatem (Ruling 17).
- **Markdown jest stratny** (bez podkreślenia, kolorów, zakreślaczy, wyrównania); HTML przez DOMPurify, linki do notatek bez `href`; druk to widok `/notatki/:id/druk` z `window.print()` (Rulingi 25–27). Na iPhonie druk i pobieranie plików do sprawdzenia ręcznie.
- **Eksport badawczy:** `notes.links` liczy tylko pary żywa notatka → żywy cel ≠ ona sama — zmiana definicji zmiennej przed startem pilotażu; zapisane w metodologii §7.9 pkt 7 (Ruling 29).
- **NFR1 (Chromium, e2e):** import 500 notatek po 10 linków; lista 500 wierszy ≈ 0,63–0,66 s od nawigacji, wyszukiwanie ≈ 0,21 s od ostatniego znaku, otwarcie notatki z 10 linkami i 10 backlinkami ≈ 0,09–0,11 s (budżety: 1,5 s / 0,3 s / 1,5 s).
- **Zakładki:** przejście widokowe po kliknięciu i przesuwanie palcem (próg 30% szerokości albo ≥ 0,5 px/ms przy ≥ 40 px, pas krawędzi 24 px); wyłączone w dialogach, polach i `contenteditable`, w trakcie sesji Fokus, na podtrasach i od 840 px.

## 22. Uwagi z etapu 1f
- **Minuty skupienia** liczą sesje liczone (żywe, `completed` lub `abandoned`, czas aktywny ≥ 1 min), tą samą regułą kwalifikacji co `actual_min` (§20): porzucone ≥ 1 min wchodzą do czasu faktycznego i do minut skupienia (Ruling 1, decyzja autora z 1d; opis w metodologii §7.9). Dzień sesji to dzień jej startu w strefie z ustawień. **Dzień aktywny ma jedną definicję:** seria (`activeDays` z `today.ts`) i „dni z sesją” w podsumowaniu tygodnia (`stats.ts`) liczą każdą sesję liczoną (`isCountedSession` z `session.ts`: `completed` lub `abandoned` ≥ 1 min, żywa), zgodnie z Rulingiem 1; wzrost rośliny pochodzi tylko z sesji `completed` ≥ 10 min (`plant.ts`). Koszt: seria w nagłówku Dziś jest łagodniejsza niż w 1c; autor może ją zawęzić do `completed`. `actual_min` zadania to suma zaokrąglana do 0,1 min (osobno od minut skupienia, które są sumowane bez zaokrąglania i obejmują sesje bez zadania).
- **Statystyki** pod `/statystyki?tydzien=YYYY-MM-DD` (poniedziałek ISO; wartość niepoprawna, przyszła albo nie-poniedziałek → `replace` na właściwy poniedziałek). Tylko widok tygodnia, bez „Miesiąca” z makiety (Ruling 3). Bieżący tydzień porównujemy z tym samym odcinkiem poprzedniego (Ruling 4). Liczby z `buildWeekStats` (`src/domain/stats.ts`).
- **Podsumowanie tygodnia** to `weeklySummary` z 1a bez zmian kluczy; bez „Najlepszego dnia” i bez delty „+12%” z makiety, spadek bez procentu (Ruling 9).
- **Faza A** ukrywa sekcje „Trafność szacunków” i „Współczynnik realizmu” oraz zdanie o szacunkach w podsumowaniu (tylko dla zapisanego uczestnika ze zgodą), bez komunikatu „ukryte”; zdanie „szacunki były bliżej” wymaga spadku mediany |ln r| o ≥ 10% i ma pierwszeństwo przed zdaniami o minutach; sugestia długości sesji zostaje (Ruling 10, do metodologii §7.9).
- **Wykresy:** Recharts tylko w `src/screens/stats/charts/**` (ESLint + `npm run check:bundle`). SVG ma `aria-hidden`, a `<table>` z tymi samymi wartościami jest zawsze w DOM (`sr-only`) i do pokazania przyciskiem; puste komórki to „—” z opisem dla czytnika, nigdy „0 min” (Rulingi 13–15). Jasne słupki mają kontrast < 3:1 z papierem (WCAG 1.4.11), rekompensują to etykiety, tooltip i tabela. Animacje wyłączone przy `calmView` i `prefers-reduced-motion`.
- **Współczynnik per kategoria** (skala log2 obcięta do [×0,5; ×2], werdykt z wartości nieobciętej): wyświetlany k ma 1 miejsce, a 2 miejsca (zaokrąglone od 1), gdy jedno dałoby 0,9–1,1 przy braku „trafnie” (`formatRatioVerdict`). Sekcja znika, gdy jest tylko wiersz „Wszystkie” z n = 0.
- **Roślina:** `PlantArt` (5 etapów + „Zaniedbana”) w nagłówku Dziś, karcie Teraz, Fokusie i panelu Statystyk. Tryb ścisły w Ustawieniach › Fokus; wyłączenie przywraca zdrowie (Ruling 20); „Zaniedbana” tylko w trybie ścisłym przy minimalnym zdrowiu (Ruling 21); etap nigdy nie spada. Rysunek do oceny wizualnej autora (Ruling 24; zrzuty w `docs/mockups/1f-roslina/`).
- **Podział kodu:** leniwe są Statystyki, Fokus, Notatki, Ustawienia, edytor i druk; Fokus jest pobierany w tle w wolnej chwili (`requestIdleCallback`, 10 s; bez `saveData`), a `FocusRuntime`, `ActiveSessionBanner` i `UpdatePrompt` zostają w głównym chunku (Ruling 17). Budżety (Ruling 18, `scripts/check-bundle.ts`): główny ≤ 895 kB (893,37), Statystyki ≤ 450 kB (447,85), edytor ≤ 520 kB (504,38), precache ≤ 2,75 MB (2718 kB; limit podniesiony z 2,7 MB, bo Recharts musi być w precache dla offline).
- **NFR1** (Chromium lokalnie, 1000 zadań, 1500 sesji, 500 notatek; Ruling 25; próg w nawiasie): Dziś ≈ 0,22–0,28 s (1,5 s), Tydzień ≈ 0,10 s (0,5 s), Statystyki na zimno ≈ 0,65 s (1,5 s), poprzedni tydzień ≈ 0,26 s (0,5 s), lista notatek ≈ 0,56 s (1,5 s), wyszukiwanie (mediana z 5) ≈ 0,16 s (0,3 s), otwarcie notatki ≈ 0,10 s (1,5 s); CPU ×4: lista notatek ≈ 1,6–1,7 s i Statystyki ≈ 1,5–1,6 s (3 s). Data w teście jest przypięta (tylko `Date`).
- **Lighthouse CI** (`lighthouserc.cjs`, `npm run lhci`, 3 przebiegi, wynik **optymistyczny** = najlepszy z 3, nie mediana; raporty zostają na dysku): lokalnie dostępność 1, best-practices 1, wydajność 0,83–0,92 (próg 0,8; najniżej `/statystyki`), CLS 0 (≤ 0,1); LCP 3,2–4,2 s (ostrzeżenie > 2,5 s), TBT ≤ 233 ms (≤ 300 ms). Lighthouse 12 nie ma kategorii PWA; instalowalność sprawdza e2e (manifest, SW).
- **Zrzuty wizualne:** projekt Playwright `visual` (390 px, normalny i bardzo duży tekst), wzorce tylko dla Linuksa, `npm run e2e:visual[:update]`; w CI osobny krok nieblokujący z artefaktem `visual-results`. Testy czasu w Vitest przez `itTiming` (pomijane przy pokryciu, Ruling 28). CI uruchamia się na push do `main` i PR, więc pierwszy przebieg LHCI, zrzutów i NFR w CI będzie po scaleniu.
- **Testy:** Vitest 1414; e2e (Chromium + Pixel 7) 104 przeszło, 20 pominiętych; Firefox i WebKit tylko w CI.
