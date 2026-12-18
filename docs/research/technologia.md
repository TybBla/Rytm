# Technologia PWA „timer skupienia + notatki" — raport zweryfikowany (2026-12-17)

**Legenda:** ✔ = otworzyłem źródło i widziałem fakt (podaję URL i/lub datę modyfikacji strony). ✗ = nie potwierdzone w tej sesji (wiedza własna lub strona zablokowana). Dane o wersjach przeglądarek pochodzą z `@mdn/browser-compat-data` 8.1.14 (npm, wydany 2026-12-17, CC0; to źródło tabel kompatybilności MDN), oznaczone „BCD". Rozmiary bundli zmierzyłem sam (esbuild, minify, gzip -9, tryb produkcyjny). Bundlephobia daje dla frameworków mylące wyniki (mierzy tylko plik wejściowy: react-dom 1,4 KB), więc jej nie używam.


**Nadal ✗ (blokada hosta):** ISO (www.iso.org: 403/DNS, więc cechy ISO/IEC 25010 nie są ✔), GitHub API (dostęp do repozytoriów wyłączony w sesji, więc daty ostatniego commita i gwiazdki ✗; aktywność mierzę liczbą wydań na npm z 12 miesięcy).

---

## 1. API przeglądarki

### 1.1 Wsparcie (BCD; wersje „od której")

| API | Chrome | Edge | Firefox | Safari macOS | Safari iOS | Uwagi |
|---|---|---|---|---|---|---|
| `visibilitychange` ✔ | 62 | 18 | 56 | 14.1 | 14.5 | MDN: „Baseline Widely available" od 07.2015 (strona zmieniona 2025-12-30) |
| Wake Lock ✔ | 84 | 84 | 126 | 16.4 | **18.4** | iOS 16.4–18.3: „nie działa w standalone Home Screen Web Apps" (WebKit bug 254545). Baseline 2025 „Newly available" od 03.2025 |
| Notifications (konstruktor) ✔ | 20 (Android 42, częściowo) | 14 | 22 | 7 | 16.4 (częściowo) | Android i iOS tylko przez `registration.showNotification()`; iOS: `Notification` niezdefiniowane poza PWA z ekranu głównego |
| Push API ✔ | 42 | 17 | 44 | 16 | 16.4 | iOS: tylko PWA z ekranu głównego |
| Service Worker ✔ | 40 | 17 | 44 | 11.1 | 11.3 | |
| Web Locks ✔ | 69 | 79 | 96 | 15.4 | 15.4 | MDN: Baseline od 03.2022 |
| BroadcastChannel ✔ | 54 | 79 | 38 | 15.4 | 15.4 | |
| `storage.persist/persisted` ✔ | 55 | 79 | 57 | 15.2 | 15.2 | Baseline od 12.2021 |
| `storage.estimate` ✔ | 61 | 79 | 57 | 17 | 17 | |
| IndexedDB ✔ | 24 | 12 | 16 | 8 | 8 | |
| OPFS (`getDirectory`) ✔ | 86 | 86 | 111 | 15.2 | 15.2 | Baseline od 03.2023 |
| `FileSystemSyncAccessHandle` (worker) ✔ | 102 | 102 | 111 | 15.2 | 15.2 | |
| `showSaveFilePicker/showOpenFilePicker` ✔ | 86 | 86 | **brak** | **brak** | **brak** | tylko Chromium, więc eksport przez Blob + `<a download>`, import przez `<input type=file>` |
| Background Sync (`SyncManager`) ✔ | 49 | 79 | **brak** | **brak** | **brak** | nie używać w funkcjach krytycznych |
| Badging (`setAppBadge`) ✔ | 81 (desktop; Android: brak) | 81 | brak | 17 | 16.4 | |
| `Crypto.randomUUID` ✔ | 92 | 92 | 95 | 15.4 | 15.4 | ID notatek/sesji |
| Trusted Types ✔ | 83 | 83 | 148 | 26 | 26 | MDN: Baseline 2026 „Newly available" od 02.2026 (poprzedni raport: „tylko Chromium" jest już nieaktualne) |
| `Temporal` ✔ | 144 | 144 | 139 | 27.3 | 27.3 | wersje Safari wg BCD, bez potwierdzenia wydania na webkit.org ✗ |
| `Document` `freeze` event ✔ | 68 | 79 | brak | brak | brak | |
| Page Lifecycle `pagehide` ✔ | 3 | 12 | 6 | 5 | 4.2 | używać do ostatniego zapisu zamiast `unload` |

