# Trendy, ryzyka i prawo: weryfikacja tez na źródłach pierwotnych

Data odczytu źródeł: 2026-12-17. Projekt: PWA local-first dla studentów (planer z kalibracją szacunków, sesje skupienia, notatki Zettelkasten, lekka grywalizacja), licencjat UG, Informatyka i ekonometria.

## 0. Metoda i statusy
- ✔ = otworzyłem źródło i widzę fakt (podaję artykuł, paragraf lub cytat). ✔(w) = widzę tylko metadane, streszczenie lub wtórną relację. ✗ = nie potwierdzone albo nie dało się otworzyć.
- Otwarte pierwotnie: tekst jednolity ustaw (api.sejm.gov.pl, ELI Sejmu), zarządzenia UG (bip.ug.edu.pl), RFC 5545 (rfc-editor.org), strony Google Developers, WebKit, EDPB, W3C, choosealicense.com, Zenodo Help, Crossref, PubMed i arXiv.
- Nie udało się otworzyć: eur-lex.europa.eu i data.europa.eu (blokada), uodo.gov.pl (host niedostępny z sesji). Treść RODO czytałem więc w kopii gdpr-info.eu (nieoficjalna). To ✔(w). Stanowisk UODO nie weryfikowałem. Do odblokowania w sieci: eur-lex.europa.eu, uodo.gov.pl.
- DOI sprawdzałem przez api.crossref.org. Bez Wikipedii.

## 1. Błędy i poprawki względem poprzedniego raportu
| # | Teza z poprzedniego raportu | Stan po weryfikacji |
|---|---|---|
| 1 | „Art. 15a pr. aut." daje uczelni pierwszeństwo publikacji pracy dyplomowej | Błąd numeru. To **art. 15¹** ustawy o prawie autorskim: „Uczelni przysługuje pierwszeństwo w opublikowaniu pracy dyplomowej studenta. Jeżeli uczelnia nie opublikowała pracy dyplomowej w terminie 6 miesięcy od dnia jej obrony, autor może ją opublikować…" ✔ (t.j. Dz.U. 2025 poz. 24 ze zm., stan 2026-12-15). Art. 15a nie występuje. |
| 2 | Treść zarządzenia UG 79/R/25 nieznana (✗) | Odczytane ✔. § 6 ust. 4: przed złożeniem pracy student składa w eUczelni „oświadczenie o samodzielnym wykonaniu pracy dyplomowej oraz o stosowaniu narzędzi sztucznej inteligencji". Zob. pkt 2. |
| 3 | „Rooksby 2016 lived informatics" niepotwierdzone | Rooksby, Rost, Morrison, Chalmers, „Personal Tracking as Lived Informatics", CHI 2014, s. 1163–1172, DOI 10.1145/2556288.2557039 ✔(w, Crossref). Rok 2016 u Rooksby'ego to inna praca (screen time, DOI 10.1145/2858036.2858055). |
| 4 | Silverman i Barasch 2023 | To **2022**: „On or Off Track: How (Broken) Streaks Affect Consumer Decisions", *J. Consumer Research* 49, s. 1095–1117, DOI 10.1093/jcr/ucac029 ✔ (abstrakt przeczytany). |
| 5 | Wiese, Buehler i Griffin (2016) jako źródło o „unpacking" | Praca dotyczy **backward planning** (*Judgment and Decision Making* 11:147–167, DOI 10.1017/s1930297500007269) ✔(w). Unpacking to Kruger i Evans 2004, *J. Exp. Soc. Psychol.* 40:586–598, DOI 10.1016/j.jesp.2003.11.001 ✔(w, tylko metadane). |
| 6 | Opublikowanego rekordu Zenodo nie da się usunąć | Nieprecyzyjne. Dokumentacja: „Records on Zenodo can be deleted by their owner within 30 days after publication" ✔ (help.zenodo.org/docs/deposit/manage-records). Po tym terminie tylko ograniczenie dostępu do plików i nowa wersja. |
| 7 | Polskie badanie o prokrastynacji (PMC10434530) jako artykuł | To **streszczenie konferencyjne** (31st European Congress of Psychiatry, *Eur Psychiatry* 66 Suppl 1, S355). N=294, wiek 18–30, kwestionariusz internetowy, losowa próba studentów różnych kierunków ✔. Nie cytować jako pełnego badania. |
| 8 | CBOS K 080/25 dotyczy 12–17-latków | Komunikat nr 80/2025 „Dzieci a smartfony, tablety i komputery" obejmuje dzieci 1–17 lat. 12–17-latkowie to co najmniej 3 godziny dziennie ✔. Nadal nie dotyczy studentów. |
| 9 | `prefers-reduced-motion` jako element celu AA | W WCAG 2.2 kryterium 2.3.3 Animation from Interactions (ruch wywołany interakcją można wyłączyć) jest na poziomie **AAA** ✔. Poziom A/AA to 2.2.2 Pause, Stop, Hide (Level A) ✔ i 2.5.8 Target Size (Minimum) (AA) ✔. Wniosek: obsługa preferencji ruchu jest dobrą praktyką, ale to nie jest wymóg AA. |
| 10 | Dostępność `navigator.storage.persist` w Safari nieznana (✗) | WebKit: prośba o tryb persistent jest oceniana heurystyką, np. czy witryna jest otwarta jako aplikacja z ekranu głównego ✔ (webkit.org/blog/14403/updates-to-storage-policy). |
| 11 | Ayobi: tytuł niepewny | Ayobi, Marshall, Cox, „Reflections on 5 Years of Personal Informatics", CHI EA 2016, s. 2774–2781, DOI 10.1145/2851581.2892406 ✔(w). |

