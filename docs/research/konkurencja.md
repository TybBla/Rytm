# Analiza konkurencji i rynku (wersja zweryfikowana, odczyt 2026-12-17)

## 0. Metoda i statusy
- ✔ = otworzyłem oficjalną stronę / sklep / dokument i widzę fakt. ✗ = nie widziałem (brak ≠ „nie ma”).
- Ceny: strony cenników producentów (curl, 2026-12-17). Oceny iOS: oficjalne API Apple (itunes.apple.com/search, sklep US). Oceny Android: strony Google Play (US, en). Listy IAP: strony apps.apple.com (US). Skargi: oficjalny kanał recenzji Apple (`itunes.apple.com/us/rss/customerreviews`, 150 najnowszych recenzji na aplikację, 1-2★ wybrane przeze mnie jako reprezentatywne).
- **Niedostępne (✗):** Trustpilot (HTTP 403 dla bota), Reddit (403 „Blocked”), doi.org (403), strona Session (stayfocused.com, reset połączenia), ticktick.com/about/pricing i structured.app/pages/pricing (404), Sensor Tower (tylko strona-zajawka bez liczb), Appfigures (bez liczb rynkowych). Skarg z Reddita/Trustpilota **nie mam** – nie zastępuję ich pamięcią.
- Strony JS (Habitica, Logseq, Pomofocus, TickTick, Structured) renderują cennik po stronie klienta, więc tam ceny biorę z listy IAP w App Store (też ✔, ale bez podziału na plany).

## 1. Korekty poprzedniego raportu
| Poprzednio | Stan po weryfikacji |
|---|---|
| Brak dostępu do jakichkolwiek stron | Dostęp działa; wszystkie dane poniżej z otwartych stron. |
| Forest: ceny „sprzeczne” ($3.99 jednorazowo vs abonament) | Strona forestapp.cc ✔ opisuje tylko Free i Plus (abonament), bez kwot. App Store US ✔: IAP „Annual (Early Bird)” $35.99, „Monthly (Early Bird)” $5.99. Wersja jednorazowa nie występuje na liście IAP. |
| Sunsama: ceny sprzeczne, FAQ „$25/$20” | sunsama.com/pricing ✔: **$22/mies. miesięcznie, $17/mies. rocznie ($204/rok)**, trial 14 dni bez karty, „nie ma i nie będzie planu darmowego”. Stare liczby $25/$20 nie występują na stronie. |
| Obsidian Publish ✗ (źródło trzecie) | obsidian.md/pricing ✔: Publish $8/mies. rocznie, $10 miesięcznie; Sync $4/$5; rabat 40% dla studentów, wykładowców i NGO ✔; licencja komercyjna $50/rok dobrowolna ✔. |
| AppTweak „+80% r/r podejrzane” | Raport AppTweak ✔: Productivity $9.1B przychodu (6.0%), **+79.3% r/r**; pobrania 6.0B (5.4%), +19.2%. Liczby są w dokumencie; przyczyny skoku dokument nie podaje (✗, nie spekuluję). |
| „Centered” jako zwykły produkt | centered.app ✔ przedstawia się jako **Sukha** (Mac/Windows/Chromebook, $20/mies. lub $400 lifetime). Dane o „Centered” w sklepach dotyczą innych aplikacji. |
| „Przeglądarka PWA nie blokuje innych aplikacji” (hipoteza) | Nadal ✗ jako twierdzenie o API, ale wniosek o ograniczeniu jest rozsądny. Nowy ✔ fakt o PWA w pkt 10. |

