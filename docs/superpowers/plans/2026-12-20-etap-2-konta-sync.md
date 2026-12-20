# Etap 2: konta i synchronizacja (Supabase) — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Opcjonalne konto (e-mail+hasło, Google) i synchronizacja telefon↔komputer: outbox → push do Supabase, pull po kursorze, scalanie LWW per pole, kopie konfliktowe notatek, jedna aktywna sesja Fokus na konto.

**Architecture:** Serwer: jedna tabela Postgres na tabelę synchronizowaną, wszystkie o tym samym kształcie (`owner_id, id, data jsonb, field_clock jsonb, …, rev`), RLS `owner_id = auth.uid()`, scalanie per pole w funkcji `sync_push` (serwer jest jedynym miejscem rozstrzygania wyścigów), pull to zwykły `select … where rev > kursor`. Klient: czysta funkcja scalania w `src/domain/sync.ts` (ta sama reguła co serwer), warstwa `src/data/sync*.ts` (zapis zdalnych rekordów bez outboxu), silnik `src/sync/**` ładowany leniwie (supabase-js poza głównym chunkiem). Bez zmiennych `VITE_SUPABASE_*` aplikacja działa jak dotąd, a sekcja Konto mówi „niedostępne”.

**Tech Stack:** Supabase (Postgres 17, Auth, CLI 3.x lokalnie w Dockerze), `@supabase/supabase-js` 2, pgTAP (`supabase test db`), Vitest (projekt `supabase` z prawdziwym lokalnym Supabase), Playwright (2 konteksty).

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (§6, §8, §12, §17). Roadmapa: `docs/superpowers/plans/2026-12-18-roadmap.md`.

## Global Constraints

- TS strict, **bez `any`**; dane z sieci walidowane Zod (schematy z `src/data/schemas.ts`) przed zapisem do Dexie.
- Konto opcjonalne: bez logowania i bez `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` żadnych żądań sieciowych do Supabase.
- `@supabase/supabase-js` tylko w `src/sync/**` i `src/screens/settings/account/**` (ESLint `no-restricted-imports`); `npm run check:bundle` pilnuje, że główny chunk go nie zawiera; limit główny ≤ 895 kB bez zmian.
- Tabele na serwerze: `categories, tasks, deadlines, sessions, notes, plant, settings`. `research` **nie** jest synchronizowane w etapie 2 (etap 3 zdecyduje; token uczestnika nie trafia na konto).
- Id: `text`, PK `(owner_id, id)`; `owner_id uuid references auth.users on delete cascade`.
- LWW per pole: wyższy `fieldClock[pole]` wygrywa; **remis → wygrywa wartość o leksykograficznie większym `JSON.stringify`/`jsonb::text`** (Ruling, zamiast `deviceId` ze spec: zegar per pole nie zna urządzenia, a porównanie wartości jest przemienne i deterministyczne). Pola meta (`createdAt` = min, `updatedAt` = max, `deletedAt` = LWW jak pole).
- Tombstony 90 dni (`TOMBSTONE_TTL_MS = 90 * 24 * 3600 * 1000`), czyszczone na serwerze (`purge_tombstones()`) i lokalnie po udanym sync.
- Wyzwalacze sync: start aplikacji (po zalogowaniu), `online`, co **60 s** gdy `document.visibilityState === 'visible'`, po zapisie (debounce **2 s**; nasłuch na `db.outbox` hook `creating`).
- Hasło min. **8** znaków; potwierdzenie e-mail; reset przez e-mail. Hasło SMTP i klucz Google tylko w panelu Supabase — **nigdy w repo**.
- Statusy UI (PL): „Zapisano lokalnie” / „Zsynchronizowano” / „Offline — zsynchronizuje się później” (+ EN); parzystość kluczy i18n.
- Kopia konfliktowa notatki: tytuł `„<tytuł> (wersja z <urządzenie>, <data>)”` + toast; nic nie ginie.
- Repo publiczne: lokalne klucze demo Supabase (z `supabase start`) wolno wpisać do konfiguracji testów; prawdziwe URL/klucze chmurowe tylko w ustawieniach Cloudflare Pages / `.env.local` (gitignored).
- Testy proporcjonalnie: TDD dla scalania, RLS, push/pull; UI tylko logika warunkowa; jeden e2e dwóch kontekstów.

