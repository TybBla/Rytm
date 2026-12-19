# Etap 1e: Notatki — TipTap, `[[linki]]`, backlinki, eksport MD/HTML, druk — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Działający ekran Notatki: lista z wyszukiwarką i filtrem statusu (Nasiono/Krzew/Drzewo), edytor TipTap 3 z pełnym zakresem formatowania ze spec §5 (pływający pasek przy zaznaczeniu, pasek nad klawiaturą na telefonie, menu `/`, wyszukiwarka `[[`), linki `wikiLink` odporne na zmianę nazwy, backlinki, martwe linki po usunięciu, autozapis, który nie gubi pracy (ukrycie karty, zamknięcie, dwie karty, `versionchange`, IME), eksport Markdown (stratny) i HTML (DOMPurify), widok druku `/notatki/:id/druk` + `window.print()`, wejścia „Nowa notatka z tego zadania/sesji”.

**Architecture:** Dokument notatki to JSON TipTap w rekordzie `Note` (Dexie, schemat bez zmian wersji — indeksy `title`, `*linkedNoteIds`, `updatedAt` są od 1a). Czysta logika dokumentu (normalizacja do białej listy węzłów, `linkedNoteIds`, tekst do wyszukiwania, Markdown, nazwy plików) w `src/domain/note*.ts`; zapis (CAS na `fieldClock.doc`, kopia konfliktowa, przywracanie) w repozytorium; autozapis jako testowalny `NoteSaver` z wstrzykiwanym `persist`. Jedna karta edytuje daną notatkę (blokada Web Locks `rytm-note:<id>` przez uogólniony `createTabCoordinator` z 1d), pozostałe pokazują ją tylko do odczytu na żywo. TipTap, DOMPurify i ProseMirror są wyłącznie w leniwych chunkach `NoteEditorScreen` i `NotePrintScreen` (`React.lazy`); lista notatek zostaje w głównym chunku bez TipTapa.

**Tech Stack:** React 19, React Router 7 (Zod w parametrach), Dexie 4 + dexie-react-hooks, **TipTap 3 (nowe zależności, wszystkie `@tiptap/*` w tej samej wersji `^3`)**: `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-align`, `@tiptap/extension-table`, `@tiptap/extension-list` (TaskList/TaskItem), `@tiptap/extensions` (Placeholder), `@tiptap/suggestion`, `@floating-ui/dom` (peer `@tiptap/react/menus`), **DOMPurify 3 (nowa)**, Tailwind 4 + shadcn (`alert-dialog`, `toggle-group`, `sheet`, `sonner` już są), i18next, Web Locks + BroadcastChannel, `visualViewport`, Vitest (+ fake-indexeddb, Testing Library, fast-check), Playwright, @axe-core/playwright.

**Spec:** `docs/superpowers/specs/2026-12-18-rytm-design.md` (§1 nie-cele: obrazki, CRDT, graf; anty-cel: utrata pracy; §4 Notatki; §5 ekran 3 i „Notatki — zakres formatowania”, zasady UX; §6 `Note`, indeksy, duplikaty tytułów; §7.5; §8 kopia konfliktu dla notatek; §9 dane badania — liczba notatek/statusów/linków; §11 druk `/notatki/:id/druk`; §12 testy, NFR1 500 notatek, fast-check doc→Markdown; §14 modele; §17, §19, §20), roadmapa `docs/superpowers/plans/2026-12-18-roadmap.md` (1e), `CLAUDE.md` (stos, 1b–1d), poprzedni plan `docs/superpowers/plans/2026-12-19-etap-1d-fokus.md` (koordynator kart, `versionchange`), design `docs/design/README.md` + `src/styles/theme.css`, makieta `docs/mockups/ekran_Notatki.html` (lista: wyszukiwarka, chipy statusu, karta z tytułem, statusem, zajawką i „3 linki · 2 backlinki”; kolory makiety sprzed etapu 0 — obowiązują tokeny).

## Global Constraints

- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; **zakaz `any`**; `as` tylko z komentarzem `// cast: <powód>`. `npm run typecheck && npm run lint && npm test` = 0 błędów po każdym zadaniu.
- `src/domain/**` bez React, Dexie, DOM, TipTapa, `Date.now()` — czas parametrem. Pokrycie `src/domain` ≥ 90%. fast-check: zawsze `await fc.assert(...)`.
- Testy jsdom (`*.test.tsx`) z fake-indexeddb fałszują **tylko `Date`** (`vi.useFakeTimers({ toFake: ['Date'] })`) — pełne fałszywe timery zawieszają fake-indexeddb. Pełne fałszywe timery tylko w testach bez IndexedDB (np. `noteSaver.test.ts`). Zachowanie edytora (pisanie, menu, schowek, IME, cofanie) testuje e2e; jsdom tylko schemat (`generateJSON`/`generateHTML`) i logika komponentów.
- Zapisy wyłącznie przez repozytoria z `now = Date.now()` (outbox, `fieldClock`); operacje wielotabelowe w jednej transakcji `rw` obejmującej `outbox` (wzorzec `insertIn`/`updateIn`). Sync dopiero w etapie 2 — outbox tylko zapełniamy.
- Treść notatki renderuje ProseMirror (edytor lub edytor `editable: false`) — **żadnego `innerHTML`/`dangerouslySetInnerHTML`** w aplikacji; eksport HTML przez DOMPurify; bez obrazków (brak rozszerzenia Image, `<img>` z wklejki odpada w schemacie).
- Bundle: `@tiptap/*`, `prosemirror-*`, `dompurify` importowane **tylko** w `src/screens/notes/editor/**`, `src/screens/notes/export/**`, `src/screens/notes/NoteEditorScreen.tsx`, `src/screens/notes/NotePrintScreen.tsx` (reguła ESLint `no-restricted-imports`, Task 6); te dwa ekrany ładowane `React.lazy`. Po buildzie główny chunk (`dist/assets/index-*.js`) nie zawiera ciągu `ProseMirror` i rośnie o ≤ 25 kB względem 891 kB.
- Eksport badawczy: o notatkach tylko liczby (`count`, `by_status`, `links`) — nigdy tytuł ani treść.
- UX: cele dotykowe ≥ 44 px (przyciski pasków edytora 44×44), tekst ≥ 13 px, kontrast tekstu ≥ 4,5:1 (także kolory tekstu notatki na zakreślaczach), stan nigdy tylko kolorem (status = ikona + słowo, martwy link = przekreślenie + ikona + `title`), łagodny ton; w 360 px przy `textScale: 'xlarge'` brak poziomego przewijania strony (`scrollWidth ≤ 360`; paski narzędzi przewijają się wewnątrz siebie); etykiety nawigacji stałe 13 px (nie ruszać); `prefers-reduced-motion`/`calmView` → bez animacji menu.
- Tokeny tylko w `src/styles/theme.css`; w komponentach klasy Tailwind/`var(--…)`, bez hex. Klasy treści notatki (`note-c-*`, `note-hl-*`, `note-callout-*`, typografia edytora, druk) w `src/styles/notes.css` przez `var(--color-…)`.
- i18n: każdy tekst przez `t()`, klucze PL i EN identyczne (test z 1b); liczba mnoga przez `pluralKey` z `src/app/format.ts`.
- Repo publiczne: tytuły w testach neutralne („Notatka A”, „Zadanie A”).
- Gałąź `etap-1e` z `main` (7de3ef4); na koniec fast-forward do `main` i push. Każdy commit kończy się stopką:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018xPgkJKWLwhMqQWv9exhey
  ```

## Rulings (decyzje podjęte bez autora)

Format: decyzja — dlaczego — koszt, jeśli błędna.

1. **Ruling:** Bez nowej wersji Dexie: `Note` zostaje `{ title, doc, status, linkedNoteIds }`; `NoteDocSchema` zostaje luźny (kopie zapasowe z dowolnym JSON-em dokumentu nadal się importują), a **każde** wejście dokumentu do edytora, druku lub eksportu przechodzi przez `normalizeDoc` (biała lista węzłów, znaczników i atrybutów; nieznany węzeł → jego dzieci/tekst, nieznany znacznik/atrybut → odrzucony) — indeksy z 1a wystarczają; walidacja na wejściu edytora chroni przed `RangeError` ProseMirrora po imporcie — koszt: atrybut spoza listy (np. nowy w kolejnej wersji TipTapa) jest po cichu zastępowany domyślnym; lista w jednym miejscu (Task 1).
2. **Ruling:** Kolory tekstu (8: gray, brown, red, orange, yellow, green, blue, purple) i zakreślacze (6: yellow, green, blue, pink, orange, purple) to własne znaczniki `noteColor { color: klucz }` / `noteHighlight { color: klucz }` z kluczem palety, renderowane klasą `note-c-<klucz>`/`note-hl-<klucz>`; wklejone z zewnątrz `style="color:…"`/`<mark style>` **odpadają** (zostają tylko `data-color` z Rytmu) — §5 wymaga ~8 kolorów z kontrastem AA w obu motywach; klucze zamiast hex pozwalają ciemnemu motywowi przemapować wartości — koszt: kolory z Worda/stron znikają przy wklejeniu.
3. **Ruling:** Wartości palety (theme.css, sprawdzane testem kontrastu ≥ 4,5:1 na `paper` i na każdym zakreślaczu): tekst gray `#5c5a52`, brown `#7a4a2c`, red `#a3342b`, orange `#8a4310`, yellow `#6e5418`, green `#3f5a44`, blue `#2f5b8a`, purple `#6b3f8f`; zakreślacze yellow `#f7e3a1`, green `#d9e8c9`, blue `#d6e4f2`, pink `#f4d6dc`, orange `#f6dcc3`, purple `#e4d9f0`; callout: sage = `block-study`, clay = `block-work`, sand = `block-reading`, sky `#dde7ef` — wyliczone pod próg AA (orange pierwotnie 4,57:1, przyciemniony) — koszt: dobór wizualny bez oka autora (**do akceptacji autora**); zmiana to edycja tokenów, test pilnuje kontrastu.
4. **Ruling:** Callout = węzeł blokowy `callout { emoji, color }` z treścią `block+`; emoji z zamkniętej listy `💡 ⚠️ ✅ 📌 ❓ 📝` (wybór w małym popoverze), kolor z 4 tintów — dowolne emoji wymagałoby pickera (bundle, a11y) — koszt: brak własnych emoji.
5. **Ruling:** `wikiLink { noteId, label }` to inline atom; `label` = tytuł w chwili wstawienia, wyświetlany jest **bieżący** tytuł celu (NodeView czyta tytuły z `useLiveQuery(() => db.notes.bulkGet(ids))` dla id linków tej notatki — nie całej tabeli, więc autozapis nie przelicza 500 rekordów); cel usunięty/nieistniejący → link „martwy”: `text-muted line-through`, ikona `Unlink`, `title` „Notatka usunięta”, tekst = `label`; zapis nie przepisuje `label` — §7.5 („etykieta aktualizowana przy renderze”) — koszt: eksport czyta tytuły w chwili eksportu (spójne).
6. **Ruling:** `linkedNoteIds` = unikalne `noteId` węzłów `wikiLink` w kolejności dokumentu, **bez** własnego id (link do siebie nie jest backlinkiem); liczone w repozytorium przy każdym zapisie `doc`, nigdy w UI; `notes.update` odrzuca `doc`/`linkedNoteIds` (`TypeError`) — jedyna droga to `saveContent`/`create` — §7.5 — koszt: brak.
7. **Ruling:** Link do nieistniejącej notatki: (a) w wyszukiwarce `[[` przy braku tytułu równego zapytaniu (porównanie `foldForSearch`) ostatnia pozycja „Utwórz notatkę „X”” tworzy notatkę o tytule X (Nasiono) i wstawia link; (b) klik w martwy link otwiera popover z „Utwórz notatkę „<label>””, który tworzy notatkę i **przepina tylko ten węzeł** na nowe id — §7.5 — koszt: inne martwe linki do tej samej usuniętej notatki zostają martwe (osoba może je przepiąć tak samo).
8. **Ruling:** Usunięcie notatki = tombstone z dialogu; przy backlinkach dialog mówi „Na tę notatkę wskazuje N notatek. Linki w nich zostaną wyszarzone.”; po usunięciu toast „Usunięto notatkę” z „Cofnij” przez 5 s (`notes.restore` czyści `deletedAt`, zegar pola = teraz) — §7.5, anty-cel „utrata pracy”, wzorzec cofnięcia z 1c — koszt: przy sync (etap 2) przywrócenie to zwykła zmiana pola `deletedAt` (LWW), do przeglądu tam.
9. **Ruling:** Nowa notatka nie powstaje w bazie, dopóki nie ma treści: „Nowa notatka” → `/notatki/<newId()>?nowa=1` (szkic z gotowym id); pierwszy niepusty zapis wstawia rekord z tym id i zdejmuje `?nowa` (`replace`, ta sama trasa — edytor się nie przemontowuje); notatka utworzona w tej wizycie i opuszczona pusta (tytuł pusty, `isDocEmpty`, bez backlinków) jest usuwana (`removeIfEmpty`); stara notatka wyczyszczona celowo zostaje — puste notatki-śmieci psują listę i eksport badawczy (`count`) — koszt: przeładowanie pustego szkicu bez `?nowa` (np. skopiowany adres) pokazuje „Nie ma takiej notatki”.
10. **Ruling:** Autozapis: debounce 800 ms od ostatniej zmiany, ale nie rzadziej niż co 5 s ciągłego pisania (`MAX_WAIT_MS`); zapisy szeregowane (nigdy dwa `persist` naraz), migawka czytana z edytora dopiero w chwili zapisu, identyczna z ostatnio zapisaną (porównanie `JSON.stringify`) → bez zapisu; status w nagłówku „Zapisywanie…” / „Zapisano” / „Nie zapisano — ponawiam” (`role="status"`) — §1 anty-cel; liczba zapisów proporcjonalna do pauz w pisaniu — koszt: przy awarii przeglądarki tracimy najwyżej ~0,8–5 s pisania, a i to zwykle ratuje Ruling 11.
11. **Ruling:** Opróżnianie przy `visibilitychange→hidden`, `pagehide`, odmontowaniu, oddaniu karty i `versionchange`: najpierw **synchronicznie** szkic awaryjny `localStorage['rytm.noteDraft.<id>'] = { v: 1, noteId, title, doc, status, baseDocClock, at }` (tylko gdy są niezapisane zmiany; błąd/limit pamięci połykany), potem zapis do Dexie; szkic usuwany po udanym zapisie tej samej migawki. Przy otwarciu notatki (karta-właściciel) `resolveDraft`: treść równa rekordowi → usuń szkic; `baseDocClock === fieldClock.doc` rekordu → wczytaj szkic do edytora i zapisz (toast „Przywrócono niezapisane zmiany”); rekord zmieniony od tamtej pory → szkic jako kopia konfliktowa (Ruling 13); brak rekordu (szkic nowej notatki) → utwórz z niego — zapis IndexedDB w `pagehide` nie ma gwarancji ukończenia, `localStorage` jest synchroniczny — koszt: jedna kopia treści w `localStorage` do najbliższego udanego zapisu (dane lokalne, nie wychodzą z urządzenia).
12. **Ruling:** Jedna karta edytuje notatkę: blokada `rytm-note:<id>` i kanał `rytm-note:<id>` przez `createTabCoordinator` z 1d uogólniony o `lockName`/`channelName` (domyślnie nazwy Fokusu); druga karta widzi notatkę **tylko do odczytu, odświeżaną na żywo**, z paskiem „Ta notatka jest otwarta do edycji w innej karcie” i przyciskiem „Edytuj tutaj” (`takeOver`); właściciel w `onLost` synchronicznie zaczyna `flushSync()` (szkic + transakcja), potem przechodzi w odczyt; bez Web Locks (Ruling 5 z 1d) karta przy montowaniu woła `takeOver()` (najnowsza wygrywa) — spec §8 ma LWW + kopię dla dwóch urządzeń; dla dwóch kart tego samego urządzenia ping-pong kopii przy równoczesnym pisaniu byłby gorszy niż jeden pisarz — koszt: osoba w drugiej karcie musi kliknąć „Edytuj tutaj”.
13. **Ruling:** Zabezpieczenie zapasowe (wyścig przy przejęciu, brak blokad): `saveContent` porównuje `fieldClock.doc` rekordu z `baseDocClock` edytora (compare-and-set jak w sesjach 1d); różne → w **jednej transakcji** zapisana w bazie wersja ląduje jako nowa notatka „<tytuł> (wersja z innej karty, 19.12, 14:05)” (ten sam status, przeliczone `linkedNoteIds`), a w miejscu zostaje wersja zapisywana teraz (nowsza), toast z linkiem do kopii; `title`/`status` bez kopii — LWW per pole (zapisujemy tylko pola zmienione od ostatniej migawki) — §8 („nowsza w miejscu, starsza jako nowa notatka; nic nie ginie”) — koszt: rzadkie kopie do ręcznego scalenia; nigdy cicha utrata.
14. **Ruling:** Notatka usunięta w innej karcie w trakcie edycji: zapis zwraca `deleted` (repo nie wskrzesza), edytor przechodzi w odczyt z paskiem „Ta notatka została usunięta” i „Przywróć” (restore + zapis oczekującej migawki); niezapisane zmiany są w szkicu (Ruling 11) — koszt: brak.
15. **Ruling:** `versionchange` Dexie: `DataProvider` przed `db.close()` woła zarejestrowane hooki opróżniania (`sync()` wszystkich, potem `Promise.all(async())` z limitem 1 s), dopiero potem zamyka bazę i pokazuje „Odśwież” (1d) — inaczej debounce w toku ginie z zamkniętym połączeniem; reszta i tak jest w szkicu awaryjnym — koszt: aktualizacja w drugiej karcie czeka do 1 s dłużej.
16. **Ruling:** IME/kompozycja (także Gboard, który komponuje każde słowo): zapis z timera odkładany, gdy `editor.view.composing`, do `compositionend`; `hidden`/`pagehide`/oddanie karty zapisują mimo kompozycji (czytanie stanu nie przerywa kompozycji); karta-właściciel **nigdy** nie wywołuje `setContent` z bazy po montażu (żadnego echa własnego zapisu), więc kursor, kompozycja i historia cofania przeżywają zapis; historia cofania nie przeżywa przeładowania ani przejęcia (świeży edytor) — koszt: brak.
17. **Ruling:** Wklejanie: ProseMirror filtruje HTML schematem (bez obrazków, skryptów, styli); link www tylko `http:`, `https:`, `mailto:` (`isAllowedUri`), inne protokoły → zwykły tekst; wklejka z `text/plain` dłuższym niż `MAX_PASTE_CHARS = 100 000` znaków jest **odrzucana w całości** z toastem „Ten tekst jest za długi, by wkleić go naraz (maks. 100 000 znaków). Wklej go w częściach.” (nic nie jest przycinane po cichu); tekst `[[X]]` wklejony nie zamienia się w link — §7.5; ochrona przed zawieszeniem karty i wielomegabajtowymi zapisami co 800 ms — koszt: bardzo długie teksty trzeba wklejać kawałkami.
18. **Ruling:** Tytuł to osobne pole (`textarea` z autowysokością, `maxLength` 200, Enter → fokus do treści), nie pierwszy nagłówek dokumentu; pusty tytuł wyświetlany jako „Bez tytułu”; duplikaty dozwolone (§6) — rekord ma `title` jako indeks i źródło etykiet linków — koszt: brak.
19. **Ruling:** Status: nowa notatka = Nasiono; przełącznik segmentowy Nasiono | Krzew | Drzewo w nagłówku edytora (ikona `Sprout`/`Shrub`/`TreeDeciduous` + słowo), zapis natychmiastowy (`saver.change()` + `flush()`); filtr listy: Wszystkie / Nasiona / Krzewy / Drzewa w URL `?status=nasiono|krzew|drzewo`; filtr „Do powtórki” z makiety pominięty (nie ma go w spec, powtórki rozłożone to nie-cel) — koszt: brak.
20. **Ruling:** Wyszukiwanie: po tytule i tekście (z bieżącymi tytułami linków), bez wielkości liter i polskich znaków (`foldForSearch`: NFD, usunięcie `\p{M}`, `ł→l`, `toLocaleLowerCase('pl')`), wszystkie słowa zapytania muszą wystąpić; kolejność: trafienia w tytule, potem w treści, w obu grupach `updatedAt` malejąco; pusta fraza → wszystkie po `updatedAt`; `?q=` w URL (wartość wpisywana z debounce 150 ms, `replace`); lista w pamięci bez wirtualizacji — 500 notatek (NFR1) to ~500 wierszy DOM; budżet sprawdzany testem — koszt: przy tysiącach notatek potrzebny indeks/wirtualizacja (poza zakresem pilotażu).
21. **Ruling:** Wiersz listy (min. 46 px, cały jest linkiem): tytuł, status (ikona + słowo), zajawka pierwszych 140 znaków tekstu, „N linków · M linków zwrotnych” (`pluralKey`; liczone tylko do/od żywych notatek); przycisk „Nowa notatka” w nagłówku ekranu (bez FAB — design: „bez pływającego przycisku”); pusty stan z jednym przyciskiem „Nowa notatka”; brak wyników → „Nic nie znaleziono” + „Wyczyść wyszukiwanie” — §5, makieta — koszt: brak.
22. **Ruling:** Paski narzędzi: (a) pływający pasek przy niepustym zaznaczeniu (BubbleMenu): B, I, U, S, kolor, zakreślacz, link www, link do notatki; (b) pasek stały: na urządzeniach z `pointer: coarse` przy fokusie w treści przyklejony nad klawiaturą (`bottom = innerHeight − (visualViewport.height + visualViewport.offsetTop)`, aktualizowany na `resize`/`scroll` `visualViewport`), na `pointer: fine` przyklejony u góry edytora; zawartość: cofnij, ponów, typ bloku (Tekst/H1/H2/H3), lista punktowana, lista zadań, `[[`, „+” (otwiera menu `/`); przewija się poziomo wewnątrz siebie; przyciski 44×44 z `aria-label` i `aria-pressed`; (c) menu `/` (Suggestion, `char: '/'`): Tekst, Nagłówek 1–3, Lista punktowana, Lista numerowana, Lista zadań, Cytat, Callout, Tabela 3×3, Blok kodu, Linia, Link do notatki — filtrowane wpisywaniem, strzałki/Enter/Esc, `role="listbox"`; wyrównanie, tabela (dodaj/usuń wiersz/kolumnę) i callout (emoji, kolor) mają małe kontrolki widoczne, gdy kursor jest w takim bloku — §5 — koszt: brak wyrównania w pływającym pasku (jest w pasku stałym w menu typu bloku).
23. **Ruling:** Wyszukiwarka `[[` (Suggestion, `char: '[['`, `allowSpaces: true`): do 8 tytułów pasujących (`suggestNoteTitles`, bez bieżącej notatki, bez usuniętych) + „Utwórz notatkę „X””; lista notatek czytana raz przy otwarciu wyszukiwarki; przycisk „Link do notatki” w paskach wstawia `[[` i otwiera tę samą wyszukiwarkę — §5 („wyszukiwarka po `[[` i przycisk”) — koszt: brak.
24. **Ruling:** Eksport per notatka z menu „⋯” edytora: „Pobierz Markdown (.md)”, „Pobierz HTML (.html)”, „Drukuj / PDF”; eksport zbiorczy notatek do MD/HTML nie w 1e (kopia JSON obejmuje wszystko; „dopracowanie” w etapie 5 roadmapy) — koszt: kto chce wszystkie notatki jako MD, eksportuje po jednej.
25. **Ruling:** Markdown (stratny, GFM): `# <tytuł>` na początku (gdy niepusty), nagłówki `#`–`###`, `**`/`*`/`~~`/`` ` ``, link `[tekst](url)`, `[[<bieżący tytuł>]]` (martwy → `[[<label>]]`), listy `-`/`1.`/`- [ ]`/`- [x]` (wcięcie 2 spacje na poziom), cytat i callout jako `> ` (callout: `> 💡 …`), linia `---`, blok kodu w płotku dłuższym niż najdłuższy ciąg `` ` `` w treści, tabela GFM (komórka = tekst w linii, `|` zescapowany, pierwszy wiersz = nagłówek), twarde złamanie `\` + `\n`; **gubione**: podkreślenie, kolor, zakreślacz, wyrównanie, kolor calloutu; znaki specjalne tekstu escapowane — §4 („Markdown stratny”), §12 (stabilność dla podzbioru) — koszt: brak importu MD (nie w zakresie).
26. **Ruling:** HTML: `generateHTML(normalizeDoc(doc), buildExtensions({ mode: 'export', resolveTitle }))` → `DOMPurify.sanitize` (profil `html`, `ALLOWED_URI_REGEXP` tylko http/https/mailto, bez `style`) → pełny dokument z `<meta charset="utf-8">`, `<title>` (tekst, nie HTML), `<h1>` z tytułem i blokiem `<style>` budowanym z bieżących wartości `--color-note-*` (`getComputedStyle(document.documentElement)`), więc kolory przeżywają bez kopiowania hex poza theme.css; `wikiLink` → `<span class="note-link">tytuł</span>` (bez `href` — inne notatki nie są w pliku) — §7.5 — koszt: linki między notatkami w pliku nie są klikalne.
27. **Ruling:** Druk: `/notatki/:id/druk` w `AppLayout` (FocusRuntime dalej działa), bez `NavBar` i paska sesji; treść w edytorze `editable: false` z tymi samymi rozszerzeniami (ProseMirror, nie `innerHTML`); pasek „Drukuj” / „Wróć” ukryty w `@media print`; wejście z menu edytora przekazuje `state: { autoPrint: true }` → `window.print()` raz po wyrenderowaniu (przeładowanie nie drukuje ponownie); `@page { margin: 2cm }`, `print-color-adjust: exact` dla zakreślaczy, martwy link drukowany jak zwykły tekst — §11 — koszt: na iPhonie `window.print()` w PWA do sprawdzenia ręcznie (checklista).
28. **Ruling:** „Nowa notatka z tej sesji” (podsumowanie Fokusu): jedna notatka na sesję — `FocusSession.noteId` (pole jest od 1a) wskazuje żywą notatkę → przycisk „Otwórz notatkę z tej sesji”; inaczej tworzy notatkę (tytuł = tytuł zadania albo „Sesja 19 grudnia, 09:30”) i ustawia `noteId` w tej samej transakcji. „Nowa notatka z tego zadania” (arkusz zadania w trybie edycji): zawsze nowa notatka o tytule zadania (bez nowego pola w `Task` — schemat zadania bez zmian) — §5 — koszt: dwukrotne kliknięcie przy zadaniu daje dwie notatki o tym samym tytule (dozwolone, widać na liście).
29. **Ruling:** Eksport badawczy: `notes.links` liczy pary (żywa notatka → żywy cel ≠ ona sama); martwe linki i linki do siebie nie są liczone (dotąd: suma `linkedNoteIds.length`) — „liczba linków” ma mierzyć powiązania wiedzy, nie śmieci po usunięciach; schemat eksportu (`schema_version`) bez zmian — koszt: zmiana definicji jednej zmiennej pilotażu przed jego startem — **do zapisania w metodologii (promotor)**.
30. **Ruling:** `React.lazy` dla `NoteEditorScreen` i `NotePrintScreen` z `<Suspense fallback={<RouteLoading />}>` (spokojny tekst „Wczytywanie…” po 300 ms, bez skoku układu); błąd ładowania chunka → istniejący `errorElement` (`ErrorScreen kind="route"`, przycisk odświeżenia); chunki są w precache Workboksa (`globPatterns` obejmuje `*.js`), więc edytor działa offline — CLAUDE.md (bundle 891 kB) — koszt: pierwsze otwarcie notatki online ładuje ~300–400 kB.

## Review Focus

1. **Zamknięcie/ukrycie karty tuż po pisaniu** (przełączenie aplikacji na telefonie, zamknięcie karty w oknie debounce, padnięcie baterii) — po ponownym otwarciu cały tekst jest, bez pytania; najwyżej toast „Przywrócono niezapisane zmiany” (testy w Task 4 i Task 7, e2e w Task 11).
2. **Ta sama notatka w dwóch kartach** (telefon z dwiema kartami, laptop z dwoma oknami) — pisać można w jednej, druga pokazuje na żywo i „Edytuj tutaj”; po przejęciu żaden znak nie znika, a w razie wyścigu powstaje kopia, nie cicha utrata (testy w Task 3, Task 4, e2e w Task 11).
3. **Klawiatura z kompozycją (Gboard/iOS, autokorekta)** — autozapis w połowie słowa nie przerywa słowa, nie przeskakuje kursor, a Ctrl+Z / „Cofnij” po zapisie dalej cofa ostatnią zmianę (test w Task 4, e2e cofania w Task 11).
4. **Zmiana nazwy lub usunięcie notatki, do której prowadzą linki** — linki pokazują nowy tytuł bez edycji notatek źródłowych; po usunięciu są wyszarzone i przekreślone, panel backlinków się aktualizuje, „Cofnij” przywraca żywe linki (testy w Task 3, Task 6, e2e w Task 11).
5. **Wklejka z Worda/strony WWW** (kolory, obrazki, skrypty, `javascript:` w linku, bardzo długi tekst) — zostaje czysty tekst z obsługiwanym formatowaniem, bez obrazków i niebezpiecznych linków, bardzo długa wklejka jest odrzucona z komunikatem, karta się nie zawiesza (testy w Task 6, e2e w Task 11).

---

## Struktura plików

```
src/domain/noteDoc.ts (+ noteDoc.test.ts, noteDoc.property.test.ts)          # typy, normalizeDoc, linkedNoteIds, tekst, pustość, palety
src/domain/noteMarkdown.ts (+ .test.ts, .property.test.ts)                    # docToMarkdown, escape, exportFileName
src/domain/noteSearch.ts (+ noteSearch.test.ts)                               # foldForSearch, buildNoteList, filterNotes, suggestNoteTitles
src/domain/research.ts (+ research.test.ts)                                   # links: tylko żywe cele (Ruling 29)
src/test/arbitraries.ts                                                       # noteDocArb (realistyczne dokumenty)
src/data/repositories.ts (+ repositories.test.ts), src/data/notesNfr.test.ts  # notes.create/saveContent/restore/removeIfEmpty/forSession
src/app/focus/tabCoordinator.ts (+ test)                                      # lockName/channelName
src/app/notes/noteSaver.ts (+ .test.ts), noteDraft.ts (+ .test.ts), noteCoordinator.ts
src/app/flushRegistry.ts (+ .test.ts), src/app/DataProvider.tsx (+ test), src/app/hooks.ts
src/app/routes.ts (+ test), src/app/router.tsx (+ router.test.tsx), src/app/AppLayout.tsx
src/screens/NotesScreen.tsx (+ NotesScreen.test.tsx)                          # lista (bez TipTapa)
src/screens/notes/NoteRow.tsx, NoteStatusLabel.tsx, StatusFilter.tsx, RouteLoading.tsx, noteTitles.ts
src/screens/notes/NoteEditorScreen.tsx (lazy), NoteHeader.tsx, BacklinksPanel.tsx, DeleteNoteDialog.tsx, ReadOnlyBar.tsx, useNoteSession.ts
src/screens/notes/editor/extensions.ts (+ extensions.test.tsx), marks.ts, callout.ts, wikiLink.tsx, pasteGuard.ts,
       BubbleToolbar.tsx, EditorToolbar.tsx, useKeyboardInset.ts (+ test), SlashMenu.tsx, slashItems.ts (+ test), NoteLinkSuggestion.tsx,
       SuggestionPopup.tsx, ColorPicker.tsx, LinkDialog.tsx, BlockControls.tsx