### 1.2 Page Visibility, blur/focus
- ✔ MDN (https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API): `visibilitychange` odpala się przy minimalizacji, zmianie karty lub całkowitym zasłonięciu okna. Widoczność `<iframe>` jest taka sama jak okna nadrzędnego.
- Spec Page Visibility jest przeniesiony do HTML Living Standard (W3C Level 2 oznaczony DISC ✔ https://www.w3.org/TR/page-visibility-2/).
- Wniosek: „opuszczenie karty" = `visibilityState === 'hidden'` (zdarzenie `visibilitychange`). „Utrata fokusu" (`blur`, stan passive) to osobna, słabsza klasa zdarzeń. Okno obok (np. drugi monitor) daje `blur` bez `hidden`. Fałszywe `blur` przy kliknięciu w iframe/DevTools: ✗ (wiedza własna).

### 1.3 Throttling timerów (Chrome) — dokładne zasady ✔
Źródło: https://developer.chrome.com/blog/timer-throttling-in-chrome-88 (strona ostatnio aktualizowana 2021-01-18; nowszej oficjalnej zmiany tych reguł nie znalazłem ✗).
- **Minimalny throttling**: gdy strona jest widoczna lub „robiła hałas" w ciągu ostatnich 30 s (cichy track nie liczy się). Timer nie jest ograniczany, poza zaokrągleniem do 4 ms przy łańcuchu ≥ 5.
- **Throttling (raz na sekundę)**: gdy nie dotyczy minimalny i spełnione jest którekolwiek: liczba łańcucha (chain count) < 5, strona ukryta < 5 min, albo WebRTC w użyciu (RTCPeerConnection z otwartym RTCDataChannel lub aktywnym MediaStreamTrack).
- **Intensywny throttling (raz na minutę, od Chrome 88)**: gdy WSZYSTKO naraz: strona ukryta > 5 min, chain count ≥ 5, strona „cicha" ≥ 30 s, WebRTC nieużywany.
- Implikacja: timer sesji skupienia w ukrytej karcie może dostać tyknięcie dopiero po ~60 s opóźnienia. Wskazanie czasu musi się opierać na zegarze, nie na liczbie tyknięć. Powiadomienie „koniec sesji" w ukrytej karcie może spóźnić się do minuty (poza użytkownikami z dźwiękiem). Zachowanie Safari i Firefoxa dla timerów w tle: ✗ (nie znalazłem oficjalnego dokumentu; testować).
- ✔ Page Lifecycle: przeglądarka może zamrozić (freeze) lub odrzucić (discard) ukrytą kartę, więc stan sesji należy zapisywać w IndexedDB przy każdej zmianie, a nie tylko w pamięci.

### 1.4 Uśpienie urządzenia i zegary ✔
MDN `Performance.now()` (https://developer.mozilla.org/en-US/docs/Web/API/Performance/now): spec (Level 2) wymaga, aby `performance.now()` tykał podczas uśpienia systemu, ale „tylko przeglądarki na Windows" to robią; Chrome, Firefox i Safari mają na to otwarte błędy na innych systemach. MDN radzi `Date.now()` dla długich pomiarów. Wniosek: czas ściany (`Date.now()`) jest źródłem prawdy o upływie sesji (poprawny po uśpieniu), a `performance.now()` służy tylko do wykrywania skoków zegara (ryzyko ręcznej zmiany czasu, NTP).

### 1.5 Wake Lock ✔
- MDN (strona zm. 2026-11-12): wymaga HTTPS; sterowany Permissions Policy `screen-wake-lock` (domyślnie `self`); blokady są „automatycznie zwalniane, gdy dokument staje się nieaktywny", więc trzeba ponownie zażądać po `visibilitychange`. Dotyczy tylko aktywnych (widocznych) dokumentów.
- Nie utrzymuje działania timera w tle, tylko nie gasi ekranu. Bez wake locka ekran gaśnie i karta traktowana jest jak ukryta.

### 1.6 Notifications i Push; iOS ✔
- WebKit (https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/, 16.02.2023): Web Push od iOS/iPadOS 16.4 dla aplikacji dodanych do ekranu głównego (manifest z `display: standalone`/`fullscreen`). Prośba o zgodę musi wynikać z bezpośredniej interakcji (np. przycisk „Subskrybuj"). Badging API jest dostępne w takich PWA.
- WebKit (https://webkit.org/blog/16535/meet-declarative-web-push/, 27.03.2025): WebKit wymaga `userVisibleOnly: true`; „no silent push messages are allowed"; jeśli handler zdarzenia push nie pokaże powiadomienia, subskrypcja jest unieważniana (revoke). Declarative Web Push działa od iOS 18.4 / macOS 15.5 beta.
- BCD: na iOS `Notification` jest niezdefiniowane w zwykłej karcie Safari; powiadomienia tylko z service workera.
- Lokalne powiadomienie z timera w trakcie działającej strony wymaga zgody i service workera (`registration.showNotification`). Planowanie powiadomień bez serwera (Notification Triggers) nie jest wspierane w żadnej głównej przeglądarce: ✗ (nie sprawdziłem BCD dla TimestampTrigger: brak wpisu w BCD 8.1.14). Gwarantowane powiadomienie „koniec sesji" przy zamkniętej aplikacji wymaga serwera Web Push, co łamie założenie „bez backendu". Decyzja projektowa: powiadomienie lokalne z działającej karty/PWA + dźwięk + tytuł dokumentu; push jako opcja późniejsza.

### 1.7 Pamięć trwała, kwoty, eviction ✔
- MDN Storage quotas and eviction (https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria, zm. 2026-01-05): Firefox pyta użytkownika o `persist()`; Safari i Chromium decydują automatycznie wg historii interakcji. Eviction kasuje całe dane origin naraz (IndexedDB i Cache razem). Safari „proaktywnie" kasuje dane stworzone skryptem, jeśli brak interakcji przez 7 dni użycia przeglądarki (cookies serwera wyłączone).
- WebKit ITP (https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/): 7-dniowy limit obejmuje IndexedDB, LocalStorage, SessionStorage, media keys, rejestracje service workerów i cache. Aplikacje dodane do ekranu głównego mają osobny licznik dni użycia, a webkit.org nie spodziewa się usuwania ich danych („serious bug").
- WebKit storage policy (https://webkit.org/blog/14403/updates-to-storage-policy/): od Safari 17 / iOS 17 quota per origin do ok. 60% dysku dla aplikacji przeglądarkowych; łącznie 80% (przeglądarki) / 20% (inne aplikacje WebKit); PWA z ekranu głównego ma te same limity co w przeglądarce. WebKit przyznaje `persist()` wg heurystyk, np. czy jest PWA z ekranu głównego.
- Wniosek: na Safari (karta, nie PWA) dane użytkownika mogą zniknąć po 7 dniach bez wizyty. Mitigacja: komunikat o instalacji, `persist()` przy pierwszym sensownym zapisie, regularny eksport JSON i przypomnienie o kopii zapasowej.

### 1.8 Autoplay audio ✔
- Chrome (https://developer.chrome.com/blog/autoplay, aktualizacja 2017-09-13): Web Audio objęte autoplay od Chrome 71; `AudioContext` utworzony przed gestem jest w stanie „suspended" i wymaga `resume()` po geście.
- MDN Autoplay guide (zm. 2026-09-10): blokowane są media z aktywnym dźwiękiem bez wcześniejszej interakcji; nieme/niesłyszalne nie są blokowane; polityki różnią się między przeglądarkami.
- Wniosek: utworzyć/wznowić `AudioContext` przy kliknięciu „Start sesji". Dzięki temu dźwięk końca sesji zadziała, a odtwarzanie dźwięku (w ciągu 30 s) wyłącza throttling timerów w Chrome.

---

## 2. Stos: wersje, licencje, wydania, rozmiary (npm, 2026-12-17 ✔)

Rozmiary: wynik bundlowania typowego użycia, `min / gzip` w KB (esbuild; metoda własna, ✔ zmierzone przeze mnie). „Wyd. 12 m" = liczba stabilnych wydań w ostatnich 12 miesiącach (rejestr npm).

| Pakiet | Wersja (data wydania) | Licencja | Wyd. 12 m | min / gzip KB |
|---|---|---|---|---|
| react + react-dom | 19.3.1 (2026-10-14) | MIT | 20 | 218 / 67 |
| svelte | 5.61.1 (2026-12-15) | MIT | 77 | 51 / 19 (runtime) |
| solid-js | 2.0.5 (2026-12-06) | MIT | 17 | 24 / 10 |
| vite | 8.4.4 (2026-12-15) | MIT | 56 | n/d |
| dexie | 4.4.7 (2026-10-19) | Apache-2.0 | 9 | 98 / 32 |
| idb | 8.0.4 (2026-10-06) | ISC | 1 | 3 / 1,3 |
| @sqlite.org/sqlite-wasm | 3.55.0-build1 (2026-12-09) | Apache-2.0 | n/d | 215 / 66 (tylko JS; plus plik .wasm) |
| zustand | 5.1.0 (2026-11-06) | MIT | 8 | 9 / 3,6 (z hookiem React) |
| @reduxjs/toolkit | 2.16.0 (2026-11-29) | MIT | 5 | 22 / 8 (bez react-redux) |
| vite-plugin-pwa | 2.0.0 (2026-10-03) | MIT | 2 | n/d |
| workbox-build / -window | 7.4.1 (2026-05-04) | MIT | 1 | n/d |
| unified+remark-parse+remark-rehype+rehype-sanitize+rehype-stringify | unified 11.0.5 (2024-06), remark-parse 11.0.0, rehype-sanitize 6.0.0 | MIT | 0 | 125 / 39 |
| markdown-it | 15.1.0 (2026-12-15) | MIT | 12 | 100 / 41 |
| CodeMirror 6 (view 6.44.3, 2026-12-10) z lang-markdown | | MIT | 38 | 494 / 171 (lang-markdown dociąga gramatyki zagnieżdżone) |
| @milkdown/core | 7.25.0 (2026-12-09) | MIT | 17 | 386 / 119 (core+commonmark) |
| @tiptap/core | 3.35.2 (2026-12-07) | MIT | 66 | 386 / 123 (starter-kit) |
| dompurify | 3.5.1 (2026-12-02) | MPL-2.0 OR Apache-2.0 | 24 | 32 / 12,5 |
| recharts | 3.11.3 (2026-11-29) | MIT | 12 | 446 / 129 |
| chart.js | 4.6.3 (2026-12-06) | MIT | 3 | 172 / 60 (zarejestrowane: słupki+linie) |
| uPlot | 1.6.32 (2025-03-14) | MIT | 0 | 51 / 23 |
| date-fns | 4.4.0 (2026-05-29) | MIT | 4 | 20 / 5,8 (4 funkcje) |
| temporal-polyfill | 1.0.9 (2026-11-29) | MIT | 11 | 55 / 19 |
| vitest | 5.1.2 (2026-11-25) | MIT | 27 | n/d |
| @testing-library/react | 16.3.3 (2026-08-27) | MIT | 2 | n/d |
| @playwright/test | 1.66.0 (2026-12-10) | Apache-2.0 | 17 | n/d |
| fast-check | 5.0.1 (2026-12-17) | MIT | 16 | n/d |
| typescript-eslint | 8.76.0 (2026-12-14) | MIT | 45 | n/d |
| typescript | 7.0.2 (2026-07-08), 6.0.3 (2026-04-16) | Apache-2.0 | | n/d |
| eslint | 10.17.0 (2026-12-11) | MIT | | n/d |
| yjs 13.6.33 / automerge 3.5.0 | 2026-09 | MIT | 6 / 11 | n/d (automerge: 47 MB rozpakowane WASM) |

Uwagi: (a) Zmierzone wartości są orientacyjne (jedna metoda, bez code splittingu i bez Brotli). (b) GitHub API zablokowane: daty commitów i gwiazdki ✗. (c) `raw.githubusercontent.com` działa (✔ licencja MIT w repo facebook/react).

### Zgodności zależności (peerDependencies z rejestru ✔) — ważne
- **typescript-eslint 8.76.0 wymaga `typescript >=4.8.4 <6.1.0`**, a `latest` na npm to TypeScript 7.0.2. Instalacja `typescript@latest` łamie peer-dependency. Zalecenie: przypiąć TypeScript 6.0.3.
- vite-plugin-pwa 2.0.0: peer `vite ^3.1 … ^8`, node ≥ 20.19, `workbox-build ^7.4.1`; zgodny z Vite 8.
- vitest 5.1.2: peer `vite ^6.4 || ^7 || ^8`, **node ^22.12 || ^24 || ≥26**. (Node 20 odpada.)
- @vitejs/plugin-react 6.3.1: peer `vite ^8`, node ^20.19 || ≥22.12.
- typescript-eslint obsługuje ESLint ^8.57, ^9, ^10.
- Solid: tag `latest` = 2.0.5, a tag `next` = 2.0.0-rc.23 (niespójność tagów, ✗ nie wyjaśniona); ekosystem Solid 2 jest młodszy.

---

## 3. Wybór: uzasadnienia

**Framework.** React 19 (największy ekosystem, najlepsze wsparcie Testing Library i bibliotek wykresów/edytorów, MIT; koszt: ~67 KB gz runtime). Svelte 5 (19 KB gz, 77 wydań/rok) jest realną alternatywą, jeśli liczy się rozmiar; mniejszy ekosystem bibliotek (np. Recharts jest tylko dla Reacta); Testing Library dla Svelte: ✗ nie sprawdzałem. Solid 2.0.5 (10 KB gz) ma najmniejszy runtime, ale ekosystem 2.x jest świeży. **Rekomendacja: React 19 + Vite 8**; ryzyko rozmiaru jest akceptowalne dla PWA cache'owanej offline.

**Dane.** Dexie 4 (32 KB gz): schemat i migracje (`version().stores().upgrade()` ✗ dokumentacja nieotwarta), `liveQuery`. `idb` (1,3 KB) jest cieńsza, ale bez migracji i zapytań. SQLite WASM (66 KB JS + .wasm, OPFS) uzasadnione tylko przy zapytaniach relacyjnych i dużym zbiorze; zwiększa złożoność (worker, COOP/COEP dla niektórych trybów ✗ niesprawdzone). **Dexie.**

**Stan.** Zustand (3,6 KB) dla stanu UI i timera; dane domenowe w Dexie z `useLiveQuery`. Redux Toolkit (8 KB) zbędny przy takiej skali.

**PWA.** vite-plugin-pwa 2.0.0 + Workbox 7.4.1 (ostatnie wydanie Workbox: maj 2026, 1 wydanie w roku: stabilny, mało aktywny). Strategia `generateSW` z precache; `registerType: 'prompt'` dla kontrolowanej aktualizacji.

**Markdown.** unified/remark + własna wtyczka `[[link]]` (po tokenizacji, z pominięciem kodu) + rehype-sanitize; DOMPurify jako druga warstwa przed wstawieniem do DOM (OWASP zaleca DOMPurify ✔). markdown-it jest szybszy w użyciu i prosty, ale wtyczki i AST są mniej wygodne do wikilinków i grafów linków.

**Edytor.** CodeMirror 6 w trybie źródła Markdown: największy rozmiar z listy (171 KB gz z pełnym lang-markdown; można ograniczyć przez `markdown({codeLanguages: ...})` ✗ nie zmierzone) → ładowanie leniwe (dynamic import) po wejściu w edycję. Milkdown/TipTap (WYSIWYG, ~120 KB gz) tylko jeśli wymagany WYSIWYG.

**Wykresy.** Chart.js 4 z rejestracją tylko potrzebnych elementów (60 KB gz) lub uPlot (23 KB, ale 0 wydań w 12 mies., mniej wygodny API). Recharts 3 (129 KB gz) wygodny w React, ciężki. **Rekomendacja: Chart.js** ładowany leniwie na ekranie statystyk; alternatywa: własne SVG przy 3–4 prostych wykresach (słupki dzienne, heatmapa).

**Daty.** date-fns 4 (5,8 KB gz dla kilku funkcji, drzewo-shakeable) + `Intl.DateTimeFormat`; Temporal jest już w Chrome 144/Firefox 139, ale Safari 27.3 (wg BCD): nie można na nim polegać bez polyfilla (19 KB gz). Dla agregacji „dzień/tydzień" w strefie lokalnej: uważać na DST (testy fast-check).

**Testy/jakość.** Vitest 5 + @testing-library/react + Playwright (Chromium, WebKit, Firefox; WebKit jako zastępnik Safari) + fast-check 5 + typescript-eslint `strictTypeChecked` + reguły `no-explicit-any`, `no-unsafe-*`. TypeScript 6.0.3 przypięty.

---

## 4. Local-first

- ✔ Kleppmann, Wiggins, van Hardenberg, McGranaghan, „Local-first software: you own your data, in spite of the cloud", Proceedings of the 2019 ACM SIGPLAN International Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software (Onward! 2019), Athens, 2019-10-23, s. 154–178, ACM, DOI 10.1145/3359591.3359737 (rekord Crossref, https://api.crossref.org/works/10.1145/3359591.3359737). Uwaga: Crossref przypisuje wydarzenie do „SPLASH '19" (Onward! jest jego częścią).
- Siedem ideałów (szybkość, wielourządzeniowość, offline, współpraca, długowieczność, prywatność, kontrola użytkownika): ✗ nie sprawdzone w tej sesji (strona inkandswitch.com niepobrana).
- CRDT: Yjs 13.6.33 (MIT) i Automerge 3.5.0 (MIT) aktywnie wydawane ✔ npm. Rekomendacja: nie wprowadzać CRDT w MVP; od początku modelować `id` (UUID, `crypto.randomUUID`), `createdAt`, `updatedAt`, `deletedAt` (tombstone), `schemaVersion`, żeby synchronizację można było dodać później.
- Eksport/import JSON z `schemaVersion`, walidacja przy imporcie (np. Zod ✗ niesprawdzony), testy migracji.

---

## 5. Bezpieczeństwo

- ✔ OWASP XSS Prevention Cheat Sheet (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): „OWASP recommends DOMPurify for HTML Sanitization"; po sanityzacji nie modyfikować HTML ponownie; używać bezpiecznych sinków (`textContent`, `createTextNode`).
- ✔ OWASP DOM-based XSS Prevention: ryzykowne są m.in. `dangerouslySetInnerHTML` bez sanityzacji; **React 19 blokuje `javascript:` w `src`/`href`, ale nie zastępuje walidacji URL w aplikacji**.
- ✔ MDN Trusted Types: Baseline 2026 (Chrome 83, Firefox 148, Safari 26). `require-trusted-types-for 'script'` można włączyć jako warstwę dodatkową; wymaga polityki dla jedynego miejsca wstawiającego HTML (wyjście sanitizera).
- CSP (OWASP CSP Cheat Sheet pobrany, MDN CSP pobrany): bez `unsafe-inline`; hashe dla skryptów inline; `_headers` działa na Cloudflare Pages ✔ (https://developers.cloudflare.com/pages/configuration/headers/); Netlify `_headers`: ✗ nie otwarte. **GitHub Pages nie pozwala ustawiać nagłówków** (✗ niepotwierdzone w tej sesji; wniosek z braku opcji w dokumencie limitów), więc CSP tylko przez `<meta http-equiv>` (bez `frame-ancestors`, ✗).

---

## 6. Jakość, CI, hosting

- ISO/IEC 25010: ✗ — www.iso.org zwraca 403 (Cloudflare) / DNS niedostępny dla przeglądarki w sesji; nie widzę strony standardu. Wiedza własna (✗): wydanie 2011 ma 8 cech, wydanie 2023 dodaje 9. cechę (Safety). Cytować po sprawdzeniu na iso.org.
- CI: GitHub Actions: lint + `tsc --noEmit` + Vitest + Playwright (Chromium/WebKit/Firefox) + build + audit zależności. Lighthouse CI (`@lhci/cli` 0.17.0, Apache-2.0, 2026-12-09 ✔ npm) do Performance/A11y/SEO; **kategoria PWA w Lighthouse jest zdeprecjonowana** (✔), więc instalowalność testować Playwrightem.
- Hosting (oficjalne dokumenty ✔):
  - **Cloudflare Pages** (https://developers.cloudflare.com/pages/platform/limits/): Free: 500 buildów/mies., 1 równoczesny build, timeout 20 min, 20 000 plików/site, plik ≤ 25 MiB. Obsługa `_headers`. Limit transferu statycznego: ✗ nie wyczytałem (strona cennika wymienia „Static asset hosting").
  - **GitHub Pages** (https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits): strona ≤ 1 GB, soft limit 100 GB/mies. transferu, soft limit 10 buildów/h (nie dotyczy własnego workflow Actions), timeout deployu 10 min; zakaz używania jako hostingu komercyjnego/SaaS.
  - **Netlify** (https://www.netlify.com/pricing/): plan Free „forever" z modelem kredytów: 300 kredytów/mies. (Free), 1 000 (Personal $9); 1 GB transferu = 20 kredytów, 10 000 żądań = 2 kredyty (✔ https://docs.netlify.com/…/credit-based-pricing-plans/). Limit Free jest więc łatwy do wyczerpania przy dużym ruchu: dla projektu dyplomowego wystarczy.
  - Rekomendacja: Cloudflare Pages (nagłówki CSP przez `_headers`, bez limitu transferu wg ✗ do potwierdzenia) lub GitHub Pages (najprostsze CI, brak nagłówków).

---

## 7. Opcjonalnie: AI przez API (np. darmowy Gemini)

- ✔ Cennik Gemini API (https://ai.google.dev/gemini-api/docs/pricing): jest warstwa Free („Free input & output tokens", „Limited access to certain models", „Content used to improve our products"). Nie wszystkie modele są w Free (np. „Gemini 4 Carbon is not available on the Free tier"). Limity RPM/TPM/RPD zależą od modelu i są liczone **per projekt, nie per klucz**; RPD resetuje się o północy czasu Pacyfiku (✔ rate-limits).
- ✔ Warunki (https://ai.google.dev/gemini-api/terms): w usługach bezpłatnych Google używa przesłanej treści i odpowiedzi do ulepszania produktów i uczenia modeli. **Konsekwencja dla local-first: notatki użytkownika wysłane do darmowego API trafiają do Google.** Wymagana wyraźna zgoda, opcja wyłączona domyślnie, wysyłanie tylko wybranego fragmentu.
- ✔ Klucze (https://ai.google.dev/gemini-api/docs/api-key): „Never expose keys client-side in production… Keys compiled in client-side code can be extracted by users. … run a backend proxy server". Dla aplikacji bez backendu rozwiązanie: **BYOK** (użytkownik wkleja własny klucz, trzymany lokalnie w IndexedDB, nigdy w kodzie ani repozytorium) — świadome odstępstwo od zalecenia, akceptowalne tylko dla klucza użytkownika; dodać ostrzeżenie. CORS z przeglądarki do `generativelanguage.googleapis.com`: ✗ nie testowane (sprawdzić w prototypie).

---

## 8. Rekomendowany stos (konkret)

| Warstwa | Wybór |
|---|---|
| Język/narzędzia | TypeScript **6.0.3** (strict, `noUncheckedIndexedAccess`), Node 22.12+ LTS, Vite 8.4, ESLint 10 + typescript-eslint 8.76 `strictTypeChecked` |
| UI | React 19.3 + `@vitejs/plugin-react` 6.3 |
| Stan | Zustand 5 (UI/timer) + Dexie `useLiveQuery` (dane) |
| Dane | Dexie 4.4 (IndexedDB), `navigator.storage.persist()`, eksport/import JSON z `schemaVersion` |
| PWA | vite-plugin-pwa 2.0 + Workbox 7.4, manifest `display: standalone`, tryb `prompt` do aktualizacji |
| Markdown | unified/remark-parse + własna wtyczka wikilinków + remark-rehype + rehype-sanitize + DOMPurify |
| Edytor | CodeMirror 6 (lazy), podgląd osobno |
| Wykresy | Chart.js 4 (tree-shaken, lazy) lub własne SVG |
| Daty | date-fns 4 + Intl; Temporal za 1–2 lata |
| Testy | Vitest 5, Testing Library, Playwright (Chromium/WebKit/Firefox), fast-check 5 |
| CI/hosting | GitHub Actions + Cloudflare Pages (`_headers` z CSP) |

---

## 9. Ryzyka techniczne i mitigacje

| # | Ryzyko | Źródło | Mitigacja |
|---|---|---|---|
| 1 | Throttling/zamrożenie timerów w ukrytej karcie (≤ 1 tyknięcie/min po 5 min; freeze) | ✔ Chrome 88, Page Lifecycle | Czas z zegara ściany; UI przelicza przy `visibilitychange`; stan w IDB przy każdej zmianie; dźwięk końca (odblokowany gestem) |
| 2 | Uśpienie urządzenia: `performance.now()` nie tyka poza Windows | ✔ MDN | `Date.now()` jako prawda; `performance.now()` tylko do detekcji skoków; przy skoku > progu oznaczyć sesję jako „przerwana/nieufna" |
| 3 | Fałszywe „opuszczenie" przy `blur` | ✔ Page Lifecycle (passive) | Dwa poziomy: hidden = opuszczenie, blur = „nieaktywne okno", konfigurowalne; debounce ~500 ms |
| 4 | Powiadomienie końca sesji nie dotrze przy zamkniętej aplikacji; iOS: push tylko z PWA, brak silent push, revoke | ✔ WebKit | Powiadomienie lokalne, gdy aplikacja żyje; push z serwera tylko jako opcja; edukacja o instalacji na iOS |
| 5 | Utrata danych: Safari 7 dni (karta), eviction przy niedoborze miejsca | ✔ WebKit/MDN | `persist()`, przycisk eksportu, przypomnienie o backupie, wykrywanie `persisted()=false` |
| 6 | Wake Lock niedostępny na iOS 16.4–18.3 w PWA, zwalniany przy ukryciu | ✔ BCD, MDN | Wykrywanie funkcji; ponowne żądanie po `visibilitychange`; fallback: brak blokady, komunikat |
| 7 | XSS z Markdowna/linków/importu | ✔ OWASP | Sanityzacja (rehype-sanitize + DOMPurify), CSP, whitelist schematów, Trusted Types opcjonalnie |
| 8 | Zależności: TS 7 vs typescript-eslint; Node 22.12+ dla Vitest 5 | ✔ npm | Przypiąć TS 6.0.3 i Node 22; lockfile; CI od 1. dnia; Renovate/Dependabot |
| 9 | Brak Background Sync i File System Access poza Chromium | ✔ BCD | Blob download / `<input type=file>`; brak funkcji krytycznych zależnych od sync |
| 10 | Wiele kart: konflikty stanu timera | ✔ Web Locks/BroadcastChannel (Baseline) | Jedna karta „właściciel" przez `navigator.locks.request`; reszta czyta i nasłuchuje BroadcastChannel |
| 11 | Rozmiar bundla (React 67 + Dexie 32 + CM6 171 + Chart.js 60 gz) | ✔ pomiar własny | Podział kodu i lazy-load edytora/wykresów; budżet np. ≤ 150 KB gz na start |
| 12 | Migracje schematu IDB | ✗ | `schemaVersion`, testy migracji na zapisanych fixture'ach, eksport przed migracją |
| 13 | AI/Gemini: dane do Google w warstwie Free, klucz w kliencie | ✔ Google terms/docs | Opcja wyłączona domyślnie, zgoda, BYOK, wysyłka tylko wybranego fragmentu |

---

## 10. Prototyp rdzenia timera (algorytm, bez kodu)

**Model stanu (utrwalany w IndexedDB przy każdej zmianie):**
`Session { id, plannedMs, status: 'running'|'paused'|'finished'|'aborted', startedAtEpoch, accumulatedActiveMs, lastResumeEpoch, lastResumeMono, interruptions: [{hiddenAt, visibleAt, kind: 'hidden'|'blur'}], clockAnomalies }`.

**Czas pozostały (czysta funkcja, testowalna fast-check):**
`activeMs(now) = accumulatedActiveMs + (now − lastResumeEpoch)` gdy `running`, inaczej `accumulatedActiveMs`; `remaining = max(0, plannedMs − activeMs)`. Brak liczników tyknięć.

**Tykanie i UI:** `setInterval(~250 ms)` albo `requestAnimationFrame` tylko dla odświeżenia widoku. Przy każdym tyknięciu i przy `visibilitychange→visible`: przelicz `remaining`. Jeśli `remaining == 0`, zakończ sesję (idempotentnie). Opóźnione tyknięcia nie zmieniają wyniku.

**Detekcja skoków zegara:** zapisz parę (`lastResumeEpoch`, `lastResumeMono = performance.now()`). Przy tyknięciu: `d = (Date.now() − lastResumeEpoch) − (performance.now() − lastResumeMono)`. Gdy `|d| > 2 s`: albo uśpienie systemu (na nie-Windows mono nie tyka, ✔ MDN, więc `d > 0` = sen), albo zmiana zegara (`d < 0` lub nagła różnica). Polityka: sen jest liczony do sesji lub nie wg ustawienia (domyślnie: wstrzymaj i oznacz „uśpienie"); cofnięcie zegara: ogranicz do 0 i zapisz anomalię.

**Opuszczenie karty:** na `visibilitychange` z `hidden` zapisz `hiddenAt = Date.now()`; na `visible` zamknij przedział i dopisz do `interruptions`. `blur`/`focus` zapisuj osobno jako `kind: 'blur'`. Zdarzenia przychodzą mimo throttlingu timerów (to zdarzenia, nie timery). `pagehide` → natychmiastowy zapis stanu.

**Odzyskiwanie po zamknięciu/crashu:** przy starcie wczytaj sesję `running`; policz `remaining` z zegara ściany; jeśli luka od ostatniego zapisu przekracza próg (np. 2 min), zaproponuj „wznów / zakończ jako przerwaną" zamiast milcząco liczyć.

**Wake Lock i dźwięk:** przy starcie (gest użytkownika) utwórz/`resume()` `AudioContext` i zażądaj wake locka; ponów po `visibilitychange→visible`; zwolnij przy pauzie/końcu.

**Zakończenie:** zapisz `finished`, odtwórz dźwięk, pokaż `registration.showNotification` (jeśli zgoda), zaktualizuj tytuł dokumentu; jeśli karta była ukryta, powiadomienie może przyjść z opóźnieniem do ok. 1 min (✔ zasada intensywnego throttlingu).

**Testy:** fast-check (monotoniczność `remaining`, niezmienność wobec losowych tyknięć), Vitest z fałszywym zegarem (skoki, uśpienie), Playwright (`visibilitychange`, reload).

---

**Lighthouse:** ✔ kategoria PWA zdeprecjonowana (https://developer.chrome.com/docs/lighthouse/overview); instalowalność testować wg https://web.dev/articles/install-criteria i Playwrightem. `beforeinstallprompt` tylko w Chromium (BCD).

**Nadal ✗:** ISO 25010 (iso.org zablokowane), GitHub (commity/gwiazdki), timery w tle w Safari/Firefox, CORS Gemini z przeglądarki, limit transferu Cloudflare Pages, siedem ideałów (inkandswitch.com).

Bezpieczny rendering: Markdown bez surowego HTML, linki tylko `http`/`https`/`mailto`, import JSON jako niezaufany. Wiele kart: `navigator.locks` wybiera właściciela timera, reszta słucha BroadcastChannel. Przeglądarki docelowe: Chrome/Edge ≥112, Firefox ≥126, Safari ≥17, iOS ≥18.4 (Wake Lock w PWA) i ≥16.4 (push).