## Review Focus

1. **Świeże urządzenie nadpisuje konto danymi startowymi:** `seedDefaults` daje `fieldClock = now`, więc nowe urządzenie po zalogowaniu wygrałoby ustawienia/roślinę/kategorie konta. Oczekiwane: dane startowe mają zegar 0 i przegrywają z każdą prawdziwą zmianą (T3).
2. **Zmiana konta na tym samym urządzeniu:** dane lokalne konta A po wylogowaniu „zostaw” trafiłyby na konto B. Oczekiwane: przy logowaniu na inne konto niż ostatnie pytanie „Dodać dane z tego urządzenia do konta?” (Tak → upload, Nie → wyczyść lokalne, potem pull) (T5).
3. **Zapis w trakcie push:** wpisy outbox dodane podczas wysyłki nie mogą zostać skasowane potwierdzeniem (kasujemy po id wpisów zebranych przed wysyłką) (T4).
4. **Pull nie zostawia outboxu ani nie budzi debounce'u** (zapis zdalny poza repozytoriami) i nie psuje otwartego edytora notatki (CAS `fieldClock.doc` w `saveContent` już wykrywa zmianę) (T3/T4).
5. **Błąd sieci/401 w połowie:** kursor przesuwa się dopiero po zapisaniu całej strony pull; push bez potwierdzenia nie kasuje outboxu; wygasła sesja → status „Zapisano lokalnie” i prośba o ponowne logowanie, bez pętli (T4).

---

### Task 1: Domena scalania

**Model:** Opus

**Files:**
- Create: `src/domain/sync.ts`, `src/domain/sync.test.ts`, `src/domain/sync.property.test.ts`

**Interfaces:**
- Produces:
  - `type SyncRecord = { id: string; createdAt: number; updatedAt: number; deletedAt?: number; fieldClock: Record<string, number>; [k: string]: unknown }`
  - `mergeRecords<T extends SyncRecord>(a: T, b: T): T` — per pole wg Global Constraints; pola bez wpisu w `fieldClock` mają zegar 0; `fieldClock` wyniku = max per pole.
  - `conflictCopyTitle(title: string, device: string, dateText: string): string` → `` `${title} (wersja z ${device}, ${dateText})` ``.
  - `isPurgeableTombstone(rec: SyncRecord, now: number): boolean` (`deletedAt !== undefined && now - deletedAt > TOMBSTONE_TTL_MS`), `TOMBSTONE_TTL_MS`.

- [ ] **Step 1: Testy (najpierw czerwone)** — `sync.test.ts`: wyższy zegar wygrywa per pole (rekord A ma nowszy `title`, B nowszy `done` → wynik ma oba); remis zegara → większy `JSON.stringify` wartości; brak wpisu = 0; `deletedAt` nowszy wygrywa, starszy przegrywa z późniejszą edycją pola (wynik nadal usunięty, bo `deletedAt` to osobne pole — test dokumentuje); `createdAt` = min, `updatedAt` = max. `sync.property.test.ts` (`await fc.assert`): przemienność `merge(a,b) ≡ merge(b,a)`, łączność, idempotencja `merge(a,a) ≡ a`.
- [ ] **Step 2:** `npx vitest run src/domain/sync` → FAIL.
- [ ] **Step 3:** Implementacja w `src/domain/sync.ts` (bez Dexie/DOM/`Date.now`).
- [ ] **Step 4:** `npx vitest run src/domain/sync` → PASS; `npm run typecheck`.
- [ ] **Step 5:** Commit `Sync: scalanie LWW per pole w domenie`.

### Task 2: Supabase lokalnie: schemat, RLS, `sync_push`, pgTAP

**Model:** Opus