## 2. Prawo autorskie, uczelnia, licencje

### 2.1 Co mówi ustawa (✔)
- Art. 8 ust. 1: „Prawo autorskie przysługuje twórcy, o ile ustawa nie stanowi inaczej." Art. 1 ust. 1: przedmiotem prawa jest „przejaw działalności twórczej o indywidualnym charakterze". Art. 1 ust. 2 pkt 1 wymienia programy komputerowe ✔.
- Art. 74 ust. 3 (prawa do programu stworzonego przez **pracownika** w ramach obowiązków przypadają pracodawcy) dotyczy pracowników. Student nie jest pracownikiem ✔. Wniosek (moja interpretacja z braku przepisu przenoszącego prawa): domyślnie prawa do kodu zostają u studenta.
- Art. 15¹ ust. 2: uczelnia może bez wynagrodzenia i bez zgody autora korzystać z utworu studenta (np. udostępnić go do JSA) ✔.
- PSW (ustawa z 20.07.2018, Dz.U. 2018 poz. 1668, tekst z 2026-11-03): art. 76 ust. 1 pkt 3, praca dyplomowa na studiach I stopnia tylko „o ile przewiduje to program studiów" ✔. Art. 76 ust. 2 definiuje pracę jako „samodzielne opracowanie zagadnienia naukowego, artystycznego lub praktycznego albo dokonanie techniczne…" ✔. Art. 76 ust. 4: praca pisemna jest sprawdzana w JSA przed egzaminem ✔.

### 2.2 Regulacje UG (✔)
- Zarządzenie 79/R/25 (t.j. 10.07.2025): § 6 ust. 2 formaty pdf/doc/docx/odt/rtf. § 6 ust. 3: praca niebędąca pracą pisemną, to w eUczelni składa się **streszczenie** zamiast pracy. § 6 ust. 4: oświadczenie o samodzielności i o stosowaniu AI. § 7: JSA, sprawdza promotor. § 9: student może zgodzić się lub odmówić udostępnienia pracy do celów naukowo-badawczych. § 10: po egzaminie praca trafia do repozytorium POL-on i EZD.
- Regulamin zarządzania prawami autorskimi UG (załącznik do uchwały Senatu 156/19, ctt.ug.edu.pl): § 2 obejmuje **studentów i doktorantów** ✔. § 5 ust. 6 powtarza regułę o 6 miesiącach. § 5 ust. 7: jeśli utwór stworzył ktoś inny niż pracownik, uczelni przysługują prawa majątkowe tylko „o ile i w zakresie, w jakim tak stanowi umowa" ✔. Wniosek: bez umowy z UG prawa nie przechodzą na uczelnię. Frazy „program komputerowy" w regulaminie nie znalazłem (przeszukanie tekstu, nie pełna lektura).
- Zarządzenie 96/R/23 o AI i Rekomendacje (załącznik) ✔. Pkt 3: wykorzystanie generatorów treści należy wskazać. **Pkt 7: treść wygenerowana przez generator „niezależnie czy jest to tekst, algorytm, oprogramowanie…" nie jest uznawana za autorstwo użytkownika, a źródło wygenerowania należy podać.** Pkt 5: odpowiedzialność za wygenerowane dane ponosi użytkownik.
- Implikacja (moja interpretacja, nie cytat): kod generowany przez AI trzeba oznaczyć w repo i w oświadczeniu, a licencja (MIT itd.) obejmuje tylko to, do czego masz prawa. Prowadzić `AI_USAGE.md` z datami, narzędziami i zakresem.