src/screens/notes/export/exportHtml.ts (+ exportHtml.test.tsx), download.ts
src/screens/notes/NotePrintScreen.tsx (lazy)
src/screens/focus/FocusSummary.tsx (+ test), src/screens/today/TaskSheet.tsx (+ test)  # wejścia
src/styles/theme.css (paleta), src/styles/notes.css (klasy treści, druk), src/styles/theme.test.ts (kontrast)
src/i18n/pl.ts, en.ts                                                         # notes.*
eslint.config.js                                                              # no-restricted-imports @tiptap/dompurify
e2e/notes.spec.ts, e2e/fixtures/notes500.ts
```

---

### Task 1: Model dokumentu notatki (domena)
**Model:** Opus 5.5

**Files:** Create `src/domain/noteDoc.ts`, `src/domain/noteDoc.test.ts`, `src/domain/noteDoc.property.test.ts`; Modify `src/test/arbitraries.ts` (`noteDocArb`, `noteArb` używa `noteDocArb`).

**Interfaces:**
- Consumes: nic (Zod).
- Produces:
  - `NOTE_TEXT_COLORS = ['gray','brown','red','orange','yellow','green','blue','purple'] as const`, `type NoteTextColor`; `NOTE_HIGHLIGHTS = ['yellow','green','blue','pink','orange','purple'] as const`, `type NoteHighlight`; `CALLOUT_COLORS = ['sage','clay','sand','sky'] as const`; `CALLOUT_EMOJI = ['💡','⚠️','✅','📌','❓','📝'] as const`; `TEXT_ALIGNS = ['left','center','right','justify'] as const`; `LINK_PROTOCOLS = ['http:','https:','mailto:'] as const`; `WIKI_LINK = 'wikiLink'`; `MAX_LABEL_CHARS = 200`.
  - `interface NoteMark { type: string; attrs?: Record<string, unknown> }`; `interface NoteNode { type: string; attrs?: Record<string, unknown>; content?: NoteNode[]; marks?: NoteMark[]; text?: string }`; `interface NoteDoc { type: 'doc'; content: NoteNode[] }`.
  - `emptyDoc(): NoteDoc` → `{ type: 'doc', content: [{ type: 'paragraph' }] }`.
  - `normalizeDoc(input: unknown): NoteDoc` — Ruling 1. Biała lista (węzeł → dozwolone atrybuty; dzieci): `doc` (bloki), `paragraph {textAlign}`, `heading {level 1–3, textAlign}`, `text` (+ znaczniki), `hardBreak`, `bulletList`, `orderedList {start ≥ 1 int, type}`, `listItem`, `taskList`, `taskItem {checked: boolean}`, `blockquote`, `horizontalRule`, `codeBlock {language: string ≤ 32 | null}` (tylko `text` bez znaczników), `callout {emoji ∈ CALLOUT_EMOJI (inaczej '💡'), color ∈ CALLOUT_COLORS (inaczej 'sage')}`, `table`, `tableRow`, `tableHeader`/`tableCell {colspan, rowspan ≥ 1 int, colwidth: int[] | null}`, `wikiLink {noteId: niepusty string ≤ 64, label: string przycięty do 200}` (brak `noteId` → tekst `label`). Znaczniki: `bold`, `italic`, `underline`, `strike`, `code`, `link {href}` (protokół spoza `LINK_PROTOCOLS` lub nieparsowalny URL → znacznik odrzucony), `noteColor {color ∈ NOTE_TEXT_COLORS}`, `noteHighlight {color ∈ NOTE_HIGHLIGHTS}` (inny klucz → odrzucony). Atrybut `null`/brak → pominięty (domyślny TipTapa). Nieznany węzeł: z `text` → węzeł tekstowy; z `content` → jego dzieci w miejscu (inline w kontekście blokowym owinięte w `paragraph`); bez obu → usunięty. Pusty/niepoprawny korzeń → `emptyDoc()`. Pusty `text` usuwany. Nigdy nie rzuca.
  - `extractLinkedNoteIds(doc: NoteDoc, selfId: string): string[]` — Ruling 6.
  - `docPlainText(doc: NoteDoc, resolveTitle?: (noteId: string) => string | undefined): string` — bloki rozdzielone `\n`, komórki tabeli spacją, `hardBreak` → `\n`, `wikiLink` → `resolveTitle(noteId) ?? label`.
  - `isDocEmpty(doc: NoteDoc): boolean` — `docPlainText(doc).trim() === ''` i brak węzłów `wikiLink`, `horizontalRule`, `table`.
  - `walkDoc(doc: NoteDoc, visit: (n: NoteNode) => void): void` (pomocnicze, eksportowane dla Task 2).
- [ ] **Step 1: Testy** (`noteDoc.test.ts`):
  - `normalizeDoc(null)`, `normalizeDoc({ type: 'doc' })`, `normalizeDoc('x')` → `emptyDoc()`.
  - `{ type:'doc', content:[{ type:'image', attrs:{ src:'x' } }, { type:'paragraph', content:[{ type:'text', text:'A' }] }] }` → tylko akapit „A”.
  - nieznany blok `{ type:'columns', content:[{ type:'paragraph', … 'B' }] }` → akapit „B” w miejscu; nieznany inline `{ type:'mention', text:'@x' }` w akapicie → tekst „@x”.
  - `heading { level: 5 }` → `level` pominięty; `paragraph { textAlign:'center' }` zachowane, `textAlign:'diagonal'` pominięte.
  - znacznik `link { href:'javascript:alert(1)' }` → tekst bez znacznika; `https://example.org` zachowany; `noteColor { color:'#ff0000' }` → odrzucony; `noteColor { color:'red' }` zachowany; znacznik `fontFamily` → odrzucony.
  - `wikiLink { noteId:'', label:'X' }` → tekst „X”; `label` 300 znaków → 200.
  - `extractLinkedNoteIds` dla linków `a, b, a, self` (także w tabeli i calloutcie) → `['a','b']`.
  - `docPlainText` z `wikiLink { noteId:'a', label:'Stara' }` i `resolveTitle: a → 'Nowa'` → zawiera „Nowa”, nie „Stara”; bez resolvera → „Stara”.
  - `isDocEmpty(emptyDoc()) === true`; akapit ze spacjami → `true`; sam `horizontalRule` → `false`; sam `wikiLink` → `false`.