**Files:**
- Create: `supabase/config.toml` (`npx supabase init`, `project_id = "rytm"`; `[auth] site_url = "http://localhost:4173"`, `additional_redirect_urls` z `http://localhost:5173`; `[auth.email] enable_confirmations = true`; `[auth.external.google] enabled = true` z `client_id = "env(GOOGLE_CLIENT_ID)"`, `secret = "env(GOOGLE_SECRET)"`; `minimum_password_length = 8`)
- Create: `supabase/migrations/20261220000000_sync.sql`, `supabase/tests/rls.test.sql`, `supabase/tests/sync_push.test.sql`
- Modify: `package.json` (skrypty `db:start` = `supabase start`, `db:test` = `supabase test db`, `db:reset` = `supabase db reset`; `supabase` jako devDependency)

**Interfaces:**
- Produces (SQL):
  - Dla każdej tabeli z Global Constraints: `public.<t>(owner_id uuid not null default auth.uid() references auth.users on delete cascade, id text not null, data jsonb not null, field_clock jsonb not null, created_at bigint not null, updated_at bigint not null, deleted_at bigint, rev bigint not null default nextval('public.sync_rev'), primary key (owner_id, id))`; indeks `(owner_id, rev)`; RLS włączone, 4 polityki `owner_id = (select auth.uid())`; trigger `before update` ustawia `rev = nextval('sync_rev')`.
  - `public.sync_push(p_table text, p_rows jsonb) returns jsonb` (`security invoker`, sprawdza `p_table` z białej listy): każdy element `p_rows` = `{id, data, field_clock, created_at, updated_at, deleted_at, base_doc_clock?}`; brak wiersza → insert; jest → scalanie per pole identyczne z `mergeRecords` (remis: `(a)::text > (b)::text`); zwraca `{"conflicts": [{"id", "doc", "field_clock_doc"}]}` — dla `notes`, gdy wiersz miał `field_clock->doc > base_doc_clock` i przychodzący `doc` przegrał lub wygrał nad innym `doc` (zwracany jest przegrany `doc`).
  - `public.delete_account() returns void` (`security definer`, `set search_path = ''`): `delete from auth.users where id = auth.uid()`.
  - `public.purge_tombstones() returns int` + `pg_cron` co dobę (`select cron.schedule('purge-tombstones', '17 3 * * *', 'select public.purge_tombstones()')`), TTL 90 dni.
  - `public.sync_rev` — sekwencja.

- [ ] **Step 1:** `npx supabase init`, konfiguracja jak wyżej; `npm run db:start` startuje (Docker musi działać: `dockerd` w tle, jeśli nie działa).
- [ ] **Step 2: pgTAP (czerwone)** — `rls.test.sql`: użytkownik A nie widzi/nie zmienia/nie kasuje wierszy B w każdej z 7 tabel; anon nic nie widzi; `delete_account` kasuje tylko swoje dane (cascade). `sync_push.test.sql`: nowsze pole wygrywa, starsze nie nadpisuje, remis po `::text`, `rev` rośnie po każdej zmianie, nieznana tabela → błąd, konflikt notatki zwraca przegrany `doc`, `purge_tombstones` usuwa tylko starsze niż 90 dni.
- [ ] **Step 3:** Migracja `20261220000000_sync.sql` (tabele w pętli `do $$ … $$` po liście, by uniknąć 7 kopii).
- [ ] **Step 4:** `npm run db:reset && npm run db:test` → wszystkie PASS.
- [ ] **Step 5:** Commit `Supabase: schemat, RLS, sync_push, pgTAP`.

### Task 3: Warstwa danych pod sync

**Model:** Opus

**Files:**
- Modify: `src/data/db.ts` (wersja 3: tabela `syncState: 'key'`; upgrade: rekordy startowe nietknięte — `updatedAt === createdAt` i id ∈ {`settings`, `plant`, `category-study|work|reading`} — dostają `fieldClock` z wartościami 0), `src/data/repositories.ts` (`seedDefaults` zapisuje `fieldClock` z zerami)
- Create: `src/data/sync.ts`, `src/data/sync.test.ts`; Modify: `src/data/migrations.test.ts`