### 2.3 Licencje kodu i zasobów
- choosealicense.com ✔: MIT, dozwolone użycie komercyjne, dystrybucja, modyfikacja, warunek: zachowanie noty o prawach i licencji. Apache-2.0 dodatkowo daje patent use i wymaga State changes. AGPL-3.0 ma klauzulę sieciową ("network … complete source code of the modified version must be made available"). Dla PWA bez serwera AGPL nie jest potrzebna. Rekomendacja robocza: MIT lub Apache-2.0 (opinia).
- Tekst pracy: CC BY 4.0 (creativecommons.org strona istnieje ✔). Najpierw uzgodnić z promotorem, bo praca trafia do POL-on.
- Kenney: „all game assets … are public domain licensed (CC0) … even in commercial projects", atrybucja nie jest wymagana ✔ (kenney.nl/support).
- Lottie: Lottie Simple License (FL 9.13.21), Design Barn Inc., zezwala na pobieranie i używanie publicznych plików z LottieFiles ✔(w) (pełnych warunków nie przeczytałem, a animacje premium mają inne). Per plik sprawdzać.
- OpenGameArt: FAQ ✔ mówi o dobrowolnym linku do źródła przy PD/CC0. Licencja jest per zasób.
- Lucide (ikony): licencja ISC ✔. Fonty: SIL OFL istnieje jako standardowa licencja fontów ✔. Dodać `THIRD_PARTY_LICENSES` generowany z `package.json`.

### 2.4 Kolejność działań
Najbezpieczniejsza kolejność: (1) potwierdzić z promotorem, że kod jest „dokonaniem technicznym" lub elementem pracy pisemnej (§ 6 ust. 3 UG), (2) opublikować kod dopiero po egzaminie lub po uzgodnieniu, (3) w README podać polityki AI.

## 3. RODO, ePrivacy, localStorage

### 3.1 RODO
- Art. 2 ust. 2 lit. c: rozporządzenie nie stosuje się do przetwarzania przez osobę fizyczną „w ramach czynności o czysto osobistym lub domowym charakterze" ✔(w, gdpr-info). **Motyw 18 zd. 3**: rozporządzenie „applies to controllers or processors which provide the means for processing personal data for such personal or household activities" ✔(w). Wniosek (interpretacja): sama lokalność danych nie zwalnia autora aplikacji z rozważenia roli. W praktyce, jeśli autor nie ma dostępu do danych, ryzyko jest małe, ale sformułowanie „RODO nas nie dotyczy" w pracy byłoby nadmiarową tezą.
- Art. 9 ust. 1 obejmuje „data concerning health" ✔(w). Art. 4 pkt 15: dane o zdrowiu fizycznym lub psychicznym, „które ujawniają informacje o stanie zdrowia" ✔(w). Aplikacja nie powinna wnioskować o ADHD, depresji itp.
- Wytyczne UODO i CNIL nie zostały otwarte (✗).