- [ ] **Step 2: Testy własności** (`noteDoc.property.test.ts`; `noteDocArb` — dokumenty z całego podzbioru, głębokość ≤ 3, tekst z polskimi znakami, `|`, `*`, `[`, `` ` ``): `normalizeDoc(normalizeDoc(x))` deep-equal `normalizeDoc(x)` dla `fc.jsonValue()` i `noteDocArb`; `normalizeDoc(d)` deep-equal `d` dla `d` z `noteDocArb` (generator produkuje tylko poprawne); `docPlainText(normalizeDoc(d)) === docPlainText(d)`; `normalizeDoc` nie rzuca dla `fc.anything()`.
- [ ] **Step 3:** Run `npx vitest run src/domain/noteDoc` → FAIL (moduł nie istnieje).
- [ ] **Step 4:** Implementacja w `src/domain/noteDoc.ts`; `noteDocArb` w `src/test/arbitraries.ts`, `noteArb.doc` z `noteDocArb`, `linkedNoteIds` = `extractLinkedNoteIds(doc, id)`.
- [ ] **Step 5:** Run `npx vitest run src/domain src/data && npm run test:cov` → PASS (backup property testy z 1a zielone z nowym generatorem), `src/domain` ≥ 90%.
- [ ] **Step 6:** Commit „Domena: model dokumentu notatki (normalizacja, linki, tekst)”.

---

### Task 2: Markdown, wyszukiwanie, lista i nazwy plików (domena)
**Model:** Opus 5.5

**Files:** Create `src/domain/noteMarkdown.ts`, `src/domain/noteMarkdown.test.ts`, `src/domain/noteMarkdown.property.test.ts`, `src/domain/noteSearch.ts`, `src/domain/noteSearch.test.ts`; Modify `src/domain/research.ts`, `src/domain/research.test.ts`.

**Interfaces:**
- Consumes: Task 1 (`NoteDoc`, `NoteNode`, `walkDoc`, `docPlainText`, `extractLinkedNoteIds`); `Note`, `NoteStatus` (typy z `src/data/schemas.ts`); `DayKey`.
- Produces:
  - `escapeMarkdownText(s: string): string` — poprzedza `\` znaki `` \ ` * _ [ ] < > # | ~ `` oraz `-`, `+`, `>` i `N.` na początku wiersza; `unescapeMarkdownText(s: string): string` — odwrotność.
  - `docToMarkdown(doc: NoteDoc, opts: { title: string; resolveTitle: (noteId: string) => string | undefined }): string` — Ruling 25; wynik kończy się jednym `\n`; bloki rozdzielone pustym wierszem.
  - `exportFileName(title: string, ext: 'md' | 'html', day: DayKey): string` — małe litery, polskie znaki → ASCII (`foldForSearch`), ciągi spoza `[a-z0-9]` → `-`, przycięte `-`, max 60 znaków; pusto → `notatka-<day>`; + `.<ext>`.
  - `foldForSearch(s: string): string` — Ruling 20.
  - `interface NoteListItem { id: string; title: string; status: NoteStatus; updatedAt: number; excerpt: string; links: number; backlinks: number; foldedTitle: string; foldedText: string }`.
  - `buildNoteList(notes: readonly Note[]): NoteListItem[]` — tylko żywe; tytuły linków z bieżących tytułów (mapa id→tytuł); `excerpt` = pierwsze 140 znaków `docPlainText` po złączeniu białych znaków (z `…`, gdy dłuższe); `links`/`backlinks` tylko między żywymi, bez własnego id; sort `updatedAt` malejąco, potem `id`.
  - `filterNotes(items: readonly NoteListItem[], q: { query: string; status: NoteStatus | null }): NoteListItem[]` — Ruling 20.
  - `suggestNoteTitles(items: readonly Pick<NoteListItem, 'id' | 'title' | 'foldedTitle' | 'updatedAt'>[], query: string, opts: { excludeId: string; limit: number }): { matches: { id: string; title: string }[]; exact: boolean }` — prefiks tytułu przed zawieraniem, potem `updatedAt`; `exact` = jakiś `foldedTitle === foldForSearch(query.trim())`.
  - `research.ts`: `links` wg Ruling 29.
- [ ] **Step 1: Testy** (`noteMarkdown.test.ts`, przykłady z oczekiwanym tekstem):
  - tytuł „Notatka A” + nagłówek 2 „Plan” + akapit z `**`/`*`/`~~`/podkreśleniem/kolorem → `# Notatka A\n\n## Plan\n\n**a** *b* ~~c~~ d e\n` (podkreślenie i kolor zgubione).
  - lista zadań zagnieżdżona → `- [ ] a\n  - [x] b\n`; lista numerowana `start: 3` → `3. a`.
  - callout 💡 z dwoma akapitami → `> 💡 a\n>\n> b`.
  - tabela 2×2 z `|` w komórce → wiersz nagłówka, `| --- | --- |`, `\|` w komórce.
  - blok kodu zawierający ` ``` ` → płotek z 4 `` ` ``.
  - `wikiLink { noteId:'a', label:'Stara' }`, resolver `a → 'Nowa]]'` → `[[Nowa\]\]]]`; resolver zwraca `undefined` → `[[Stara]]`.
  - link `[a](https://example.org/x_(y))` — nawias w URL zakodowany (`%28`, `%29`).
  - tekst `# nie nagłówek` w akapicie → `\# nie nagłówek`; `1. nie lista` → `1\. nie lista`.
  - `exportFileName('Łódź: plan / notatka', 'md', '2026-12-19') === 'lodz-plan-notatka.md'`; `exportFileName('  ', 'html', '2026-12-19') === 'notatka-2026-12-19.html'`.
- [ ] **Step 2: Testy własności** (`noteMarkdown.property.test.ts`, `await fc.assert`): `unescapeMarkdownText(escapeMarkdownText(s)) === s` dla `fc.string()`; w `escapeMarkdownText(s)` każdy znak specjalny jest poprzedzony nieparzystą liczbą `\`; dla dokumentów z `noteDocArb` złożonych tylko z akapitów bez `hardBreak` i bez `\n` w tekście: `docToMarkdown(d, { title: '' , …}).trimEnd().split('\n\n').length === d.content.length` (stabilność struktury), wynik nie zawiera `undefined` ani `[object Object]`; `docToMarkdown(normalizeDoc(d)) === docToMarkdown(d)`.
- [ ] **Step 3: Testy** (`noteSearch.test.ts`):
  - `foldForSearch('Łódź ŻÓŁĆ') === 'lodz zolc'`.
  - `filterNotes`: zapytanie „lodz” trafia tytuł „Łódź”; „plan fakt” trafia notatkę z oboma słowami w treści, nie tę z jednym; trafienie w tytule przed trafieniem w treści mimo starszego `updatedAt`; `status: 'tree'` zostawia tylko drzewa.
  - `buildNoteList`: notatka usunięta pominięta; link do usuniętej nie liczy się do `links`; A→B, C→B → `B.backlinks === 2`; link do siebie → `links === 0`; zajawka 141+ znaków kończy się `…`.
  - `suggestNoteTitles(…, 'pla', { excludeId: 'self', limit: 8 })` → „Plan” przed „Aplikacja”, bez `self`; zapytanie „plan ” przy tytule „Plan” → `exact: true`.
  - wydajność (NFR1): 500 notatek × ~2 kB tekstu (`buildFixtures`-podobny generator z ziarnem) — `buildNoteList` + 5 × `filterNotes` mediana < 50 ms (`performance.now()` w teście, nie w domenie).
- [ ] **Step 4: Test** (`research.test.ts`): notatki A→[B, X(usunięta), A], B→[A] → `notes.links === 2`; `JSON.stringify(export)` nie zawiera tytułów ani tekstu notatek.
- [ ] **Step 5:** Run `npx vitest run src/domain/noteMarkdown src/domain/noteSearch src/domain/research` → FAIL.
- [ ] **Step 6:** Implementacja.
- [ ] **Step 7:** Run `npm test && npm run test:cov` → PASS, `src/domain` ≥ 90%.
- [ ] **Step 8:** Commit „Domena: Markdown, wyszukiwanie notatek, liczniki linków; eksport badawczy liczy żywe linki”.

---

### Task 3: Repozytorium notatek (zapis z CAS, kopia konfliktowa, przywracanie, notatka z sesji)
**Model:** Opus 5.5

**Files:** Modify `src/data/repositories.ts`, `src/data/repositories.test.ts`, `src/data/backup.test.ts`; Create `src/data/notesNfr.test.ts`.

**Interfaces:**
- Consumes: Task 1 (`NoteDoc`, `normalizeDoc`, `extractLinkedNoteIds`, `emptyDoc`, `isDocEmpty`); istniejące `insertIn`, `updateIn`, `removeIn`, `rw`, `contexts`, `isLive`, `newId`.
- Produces (w `repos.notes`, obok istniejących `get`, `all`, `remove`, `backlinks`):
  - `create(input: { id?: string; title: string; doc?: NoteDoc; status?: NoteStatus }, now: number): Promise<Note>` — `doc` domyślnie `emptyDoc()`, `status` domyślnie `'seedling'`, `linkedNoteIds` wyliczone; istniejące `id` → `AlreadyExistsError`.
  - `update(id, changes, now)` — jak `entityRepo.update`, ale `doc`/`linkedNoteIds` w `changes` → `TypeError` (Ruling 6).
  - `interface NoteBase { docClock: number | null }` (`null` = szkic jeszcze niewstawiony).
  - `type NoteChange = { title?: string; doc?: NoteDoc; status?: NoteStatus }`.
  - `type NoteSaveResult = { kind: 'saved'; note: Note } | { kind: 'savedWithCopy'; note: Note; copy: Note } | { kind: 'deleted'; note: Note } | { kind: 'missing' }`.
  - `saveContent(id: string, change: NoteChange, base: NoteBase, now: number, opts: { createIfMissing: boolean; copyTitle: (title: string) => string }): Promise<NoteSaveResult>` — jedna transakcja `rw` (`notes`, `outbox`): brak rekordu → `createIfMissing` ? wstaw z `id` (pola z `change`, reszta domyślna) : `missing`; tombstone → `deleted` (bez zapisu); `change.doc` obecne i `cur.fieldClock['doc'] !== base.docClock` → wstaw kopię `{ title: opts.copyTitle(cur.title), doc: cur.doc, status: cur.status }` (nowe id) i zapisz zmianę → `savedWithCopy`; inaczej `updateIn` z `change` + przeliczone `linkedNoteIds` (gdy `doc`) → `saved`. Wynik niesie nowy `note.fieldClock.doc` (nowa baza wołającego).
  - `restore(id: string, now: number): Promise<Note>` — tombstone → bez `deletedAt`, `fieldClock.deletedAt = now`, `updatedAt = now`, wpis outbox `['deletedAt']`; żywy → bez zmian; brak → `NotFoundError`.
  - `removeIfEmpty(id: string, now: number): Promise<boolean>` — w transakcji: żywy, `title.trim() === ''`, `isDocEmpty(doc)`, brak backlinków → tombstone, `true`; inaczej `false`.
  - `forSession(sessionId: string, title: string, now: number): Promise<{ note: Note; created: boolean }>` — transakcja (`sessions`, `notes`, `outbox`): `session.noteId` wskazuje żywą notatkę → ta; inaczej nowa notatka + `noteId` w sesji (`updateIn`).
- [ ] **Step 1: Testy** (`repositories.test.ts`, fake-indexeddb, `vi.useFakeTimers({ toFake: ['Date'] })` niepotrzebne — `now` parametrem):
  - `create({ title:'Notatka A', doc: z linkami do B, B, A(self) })` → `linkedNoteIds` `['B']`, `status:'seedling'`, wpis outbox z `doc`, `linkedNoteIds`.
  - `backlinks('B')` zwraca A; po `saveContent(A, { doc: bez linku }, …)` → `[]` (indeks multiEntry aktualny).
  - `update(A, { doc })` → `TypeError`.
  - `saveContent` z aktualną bazą → `saved`, `note.fieldClock.doc === now`; druga z tą samą (już nieaktualną) bazą i innym `doc` → `savedWithCopy`: dokładnie 2 notatki, kopia ma `doc` z pierwszego zapisu, `title === 'Notatka A (kopia)'` (dla `copyTitle: t => \`${t} (kopia)\``), status skopiowany, rekord ma `doc` z drugiego zapisu; wpisy outbox dla obu rekordów.
  - `saveContent(A, { title:'Nowa' }, nieaktualna baza)` → `saved` bez kopii (LWW tytułu).
  - `Promise.all` dwóch `saveContent` z tą samą bazą → jeden `saved`, jeden `savedWithCopy`, żadna treść nie zginęła (obie wersje w bazie).
  - szkic: `saveContent('n1', { title:'X', doc }, { docClock: null }, now, { createIfMissing: true, … })` → rekord o id `n1`; `createIfMissing: false` dla brakującego → `missing`, bez zapisu.
  - usunięta → `saveContent` zwraca `deleted`, rekord nadal tombstone; `restore` → żywa, `backlinks` znów ją zwraca u źródła.
  - `removeIfEmpty`: pusta bez backlinków → `true` (tombstone); pusta z backlinkiem → `false`; z tytułem → `false`.
  - `forSession`: pierwsze wywołanie tworzy notatkę i ustawia `session.noteId`; drugie zwraca tę samą (`created: false`); po usunięciu notatki trzecie tworzy nową.
- [ ] **Step 2: Test** (`backup.test.ts`): notatka z tabelą, calloutem, `wikiLink`, `noteColor` → eksport → import → `doc` i `linkedNoteIds` deep-equal.
- [ ] **Step 3: Test NFR1** (`notesNfr.test.ts`): 500 notatek, każda z 10 linkami (`bulkAdd` w jednej transakcji przez `create`) → `backlinks(x)` poprawne dla losowych 20 celów; `all()` zwraca 500; (bez progu czasu — fake-indexeddb nie mierzy przeglądarki; czas mierzy e2e w Task 11).
- [ ] **Step 4:** Run `npx vitest run src/data` → FAIL.
- [ ] **Step 5:** Implementacja (bez nowej wersji Dexie — Ruling 1).
- [ ] **Step 6:** Run `npm test` → PASS.
- [ ] **Step 7:** Commit „Dane: zapis notatki z CAS i kopią konfliktową, przywracanie, notatka z sesji”.

---

### Task 4: Autozapis, szkic awaryjny, blokada notatki, opróżnianie przy `versionchange`
**Model:** Opus 5.5

**Files:** Modify `src/app/focus/tabCoordinator.ts`, `src/app/focus/tabCoordinator.test.ts`, `src/app/DataProvider.tsx`, `src/app/DataProvider.test.tsx`, `src/app/hooks.ts`; Create `src/app/notes/noteSaver.ts`, `src/app/notes/noteSaver.test.ts`, `src/app/notes/noteDraft.ts`, `src/app/notes/noteDraft.test.ts`, `src/app/notes/noteCoordinator.ts`, `src/app/flushRegistry.ts`, `src/app/flushRegistry.test.ts`.