**Interfaces:**
- Consumes: `mergeRecords`, `isPurgeableTombstone` (Task 1).
- Produces (`src/data/sync.ts`):
  - `SERVER_TABLES` (7 nazw, bez `research`), `type ServerTable`.
  - `type SyncStateRecord = { key: 'state'; ownerId?: string; cursors: Partial<Record<ServerTable, number>>; lastSyncAt?: number; noteBase: Record<string, number> }` (`noteBase[id]` = `fieldClock.doc` ostatnio uzgodniony z serwerem).
  - `getSyncState(db): Promise<SyncStateRecord>`, `setSyncState(db, patch): Promise<void>`.
  - `collectPush(db, limit = 200): Promise<{ entryIds: string[]; batches: { table: ServerTable; rows: SyncRecord[] }[] }>` — unikalne rekordy z outboxu (najstarsze najpierw), aktualny stan z tabeli; wpisy `research` od razu kasowane.
  - `ackPush(db, entryIds: string[], pushedNotes: { id: string; docClock: number }[]): Promise<void>` — kasuje tylko te id i aktualizuje `noteBase`; `collectPush` dokłada do wierszy `notes` pole `base_doc_clock` z `noteBase`.
  - `applyRemote(db, table: ServerTable, rows: unknown[]): Promise<{ applied: number; invalid: number }>` — walidacja Zod schematem tabeli (nieprawidłowe pomijane i liczone), `mergeRecords(local, remote)`, zapis bez outboxu, jedna transakcja na stronę.
  - `enqueueAll(db, now): Promise<number>` — wpis outbox dla każdego rekordu tabel serwerowych (pierwsze logowanie).
  - `purgeLocalTombstones(db, now): Promise<number>`, `wipeLocal(db): Promise<void>` (czyści wszystkie tabele i `syncState`, potem `seedDefaults`).

- [ ] **Step 1: Testy (czerwone)** — migracja v3: nietknięte rekordy startowe mają zegary 0, zmienione bez zmian; `applyRemote` nie dodaje outboxu i ustawia `noteBase[id] = fieldClock.doc` dla notatek, scala per pole z lokalną niewysłaną zmianą, pomija rekord z błędnym schematem; `collectPush` deduplikuje rekord zmieniony 3×; `ackPush` nie kasuje wpisu dodanego po `collectPush`; świeże urządzenie: `applyRemote` z ustawieniami konta (zegar > 0) wygrywa nad danymi startowymi.
- [ ] **Step 2–4:** implementacja, `npx vitest run src/data` → PASS, `npm run typecheck`.
- [ ] **Step 5:** Commit `Dane: syncState, zapis zdalny bez outboxu, zegary 0 dla danych startowych`.

### Task 4: Silnik synchronizacji (leniwy) + testy na lokalnym Supabase

**Model:** Opus

**Files:**
- Create: `src/sync/client.ts` (`getSupabase(): SupabaseClient | undefined` z `import.meta.env.VITE_SUPABASE_URL/ANON_KEY`, singleton, `auth.persistSession`, `detectSessionInUrl`), `src/sync/engine.ts`, `src/sync/status.ts`, `src/sync/engine.test.ts` (jsdom, atrapa klienta), `src/sync/engine.supabase.test.ts`
- Create: `src/app/SyncBoot.tsx` — montowany w `AppLayout`; gdy env ustawione, `import('@/sync/engine')` po pierwszym renderze; inaczej nic.
- Modify: `vitest.config.ts` (projekt `supabase`, `include: ['src/**/*.supabase.test.ts']`, wyłączony z domyślnego `npm test`), `package.json` (`test:supabase`), `eslint.config.*` (zakaz importu `@supabase/*` poza `src/sync/**`, `src/screens/settings/account/**`), `scripts/check-bundle.ts` (główny chunk bez `@supabase`)