### 3.2 ePrivacy
- Wytyczne EDPB 2/2023 v2.0 (przyjęte 7.10.2024) ✔. Pkt 44: informacje przetwarzane przez przeglądarkę „such as cookies, local storage, WebSQL, or even information provided by the users themselves" nie stanowią „gaining of access" w rozumieniu art. 5(3), **dopóki informacja nie opuszcza urządzenia**. Gdy „this information or any derivation of this information is accessed", art. 5(3) ma zastosowanie. Pkt 44 mówi o dostępie. Nie sprawdzałem osobno, jak EDPB traktuje samo zapisywanie danych w localStorage (✗).
- Polska: Prawo komunikacji elektronicznej (Dz.U. 2024 poz. 1221) **art. 399** ✔. Ust. 1: zapis lub dostęp do informacji w urządzeniu końcowym wymaga uprzedniej informacji i zgody. Ust. 3 pkt 2: warunków nie stosuje się, gdy jest to „konieczne do … dostarczania usługi świadczonej drogą elektroniczną, żądanej przez abonenta lub użytkownika końcowego". To potwierdza, że zapis stanu aplikacji (zadania, ustawienia, notatki) mieści się w wyjątku, a analityka, reklamy i trackery zewnętrzne nie.
- Wniosek: żadnej analityki zewnętrznej i żadnych CDN-ów z trackingiem. Fonty i biblioteki hostować lokalnie (Google Fonts z serwera Google przekazuje IP, ✗ nie badałem). Strona „Prywatność" zamiast banera.

## 4. Kalendarz: ICS kontra Google OAuth
- RFC 5545 „Internet Calendaring and Scheduling Core Object Specification (iCalendar)", wrzesień 2009 ✔ (rfc-editor.org/rfc/rfc5545.txt). Sekcje: 3.6.2 To-Do Component (VTODO), 3.6.6 Alarm Component (VALARM) ✔.
- Google (developers.google.com): na stronie Sensitive scope verification ✔: „Examples of sensitive scopes include reading events stored in Google Calendar". Aplikacja wymaga weryfikacji, deklaracji zakresów i wideo-demo. Projekt w trybie Testing z ekranem zgody External dostaje refresh token ważny **7 dni**, chyba że zakresy ograniczają się do name, email, profile ✔ (oauth2 docs). Zakres `calendar.app.created` istnieje (tylko kalendarze utworzone przez aplikację) ✔; jego klasyfikacji nie sprawdziłem (✗).
- Limit 100 użytkowników testowych i czas weryfikacji 3–5 dni: nie znalazłem na otwartych stronach (✗). Nie cytować.
- Wniosek: ICS (eksport i opcjonalnie import) bez OAuth jest uzasadniony. Alternatywa później: `calendar.app.created`.

## 5. Platforma PWA (iOS, trwałość danych) (✔)
- WebKit (blog 10218): po 7 dniach używania Safari bez interakcji z witryną kasowane są wszystkie dane zapisywalne skryptem (m.in. IndexedDB, localStorage). **Aplikacje dodane do ekranu głównego mają własny licznik** dni użycia i nie oczekuje się usunięcia ich danych ✔.
- Web Push dla aplikacji z ekranu głównego: iOS/iPadOS 16.4, prośba o zgodę musi wynikać z interakcji użytkownika ✔ (blog 13878).
- WebKit (blog 14403): `StorageManager.persist()` jest przyznawane wg heurystyk (np. aplikacja z ekranu głównego) ✔.
- Konsekwencje: zachęta do instalacji na ekranie głównym (iOS), `navigator.storage.persist()`, obowiązkowy eksport/import JSON, przypomnienia także wewnątrz aplikacji i w ICS (VALARM).

## 6. Dostępność
- Ustawa z 26.04.2024 (Dz.U. 2024 poz. 731), implementacja dyrektywy (UE) 2019/882, art. 88: wchodzi w życie 28.06.2025 ✔. Art. 4 pkt 1: nie stosuje się do usług mikroprzedsiębiorców ✔. Projekt dyplomowy nieodpłatny, bez działalności, prawdopodobnie poza zakresem (interpretacja).
- Odrębna ustawa z 4.04.2019 o dostępności cyfrowej stron i aplikacji mobilnych **podmiotów publicznych** (Dz.U. 2019 poz. 848, t.j. 2023 poz. 1440), art. 2 pkt 1: jednostki sektora finansów publicznych ✔. Jeśli aplikacja zostałaby uruchomiona jako usługa UG (domena uczelni), mogłaby wchodzić w grę ta ustawa. Czy UG jest jednostką sektora finansów publicznych, wynika z innych ustaw, tego nie otwierałem (✗). Do wyjaśnienia, jeśli UG miałby hostować demo.
- WCAG 2.2 (W3C Recommendation, 12.12.2024) ✔. Cel: AA, w tym 2.5.8 (cele dotykowe) i 2.2.2 (animacje auto: pauza). Grywalizacja: animacje wyłączalne.