## 2. Cenniki, platformy, plan darmowy (odczyt 2026-12-17)
| Produkt | Platformy | Plan darmowy / limity | Płatne (✔ z podanego źródła) |
|---|---|---|---|
| [Forest](https://www.forestapp.cc/) | iOS, Android, rozszerzenie przeglądarki ✔ | Free: timer, Deep Focus (blokada aplikacji), Time Guard na 1 aplikację/stronę, 1 dźwięk, Plant Together ✔ | Plus: iOS IAP $5.99/mies., $35.99/rok ([App Store](https://apps.apple.com/us/app/id866450515)) |
| [Habitica](https://habitica.com/) | iOS, Android, web | Free (rdzeń RPG darmowy; limity ✗) | IAP: $4.99/mies., $14.99/3 mies. ([App Store](https://apps.apple.com/us/app/id994882113)) |
| [Focusmate](https://www.focusmate.com/pricing/) | web (wideo-body doubling); aplikacja iOS ✗ | 3 sesje/tydz., bez karty ✔ | Plus $8/mies. rocznie, $12 miesięcznie ✔ |
| [Sunsama](https://www.sunsama.com/pricing) | Windows, macOS, iOS/iPadOS, Android, web ✔ | brak; trial 14 dni bez karty ✔ | $22 / $17 (rocznie) ✔ |
| [Akiflow](https://akiflow.com/pricing) | web, desktop, iOS ✔ | brak; trial 7 dni z kartą ✔ | $34 mies. / $19 rocznie ($228); student −40% na rok ✔ |
| [Motion](https://www.usemotion.com/pricing) | iOS, Android, desktop ✔ | brak planu darmowego widocznego; trial ✔ | Pro AI $19/miejsce, Business AI $29 (strona: „save 33%” przy rocznym; który okres jest pokazany – ✗) |
| [Structured](https://structured.app/) | iOS, Mac, Web, Android ✔ | tak („Start planning for free”); limity ✗ | IAP Pro: miesięcznie $2.99-$7.99, rocznie $9.99-$49.99, lifetime $99.99 ([App Store](https://apps.apple.com/us/app/id1499198946)) |
| [TickTick](https://ticktick.com/) | iOS, Android, web ✔ | tak; limity ✗ | IAP: $4.99/mies., $49.99/rok; zniżka edu 25% ✔ |
| [Todoist](https://todoist.com/pricing) | wszystkie ✔ | Beginner: 5 projektów osobistych, 10 sesji AI/mies. ✔ | Pro $5/mies. rocznie ($60), $7 miesięcznie; trial 7 dni; Pro daje czas trwania zadań i widok kalendarza ✔ |
| [Notion](https://www.notion.com/pricing) | web, desktop, mobile, offline ✔ | Free; pliki ≤5 MB; limit bloków ✔ | Plus $10/miejsce; **Plus za darmo dla studentów** (1 członek) ✔ |
| [Obsidian](https://obsidian.md/pricing) | iOS, Android, desktop | całość darmowa, bez rejestracji ✔ | Sync $4/$5, Publish $8/$10, edu −40% ✔ |
| [Logseq](https://github.com/logseq/logseq) | desktop, iOS (ost. wydanie sklepu 2024-04-23) | open-source, „privacy-first” ✔ (README) | cennik ✗ |
| [Anytype](https://anytype.io/pricing) | desktop, iOS, Android | Free: 100 MB zdalnie, 10 kanałów ✔ | Plus $4, Pro $8, Ultra $16 (okres ✗; −20% przy rocznym) |
| [Capacities](https://capacities.io/pricing) | web, Mac, Win, Linux, iOS, Android ✔ | Basic „free forever”, offline ✔, **darmowe dla studentów** ✔ | Pro $9.99/mies. rocznie; Believer od $12.49 ✔ |
| [Flow Club](https://www.flow.club/) | web | trial ✔ | $40/mies. lub $400/rok ✔ |
| [Opal](https://www.opal.so/pricing) | iOS, Android, Mac | Free: 3 reguły ✔ | PRO $99.99/rok, $19.99/mies., $399.99 lifetime ✔ |
| [Freedom](https://freedom.to/pricing) | Mac, Win, iOS, Android, Chromebook ✔ | darmowe sesje limitowane ✔ | $3.33/mies. (plan roczny, okres ✗), $8.99 miesięcznie, $99.50 lifetime (przekreślone $199) ✔ |
| [Cold Turkey](https://getcoldturkey.com/pricing/) | tylko Windows i macOS ✔ | Blocker Free + 7 dni Pro ✔ | Pro lifetime (kwota ✗), studenci −20% ✔ |
| Session | ✗ strona nieosiągalna | ✗ | ✗ |
| [Pomofocus](https://pomofocus.io/) | web (desktop i mobile) ✔ | tak; Premium: projekty, raporty roczne, CSV ✔ | cena ✗ |
| [Toggl Track](https://toggl.com/pricing) | web, desktop, mobile ✔ | Free: timer, zadania, tablice, **szacunki zadań**, tryb focus ✔ | Starter $9, Premium $16 /użytkownik/mies. (rocznie ✔) |
| [RescueTime](https://www.rescuetime.com/pricing) | Win/Mac/Android/iOS ✔ | trial ✔ | Solo $7 rocznie ($84), $9 miesięcznie ✔ |
| [Sukha](https://www.centered.app/) (dawniej Centered) | Mac, Windows, Chromebook ✔ | trial ✔ | $20/mies., $400 lifetime ✔ |
| [Finch](https://finchcare.com/) | iOS, Android | Free | Finch Plus IAP $9.99-$69.99 (SKU bez podpisu) ([App Store](https://apps.apple.com/us/app/id1528595748)) |
| [Tiimo](https://www.tiimoapp.com/) | iOS, iPadOS, watchOS, Android, Web ✔ | Free na mobile; web wymaga Pro ✔; trial 7 dni tylko przy rocznym ✔ | Pro (kwoty w IAP niejednoznaczne ✗) |
| [Goblin Tools](https://goblin.tools/About) | web | **„forever free, bez reklam”** ✔ | Pro $3.99/mies., $39.99/rok; apka iOS $0.99 ✔ |
| [Reclaim.ai](https://reclaim.ai/pricing) | web (Google Calendar) | Lite free: 1 użytkownik, zakres 1 tydzień ✔ | Starter $10 rocznie / $12 miesięcznie; Business $15; Enterprise $22 ✔ |
| [Amazing Marvin](https://amazingmarvin.com/pricing) | Web, Mac, Win, iOS, Android ✔ | brak; trial 14 dni bez karty; **studenci −50%** ✔ | $8/mies. ($96/rok) |
| [Super Productivity](https://super-productivity.com/) | Win, macOS, Linux, Android, iOS, web ✔ | **całość darmowa**, MIT, bez konta ✔ | brak |

**Polskie/lokalne (wyszukiwarka sklepu App Store, rynek PL):** Mobilny USOS 2.0 (UAM Poznań, ocena 1.52, 189 ocen), NicePlan (4.75, 2003), Student UEK (4.42, 193), Plansy – University Timetable (4.76, 225). To rozkłady zajęć i systemy uczelniane, nie planery dnia z notatkami i szacunkami. Strona [USOS](https://www.usos.edu.pl/) ✔ opisuje system jako uniwersytecki system obsługi studiów. Aplikacji UG nie szukałem osobno (✗). Europejskie: Tiimo (DK), Structured (DE), Amazing Marvin (DE), Superlist (DE), Capacities (DE), Anytype (CH), Toggl (EE).

## 3. Oceny, prywatność, ADHD, grywalizacja
| Produkt | iOS (liczba ocen, US) | Android (liczba ocen) | Prywatność / local-first | ADHD | Grywalizacja |
|---|---|---|---|---|---|
| Forest | 4.79 (49 657) | 4.28 (814 724) | konto; rdzeń offline ✔ | FAQ „Does Forest help with ADHD?” ✔ | drzewa, monety, prawdziwe drzewa ✔ |
| Habitica | 4.35 (3 851) | 4.61 (76 961) | konto ✗ | ✗ | RPG ✔ |
| Sunsama | 4.52 (538) | 4.25 (462) | chmura ✗ | recenzje wzmiankują ADHD | brak widoczny |
| Akiflow | 4.32 (216) | ✗ | chmura ✗ | ✗ | – |
| Motion | 4.08 (1 866) | 3.81 (1 474) | chmura ✗ | ✗ | – |
| Structured | 4.79 (170 138) | ✗ | polityka prywatności ✔, treść ✗ | w „Apps We Love: ADHD” (App Store) ✔ | – |
| TickTick | 4.86 (47 559) | 4.61 (167 795) | chmura ✗ | ✗ | nawyki, Pomodoro ✔ |
| Todoist | 4.80 (131 715) | 4.60 (309 362) | chmura ✗ | ✗ | – |
| Notion | 4.77 (90 930) | 4.62 (414 292) | offline ✔, konto | ✗ | – |
| Obsidian | 4.48 (2 885) | 4.45 (19 860) | **lokalnie, bez telemetrii, E2E Sync** ✔ | ✗ | – |
| Anytype | 4.52 (256) | 3.96 (1 245) | ✗ cytatu o local-first | ✗ | – |
| Capacities | 4.53 (190) | 3.90 (800) | offline ✔, konto | strona „For ADHD” ✔ | – |
| Opal | 4.72 (93 226) | 4.60 (13 576) | ✗ | ✗ | Opal Score |
| Freedom | 4.46 (6 257) | 4.47 (8 437) | ✗ | wzmianki w opiniach | – |
| Toggl (nowy / Track) | 4.64 (128) / 4.77 (9 637) | 4.61 (26 337) | ✗ | ✗ | – |
| Finch | 4.95 (786 352) | 4.88 (649 764) | ✗ | ✗ | zwierzak ✔ |
| Tiimo | 4.60 (22 798) | ✗ | GDPR, bez reklam i sprzedaży danych ✔ | **tak, projekt dla ADHD/autyzmu** ✔ | trofea, serie ✔ |
| Goblin Tools | 4.76 (3 090) | 4.51 (1 725) | AI w backendzie (modele zewnętrzne) ✔ | **tak** ✔ | – |
| Marvin | 4.05 (133) | 4.04 (190) | ✗ | „dla ludzi, którzy myślą inaczej” ✔ | funkcja Gamification ✔ |
| Super Productivity | 4.84 (51) | 4.76 (1 870) | **bez konta, offline, synchronizacja opcjonalna** ✔ | strona ADHD ✔ | – |

Uwaga: liczby „ocen” w App Store mierzą tylko ocenę z jednego regionu (US); Android – globalnie. Niska liczba ocen (np. Logseq) to słaby dowód.

## 4. Skargi użytkowników (oryginalne recenzje App Store, wszystkie 1-2★, cytaty dosłowne)
Odsetek 1-2★ w 150 najnowszych (US): Notion 93, Forest 96, Motion 57, Tiimo 53, Opal 63, Goblin 61, Obsidian 46; TickTick tylko 7, Finch 14. To próbka najnowszych recenzji, nie ogół.

| Produkt (data, źródło) | Skarga (cytat) | Wniosek dla projektu |
|---|---|---|
| Todoist, 2026-12-13 ([sklep](https://apps.apple.com/us/app/id572688855)) | „$7 for deadline feature … behind a $7 a month paywall” | paywall na podstawową funkcję |
| Forest, 2026-12-10 ([sklep](https://apps.apple.com/us/app/id866450515)) | „disallows every app unless you pay for premium … $36 a year. Unacceptable.” | blokada kontra potrzeby życiowe; płatny „allowlist” |
| Structured, 2026-12-03 ([sklep](https://apps.apple.com/us/app/id1499198946)) | „Why do u HAVE to pay just to make it daily? ITS THE WHOLE POINT OF A HABIT!!” | powtarzalność w płatnej warstwie |
| Akiflow, 2026-05-13 ([sklep](https://apps.apple.com/us/app/id1621279084)) | „thought I’d canceled … refused [refund]” | przejrzystość anulowania |
| Motion, 2026-11-26 ([sklep](https://apps.apple.com/us/app/id1580440623)) | „no way to add task … no update since almost a year and it is an expensive service” | porzucenie produktu |
| Sunsama, 2026-05-08 ([sklep](https://apps.apple.com/us/app/id1475755747)) | „You can’t charge this much and not even try to compete with the fluidity of ToDoist.” | cena $22 vs płynność |
| Notion, 2026-12-14 ([sklep](https://apps.apple.com/us/app/id1232780281)) | „Limiting our blocks now on the free plan … I suggest Obsidian.” | zmiana limitów darmowych |
| Notion, 2026-12-15 | „Shoving AI into our faces … Ruined the app by making AI a part of everything” | AI domyślnie wszędzie odstrasza |
| Obsidian, 2026-11-23 ([sklep](https://apps.apple.com/us/app/id1557175442)) | „Literally can’t do quick capture unless you pay for sync” | mobilny zapis szybki |
| Tiimo, 2026-12-12 ([sklep](https://apps.apple.com/us/app/id1480220328)) | „If a task wasn’t done u have to hunt for it to re schedule it - if i was perfect … I wouldn’t need this app” | przeniesienie niezrobionych zadań |
| Opal, 2026-12-10 ([sklep](https://apps.apple.com/us/app/id1497465230)) | „you have to click through 10 things to get to something that took 2 clicks” | złożoność nad czasem |
| Freedom, 2026-12-04 ([sklep](https://apps.apple.com/us/app/id1269788228)) | „It refuses to let you use it before filling out a survey.” | ankieta onboardingowa |
| Anytype, 2026-07-12 ([sklep](https://apps.apple.com/us/app/id6449487029)) | „Notion still does a couple of things better that make the mobile experience much better” | local-first ma słabszy mobile |
| Capacities, 2025-06-15 ([sklep](https://apps.apple.com/us/app/id1670188548)) | „they … jack up the price again on the App Store. $199/year? No way.” | niespójne ceny sklep vs web |
| Goblin Tools, 2026-11-14 ([sklep](https://apps.apple.com/us/app/id6449003064)) | „When I first bought … it wasn’t subscription based at all” | zmiana modelu po zakupie |

Reddit i Trustpilot: ✗ (blokada 403); należy dobrać ręcznie lub przez dozwolone API.

## 5. Dane rynkowe (tylko liczby widoczne w otwartych dokumentach)
| Źródło | Liczba | Metodologia / zastrzeżenie |
|---|---|---|
| [AppTweak](https://www.apptweak.com/en/reports/app-market-size-by-app-category) ✔ (aktualizacja styczeń 2026) | 2025 globalnie: 110.5 mld pobrań, **$150.5 mld** przychodu z App Store + Google Play. Productivity: **6.0 mld pobrań (5.4%, +19.2% r/r)**, **$9.1 mld (6.0%, +79.3% r/r)**. Gry: $73.5 mld (48.8%) | dane kategorii ze sklepów, 1.01-31.12.2025, wzrost = zmiana r/r średnich miesięcznych; przyczyna skoku Productivity nie wyjaśniona |
| [RevenueCat SOSA 2026](https://www.revenuecat.com/state-of-subscription-apps/) ✔ | >115 000 aplikacji, >$16 mld przychodu, >1 mld transakcji, dane 2025 | tylko aplikacje z RevenueCat i progiem instalacji/przychodu; zanonimizowane agregaty; **kategoria „Productivity” w ich definicji grupuje m.in. Graphics & Design, Developer tools** |
| ten sam | Hard paywall vs freemium: D35 download-to-paid **10.7% vs 2.1%**; po roku retencja podobna | brak podziału na studentów |
| ten sam | Mediana D35 download-to-paid: Ameryka Północna 2.6%, Europa Zach. 2.0%, IN/SEA 1.4% | j.w. |
| ten sam | Productivity: roczna retencja 85.6%, **miesięczna 28.2% (najgorsza kategoria, benchmark 39.2%)**; mediana zwrotów 4.7%; 44% powodów rezygnacji „cost related”; 41.1% aplikacji z AI | **sprzeczność w dokumencie:** jedna sekcja pisze, że 77% sprzedanych planów Productivity to miesięczne, inna, że 77% roczne; czytam jako niepewne |
| [Sensor Tower](https://sensortower.com/state-of-mobile-2025) | użytkownicy spędzili 4.2 bln godzin w aplikacjach, wydatki konsumentów $150 mld (rok objęty raportem State of Mobile 2025) | tylko zajawka; pełny raport za formularzem, bez danych o Productivity ✗ |

RevenueCat opisuje aplikacje płatne; wskaźniki to kontekst, nie prognoza dla darmowej aplikacji local-first.

## 6. Macierz funkcji (✔ = potwierdzone na stronie/w sklepie; · = nie widziałem, nie znaczy „brak”)
| Produkt | Planer dnia/oś czasu | Szacunek/czas trwania | Timer focus | Notatki z linkami | Grywalizacja | ADHD | Bez konta/local | Darmowy rdzeń |
|---|---|---|---|---|---|---|---|---|
| Forest | · | · | ✔ | · | ✔ | ✔ | · | ✔ |
| Habitica | · | · | · | · | ✔ | · | · | ✔ |
| Sunsama | ✔ | · | ✔ („Focus”) | · | · | · | · | – |
| Akiflow | ✔ | · | ✔ | · | · | · | · | – |
| Motion | ✔ (auto-plan) | · | · | ✔ (docs/wiki) | · | · | · | – |
| Structured | ✔ (timeline) | · | · | · | · | ✔ (store) | · | ✔ |
| TickTick | ✔ | ✔ | ✔ | · | · | · | · | ✔ |
| Todoist | ✔ (kalendarz, Pro) | ✔ (Pro) | · | · | · | · | · | ✔ |
| Notion | · | · | · | ✔ | · | · | · | ✔ |
| Obsidian | · | · | · | ✔ (rdzeń PKM) | · | · | ✔ | ✔ |
| Capacities | · | · | · | ✔ (backlinks) | · | ✔ | · | ✔ |
| Toggl | ✔ (timeline) | ✔ | ✔ | · | · | · | · | ✔ |
| Tiimo | ✔ | ✔ | ✔ | · | ✔ | ✔ | · | ✔ (mobile) |
| Marvin | ✔ | ✔ | ✔ | · | ✔ | ✔ | · | – |
| Super Productivity | ✔ | ✔ | ✔ | · | · | ✔ | ✔ | ✔ |
| Pomofocus | · | ✔ (est. pomodoro) | ✔ | · | · | · | · | ✔ |
| Goblin Tools | · | · | · | · | · | ✔ | · | ✔ (web) |
| Freedom / Opal / Cold Turkey | · | · | · | · | · (Opal Score) | · | · | częściowo |

Marvin „Time Estimates” i „Gamification” ✔ z listy funkcji na stronie. Goblin Tools: kolumna szacunków · (nie otworzyłem narzędzi, tylko stronę About).

## 7. Mapa pozycjonowania
Oś X: prywatność/local-first (lewo: chmura+konto, prawo: lokalnie, bez konta). Oś Y: zintegrowanie (dół: jedna funkcja, góra: planer + focus + notatki). Pozycje wynikają z tabel 3 i 6 (część to moja ocena ✗).

| | Chmura + konto | Pośrednio (offline, opcjonalna sync) | Local-first, bez konta |
|---|---|---|---|
| **Zintegrowane** | Notion, Motion, Sunsama, Akiflow, Capacities, TickTick | Anytype, Tiimo (GDPR) | Super Productivity (planer+czas+focus, bez notatek z linkami); **wolne pole: planer dnia + focus + notatki [[link]]** |
| **Wąskie** | Forest, Habitica, Todoist, Toggl, Focusmate | Pomofocus | Obsidian (notatki), Logseq (notatki) |

Pole prawe górne jest zajęte tylko częściowo (Super Productivity bez linków, Obsidian bez planera dnia).

## 8. Luki rynkowe
1. Zintegrowany lokalny planer dnia + notatki z `[[linkami]]` + focus: nikt z powyższych nie łączy tych trzech przy braku konta.
2. Cena i paywall: skargi dotyczą płatnej funkcji podstawowej (Todoist, Structured, Forest). Darmowy rdzeń jest realnym wyróżnikiem.
3. ADHD poza niszą: Tiimo i Goblin celują w ADHD, ale Tiimo ma skargi na powtarzanie i przesuwanie niezrobionego.
4. Studenci: Notion Plus i Capacities za darmo dla studentów, Marvin −50%, Akiflow −40%, Obsidian −40% – oferta dla studentów to standard; polskie aplikacje to rozkłady zajęć (USOS, NicePlan), nie planery.
5. Semestr: terminy kolokwiów i egzaminów w jednym widoku z notatkami – ✗ nie znalazłem w żadnej z powyższych stron.

## 9. Funkcje do adaptacji
- Oś czasu dnia z blokami i limitem (Structured, Sunsama, Tiimo).
- Szacunek vs rzeczywistość, bez ciężaru śledzenia (Toggl: „task estimates” w planie darmowym ✔).
- Rozbijanie zadań na kroki (Goblin Tools) – opcjonalne AI, patrz niżej.
- Łagodna grywalizacja: trofea/serie bez kar (Tiimo ✔), zwierzak (Finch). Forest ma kontrowersje z blokowaniem – nie kopiować.
- Przeniesienie niezrobionych zadań na jutro jednym gestem (skarga Tiimo).
- Eksport/backup, szybki zapis (skarga Obsidian), brak ankiet przy onboardingu (skarga Freedom).

## 10. Pułapki
- **PWA na iOS ✔ (WebKit):** dane localStorage/IndexedDB są domyślnie „best-effort” i mogą zostać usunięte (m.in. przy braku interakcji przez pewien czas, przy presji pamięci); aplikacja może poprosić `StorageManager.persist()`, a WebKit ocenia to m.in. po tym, czy jest Home Screen Web App ([WebKit: Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)). Dla local-first potrzebny eksport i `persist()`.
- Zmiana cen i limitów darmowych (skarga Notion o limicie bloków, Goblin o zmianie modelu).
- Kary i wymuszanie serii; ankiety startowe; ukryty paywall na „powtarzanie”.
- Porzucone produkty (skarga Motion o braku aktualizacji; Logseq iOS bez wydania od kwietnia 2024).

## 11. AI przez API (darmowy Gemini): co weryfikuje dokumentacja Google
Źródła: [ceny](https://ai.google.dev/gemini-api/docs/pricing), [warunki](https://ai.google.dev/gemini-api/terms) ✔ odczyt 2026-12-17.
| Fakt | Wpływ |
|---|---|
| Plan Free: „Content used to improve our products”; „human reviewers may read, annotate… Do not submit sensitive, confidential, or personal information” | Sprzeczne z obietnicą „local-first, bez kont”, jeśli klucz jest wspólny dla wszystkich użytkowników. |
| „You may use only Paid Services when making API Clients available to users in the EEA, Switzerland, or the UK” | **Dla użytkowników w UE (Polska) darmowy wspólny klucz nie jest dozwolony.** |
| Dla EEA/CH/UK warunki „Paid Services” stosuje się też do darmowej kwoty (zapis w Warunkach) | wymaga prawnej analizy ✗. |
| „not for consumer use” (AI Studio / API dla deweloperów) | ✗ ryzyko dla aplikacji konsumenckiej. |
Rozwiązanie zgodne z duchem projektu: **BYOK** (użytkownik wkleja własny klucz, zapisany lokalnie, AI domyślnie wyłączone, podgląd danych wysyłanych), opcja lokalna (WebLLM) jako ✗ do zbadania. W pracy zaznacz to jako świadomą decyzję architektoniczną i ryzyko prawne.

## 12. Braki
Brak: Reddit/Trustpilot (403), Session, ceny Cold Turkey Pro/Pomofocus Premium/Tiimo Pro, okresy rozliczeniowe Motion/Anytype/Freedom, oceny Android dla Structured, Tiimo, Akiflow, Focusmate, Logseq.