**Interfaces:**
- Consumes: Task 1, Task 3, RPC `sync_push` (Task 2).
- Produces:
  - `type SyncStatus = 'local' | 'synced' | 'offline' | 'syncing' | 'auth-expired'`; `useSyncStatus(): SyncStatus` (Zustand w `src/sync/status.ts`, bez supabase-js — wolno importować z głównego chunka).
  - `startSync(db: RytmDB, deviceName: string): () => void` — wyzwalacze z Global Constraints; zwraca stop.
  - `syncNow(db): Promise<void>` — kolejność: push (partie po 200; konflikty notatek → kopia przez `repos.notes.create` z `conflictCopyTitle` + toast `sync.conflictCopy`) → pull każdej tabeli stronami po 500 (`order by rev`, kursor zapisywany po każdej stronie) → `purgeLocalTombstones`; pojedynczy przebieg naraz (mutex w pamięci + `navigator.locks` `rytm-sync`, gdy dostępne).
  - Na 401/`refresh_token_not_found` → status `auth-expired`, bez ponowień do czasu logowania; błąd sieci → `offline`, ponowienie przy `online`/następnym ticku.

- [ ] **Step 1: Testy (czerwone)** — `engine.test.ts` (atrapa RPC/select): push kasuje tylko zebrane wpisy; błąd w połowie pull zostawia kursor ostatniej zapisanej strony; równoległe `syncNow` → jeden przebieg; 401 → `auth-expired` i brak kolejnych wywołań; konflikt → kopia notatki z tytułem z `conflictCopyTitle`. `engine.supabase.test.ts` (prawdziwy lokalny Supabase, dwóch użytkowników przez `auth.admin`, dwie bazy fake-indexeddb): zmiana na urządzeniu 1 → widoczna na 2; równoczesna edycja różnych pól tego samego zadania → oba pola; równoczesna edycja `doc` → jedna notatka nowsza + kopia; użytkownik B nie dostaje danych A.
- [ ] **Step 2–4:** implementacja; `npx vitest run src/sync` i `npm run test:supabase` (po `npm run db:start`) → PASS; `npm run build && npm run check:bundle` → główny bez `@supabase`, ≤ 895 kB.
- [ ] **Step 5:** Commit `Sync: silnik push/pull, statusy, kopie konfliktowe`.

### Task 5: Konto w Ustawieniach

**Model:** Sonnet

**Files:**
- Create: `src/screens/settings/account/AccountSection.tsx` (leniwy z `SettingsScreen`), `AuthForms.tsx`, `LogoutDialog.tsx`, `DeleteAccountDialog.tsx`, `AccountSection.test.tsx`
- Modify: `src/screens/settings/SettingsScreen.tsx` (sekcja „Konto” na górze), `src/i18n/pl.ts`, `src/i18n/en.ts`

**Interfaces:**
- Consumes: `getSupabase`, `startSync`/`syncNow`, `useSyncStatus` (Task 4); `enqueueAll`, `wipeLocal`, `getSyncState`/`setSyncState` (Task 3).
- Produces: stany sekcji: brak env → „Konto jest niedostępne w tej wersji”; wylogowany → logowanie / rejestracja (hasło ≥ 8, komunikat „Sprawdź skrzynkę, by potwierdzić adres”) / „Nie pamiętam hasła” (e-mail z linkiem `redirectTo = <origin>/ustawienia?konto=nowe-haslo`) / „Kontynuuj z Google” (`signInWithOAuth`, `redirectTo = <origin>/ustawienia`); `?konto=nowe-haslo` → formularz nowego hasła (`updateUser`); zalogowany → e-mail, status sync (3 teksty z Global Constraints + „Synchronizuję…”, „Zaloguj się ponownie”), „Synchronizuj teraz”, „Wyloguj” (dialog: „Zostaw dane na tym urządzeniu” / „Usuń dane z tego urządzenia” → `wipeLocal`), „Usuń konto” (dialog z wpisaniem „USUŃ”/„DELETE”; `rpc('delete_account')`, potem `signOut`; dane lokalne zostają, chyba że zaznaczono „Usuń też z tego urządzenia”).
  - Pierwsze logowanie: `syncState.ownerId` puste → `enqueueAll`, zapis `ownerId`; inne niż bieżący → dialog „Dodać dane z tego urządzenia do konta <e-mail>?” (Tak → `enqueueAll`; Nie → `wipeLocal`), potem `syncNow`.