## 7. Literatura: skutki negatywne, porzucanie, streaki

### 7.1 Personal informatics i porzucanie
- Epstein, Ping, Fogarty, Munson, „A lived informatics model of personal informatics", UbiComp 2015, DOI 10.1145/2750858.2804250 ✔(w, Crossref: autorzy, rok, wydawnictwo).
- Epstein, Caraway, Johnston, Ping, „Beyond Abandonment to Next Steps", CHI 2016, s. 1109–1113, DOI 10.1145/2858036.2858045 ✔(w). Epstein, Kang, Pina, Fogarty, „Reconsidering the device in the drawer", UbiComp 2016, s. 829–840, DOI 10.1145/2971648.2971656 ✔(w). Clawson, Pater, Miller, „No longer wearing", UbiComp 2015, DOI 10.1145/2750858.2807554 ✔(w).
- Shklovski i in., CHI 2014, DOI 10.1145/2556288.2557421 ✔(w): „Leakiness and creepiness in app space". Dotyczy prywatności, nie porzucania.
- Treści tych artykułów (ustaleń) nie czytałem. Teza „lapsing jest normalny i odwracalny" z poprzedniego raportu pozostaje ✔(w) (tytuły i metadane), do potwierdzenia w pełnym tekście przed cytowaniem.