**Interfaces:**
- Consumes: `createTabCoordinator`, `TabCoordinatorDeps`, `FakeLockCore`, `ChannelBus` (`src/test/fakeTabApis.ts`); Task 1 (`NoteDoc`, `normalizeDoc`); `Note`, `NoteStatus`, `NoteDocSchema`.
- Produces:
  - `TabCoordinatorDeps` += `lockName?: string; channelName?: string` (domyślnie `LOCK_NAME`/`CHANNEL_NAME`); zachowanie bez zmian.
  - `createNoteCoordinator(noteId: string, deps?: Partial<Omit<TabCoordinatorDeps, 'lockName' | 'channelName'>>): TabCoordinator` — nazwy `rytm-note:<noteId>`, domyślne zależności z `navigator.locks`, `BroadcastChannel`, `newId()`, `setTimeout`.
  - `DEBOUNCE_MS = 800`, `MAX_WAIT_MS = 5000`, `RETRY_MS = [1000, 3000, 10000] as const` (potem co 10 s).
  - `type SaveState = 'saved' | 'dirty' | 'saving' | 'error'`; `interface NoteSnapshot { title: string; doc: NoteDoc; status: NoteStatus }`.
  - `interface NoteSaver { readonly state: SaveState; change(): void; compositionEnd(): void; flush(): Promise<void>; flushSync(): void; markSaved(s: NoteSnapshot): void; dispose(): Promise<void> }`.
  - `createNoteSaver(deps: { read: () => NoteSnapshot; persist: (s: NoteSnapshot) => Promise<void>; isComposing: () => boolean; writeDraft: (s: NoteSnapshot) => void; clearDraft: () => void; onState: (s: SaveState) => void; setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout }): NoteSaver` — Ruling 10, 11, 16: `change` → `dirty`, debounce/max-wait; timer przy `isComposing()` → czeka na `compositionEnd`; `flush` szereguje (`persist` nigdy równolegle; zmiana w trakcie zapisu → kolejny zapis po nim); migawka równa ostatnio zapisanej (`JSON.stringify`) → bez `persist`, stan `saved`; po udanym `persist` tej samej migawki → `clearDraft()`; wyjątek `persist` → `error`, `writeDraft`, ponowienie wg `RETRY_MS`; `flushSync` = `writeDraft(read())` gdy `dirty|saving|error`, potem `void flush()` (ignoruje kompozycję); `markSaved` ustawia bazę porównania (montaż); `dispose` = `flush()` + zdjęcie timerów.
  - `noteDraft.ts`: `NoteDraftSchema = z.object({ v: z.literal(1), noteId: z.string().min(1), title: z.string(), doc: NoteDocSchema, status: NoteStatusSchema, baseDocClock: z.number().nullable(), at: z.number() })`, `type NoteDraft`; `draftKey(id) = 'rytm.noteDraft.' + id`; `readDraft(storage: Pick<Storage,'getItem'>, id): NoteDraft | null` (zły JSON/schemat → `null`); `writeDraft(storage, d): boolean`; `clearDraft(storage, id): void` (wyjątki połykane); `resolveDraft(d: NoteDraft, rec: Note | undefined): 'discard' | 'apply' | 'copy' | 'create'` — Ruling 11 (`rec` tombstone → `'copy'`; porównanie treści przez `JSON.stringify(normalizeDoc(...))` + tytuł + status).
  - `flushRegistry.ts`: `interface FlushHook { sync(): void; async(): Promise<void> }`; `createFlushRegistry(): { register(h: FlushHook): () => void; flushAll(timeoutMs: number): Promise<void> }` — `sync()` wszystkich (wyjątki izolowane), potem `Promise.race([allSettled(async()), sleep(timeoutMs)])`.
  - `DataContextValue` += `flush: ReturnType<typeof createFlushRegistry>`; `useRegisterFlush(hook: FlushHook | null): void` w `hooks.ts` (rejestracja w efekcie, odrejestrowanie w cleanupie); `DataProvider` na `versionchange`: `void flush.flushAll(1000).finally(() => { db.close(); setPhase('outdated') })` (Ruling 15), handler nadal zwraca `false`.
- [ ] **Step 1: Testy** (`noteSaver.test.ts` — środowisko node, bez IndexedDB, `vi.useFakeTimers()` pełne):
  - 5 × `change()` co 200 ms → jeden `persist` 800 ms po ostatnim.
  - `change()` co 300 ms przez 12 s → `persist` co ≤ 5 s (≥ 2 wywołania przed końcem pisania).
  - `isComposing → true` przy odpaleniu timera → brak `persist`; `compositionEnd()` → `persist` po debounce; `flushSync()` w trakcie kompozycji → `writeDraft` od razu i `persist`.
  - `persist` trwa 1 s, w tym czasie `change()` → drugi `persist` dopiero po rozwiązaniu pierwszego, z nową migawką; nigdy dwa naraz.
  - migawka bez zmian po `markSaved` → `change()` + timer → brak `persist`, stan `saved`.
  - `persist` rzuca → stan `error`, `writeDraft` raz, ponowienie po 1000, 3000, 10000 ms; sukces → `saved`, `clearDraft`.
  - `clearDraft` nie jest wołane, gdy w trakcie zapisu doszła nowa zmiana (szkic nadal aktualny).
  - `dispose()` przy `dirty` → `persist` przed rozwiązaniem; po nim `vi.getTimerCount() === 0`.
- [ ] **Step 2: Testy** (`noteDraft.test.ts`): `readDraft` z `'{'` i z obcym kształtem → `null`; `writeDraft` z `setItem` rzucającym `QuotaExceededError` → `false` bez wyjątku; `resolveDraft`: treść = rekord → `discard`; `baseDocClock === rec.fieldClock.doc` i inna treść → `apply`; inny zegar → `copy`; `rec === undefined` → `create`; tombstone → `copy`.
- [ ] **Step 3: Testy** (`tabCoordinator.test.ts`): dwa koordynatory `lockName: 'rytm-note:a'` i `'rytm-note:b'` w dwóch kartach → oba `tryAcquire() === true`; para na `'rytm-note:a'` → druga `false`, `takeOver()` → `handoff`, pierwsza `onLost`; istniejące testy Fokusu bez zmian. `flushRegistry.test.ts`: `sync` wołane przed `async`; `async` wiszące → `flushAll(1000)` rozwiązuje się po 1000 ms; wyjątek w jednym `sync` nie blokuje pozostałych. `DataProvider.test.tsx`: zarejestrowany hook z `async` zapisującym rekord → po `versionchange` z drugiej instancji rekord jest w bazie (odczyt drugą instancją), potem ekran „Rytm został zaktualizowany w innej karcie”.
- [ ] **Step 4:** Run `npx vitest run src/app/notes src/app/flushRegistry.test.ts src/app/focus/tabCoordinator.test.ts src/app/DataProvider.test.tsx` → FAIL.
- [ ] **Step 5:** Implementacja.
- [ ] **Step 6:** Run `npm test` → PASS (testy `FocusRuntime` z 1d bez zmian).
- [ ] **Step 7:** Commit „Notatki: autozapis z szkicem awaryjnym, blokada notatki, opróżnianie przed versionchange”.

---

### Task 5: Trasy, leniwe ładowanie i lista notatek
**Model:** Sonnet 5.5

**Files:** Modify `src/app/routes.ts`, `src/app/routes.test.ts`, `src/app/router.tsx`, `src/app/router.test.tsx`, `src/app/AppLayout.tsx`, `src/screens/NotesScreen.tsx`, `src/i18n/{pl,en}.ts`; Create `src/screens/NotesScreen.test.tsx`, `src/screens/notes/NoteRow.tsx`, `src/screens/notes/NoteStatusLabel.tsx`, `src/screens/notes/StatusFilter.tsx`, `src/screens/notes/RouteLoading.tsx`, `src/screens/notes/NoteEditorScreen.tsx` (zaślepka: nagłówek + „Wczytywanie”, pełna wersja w Task 7), `src/screens/notes/NotePrintScreen.tsx` (zaślepka, pełna w Task 9).

**Interfaces:**
- Consumes: Task 2 (`buildNoteList`, `filterNotes`, `NoteListItem`); `repos.notes.all`; `newId` (`src/data/meta.ts`); `pluralKey`; `EmptyState`.
- Produces:
  - `ROUTES.note = '/notatki/:id'`, `ROUTES.notePrint = '/notatki/:id/druk'`; `noteHref(id): string`, `newNoteHref(id): string` (`?nowa=1`), `notePrintHref(id): string` (id przez `encodeURIComponent`).
  - `STATUS_PARAM = { seedling: 'nasiono', shrub: 'krzew', tree: 'drzewo' } as const satisfies Record<NoteStatus, string>`; `NotesSearchSchema = z.object({ q: z.string().max(200).optional().catch(undefined), status: z.enum(['nasiono','krzew','drzewo']).optional().catch(undefined) })`; `NoteSearchSchema = z.object({ nowa: z.literal('1').optional().catch(undefined) })`; `NoteParamsSchema = z.object({ id: z.string().min(1).max(64) })`; `statusFromParam(p: 'nasiono'|'krzew'|'drzewo' | undefined): NoteStatus | null`.
  - `router.tsx`: `const NoteEditorScreen = lazy(() => import('@/screens/notes/NoteEditorScreen').then((m) => ({ default: m.NoteEditorScreen })))`, tak samo `NotePrintScreen`; trasy `{ path: ROUTES.note, element: <Suspense fallback={<RouteLoading />}><NoteEditorScreen /></Suspense> }`, analogicznie druk; `/notatki/:id/inne` → 404.
  - `AppLayout`: na `ROUTES.notePrint` (dopasowanie `matchPath`) bez `NavBar`, bez `ActiveSessionBanner`, `main` bez dolnego odstępu nawigacji.
  - `RouteLoading`: `role="status"`, tekst `notes.loading` „Wczytywanie…” widoczny po 300 ms.
  - `NotesScreen`: nagłówek `h1` „Notatki” + przycisk „Nowa notatka” (`navigate(newNoteHref(newId()))`, ≥ 44 px); pole `type="search"` z etykietą „Szukaj w notatkach” (≥ 44 px, `?q=` z debounce 150 ms, `replace`); `StatusFilter` — `ToggleGroup` jednokrotnego wyboru: Wszystkie / Nasiona / Krzewy / Drzewa (`?status=`); lista `<ul>` z `NoteRow` (Ruling 21; `Link` do `noteHref`); stany: ładowanie (`useLiveQuery` `undefined` → nic), pusty (`EmptyState` z jednym przyciskiem „Nowa notatka”), brak wyników („Nic nie znaleziono” + „Wyczyść wyszukiwanie”); liczba wyników w `aria-live="polite"` („3 notatki”).
  - `NoteStatusLabel({ status, size })`: ikona (`Sprout`/`Shrub`/`TreeDeciduous`, `aria-hidden`) + słowo z `notes.status.<status>`.
  - i18n `notes.*`: `title`, `new`, `search`, `filterAll`, `filter.{seedling,shrub,tree}` („Nasiona”, „Krzewy”, „Drzewa”), `status.{seedling,shrub,tree}` („Nasiono”, „Krzew”, „Drzewo” / „Seed”, „Shrub”, „Tree”), `untitled` „Bez tytułu”, `links.{one,few,many,other}`, `backlinks.{…}`, `results.{…}`, `noResults`, `clearSearch`, `emptyTitle`, `emptyBody`, `loading`.
- [ ] **Step 1: Testy:**
  - `routes.test.ts`: `noteHref('a b') === '/notatki/a%20b'`; `parseSearch(NotesSearchSchema, ?status=xyz)` → `status: undefined`; `statusFromParam('krzew') === 'shrub'`.
  - `router.test.tsx` (`vi.mock` obu leniwych modułów zaślepkami z tekstem): `/notatki/abc` → po `findByText` zaślepka edytora; `/notatki/abc/druk` → zaślepka druku i brak nawigacji (`queryByRole('navigation')` null); `/notatki/abc/x` → 404; zakładka „Notatki” `aria-current="page"` na `/notatki/abc`.
  - `NotesScreen.test.tsx` (fake-indexeddb, `repos.notes.create`): pusty → przycisk „Nowa notatka” jedyny w stanie pustym; 3 notatki → wiersze po `updatedAt` malejąco; „Drzewa” → tylko drzewo, URL `?status=drzewo`; wpisanie „lodz” → notatka „Łódź”, URL `?q=lodz`; brak wyników → „Wyczyść wyszukiwanie” czyści `q`; wiersz pokazuje „1 link · 2 linki zwrotne”; pusty tytuł → „Bez tytułu”; „Nowa notatka” → nawigacja na `/notatki/<id>?nowa=1`.