- [ ] **Step 1: Testy (czerwone, atrapa klienta)** — tylko logika warunkowa: brak env → tekst niedostępności; hasło 7 znaków → błąd bez wywołania `signUp`; logowanie na inne konto → dialog dodania danych; wylogowanie z „Usuń dane” woła `wipeLocal`; usunięcie konta wymaga wpisania słowa.
- [ ] **Step 2–4:** implementacja; `npx vitest run src/screens/settings` → PASS; parzystość i18n (`npm test` — istniejący test kluczy).
- [ ] **Step 5:** Commit `Konto: logowanie, rejestracja, reset, Google, wylogowanie, usunięcie`.

### Task 6: Jedna aktywna sesja na konto

**Model:** Sonnet

**Files:**
- Modify: `src/screens/focus/FocusSetup.tsx` (+ test), `src/domain/session.ts` (+ test), i18n

**Interfaces:**
- Produces: `activeElsewhere(sessions: FocusSession[], deviceId: string, now: number): FocusSession | undefined` (domena) — sesja `running`/`paused` z innym `deviceId` i `updatedAt` w ciągu ostatnich **12 h** (starsza = porzucona, nie blokuje).
  - `FocusSetup`: gdy jest taka sesja → zamiast „Start” komunikat „Sesja trwa na innym urządzeniu” i przycisk „Zakończ tamtą i zacznij tutaj” (kończy tamtą jako `abandoned` przez istniejące `repos.sessions.end`, potem start).

- [ ] **Step 1:** Testy domeny (inne urządzenie < 12 h blokuje, > 12 h nie, to samo urządzenie nie) i komponentu (komunikat + przycisk).
- [ ] **Step 2–4:** implementacja; `npx vitest run src/domain/session src/screens/focus` → PASS.
- [ ] **Step 5:** Commit `Fokus: jedna aktywna sesja na konto`.

### Task 7: E2E dwóch urządzeń, CI, dokumentacja

**Model:** Sonnet

**Files:**
- Create: `e2e/sync.spec.ts` (tag `@supabase`; projekt chromium; build z `VITE_SUPABASE_URL=http://127.0.0.1:54321` i kluczem anon z `supabase status`)
- Modify: `.github/workflows/ci.yml` (osobny job `supabase`: `supabase/setup-cli@v1`, `supabase start`, `npm run db:test`, `npm run test:supabase`, build z env lokalnym, `npx playwright test e2e/sync.spec.ts --project=chromium`), `package.json` (`e2e` pomija `@supabase`; `e2e:sync`)
- Create: `docs/wdrozenie-supabase.md` (kroki autora w chmurze: projekt EU Frankfurt, `supabase link`, `supabase db push`, SMTP Gmail z hasłem aplikacji w panelu, Google OAuth client, URL-e przekierowań pages.dev, zmienne w Cloudflare Pages)
- Modify: `docs/postep-prac.md`, `CLAUDE.md` (linia „Konta i sync (2)”), spec `§23 Uwagi z etapu 2`, roadmapa

- [ ] **Step 1:** `sync.spec.ts`: kontekst 1 rejestruje konto (potwierdzenie przez `auth.admin` w `beforeAll` albo `enable_confirmations=false` tylko w env testowym), dodaje zadanie i notatkę; kontekst 2 loguje się → widzi oba po „Synchronizuj teraz”; odhaczenie w 2 → widoczne w 1; wylogowanie z „Usuń dane” czyści Dziś. axe na sekcji Konto (zalogowany i wylogowany).
- [ ] **Step 2:** lokalnie `npm run e2e:sync` → PASS; `npm run e2e` (bez `@supabase`) bez zmian.
- [ ] **Step 3:** CI, dokumentacja, commit `Sync: e2e dwóch urządzeń, CI z lokalnym Supabase, instrukcja wdrożenia`.