### 7.2 Streaki i grywalizacja
- Silverman i Barasch, JCR 49:1095–1117 (2022) ✔: w siedmiu badaniach nienaruszona seria w logu zwiększa późniejszą aktywność względem pokazania serii przerwanej. Mechanizm: ludzie traktują utrzymanie serii jako cel sam w sobie. Efekt jest silniejszy, gdy przerwę przypisują sobie, i **słabszy, gdy można serię „naprawić"** (repair). Autorzy piszą o ryzyku „reduced engagement or abandonment" po przerwie. Nie mierzono lęku. Teza „streaki powodują lęk" pozostaje ✗.
- Hadi Mogavi i in., „When Gamification Spoils Your Learning", ACM L@S 2022 (arXiv 2203.16175, DOI 10.1145/3491140.3528274) ✔: analiza forów Duolingo za 9 lat i 15 wywiadów. „Gamification misuse": użytkownicy tak skupiają się na grywalizacji, że przestaje służyć nauce. Autorzy omawiają skutki dla uczenia się, dobrostanu i etyki.
- Wniosek projektowy (uzasadniony): streak z możliwością naprawy (np. „dzień zamrożony"), miękka seria tygodniowa, wyłączalna grywalizacja, brak komunikatów z poczuciem winy. Hamari i in., „Does Gamification Work?", HICSS 2014, DOI 10.1109/hicss.2014.377 ✔(w): przegląd, ustaleń nie czytałem.
- „Toxic productivity", „tracking fatigue", „productivity theater": nie znalazłem źródeł recenzowanych (✗), nie używać jako faktów.

### 7.3 Planning fallacy i kalibracja
- Buehler, Griffin, Ross, *JPSP* 67(3):366–381 (1994), DOI 10.1037/0022-3514.67.3.366 ✔(w). Tom 67 potwierdzony.
- Kruger i Evans 2004 ✔(w). Kahneman i Tversky, „Intuitive prediction: biases and corrective procedures" (w *Judgment under Uncertainty*, 1982), DOI 10.1017/cbo9780511809477.031 ✔(w): źródło idei „outside view" dla kalibracji z historii. Forsyth i Burt, *Memory & Cognition* 36:791 (2008) o segmentacji zadań ✔(w). Treści nie czytałem (✗ dla konkretnych efektów).

### 7.4 Pomodoro
Biwer, Wiradhany, oude Egbrink, de Bruin, *Br. J. Educ. Psychol.* 93:353–367 (2023), DOI 10.1111/bjep.12593, PubMed 36859717 ✔: N=87 studentów, przerwy 6 min po 24 min (Pomodoro) i 3 min po 12 min kontra własne. Przerwy własne dłuższe, związane z większym zmęczeniem i rozproszeniem oraz niższą koncentracją i motywacją. Brak różnicy w wysiłku mentalnym i ukończeniu zadań. Autorzy: korzyści nastrojowe i pozorna efektywność. Jeden dzień, jedna uczelnia.

### 7.5 ADHD, body doubling, time blindness
- arXiv 2509.12153 ✔: 12 uczestników, VR; autorzy piszą, że „prior work found no conclusive effectiveness". Preprint, nie dowód skuteczności.
- arXiv 2602.09381 ✔ (opublikowany 10.02.2026): sesje co-design z 20 studentami z ADHD i wywiady z 5 ekspertami, trzy kierunki projektowe dla GenAI (rusztowanie poznawcze, refleksyjne wykonywanie zadań, regulacja emocji). Eksploracja, nie test skuteczności.
- „Time blindness": przeszukanie Crossref dało tylko prace typu Nejati i Yazdani, *Child Neuropsychology* 2020, „Time perception in children with ADHD: does task matter?" ✔(w, tytuł), sugerujące zależność od zadania. Nie używać terminu jako ustalonego faktu.

### 7.6 Zettelkasten
Brak badań eksperymentalnych znalezionych przeze mnie (✗ dla dowodu skuteczności). Pozostaje tezą projektową.

## 8. Studenci w Polsce
- Smolarczyk-Kosowska i in. (2023): zob. poprawka 7 ✔. N=294. Ograniczenie: abstrakt.
- Kożybska i in., *BMC Psychiatry*, 27.04.2026 (PMID 42046032) ✔: N=1008 studentów w Polsce (po 336 z nauk medycznych, humanistycznych, technicznych). Problematic Internet Use u 10,2%. PIU skorelowane z samotnością (rho=0,226) i objawami depresji (rho=0,091). To internet, nie smartfon, ale to najbliższe polskie dane studenckie, które znalazłem. Dane o prokrastynacji ze smartfonów: tylko z innych krajów (np. Yang, Asbury, Griffiths 2018, chińscy studenci, DOI 10.1007/s11469-018-9961-1 ✔(w)).
- GUS: w 2024/25 studiowało ponad 1,28 mln osób (relacja Bankier.pl, publikacja GUS z 28.11.2025) ✔(w). Strony GUS są dynamiczne i nie pokazały mi liczb. Danych o studentach informatyki nie znalazłem (✗).
- CBOS Komunikat 80/2025 ✔ (poprawka 8). Raportów CBOS/UKE o studentach nie znalazłem (✗).

## 9. Trendy
- **AI w planerach**: nie ma kontrolowanych badań skuteczności rozbijania zadań przez LLM w pozyskanych źródłach (✗). Są badania projektowe (arXiv 2602.09381).
- **AI przez API** (sugestia użytkownika, Gemini free tier). Warunki Gemini API (ai.google.dev/gemini-api/terms) ✔:
  - Free quota to „Unpaid Services": Google „uses the content you submit" do ulepszania produktów, w tym przeglądy ludzkie; zapis: „Do not submit sensitive, confidential, or personal information to the Unpaid Services".
  - „You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom." Dla EOG/CH/UK warunki płatne mają zastosowanie także do darmowej kwoty.
  - Strona cen potwierdza: Free = „Content used to improve our products", Paid = „Content **not** used to improve our products" ✔.
  - Wniosek: wdrożenie w pracy jako **opcjonalne** i **BYOK** (użytkownik wkleja własny klucz, przechowywany lokalnie), bez wysyłania notatek domyślnie, z jawnym ostrzeżeniem i podglądem tego, co wychodzi. Czy BYOK spełnia warunek „making API Clients available to users in EEA", nie rozstrzygają źródła (✗, interpretacja do konsultacji). Dokumentacja Google daje też możliwość przejścia na płatny tier.
  - Alternatywa „AI lokalnie": Chrome built-in AI (Prompt API itd., developer.chrome.com/docs/ai/built-in) ✔(w), wymaga sprzętu i działa tylko w Chrome; WebLLM ✔ (arXiv 2412.15803, 20.12.2024: pełne wnioskowanie LLM w przeglądarce przez WebGPU). To zgadza się z tematem seminarium „Wykorzystywanie modeli sztucznej inteligencji w aplikacjach" (zob. pkt 10).
  - Reguła UG: każde użycie AI (także w kodzie) trzeba zgłosić w oświadczeniu (§ 6 ust. 4 zarz. 79/R/25). Akt o AI (UE) nie sprawdzony (✗).
- **Body doubling i pokoje skupienia**: dowody słabe (pkt 7.5). W local-first: „cichy towarzysz", wspólny timer przez link.
- **Widżety i integracje**: rynku nie weryfikowałem (✗). Eksport ICS i Markdown to przenośne minimum.

## 10. Dokumentacja, archiwizacja i obrona
- Zenodo ✔ (help.zenodo.org): integracja GitHub/GitLab: nowe wydania są automatycznie archiwizowane po włączeniu repozytorium. Zenodo wspiera `CITATION.cff` i `.zenodo.json`; **jeśli są oba, używane jest tylko `.zenodo.json`, a `CITATION.cff` jest ignorowane** ✔. Edycja metadanych po publikacji nie zmienia DOI; pliki po publikacji tylko przez support ✔. Usunięcie rekordu przez właściciela w 30 dni ✔. Sandbox: nie sprawdzałem (✗).
- GitHub: `CITATION.cff` w domyślnej gałęzi dodaje link „Cite this repository" ✔. README, licencja, plik cytowania i zasady współpracy to zestaw, który GitHub wymienia razem ✔ (docs.github.com, About READMEs).
- Karta „Seminarium dyplomowe I" (PG_00155066, Informatyka i ekonometria, Wydział Zarządzania, Katedra Informatyki Ekonomicznej, rok 2026/27, studia niestacjonarne, I stopnia) ✔: praca pisemna 70% oceny (próg 51%), plan pracy i zestawienie literatury 20%. Tematyka seminariów obejmuje „Projektowanie i tworzenie systemów informatycznych po stronie klienta", „Badania akceptacji i adopcja oprogramowania" i „Wykorzystywanie modeli sztucznej inteligencji w aplikacjach" ✔. Lektury: Wrycza i Maślankowski, Creswell. Wymagania mogą się różnić między rocznikami, potwierdzić z promotorem.
- Obrona: regulaminu egzaminu dyplomowego UG nie otworzyłem (✗). Propozycja własna: demo offline z nagraniem awaryjnym, jedna ścieżka zadanie-estymata-sesja-kalibracja, liczby z własnego badania, slajd „ograniczenia i ryzyka".

## 11. Dodatkowe tematy, o których zespół mógł nie pomyśleć
1. **Praca dyplomowa a kod**: § 6 ust. 3 UG: jeśli kod miałby być „pracą niepisemną", składa się streszczenie. Uzgodnić z promotorem formę (✔ pkt 2.2).
2. **AI-generated code a autorstwo** (96/R/23 pkt 7) ✔.
3. **Wyjątek „usługa żądana przez użytkownika"** w PKE art. 399 ust. 3 pkt 2 jako podstawa braku baneru ✔.
4. **Safari 7 dni** (pkt 5) ✔.
5. **Gemini free tier w UE** (pkt 9) ✔. To zmienia pomysł „wrzucimy do darmowego Gemini".
6. **Licencje zasobów** Lottie i OpenGameArt są per plik.
7. **JSA i fragmenty README**: art. 76 ust. 4 PSW i § 7 zarz. 79/R/25 ✔. Tekst pracy nie powinien duplikować README.
8. **Repozytorium POL-on**: art. 347 PSW: do repozytorium trafia m.in. tytuł, treść pracy, dane autora i promotora ✔. Nie wklejać do pracy danych osobowych uczestników testów ani kluczy API.
9. **Badania z użytkownikami** (SUS, wywiady): zgoda i anonimizacja (źródeł nie szukałem, ✗). Seminarium ma temat „Badania akceptacji i adopcja oprogramowania" ✔.
10. **Ekonometria**: kalibracja jako model statystyczny (np. regresja log-błędu szacunku), interpretacja własna.

## 12. Dziesięć najważniejszych rzeczy, które powinny zmienić projekt
1. **Rdzeń: kalibracja szacunków z własnej historii** (outside view: Kahneman i Tversky 1982, Buehler i in. 1994), modelowana statystycznie (log-błąd). Wszystko inne to dodatki, które trzeba uzasadnić.
2. **Dodać eksport i import kopii (JSON), `navigator.storage.persist()` i instalację na ekran główny** z powodu 7-dniowego kasowania w Safari (WebKit 10218) i heurystyk persist (14403).
3. **ICS zamiast Google OAuth w MVP** (RFC 5545 VTODO/VALARM; OAuth: odczyt wydarzeń to zakres wrażliwy, a tryb Testing daje 7-dniowy refresh token).
4. **AI tylko opcjonalnie, BYOK i bez domyślnego wysyłania notatek.** Darmowy Gemini używa treści do ulepszania produktów, a w EOG/CH/UK wymagany jest Paid Service (ai.google.dev/terms). Alternatywa lokalna: Chrome built-in AI lub WebLLM.
5. **Dziennik użycia AI i oświadczenie** (zarz. UG 79/R/25 § 6 ust. 4; 96/R/23 pkt 3 i 7). Oznaczać fragmenty kodu wygenerowane przez AI.
6. **Uzgodnić z promotorem przed publikacją**: forma pracy (§ 6 ust. 3), licencja kodu (domyślnie prawa zostają u studenta: art. 74 ust. 3 dotyczy pracowników, regulamin CTT § 5 ust. 7 wymaga umowy), publikacja po obronie (art. 15¹: 6 miesięcy pierwszeństwa uczelni).
7. **Grywalizacja z naprawą serii**: tygodniowy rytm, „dni zamrożone", wyłączalność, brak winy (Silverman i Barasch 2022: naprawa osłabia skutek przerwy; Hadi Mogavi 2022: „misuse"). Nie obiecywać redukcji lęku ani skuteczności klinicznej.
8. **Bez analityki i trackerów, fonty i biblioteki lokalnie** i bez wnioskowania o zdrowiu (PKE art. 399; EDPB 2/2023 pkt 44; RODO art. 9). Polityka prywatności: co zostaje na urządzeniu, co wychodzi przy opcjonalnym AI.
9. **Dostępność jako mierzalne kryteria**: WCAG 2.2 AA (2.2.2, 2.5.8), wyłączanie animacji (2.3.3 jako dobra praktyka AAA). Udokumentować w pracy audyt (Lighthouse, test klawiatury).
10. **Archiwizacja i dowody**: wydanie z tagiem, Zenodo z DOI (uwaga: `.zenodo.json` ma pierwszeństwo nad `CITATION.cff`, usunięcie możliwe w 30 dni), `CREDITS.md`/`THIRD_PARTY_LICENSES` (Kenney CC0, Lucide ISC, Lottie per plik), README z ograniczeniami. Skuteczność Pomodoro, body doublingu i Zettelkastena opisywać jako hipotezy, a nie dowody. Własne badanie z użytkownikami (SUS, błąd szacunku przed i po) da pracy wkład empiryczny.

## 13. Do ręcznej weryfikacji (✗)
- Treść RODO z EUR-Lex i wytyczne UODO (hosty niedostępne).
- Pełne teksty prac Epstein 2015/2016, Rooksby 2014, Kruger i Evans 2004, Buehler 1994 (mam tylko metadane lub abstrakty).
- Klasyfikacja zakresu `calendar.app.created`, limit 100 użytkowników testowych, czas weryfikacji OAuth.
- Czy BYOK spełnia warunek Gemini „API Clients available to users in EEA".
- Regulamin egzaminu dyplomowego UG, ustawa o finansach publicznych (czy UG jest jednostką z art. 2 pkt 1 ustawy z 2019).
- Zenodo Sandbox, Akt o AI, dane GUS dla informatyki, polskie badania smartfon-prokrastynacja studentów.