- [ ] **Step 2:** Run `npx vitest run src/app/routes.test.ts src/app/router.test.tsx src/screens/NotesScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja + klucze PL/EN.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Notatki: trasy z leniwym edytorem i drukiem, lista z wyszukiwaniem i filtrem statusu”.

---

### Task 6: TipTap — zależności, schemat, rozszerzenia, paleta i filtr wklejania
**Model:** Sonnet 5.5

**Files:** Modify `package.json`, `src/styles/theme.css`, `eslint.config.js`, `src/i18n/{pl,en}.ts`; Create `src/styles/notes.css` (import w `src/main.tsx` po theme), `src/styles/theme.test.ts`, `src/screens/notes/editor/extensions.ts`, `src/screens/notes/editor/marks.ts`, `src/screens/notes/editor/callout.ts`, `src/screens/notes/editor/wikiLink.tsx`, `src/screens/notes/editor/pasteGuard.ts`, `src/screens/notes/editor/extensions.test.tsx`, `src/screens/notes/noteTitles.ts`.

**Interfaces:**
- Consumes: Task 1 (stałe palet, `CALLOUT_*`, `LINK_PROTOCOLS`, `WIKI_LINK`, `MAX_LABEL_CHARS`); `noteHref`.
- Produces:
  - Zależności: `npm i @tiptap/react@^3 @tiptap/pm@^3 @tiptap/starter-kit@^3 @tiptap/extension-text-align@^3 @tiptap/extension-table@^3 @tiptap/extension-list@^3 @tiptap/extensions@^3 @tiptap/suggestion@^3 @floating-ui/dom dompurify@^3` — wszystkie `@tiptap/*` na tej samej wersji (sprawdzić `npm ls @tiptap/core` — jedna kopia). Nazwy eksportów sprawdzić w `.d.ts` zainstalowanej wersji (v3: `TableKit`, `TaskList`, `TaskItem`, `Placeholder`, `BubbleMenu` z `@tiptap/react/menus`).
  - ESLint: `no-restricted-imports` z wzorcami `@tiptap/*`, `prosemirror-*`, `dompurify` dla `src/**` z wyjątkiem plików z Global Constraints.
  - `theme.css`: `--color-note-{gray,brown,red,orange,yellow,green,blue,purple}`, `--color-note-hl-{yellow,green,blue,pink,orange,purple}`, `--color-callout-{sage,clay,sand,sky}` (Ruling 3).
  - `notes.css`: `.note-c-<k> { color: var(--color-note-<k>) }`, `.note-hl-<k> { background: var(--color-note-hl-<k>) }`, `.note-callout-<k>`, typografia `.note-content` (h1–h3 Fraunces z `--text-h1/h2/time`, akapit `--text-base`, listy, tabela z `--color-hairline`, kod, cytat), `.note-link` / `.note-link-dead`, placeholder; `@media print` (Ruling 27).
  - `NoteColor`, `NoteHighlight` (`marks.ts`): `Mark.create` z atrybutem `color`; `renderHTML` → `span`/`mark` z `data-color` i klasą z mapy pełnych nazw klas; `parseHTML` tylko `[data-color]` z kluczem z palety; komendy `setNoteColor(k)`, `unsetNoteColor()`, `toggleNoteHighlight(k)`, `unsetNoteHighlight()`.
  - `Callout` (`callout.ts`): `Node.create({ name: 'callout', group: 'block', content: 'block+', defining: true })`, atrybuty `emoji`/`color` z walidacją, `renderHTML` → `div[data-callout][data-emoji][data-color]` z klasą + `span` emoji `aria-hidden` (przez `contentDOM` w `NodeView` albo `renderHTML` z dziurą), komendy `setCallout()`, `updateCallout(attrs)`, `unsetCallout()`.
  - `NoteTitlesContext` (`noteTitles.ts`, bez TipTapa): `type NoteTitles = ReadonlyMap<string, { title: string; live: boolean }>`; `useNoteTitles(ids: readonly string[]): NoteTitles` (`useLiveQuery(() => db.notes.bulkGet(ids))`, Ruling 5).
  - `WikiLink` (`wikiLink.tsx`): `Node.create({ name: WIKI_LINK, inline: true, group: 'inline', atom: true, selectable: true })`, atrybuty `noteId`, `label`; `parseHTML` `span[data-note-id]`/`a[data-note-id]`; `renderHTML` (eksport, przez opcję `resolveTitle`) → `span.note-link` z bieżącym tytułem; `addNodeView` → `ReactNodeViewRenderer(WikiLinkView)`: żywy cel → `<a href={noteHref(id)} class="note-link">` z bieżącym tytułem (klik w trybie edycji → nawigacja przez `useNavigate`); martwy → `<span class="note-link-dead" title={t('notes.deadLink')}>` + ikona `Unlink`, klik → popover „Utwórz notatkę „<label>”” (callback z opcji `onCreateFromDead(label, pos)`); komenda `insertWikiLink({ noteId, label })`.
  - `pasteGuard(onTooLong: () => void)` (`pasteGuard.ts`): `Extension` z `handlePaste`, `MAX_PASTE_CHARS = 100_000` (Ruling 17).
  - `buildExtensions(opts: { mode: 'edit' | 'read' | 'export'; placeholder?: string; resolveTitle?: (id: string) => string | undefined; onTooLongPaste?: () => void; onCreateFromDead?: (label: string, pos: number) => void; slash?: SuggestionOptions; noteLink?: SuggestionOptions }): Extensions` — `StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, protocols: ['http','https','mailto'], isAllowedUri: (url, ctx) => …LINK_PROTOCOLS…, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } } })`, `TextAlign.configure({ types: ['heading','paragraph'], alignments: TEXT_ALIGNS })`, `TableKit.configure({ table: { resizable: false } })`, `TaskList`, `TaskItem.configure({ nested: true })`, `NoteColor`, `NoteHighlight`, `Callout`, `WikiLink`, a w trybie `edit` dodatkowo `Placeholder`, `pasteGuard`, Suggestion `slash`/`noteLink` (podpinane w Task 8). Tryb `export` bez NodeView (czysty `renderHTML`).
  - i18n: `notes.deadLink` „Notatka usunięta”, `notes.createNote` „Utwórz notatkę „{{title}}””, `notes.pasteTooLong`, `notes.placeholder` „Pisz albo wpisz / po polecenia”.
- [ ] **Step 1: Testy** (`theme.test.ts`, node: wczytuje `src/styles/theme.css`, parsuje `--color-*`): każdy `--color-note-<k>` ma kontrast ≥ 4,5:1 z `--color-paper` i z każdym `--color-note-hl-*`; `--color-ink` ≥ 4,5:1 z każdym `--color-callout-*` i zakreślaczem; zbiór kluczy w CSS = `NOTE_TEXT_COLORS`/`NOTE_HIGHLIGHTS`/`CALLOUT_COLORS`.
- [ ] **Step 2: Testy** (`extensions.test.tsx`, jsdom, `generateJSON`/`generateHTML` z `@tiptap/core`, `buildExtensions({ mode: 'export', resolveTitle })`):
  - HTML z Worda: `<p style="color:#ff0000"><b>A</b><img src="x.png"><script>alert(1)</script></p>` → JSON: akapit z „A” pogrubionym, bez `image`, bez `noteColor`, bez tekstu skryptu.
  - `<a href="javascript:alert(1)">x</a>` → tekst „x” bez znacznika `link`; `<a href="https://example.org">x</a>` → znacznik `link`.
  - `<span data-color="red">a</span><mark data-color="yellow">b</mark>` → `noteColor red`, `noteHighlight yellow`; `<span data-color="#f00">` → bez znacznika.
  - `<span data-note-id="n1">Stara</span>` → `wikiLink { noteId:'n1', label:'Stara' }`; `generateHTML` z `resolveTitle: n1 → 'Nowa'` zawiera „Nowa”.
  - dla dokumentu z `noteDocArb` (10 próbek): `normalizeDoc(generateJSON(generateHTML(d)))` deep-equal `normalizeDoc(d)` (schemat TipTap i biała lista domeny są zgodne).
- [ ] **Step 3:** Run `npx vitest run src/styles src/screens/notes/editor` → FAIL.
- [ ] **Step 4:** Instalacja, tokeny, rozszerzenia, ESLint.
- [ ] **Step 5:** Run `npm run typecheck && npm run lint && npm test` → PASS; `npm run lint` zgłasza błąd na próbnym `import '@tiptap/core'` w `src/screens/NotesScreen.tsx` (sprawdź i cofnij).
- [ ] **Step 6:** Commit „Notatki: TipTap 3 — schemat, kolory z palety, callout, wikiLink, filtr wklejania”.

---

### Task 7: Ekran edytora — wczytanie, autozapis, karta tylko do odczytu, backlinki, usuwanie
**Model:** Opus 5.5 (łączy blokadę, autozapis i szkic — tu najłatwiej o utratę pracy)

**Files:** Modify `src/screens/notes/NoteEditorScreen.tsx` (pełna wersja), `src/i18n/{pl,en}.ts`; Create `src/screens/notes/useNoteSession.ts`, `src/screens/notes/NoteHeader.tsx`, `src/screens/notes/BacklinksPanel.tsx`, `src/screens/notes/DeleteNoteDialog.tsx`, `src/screens/notes/ReadOnlyBar.tsx`, `src/screens/notes/NoteEditorScreen.test.tsx`.

**Interfaces:**
- Consumes: Task 3 (`repos.notes.saveContent/restore/removeIfEmpty/remove/backlinks`, `NoteSaveResult`), Task 4 (`createNoteSaver`, `createNoteCoordinator`, `readDraft/writeDraft/clearDraft/resolveDraft`, `useRegisterFlush`), Task 5 (`NoteParamsSchema`, `NoteSearchSchema`, `noteHref`, `ROUTES`), Task 6 (`buildExtensions`, `useNoteTitles`, `NoteTitlesContext`), Task 1 (`normalizeDoc`, `emptyDoc`), `useEditor`/`EditorContent` (`@tiptap/react`).
- Produces:
  - `type NoteRole = 'loading' | 'owner' | 'reader' | 'missing' | 'deleted'`.
  - `useNoteSession(noteId: string, draftMode: boolean): { role: NoteRole; note: Note | undefined; editor: Editor | null; saveState: SaveState; titles: NoteTitles; title: string; setTitle(v: string): void; setStatus(s: NoteStatus): void; flush(): Promise<void>; takeOver(): Promise<void>; restore(): Promise<void>; remove(): Promise<void> }` — kolejność montażu: koordynator `tryAcquire` (bez Web Locks → `takeOver`) → właściciel: odczyt rekordu, `resolveDraft` (Ruling 11), `editor.commands.setContent(normalizeDoc(...), { emitUpdate: false })` **jeden raz**, `saver.markSaved`, `baseDocClock` w `useRef`; czytelnik: `editable: false`, `setContent` przy każdej zmianie `note.updatedAt` z `useLiveQuery`. `persist` = `saveContent(id, zmienione pola, { docClock: base }, Date.now(), { createIfMissing: draftMode, copyTitle })` → `saved`/`savedWithCopy` (nowa baza; kopia → toast „Zapisano też wersję z innej karty” z akcją „Otwórz”) / `deleted` (rola `deleted`) / `missing` (rola `missing`); pierwszy zapis szkicu → `setSearchParams({}, { replace: true })`. Listenery: `visibilitychange→hidden` i `pagehide` → `saver.flushSync()`; `beforeunload` z `preventDefault` tylko przy `saveState === 'error'`; edytor `onUpdate` → `saver.change()`, DOM `compositionend` → `saver.compositionEnd()`; `onLost` → `saver.flushSync()`, potem rola `reader`, `editor.setEditable(false)`; `useRegisterFlush({ sync: saver.flushSync, async: saver.flush })`. Odmontowanie: `await saver.dispose()`, potem `removeIfEmpty`, gdy notatka powstała w tej wizycie (Ruling 9), `coordinator.close()`.
  - `NoteHeader`: wstecz do listy (`Link` z zachowanym `?q`/`?status` z `location.state`), tytuł (`textarea`, Ruling 18, `aria-label` „Tytuł notatki”), `ToggleGroup` statusu (Ruling 19), stan zapisu (`role="status"`: „Zapisywanie…”/„Zapisano”/„Nie zapisano — ponawiam”), menu „⋯” (`aria-label` „Więcej”): eksport/druk (podpina Task 9), „Usuń notatkę”.
  - `DeleteNoteDialog({ backlinkCount, onConfirm })` — Ruling 8; po potwierdzeniu `navigate(ROUTES.notes)` + toast z „Cofnij” (5 s, `restore`).
  - `ReadOnlyBar`: `reader` → „Ta notatka jest otwarta do edycji w innej karcie” + „Edytuj tutaj” (ukryte, gdy `!canTakeOver`); `deleted` → „Ta notatka została usunięta” + „Przywróć”; `missing` → „Nie ma takiej notatki” + link do listy.
  - `BacklinksPanel({ noteId })`: `h2` „Linki zwrotne”, lista tytułów (żywe, bieżące tytuły, status) jako linki; pusto → „Żadna notatka jeszcze tu nie prowadzi”.
  - i18n: `notes.editor.*` (stany zapisu, menu, paski, dialog, toasty, `conflictCopyTitle` „{{title}} (wersja z innej karty, {{date}})”, `draftCopyTitle` „{{title}} (niezapisana wersja, {{date}})”, `restoredDraft`).
- [ ] **Step 1: Testy** (`NoteEditorScreen.test.tsx`, jsdom + fake-indexeddb, `vi.useFakeTimers({ toFake: ['Date'] })`, `createTabCoordinator` z `FakeLockCore`/`ChannelBus` wstrzyknięty przez parametr `deps` hooka; treść edytora ustawiana `editor.commands.insertContent`, bez symulacji klawiatury):
  - otwarcie istniejącej → tytuł i treść z rekordu; `insertContent('B')` → po `waitFor` (debounce realny, 800 ms) rekord ma „B”, status „Zapisano”.
  - szkic `?nowa=1`: bez zmian i odmontowanie → brak rekordu; wpisanie tytułu → rekord z id z URL, `?nowa` zdjęte bez przemontowania (ten sam obiekt `editor`).
  - notatka utworzona w tej wizycie, wyczyszczona do pustej, odmontowana → tombstone; stara notatka wyczyszczona → zostaje.
  - druga karta (druga instancja hooka, ta sama szyna): rola `reader`, `editor.isEditable === false`; zmiana w pierwszej → druga widzi nową treść; „Edytuj tutaj” → druga `owner`, pierwsza `reader`, a niezapisane „C” z pierwszej jest w rekordzie (flush przy `onLost`).
  - szkic awaryjny w `localStorage` z `baseDocClock` = zegar rekordu → treść ze szkicu w edytorze, toast „Przywrócono niezapisane zmiany”, po zapisie klucz usunięty; z innym zegarem → nowa notatka „… (niezapisana wersja, …)”, rekord bez zmian.
  - `dispatchEvent(new Event('pagehide'))` przy niezapisanej zmianie → klucz `rytm.noteDraft.<id>` w `localStorage` synchronicznie.
  - usunięcie w innej karcie (`repos.notes.remove`) w trakcie → pasek „Ta notatka została usunięta”; „Przywróć” → żywa, oczekująca zmiana zapisana.
  - `DeleteNoteDialog` z 2 backlinkami → tekst „Na tę notatkę wskazują 2 notatki…”; „Usuń” → tombstone, toast z „Cofnij” → `restore`.
  - `BacklinksPanel`: A→B; otwarcie B → link „Notatka A”; zmiana tytułu A na „Notatka A2” → panel pokazuje nowy tytuł.
- [ ] **Step 2:** Run `npx vitest run src/screens/notes/NoteEditorScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit „Notatki: edytor z autozapisem, jedną kartą edytującą, szkicem awaryjnym i backlinkami”.

---

### Task 8: Paski narzędzi, menu `/` i wyszukiwarka `[[`
**Model:** Sonnet 5.5

**Files:** Create `src/screens/notes/editor/BubbleToolbar.tsx`, `EditorToolbar.tsx`, `useKeyboardInset.ts`, `useKeyboardInset.test.tsx`, `SlashMenu.tsx`, `slashItems.ts`, `slashItems.test.ts`, `NoteLinkSuggestion.tsx`, `SuggestionPopup.tsx`, `ColorPicker.tsx`, `LinkDialog.tsx`, `BlockControls.tsx`; Modify `src/screens/notes/editor/extensions.ts`, `src/screens/notes/NoteEditorScreen.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: Task 6 (`buildExtensions` z `slash`/`noteLink`, komendy znaczników/calloutu/`insertWikiLink`), Task 2 (`buildNoteList`, `suggestNoteTitles`), Task 3 (`repos.notes.create`, `repos.notes.all`), Task 7 (`useNoteSession`, rola `owner`).
- Produces:
  - `useKeyboardInset(win?: Window): number` — px nad dolną krawędzią: `Math.max(0, innerHeight − (visualViewport.height + visualViewport.offsetTop))`, nasłuch `visualViewport` `resize`/`scroll`, brak API → `0`.
  - `type SlashItemId = 'text' | 'h1' | 'h2' | 'h3' | 'bullet' | 'ordered' | 'task' | 'quote' | 'callout' | 'table' | 'code' | 'rule' | 'noteLink'`; `SLASH_ITEMS: readonly { id: SlashItemId; labelKey: string; keywords: readonly string[] }[]`; `filterSlashItems(query: string, labels: (key: string) => string): SlashItemId[]` (po `foldForSearch` etykiety i słów kluczowych PL+EN); `runSlashItem(editor: Editor, range: Range, id: SlashItemId): void`.
  - `SuggestionPopup<T>({ items, render, onSelect, clientRect, label })` — portal, pozycja `@floating-ui/dom` (`computePosition` z `flip`, `shift`, `size` ograniczającym do `visualViewport`), `role="listbox"`, opcje `role="option"` z `aria-selected`, ≥ 44 px, strzałki/Enter/Esc przekazywane z `onKeyDown` Suggestion.
  - `SlashMenu`: konfiguracja Suggestion `char: '/'`, `startOfLine: false`, `allowSpaces: false`, `items: filterSlashItems`, wybór → `runSlashItem`.
  - `NoteLinkSuggestion`: Suggestion `char: '[['`, `allowSpaces: true`, przy otwarciu `repos.notes.all()` → `buildNoteList` (raz na otwarcie), `items` = `suggestNoteTitles(…, { excludeId, limit: 8 })` + pozycja „Utwórz notatkę „X”” gdy `!exact && query.trim() !== ''`; wybór → `insertWikiLink`; utworzenie → `repos.notes.create({ title: query.trim() }, Date.now())` → `insertWikiLink` (Ruling 7a, 23).
  - `onCreateFromDead` (Ruling 7b) w `NoteEditorScreen`: `create({ title: label })`, potem `setNodeSelection(pos)` + `updateAttributes(WIKI_LINK, { noteId })`.
  - `BubbleToolbar` (`BubbleMenu` z `@tiptap/react/menus`, `shouldShow`: niepuste zaznaczenie tekstu, nie w `codeBlock`, tylko `owner`): przyciski z Ruling 22a; `ColorPicker` (siatka 8 kolorów / 6 zakreślaczy + „Bez koloru”, każdy z nazwą w `aria-label`); `LinkDialog` (pole URL, walidacja `LINK_PROTOCOLS`, „Usuń link”).
  - `EditorToolbar({ editor, coarse })`: Ruling 22b; `coarse` z `matchMedia('(pointer: coarse)')`; mobilnie `position: fixed; bottom: useKeyboardInset()` tylko przy fokusie w treści, z `env(safe-area-inset-bottom)` gdy klawiatura schowana; desktop `sticky top-0`; `role="toolbar"` z `aria-label` „Formatowanie”, nawigacja strzałkami (roving tabindex); treść edytora ma dolny `padding` = wysokość paska, by kursor nie chował się pod paskiem.
  - `BlockControls`: przy kursorze w tabeli — „Dodaj wiersz”, „Dodaj kolumnę”, „Usuń wiersz”, „Usuń kolumnę”, „Usuń tabelę”; w calloutcie — emoji (6) i kolor (4), „Usuń callout”; w akapicie/nagłówku — wyrównanie (4) w menu typu bloku.
  - i18n: `notes.toolbar.*`, `notes.slash.*` (etykiety + słowa kluczowe), `notes.link.*`.
- [ ] **Step 1: Testy:** `slashItems.test.ts`: `filterSlashItems('nag')` → `['h1','h2','h3']`; `filterSlashItems('tab')` → `['table']` (EN „table” i PL „tabela”); `filterSlashItems('')` → wszystkie 13. `useKeyboardInset.test.tsx`: atrapa `visualViewport` (`height` 844 → 500, `offsetTop` 0, `innerHeight` 844, zdarzenie `resize`) → `344`; brak `visualViewport` → `0`.
- [ ] **Step 2:** Run `npx vitest run src/screens/notes/editor` → FAIL.
- [ ] **Step 3:** Implementacja (zachowanie menu i pasków sprawdza e2e w Task 11).
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test` → PASS; ręcznie `npm run dev` w trybie urządzenia 360 px (DevTools): pasek nad klawiaturą ekranową nie wychodzi poza ekran.
- [ ] **Step 5:** Commit „Notatki: pływający pasek, pasek nad klawiaturą, menu /, wyszukiwarka [[”.

---

### Task 9: Eksport Markdown/HTML i widok druku
**Model:** Sonnet 5.5

**Files:** Create `src/screens/notes/export/exportHtml.ts`, `src/screens/notes/export/exportHtml.test.tsx`, `src/screens/notes/export/download.ts`; Modify `src/screens/notes/NotePrintScreen.tsx` (pełna wersja), `src/screens/notes/NoteHeader.tsx` (pozycje menu), `src/styles/notes.css` (druk), `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: Task 1 (`normalizeDoc`, `NOTE_TEXT_COLORS`, `NOTE_HIGHLIGHTS`, `CALLOUT_COLORS`), Task 2 (`docToMarkdown`, `exportFileName`), Task 6 (`buildExtensions({ mode: 'export' | 'read' })`, `useNoteTitles`), Task 5 (`notePrintHref`, `NoteParamsSchema`), `todayKey`/`useClock` (dzień do nazwy pliku).
- Produces:
  - `buildNoteHtml(note: Pick<Note, 'title' | 'doc'>, opts: { lang: 'pl' | 'en'; resolveTitle: (id: string) => string | undefined; palette: Record<string, string> }): string` — Ruling 26; `DOMPurify.sanitize(body, { USE_PROFILES: { html: true }, FORBID_ATTR: ['style'], ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i })`; tytuł do `<title>`/`<h1>` przez escapowanie (`textContent` na elemencie z `document.createElement`, odczyt `outerHTML` z sanitowanego drzewa — nie sklejanie surowego tekstu).
  - `readPalette(root?: HTMLElement): Record<string, string>` — `getComputedStyle(...).getPropertyValue('--color-note-*'|'--color-note-hl-*'|'--color-callout-*')`.
  - `downloadText(fileName: string, mime: 'text/markdown' | 'text/html', text: string): void` — `Blob` + `URL.createObjectURL` + tymczasowy `<a download>` + `revokeObjectURL` w `setTimeout(0)`; nazwa z `exportFileName`.
  - Menu „⋯” w `NoteHeader`: „Pobierz Markdown (.md)” i „Pobierz HTML (.html)” (oba najpierw `await flush()` z `useNoteSession`, potem eksport bieżącego rekordu), „Drukuj / PDF” → `navigate(notePrintHref(id), { state: { autoPrint: true } })`.
  - `NotePrintScreen`: `useEditor({ editable: false, extensions: buildExtensions({ mode: 'read' }), content: normalizeDoc(note.doc) })` na żywo z `useLiveQuery`; `h1` z tytułem; pasek `data-print-hide` z „Drukuj” (`window.print()`) i „Wróć” (`navigate(-1)`, a bez historii → `noteHref`); `autoPrint` w `location.state` → `window.print()` raz po pierwszym renderze treści, potem `navigate(…, { replace: true, state: null })`; brak/usunięta notatka → „Nie ma takiej notatki”.
  - `notes.css` `@media print`: ukryj `nav`, `[data-print-hide]`, `[data-sonner-toaster]`, pasek sesji; `@page { margin: 2cm }`; `print-color-adjust: exact`; `.note-link-dead` jak zwykły tekst; tabela z obramowaniem; `break-inside: avoid` dla calloutów i wierszy tabeli.
  - i18n: `notes.export.*`, `notes.print.*`.
- [ ] **Step 1: Testy** (`exportHtml.test.tsx`, jsdom):
  - notatka z tytułem `<b>Tytuł</b> & "x"` → `<title>` zawiera `&lt;b&gt;Tytuł&lt;/b&gt; &amp;`, brak `<b>` w nagłówku.
  - dokument z tekstem `<script>alert(1)</script>` i znacznikiem `link` z `href: 'javascript:alert(1)'` wstawionym ręcznie w JSON → wynik bez `<script`, bez `javascript:`, bez atrybutów `on*` (`/\son\w+=/i`).
  - `noteColor red` → `class="note-c-red"` i w `<style>` reguła `.note-c-red{color:<wartość z palety>}`; `palette` z wartością zawierającą `}` lub `<` → reguła pominięta.
  - `wikiLink` z `resolveTitle → 'Nowa'` → `<span class="note-link">Nowa</span>` bez `href`.
  - `docToMarkdown` przez `downloadText`: atrapa `URL.createObjectURL` dostaje `Blob` typu `text/markdown` z treścią zaczynającą się od `# Notatka A`.
- [ ] **Step 2:** Run `npx vitest run src/screens/notes/export` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm test && npm run build` → PASS; `grep -c ProseMirror dist/assets/index-*.js` → `0`; rozmiar `index-*.js` ≤ 916 kB (zapisz liczbę w raporcie); osobne chunki `NoteEditorScreen-*.js`, `NotePrintScreen-*.js` (lub wspólny chunk TipTapa) są w `dist/sw.js` (precache).
- [ ] **Step 5:** Commit „Notatki: eksport Markdown i HTML (DOMPurify), widok druku”.

---

### Task 10: Wejścia „Nowa notatka z tego zadania/sesji”
**Model:** Haiku 5.5

**Files:** Modify `src/screens/focus/FocusSummary.tsx`, `src/screens/focus/FocusSummary.test.tsx`, `src/screens/today/TaskSheet.tsx`, `src/screens/today/TaskSheet.test.tsx`, `src/i18n/{pl,en}.ts`.

**Interfaces:**
- Consumes: Task 3 (`repos.notes.forSession`, `repos.notes.create`, `repos.notes.get`), Task 5 (`noteHref`), `formatDayMonth` (`src/app/format.ts`), `useBusyAction`.
- Produces:
  - `FocusSummary`: przycisk `SECONDARY` pod „Zadanie zrobione” (także dla sesji < 1 min — notatka nie zależy od liczenia): żywa `session.noteId` → „Otwórz notatkę z tej sesji”, inaczej „Notatka z tej sesji” → `forSession(session.id, task?.title ?? t('notes.fromSession', { date }), Date.now())` → `navigate(noteHref(note.id))`; `date` = „19 grudnia, 09:30” ze `startedAt` w `settings.timeZone`.
  - `TaskSheet` (tylko tryb edycji, `task !== undefined`): przycisk `variant="outline"` „Nowa notatka z tego zadania” nad „Usuń” → `create({ title: task.title })` → zamknięcie arkusza → `navigate(noteHref(id))` (Ruling 28).
  - i18n: `focus.summary.note`, `focus.summary.openNote`, `taskSheet.newNote`, `notes.fromSession` „Sesja {{date}}”.
- [ ] **Step 1: Testy:** `FocusSummary.test.tsx`: sesja z zadaniem „Zadanie A” → klik „Notatka z tej sesji” → notatka „Zadanie A” w bazie, `session.noteId` ustawione, nawigacja na `/notatki/<id>`; ponowne wejście → przycisk „Otwórz notatkę z tej sesji”; sesja bez zadania → tytuł zaczyna się od „Sesja ”. `TaskSheet.test.tsx`: edycja „Zadanie A” → „Nowa notatka z tego zadania” → notatka o tym tytule, nawigacja; tryb dodawania → brak przycisku.
- [ ] **Step 2:** Run `npx vitest run src/screens/focus/FocusSummary.test.tsx src/screens/today/TaskSheet.test.tsx` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit „Notatki: nowa notatka z zadania i z sesji fokusu”.

---

### Task 11: E2E, NFR1, axe i dokumentacja
**Model:** Sonnet 5.5

**Files:** Create `e2e/notes.spec.ts`, `e2e/fixtures/notes500.ts`; Modify `docs/superpowers/plans/2026-12-18-roadmap.md`, `docs/superpowers/specs/2026-12-18-rytm-design.md` (§21), `CLAUDE.md`, `docs/manual-checklist.md`.

**Interfaces:**
- Consumes: wszystko powyżej; import kopii zapasowej z Ustawień (1b) do zasiania danych; technika `versionchange` z `e2e/focus.spec.ts`.
- Produces: `buildNotesBackup(n: number, linksPerNote: number): string` (`e2e/fixtures/notes500.ts`) — plik kopii zapasowej `schemaVersion` 1 z `n` notatkami (tytuły „Notatka 001”…, tekst ~2 kB, linki do poprzednich).
- [ ] **Step 1: Testy** (`e2e/notes.spec.ts`, `locale: 'pl-PL'`; bez `page.clock` — debounce w czasie rzeczywistym, oczekiwania przez `expect(...).toHaveText('Zapisano')`):
  - *formatowanie i autozapis*: „Nowa notatka” → tytuł „Notatka A” → treść z `**` (Ctrl+B), menu `/` → „Nagłówek 2”, lista zadań, callout, tabela 3×3 → „Zapisano” → przeładowanie → ta sama struktura (role/heading, checkbox, `table`).
  - *zamknięcie w oknie debounce*: wpisanie „Szybki tekst” i natychmiast `page.close({ runBeforeUnload: true })` → nowa karta → tekst obecny (z Dexie albo szkicu).
  - *cofanie po zapisie*: wpisanie „abc” → „Zapisano” → Ctrl+Z → „abc” znika, potem Ctrl+Shift+Z wraca; po kolejnym zapisie rekord zgodny z widokiem.
  - *IME (tylko chromium)*: CDP `Input.imeSetComposition` „zażó” przez 1,5 s (dłużej niż debounce) → `Input.insertText` → treść „zażó” w całości, kursor na końcu, po zapisie rekord zawiera „zażó”.
  - *linki*: w A `[[` → „Notatka B” nie istnieje → „Utwórz notatkę „Notatka B”” → link; klik → B, panel „Linki zwrotne” zawiera „Notatka A”; zmiana tytułu B na „Notatka B2” → w A link pokazuje „Notatka B2”; usunięcie B (dialog z ostrzeżeniem o 1 notatce) → w A link przekreślony z `title` „Notatka usunięta”; „Cofnij” w toaście → link znów żywy; ponowne usunięcie → klik martwego linku → „Utwórz notatkę „Notatka B2”” → link żywy do nowej notatki.
  - *wklejka*: `clipboardData` z `text/html` `<p style="color:red">A<img src="x"><a href="javascript:alert(1)">x</a></p>` (zdarzenie `paste` wysłane do edytora) → brak `img`, brak `a[href^="javascript"]`, „A” bez koloru; `text/plain` 100 001 znaków → toast „Ten tekst jest za długi…”, treść bez zmian.
  - *dwie karty*: ta sama notatka w drugiej karcie → „Ta notatka jest otwarta do edycji w innej karcie”, edytor `contenteditable="false"`; pisanie w pierwszej → druga pokazuje tekst; „Edytuj tutaj” → druga edytuje, pierwsza tylko do odczytu; liczba notatek w bazie bez zmian (bez kopii przy czystym przejęciu).
  - *aktualizacja bazy*: wpisanie tekstu i w ciągu 300 ms otwarcie bazy w wyższej wersji (jak w `focus.spec.ts`) → ekran „Odśwież” → po przeładowaniu tekst obecny.
  - *eksport*: „Pobierz Markdown” → `download.suggestedFilename() === 'notatka-a.md'`, treść zaczyna się od `# Notatka A`, zawiera `[[`; „Pobierz HTML” → plik bez `<script`; „Drukuj / PDF” → `/notatki/<id>/druk`, `window.print` wywołane raz (atrapa przez `page.addInitScript`), brak nawigacji, `page.emulateMedia({ media: 'print' })` → pasek „Drukuj/Wróć” niewidoczny.
  - *wejścia*: z podsumowania sesji (jak w `focus.spec.ts`, krótka sesja) → „Notatka z tej sesji” → edytor z tytułem zadania.
  - *NFR1*: import `buildNotesBackup(500, 10)` w Ustawieniach → `/notatki`: 500 wierszy w < 1500 ms od nawigacji; wpisanie „Notatka 250” → jeden wynik w < 300 ms od ostatniego znaku; otwarcie notatki z 10 linkami i 10 backlinkami → treść widoczna w < 1500 ms (z ładowaniem chunka).
  - *mobilnie (Pixel 7)*: zaznaczenie słowa → pływający pasek widoczny i w całości w `visualViewport`; fokus w treści → pasek formatowania przyklejony do dołu, przyciski ≥ 44×44 (`boundingBox`).
  - *axe*: 0 naruszeń `wcag2a`, `wcag2aa` na liście (pustej i z wynikami), edytorze (z otwartym menu `/`, wyszukiwarką `[[`, pływającym paskiem, dialogiem usuwania), karcie tylko do odczytu i widoku druku.
  - *360 px, xlarge*: lista, edytor z tabelą 3×3 i długim tytułem, menu `/` i druk — `document.documentElement.scrollWidth <= 360`; etykiety nawigacji mają `font-size: 13px`.
- [ ] **Step 2:** Run `npm run build && npx playwright test e2e/notes.spec.ts e2e/focus.spec.ts e2e/today.spec.ts e2e/shell.spec.ts` → PASS (brak WebKit/Firefox lokalnie → chromium i Pixel 7, zapisz w raporcie; test IME tylko chromium — `test.skip` z powodem w innych).
- [ ] **Step 3:** Commit „E2E: notatki — autozapis, linki, wklejka, dwie karty, eksport, druk, NFR1, axe”.
- [ ] **Step 4:** Dokumentacja: roadmapa 1e „**zrobione** (plan: `2026-12-19-etap-1e-notatki.md`)” z krótkim opisem; spec §21 „Uwagi z etapu 1e” (krótko: Rulingi 1, 2, 5, 6, 9, 11–13, 17, 25–27, 29); `CLAUDE.md` jedna linia w stylu 1b–1d: „Notatki (1e): `/notatki`, `/notatki/:id` (`?nowa=1` = szkic bez rekordu), `/notatki/:id/druk`; TipTap tylko w leniwych chunkach; dokument zawsze przez `normalizeDoc`; `linkedNoteIds` liczy repozytorium; jedna karta edytuje notatkę (`rytm-note:<id>`), zapis CAS na `fieldClock.doc` z kopią konfliktową; szkic awaryjny `localStorage['rytm.noteDraft.<id>']`; kolory notatek to klucze palety.”; `docs/manual-checklist.md` — Notatki: iPhone (PWA) — pasek nad klawiaturą, zaznaczenie i pływający pasek, przełączenie aplikacji w trakcie pisania i powrót, druk do PDF; Android (Gboard) — pisanie z autokorektą, autozapis bez przeskoków kursora, wklejka z Dokumentów Google. Commit „Docs: etap 1e”.
- [ ] **Step 5:** Fast-forward `etap-1e` → `main`, `git push origin main etap-1e`.

---

### Task 12: Animacje przejść między zakładkami i gest przesunięcia (decyzja autora 19.12)
**Model:** Sonnet 5.5 (wykonywane po Task 5, przed Task 6; e2e w Task 11)

**Files:** Create `src/domain/tabSwipe.ts`, `src/domain/tabSwipe.test.ts`, `src/app/useTabSwipe.ts`, `src/app/useTabSwipe.test.tsx`, `src/app/tabOrder.ts`; Modify `src/app/NavBar.tsx` (+ `NavBar.test.tsx`), `src/app/AppLayout.tsx`, `src/styles/index.css` (reguły `::view-transition-*`), `src/i18n/{pl,en}.ts` (tylko jeśli potrzebny tekst).

**Interfaces:**
- Consumes: `ROUTES`, `NavBar` `ITEMS` (kolejność zakładek: Dziś, Fokus, Notatki, Statystyki, Ustawienia), `settings.calmView` (`html[data-calm]`), `useFocusStore` (rola/aktywna sesja), istniejące arkusze/dialogi Radix (atrybut `data-state="open"` / `[role=dialog]`).
- Produces:
  - `src/app/tabOrder.ts`: `TAB_PATHS` (jedno źródło kolejności dla `NavBar` i gestu), `tabIndexOf(pathname): number | null` — tylko dokładne ścieżki zakładek (`/`, `/fokus`, `/notatki`, `/statystyki`, `/ustawienia`); podstrony (`/notatki/:id`, `/notatki/:id/druk`, 404) → `null`.
  - `src/domain/tabSwipe.ts` (czysta logika, czas parametrem): `decideSwipe({ dx, dy, dtMs, width, startX }): 'next' | 'prev' | 'cancel' | 'none'` — `'none'` gdy ruch pionowy (|dy| > |dx| po pierwszych 10 px — zablokowanie osi), start w pasie 24 px od lewej/prawej krawędzi (systemowy gest „wstecz” iOS/Android); `'next'`/`'prev'` gdy |dx| ≥ 30% szerokości **albo** prędkość ≥ 0,5 px/ms przy |dx| ≥ 40 px; inaczej `'cancel'`. `dx < 0` → `'next'`. `clampDrag(dx, isFirst, isLast): number` — opór (×0,3) przy przeciąganiu poza pierwszą/ostatnią zakładkę.
  - `useTabSwipe(ref)`: Pointer Events (`pointerType === 'touch'` lub `'pen'`; mysz bez gestu), `touch-action: pan-y` na kontenerze treści; podczas przeciągania `transform: translateX` treści (bez animacji React, `requestAnimationFrame`); po puszczeniu dociągnięcie (≤ 180 ms) + `navigate(TAB_PATHS[i±1])` albo powrót.
- **Kiedy gest jest wyłączony** (wszystkie testowane): ścieżka spoza `TAB_PATHS`; aktywna sesja Fokus w widoku sesji (pełny ekran, NavBar ukryty) i widok przerwy; otwarty dialog/arkusz (`document.querySelector('[role=dialog][data-state=open], [role=alertdialog]')`); start dotyku w elemencie z `[data-no-swipe]`, `[contenteditable]`, `input`, `textarea`, `select`, `[role=slider]` albo w przodku przewijalnym poziomo (`scrollWidth > clientWidth` i `overflow-x` ≠ `visible`/`hidden`) — pasek dni tygodnia, paski edytora, tabele; niepuste zaznaczenie tekstu; drugi palec (pinch); szerokość ≥ 840 px (pasek boczny, komputer).
- **Animacja kliknięcia:** `NavLink viewTransition` (React Router 7) + atrybut `html[data-tab-dir="forward|back"]` ustawiany przed nawigacją z porównania indeksów; CSS: `::view-transition-old(root)`/`new(root)` przesunięcie 24 px + przenikanie, 220 ms, `cubic-bezier(.2,.8,.2,1)`; NavBar z `view-transition-name: nav` (stoi w miejscu). Po przesunięciu palcem nawigacja **bez** View Transition (treść już przesunięta, unikamy podwójnej animacji). Brak `document.startViewTransition` → zwykłe przełączenie.
- **Dostępność:** `prefers-reduced-motion: reduce` lub `html[data-calm=true]` → bez animacji View Transition i bez śledzenia palcem (gest nadal zmienia zakładkę po puszczeniu); fokus po zmianie zakładki zachowuje istniejące zachowanie routera (nie przenosić fokusu na treść bez potrzeby); żadnego wpływu na czytniki ekranu (brak nowych komunikatów).
- **Przypadki brzegowe:** szybkie wielokrotne przesunięcia (zablokuj nowy gest do końca dociągnięcia); `pointercancel` (przewijanie przejęte przez przeglądarkę) → powrót bez nawigacji; zmiana orientacji w trakcie → anuluj; przesunięcie w trakcie trwającego View Transition → `skipTransition()`; wstecz/dalej przeglądarki działa jak dotąd.
- [ ] **Step 1: Testy domeny** (`tabSwipe.test.ts`): progi 30% i prędkości; oś pionowa → `'none'`; pas krawędzi 24 px → `'none'`; kierunek; `clampDrag` na krańcach; fast-check: wynik nigdy `'next'` gdy `dx > 0`, `clampDrag` monotoniczne.
- [ ] **Step 2: Testy hooka/NavBar** (jsdom, fałszywy tylko `Date`): `tabIndexOf` dla zakładek i podstron; wyłączenie przy dialogu, `[data-no-swipe]`, `contenteditable`, poziomo przewijalnym przodku, aktywnej sesji, ≥ 840 px; `NavLink` ma `viewTransition`; `data-tab-dir` ustawiane poprawnie.
- [ ] **Step 3:** Run focused → FAIL; implementacja; oznacz `data-no-swipe` na pasku dni tygodnia (`WeekView`) i innych istniejących elementach przewijanych poziomo, jeśli wykrywanie przewijalności nie wystarcza.
- [ ] **Step 4:** Zrzuty/nagrania nie wymagane; e2e (w Task 11): przesunięcie na Dziś → `/fokus`; przesunięcie na pasku dni tygodnia nie zmienia zakładki; przy `calmView` brak `::view-transition` (sprawdzenie `document.documentElement.getAnimations()` pustych po kliknięciu).
- [ ] **Step 5:** `npx vitest run`, typecheck, lint, build → PASS; commit „Nawigacja: animacje przejść i gest przesunięcia między zakładkami”.

---

## Do decyzji autora / promotora

- **Ruling 3 (paleta)** — wartości kolorów tekstu, zakreślaczy i calloutów dobrane pod próg AA bez oceny wizualnej autora.
- **Ruling 29 (eksport badawczy)** — „liczba linków” liczy tylko powiązania między żywymi notatkami; zapisać w metodologii pilotażu (promotor), zanim pilotaż wystartuje.
- **Ruling 19** — pominięty filtr „Do powtórki” z makiety (nie ma go w spec); jeśli autor go chce, to nowy status albo pole — zmiana zakresu.
