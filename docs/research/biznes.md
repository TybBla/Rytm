# Biznesowy rozdział pracy: weryfikacja źródeł pierwotnych

Data odczytu wszystkich stron: **17.12.2026**. Pliki robocze: `/tmp/claude-0/s/371751407306/scratchpad/w/`.

Legenda: **✔** = otworzyłem źródło i widzę fakt (podaję liczbę lub cytat). **◐** = tylko streszczenie wyszukiwarki lub źródło wtórne. **✗** = nie zweryfikowano.

## 0. Poprawki do poprzedniego raportu i co nadal nie działa

| Poprzednio | Teraz |
|---|---|
| „36% vs 23% retencji" przypisane do RevenueCat 2025 | To dane z **SOSA 2026**: roczne plany w tanich aplikacjach 36% retencji po roku, w drogich 23%. ✔ |
| Obsidian „Commercial ok. 8 USD/mies." | Oficjalny cennik: **50 USD/użytkownika/rok**. ✔ |
| EDPB 03/2022 „wersja 2.0 z 24.02.2023" | W dokumencie: „Version 2.0, Adopted on 14 February 2023". ✔ |
| „Poradnik UOKiK Download/1815" | Pod tym adresem jest komunikat prasowy UOKiK z 16.03.2026 o AI i dark patterns, nie poradnik. ✔ |
| Stripe „3,25% karty międzynarodowe" | Na stronie en-pl widać EEA 1,5% + 1 PLN i UK 2,5% + 1 PLN. Stawki dla kart spoza EEA nie pojawiły się w tekście strony głównej cennika. |

**Nadal niedostępne.** Eur-lex.europa.eu zwraca stronę z wyzwaniem (HTTP 202). Obszedłem to przez `publications.europa.eu/resource/celex/...`, które daje pełny tekst aktów. SEC (Duolingo), investors.duolingo.com i adjust.com dają 403 lub 429. Doi.org nie próbowałem, bo bibliografię sprawdziłem przez Crossref.

## 1. RevenueCat State of Subscription Apps 2026 (SOSA 2026)

Źródło: `https://www.revenuecat.com/state-of-subscription-apps/`, odczyt 17.12.2026. Status ✔. Dane z platformy RevenueCat, **ponad 115 000 aplikacji, 16 mld USD przychodu**. Próba nie jest losowa: to aplikacje używające RevenueCat.

**Uwaga metodologiczna:** kategoria „Productivity" w raporcie obejmuje też „Graphics & Design, Art & Design, Developer tools". Dla planera studenckiego to przybliżenie. „Education" obejmuje „Education, Educational".

| Metryka | Productivity | Education | Cały rynek lub inne | Cytat lub kontekst |
|---|---|---|---|---|
| Download-to-trial, mediana (30 dni) | brak liczby w tekście strony (wykres) | **6,5%** | Business 9,1%, Health & Fitness 6,9%, Gaming 4,4% | „Most non-Gaming categories convert between 5-6%" |
| Trial-to-paid | liczby kategorii tylko na wykresie | j.w. | Travel 43,5%, Health & Fitness 37,7%, Gaming 25,0%, Photo & Video 22,2%; Europa Zachodnia 29,7% | 17–32 dni triala: mediana 42,5%; ≤4 dni: 25,5% |
| Download-to-paid D35 | brak w tekście | brak w tekście | globalnie mediana **2,0%**; Health & Fitness 2,9%, Business 2,6%, Gaming 1,0% | |
| Freemium vs hard paywall (D35) | | | freemium **2,1%**, hard paywall **10,7%** | „Hard paywalls convert 5× better than freemium" |
| Plan miesięczny, udział wolumenu | **77%** | | | „Productivity is the monthly outlier at 77%" |
| Przychód z planów miesięcznych | **91%** | | | |
| Roczne plany, odnowienie (active renewal) | **85,6%** | brak liczby w tekście | roczne ogółem 83,4% | |
| Miesięczne plany, odnowienie | **28,2%** (najgorsza kategoria) | | ogółem 39,2% | „11pp below the 39.2% benchmark" |
| Retencja po roku, plan roczny | **23%** (najniższa) | | mediana 20–40%; Travel 39% | |
| Powody rezygnacji (ankieta Google Play) | **44% „cost related"** | | koszty 25–45% we wszystkich kategoriach | „Productivity seems most price sensitive" |
| Refundy | **4,7%** (najwyższe) | | Travel 2,5% | |
| Mediana ceny | | miesięcznie **9,99 USD**, rocznie **44,99 USD** (najwyższe) | rocznie 20–44,99 USD | |
| RLTV po roku na płacącego | **24,95 USD** | **22,82 USD** | Health & Fitness 35,64 USD, Gaming 11,22 USD | „solid mid-tier" |
| Start triala w dniu 0 | 78% (jedno miejsce raportu podaje to jako najniższą wartość, inne wskazuje Education 78,5%; niespójność w źródle) | 78,5% | Business 89,9% | |
| Konwersja do płatnej w dniu 0 | **71,9%** | 28,5% | ogółem 50,6% | |

**Wnioski do pracy:**
- Produktywność jest kategorią „najbardziej wrażliwą cenowo" (44% rezygnacji z powodu kosztu). To argument za niską ceną i planem rocznym.
- Plany roczne mają wyraźnie wyższą retencję niż miesięczne. W Productivity miesięczne są wyjątkiem (28,2% odnowień).
- Wyższa cena zwiększa refundy: mediana 2,7% (nisko), 3,9% (średnio), 4,5% (drogo).
- RevenueCat jest sprzedawcą narzędzi do subskrypcji, więc nie ma danych o aplikacjach bez płatności i bez RevenueCat.

**SOSA 2025** (`.../state-of-subscription-apps-2025/`, ✔ otwarte): tekst strony potwierdza hard paywall 12,11% vs freemium 2,18% mediany konwersji. Liczby kategorialne są w wykresach, nie w tekście. Nie podaję ich. Pełne wartości dla Productivity i Education wymagają 330-stronicowego PDF (formularz na stronie RevenueCat).

**Retencja aplikacji D1/D7/D30 (Adjust, Appfigures, Sensor Tower, AppsFlyer): ✗.** Adjust zwrócił 429, Appfigures 404, AppsFlyer to strona zbiorcza bez liczb. Jedyne liczby dla Productivity pochodzą z bloga UXCam (30%/15%/8%, powołuje się na AppsFlyer 2025). W tym samym tekście napisano, że D30 w produktywności to 12–18%. Źródło jest sprzeczne wewnętrznie, więc **nie używać**. Wykorzystaj retencję płatnych subskrypcji z SOSA 2026 (wyżej) i własne dane z pilotażu.

**Duolingo (płatni/MAU):** ✗ w tej sesji (SEC 403). Z poprzedniego raportu ◐: Q3 2025, 11,5 mln płacących, 135,3 mln MAU, penetracja 9,0%. Sprawdź w 8-K przed wpisaniem.

## 2. Cenniki konkurencji (odczyt 17.12.2026)

| Produkt | Cennik | Model | Zniżka studencka | Status |
|---|---|---|---|---|
| Obsidian | rdzeń „Free without limits. No sign-up required"; Sync 4 USD/mies. (rocznie) lub 5 USD (miesięcznie); Publish 8/10 USD; Catalyst 25 USD jednorazowo; Commercial 50 USD/użytk./rok („You are not required to pay") | local-first + płatny sync, wsparcie dobrowolne | brak na stronie | ✔ obsidian.md/pricing |
| Todoist | Beginner 0 USD; Pro 5 USD/mies. (60 USD/rok) lub 7 USD miesięcznie; Business 8/10 USD | freemium | strona /students zwraca 404, brak potwierdzenia | ✔ todoist.com/pricing |
| Notion | Free 0; Plus 10 USD/miejsce/mies.; Business 20 USD | freemium | **„The Plus Plan (with a 1-member limit) is free for students and educators"**, wymagany e-mail szkolny | ✔ notion.com/pricing |
| Sunsama | 14 dni triala **bez karty**; 17 USD/mies. (rocznie) lub 22 USD (miesięcznie); brak planu darmowego | tylko płatny | /student zwraca 404 | ✔ sunsama.com/pricing |
| Focusmate | Free: 3 sesje/tydz., bez karty; Plus 8 USD/mies. (rocznie) lub 12 USD (miesięcznie) | freemium | brak zniżki, ale „What if I can't afford the full price? … reach out to us" | ✔ focusmate.com/pricing |
| Forest | darmowy poziom (blokowanie aplikacji bezpłatne), Plus z triala; cena zależy od regionu i sklepu („check the App Store or Google Play"); refund przez sklep | freemium, sklepy | nie znaleziono | ✔ forestapp.cc |
| Habitica | w kodzie oficjalnego repo (`subscriptionBlocks.js`, gałąź develop): 5 USD/1 mies., 15/3 mies., 30/6 mies., **48/12 mies.**; grupowy 9 USD/mies. | freemium + subskrypcja, open source | nie sprawdzano | ✔ github.com/HabitRPG/habitica |
| Finch | „free self-care pet app for iOS and Android … optional Finch Plus", oferta 0 USD; cena Plus nieujawniona w tekście strony | freemium, tylko aplikacje natywne | nie sprawdzano | ◐ finchcare.com (JS) |
| Duolingo | strona /super renderowana JS, nie odczytana | freemium | ✗ | ✗ |

**Obserwacje dla pozycjonowania:**
- Studenci mają darmowy Notion Plus, więc cena „Plus" za samą organizację notatek nie obroni się wobec Notion.
- Obsidian jest wzorem local-first: rdzeń darmowy, płatny jest tylko sync. Pasuje do PWA bez backendu.
- Sunsama i Focusmate pokazują dwa skrajne podejścia: brak free (Sunsama) i 3 sesje/tydz. darmowo (Focusmate).
- Cena roczna konkurentów to ok. 48–60 USD (Habitica, Todoist), 96 USD i więcej (Focusmate), 204 USD (Sunsama). Mediana kategorii Education w RevenueCat to 44,99 USD/rok.

## 3. Koszty uruchomienia

| Pozycja | Wartość | Źródło | Status |
|---|---|---|---|
| Apple Developer Program | **99 USD/rok**; prowizja App Store standardowo 30% | developer.apple.com/programs/whats-included | ✔ („The Apple Developer Program is 99 USD per membership year") |
| Apple Small Business Program | **15%** przy ≤1 mln USD proceeds w poprzednim roku; nowi deweloperzy się kwalifikują | developer.apple.com/app-store/small-business-program | ✔ |
| Google Play, rejestracja | **25 USD jednorazowo** | support.google.com/googleplay/android-developer/answer/6112435 | ✔ |
| Google Play, prowizje | Nowa struktura od **30.06.2026** (EOG, UK, USA) i 30.09.2026 (AU, JP). Subskrypcje: 10% + 5% opłaty rozliczeniowej w pierwszym 1 mln USD. Inne transakcje: 20% lub 25% + 5%, zależnie od instalacji nowej lub istniejącej. Pozostałe rynki: 15% do 1 mln USD, 30% powyżej; subskrypcje 15% | support.google.com/googleplay/android-developer/answer/112622 | ✔ (układ tabeli po eksporcie jest niejednoznaczny, sprawdź w oryginale) |
| Stripe Polska | karty EOG **1,5% + 1,00 PLN**; karty UK 2,5% + 1,00 PLN; BLIK 1,6% + 1,00 PLN; Managed Payments (merchant of record, podatki pośrednie, spory) **3,5% za transakcję** | stripe.com/en-pl/pricing | ✔ |
| Cloudflare Pages (free) | 500 buildów/mies., 1 równoległy build, 100 domen na projekt | developers.cloudflare.com/pages/platform/limits | ✔ |
| GitHub Pages | limit strony 1 GB, miękki limit transferu 100 GB/mies.; strona **nie powinna służyć do prowadzenia biznesu, e-commerce ani komercyjnego SaaS** | docs.github.com … github-pages-limits | ✔ |
| Netlify Free | **300 kredytów/mies.**, twardy limit, bez automatycznego doładowania; Personal 9 USD, Pro 20 USD | netlify.com/pricing; docs.netlify.com | ✔ |
| Vercel Hobby | 0 USD; ograniczenie do użytku niekomercyjnego | vercel.com/pricing (cena ✔); zakaz komercji z wyniku wyszukiwania | ◐ |
| Domena (OVH PL, ceny netto) | .pl **16,69 PLN** pierwszy rok, odnowienie 58,99 PLN; .com 36,99 PLN, odnowienie 62,49 PLN | ovhcloud.com/pl/domains/tld/pl | ✔ (promocje, ceny zmienne) |
| Cloudflare Registrar | domeny „at cost", bez marży | cloudflare.com/products/registrar | ✔ (bez kwot) |
| VAT OSS | Próg **10 000 EUR** łącznie dla usług TBE (telekomunikacyjnych, nadawczych, elektronicznych) i sprzedaży wysyłkowej do konsumentów UE. Poniżej progu usługi mogą podlegać VAT w państwie siedziby. Powyżej: rozliczenie w OSS | vat-one-stop-shop.ec.europa.eu/index_en | ✔ („New EU-wide threshold of EUR 10 000") |
| VAT OSS, Polska | 42 000 zł jako równowartość progu, rejestracja formularzem VIU-R, termin rejestracji (do 10. dnia następnego miesiąca) | wyszukiwarka, podatki.gov.pl nie otwarty | ◐ |

**Wniosek kosztowy:** PWA na hostingu statycznym nie płaci prowizji sklepów. Zostaje opłata procesora (Stripe ok. 1,5% + 1 PLN dla kart EOG, a przy sprzedaży z merchant of record 3,5%). Przy cenie 4 USD/mies. stała opłata 1 PLN to ok. 7% ceny (kurs ok. 3,6 PLN/USD, założenie własne), więc plany roczne obniżają udział opłat stałych. To własne obliczenie.
Hosting komercyjny: GitHub Pages i Vercel Hobby wykluczają komercję, Cloudflare Pages i Netlify Free nie zawierają takiego zapisu w odczytanych fragmentach. Zweryfikuj regulaminy przed uruchomieniem płatności.

## 4. Ramy analityczne: zweryfikowana bibliografia

| Rama | Zapis | Weryfikacja | Status |
|---|---|---|---|
| COCOMO | Boehm, B.W. (1981). *Software Engineering Economics*. Englewood Cliffs, NJ: Prentice-Hall. ISBN 0-13-822122-7 | Open Library: autor, rok 1981, wydawca, ISBN. Crossref ma tylko późniejsze przedruki (Springer 2001, 2002) | ✔ katalog |
| COCOMO wzory | Tryb organiczny: E = 2,4·KLOC^1,05 osobo-miesięcy; T = 2,5·E^0,38; przykład 10 KLOC = 26,9 osobo-mies., 8,7 mies. | wykład UCC (L19) i wcześniej RIT; osobno wariant intermediate | ✔ (wtórnie, nie z książki) |
| Business Model Canvas | Osterwalder, A., Pigneur, Y. (2010). *Business Model Generation*. Hoboken: Wiley. ISBN 978-0-470-87641-1 | Open Library | ✔ katalog |
| Value Proposition Canvas | Osterwalder, A., Pigneur, Y., Bernarda, G., Smith, A. (2014). *Value Proposition Design*. Hoboken: Wiley | Open Library wymienia tylko Osterwaldera jako autora, ISBN 978-1-118-96805-5; reszta autorów z pamięci | ◐ |
| SWOT | Helms, M.M., Nixon, J. (2010). Exploring SWOT analysis – where are we now? *Journal of Strategy and Management*, 3(3), 215–251. DOI 10.1108/17554251011064837 | Crossref | ✔ |
| CAC/LTV | Gupta, S., Lehmann, D.R., Stuart, J.A. (2004). Valuing customers. *Journal of Marketing Research*, 41(1), 7–18. DOI 10.1509/jmkr.41.1.7.25084 | Crossref | ✔ |
| Gabor-Granger | Gabor, A., Granger, C.W.J. (1966). Price as an indicator of quality: report on an enquiry. *Economica*, 33(129), 43–. DOI 10.2307/2552272 | Crossref (strona końcowa nie występuje w rekordzie) | ✔ |
| Van Westendorp | Van Westendorp, P. (1976). NSS-Price Sensitivity Meter (PSM) – a new approach to study consumer perception of price. *Proceedings of the 29th ESOMAR Congress*, 139–167. Rozszerzenie: Newton, Miller, Smith (1993), *AMA Advanced Research Techniques Forum* | dokumentacja pakietu R `pricesensitivitymeter` (CRAN) podaje pełny zapis | ◐ (cytat z dokumentacji, nie z oryginału) |
| Próg rentowności | formuła podręcznikowa: koszty stałe / (cena − koszt zmienny) | własna analiza, nie źródło | — |
| Dark patterns | Gray, C.M. i in. (2018). The dark (patterns) side of UX design. *CHI '18*, 1–14. DOI 10.1145/3173574.3174108; Mathur, A. i in. (2019). Dark patterns at scale. *PACM HCI*, 3(CSCW), 1–32. DOI 10.1145/3359183 | Crossref | ✔ |
| Grywalizacja | Deterding, S. i in. (2011). From game design elements to gamefulness. *MindTrek '11*, 9–15. DOI 10.1145/2181037.2181040; Hamari, J., Koivisto, J., Sarsa, H. (2014). Does gamification work? *HICSS 47*, 3025–3034. DOI 10.1109/HICSS.2014.377; Hamari, J., Koivisto, J. (2015). Why do people use gamification services? *Int. J. Information Management*, 35(4), 419–431. DOI 10.1016/j.ijinfomgt.2015.04.006 | Crossref | ✔ |
| Ries, *The Lean Startup*; Reichheld (NPS) | nie sprawdzono | | ✗ |

## 5. Prawo i etyka

Teksty aktów pobrałem z Urzędu Publikacji UE (pełny tekst, wersja z Dz.Urz.) i z Sejmu (ELI).

| Przepis | Co mówi (cytat) | Znaczenie dla aplikacji | Status |
|---|---|---|---|
| RODO art. 5(1) | „(a) processed lawfully, fairly and in a transparent manner … (c) adequate, relevant and limited to what is necessary (‘data minimisation’)" | dane tylko lokalnie i minimalnie | ✔ |
| RODO art. 6(1) | „(a) the data subject has given consent … (b) processing is necessary for the performance of a contract" | podstawa: umowa (konto, płatności), zgoda (analityka, AI) | ✔ |
| RODO art. 9(1) | zakaz przetwarzania m.in. „data concerning health" | notatki i nastroje mogą ujawniać dane zdrowotne, więc nie wysyłać ich na serwer ani do AI bez wyraźnej zgody | ✔ |
| RODO art. 8(1) | zgoda dziecka ważna od „at least 16 years old" | dotyczy tylko osób poniżej 16 lat, rzadkie na studiach | ✔ |
| RODO art. 25(1)–(2) | privacy by design i „by default, only personal data which are necessary" | uzasadnia architekturę local-first | ✔ |
| DSA art. 25 | „shall not design, organise or operate their online interfaces in a way that deceives or manipulates"; ust. 2: nie dotyczy praktyk objętych UCPD lub RODO; ust. 3(c): „making the procedure for terminating a service more difficult than subscribing" | dotyczy **dostawców platform internetowych**; aplikacja bez publicznych treści użytkowników nie jest platformą, ale to dobry wzorzec projektowy | ✔ |
| UCPD 2005/29/WE art. 5, 8 | praktyka nieuczciwa, gdy „materially distorts … economic behaviour of the average consumer"; praktyka agresywna przez „harassment, coercion … or undue influence" | główna podstawa dla dark patterns, w tym presji czasowej i shamingu | ✔ |
| CRD 2011/83/UE art. 8(2) | przy płatności online konsument musi wyraźnie potwierdzić zobowiązanie do zapłaty (przycisk) | jednoznaczny przycisk „Zamawiam z obowiązkiem zapłaty" | ✔ |
| CRD art. 16(m) i ustawa o prawach konsumenta art. 38 pkt 13 | brak prawa odstąpienia dla treści cyfrowych po „prior express consent" i potwierdzeniu utraty prawa | wymagane wyraźne zgody przed dostarczeniem płatnej funkcji | ✔ (art. 38 pkt 13: api.sejm.gov.pl/eli/acts/DU/2014/827) |
| Ustawa o prawach konsumenta art. 7 | konsument nie może zrzec się praw; mniej korzystne postanowienia są nieważne | regulamin nie może ograniczać praw | ✔ |
| Dyrektywa 2019/2161 (Omnibus) | kary „at least 4% of the trader's annual turnover in the Member State" przy skoordynowanych działaniach | skala ryzyka dla dużych podmiotów, nie dla jednoosobowej aplikacji | ✔ |
| EDPB 03/2022 | „Version 2.0, Adopted on 14 February 2023"; używa terminu „deceptive design pattern"; dotyczy interfejsów platform społecznościowych | wytyczne analogiczne, nie wiążące wprost dla aplikacji studenckiej | ✔ (otwarty PDF) |
| UOKiK, komunikat 16.03.2026 | wymienia m.in. „darmowe okresy próbne niepostrzeżenie zmieniające się w płatne subskrypcje" i subskrypcje łatwe do włączenia, a trudne do wypowiedzenia; badanie: 53% kupiło pod wpływem informacji o kończącej się promocji, 51% ograniczonej dostępności, 45% licznika czasu | źródło polskie, ilustracja praktyk do uniknięcia | ✔ |
| Digital Fairness Act | Komisja: „On 11 November, the Commission adopted jointly the proposal for a Digital Fairness Act and a Simplification Directive"; obejmuje dark patterns, addictive design, „difficulties with their cancellation, automatic renewals of subscriptions, unwanted conversion of free trials into paid subscriptions" | to **projekt**, nie obowiązujące prawo; tekstu wniosku (COM) nie czytałem | ✔ strona Komisji, ✗ tekst wniosku |
| Szczegóły DFA (kary do 6%, zniesienie UCPD) | doniesienia mediów | | ◐ |
| UOKiK: łączna kwota kar 40 mln zł, Vinted 5,3 mln zł | z poprzedniego raportu | nie zweryfikowano | ✗ |

**Wnioski projektowe (własna ocena, nie źródło):**
1. Trial bez karty i bez automatycznego przejścia na płatność (zgodne z kierunkiem DFA i komunikatem UOKiK).
2. Anulowanie w tym samym miejscu i liczbie kroków co zakup (DSA 25(3)(c) jako wzorzec).
3. Streak i grywalizacja bez kar emocjonalnych i bez „confirmshamingu". Literatura: Gray 2018, Hamari 2014.
4. Dane zdrowotne i nastroje wyłącznie lokalnie.

## 6. Polski rynek

| Dane | Wartość | Źródło | Status |
|---|---|---|---|
| Portfel Studenta 2026 (ZBP/WIB) | miesięczne wydatki studenta **4 045,82 zł**, wzrost o 66,60 zł; w tym czesne 500 zł, w studiach stacjonarnych bez opłat **3 545,82 zł** | bank.pl/?p=559621 | ✔ |
| Charakter danych | kwota pochodzi z „corocznej symulacji" Fundacji WIB (kosztorys), a nie z ankiety wydatków. Ankieta (Pollster, 1006 osób wg wyszukiwarki) dotyczy sytuacji finansowej | j.w. | ✔ / ◐ (n) |
| Praca studentów | 37% nie pracuje (−4 p.p. r/r); 57% negatywnie ocenia perspektywy zawodowe, 20% „bardzo źle" | bank.pl/?p=559621 | ✔ |
| Płacenie za aplikacje | CBOS: brak komunikatu wprost o płatnych aplikacjach. Jedyny wynik: Spider's Web 2019, 18% płaci za aplikacje i gry mobilne, bez wskazania instytucji badawczej | wyszukiwarka | ✗ (nie cytować) |
| GUS | budżet czasu ludności, brak wydzielonych danych o studentach | poprzedni raport | ✗ |

**Wniosek:** nie istnieją (w dostępnych źródłach) dane o gotowości studentów do płacenia za aplikacje produktywności. Argument: kwota na „rozrywkę i oprogramowanie" jest niewielką częścią budżetu 4 tys. zł, więc cena rzędu 15–30 zł/mies. byłaby istotnym obciążeniem. To własne rozumowanie, bez źródła co do struktury wydatków.

## 7. Propozycja badania gotowości do płacenia

**Cel:** oszacować akceptowalny przedział cen planu płatnego (sync, statystyki, rozszerzenia) wśród studentów.

| Element | Propozycja |
|---|---|
| Próba | n = 150–300, studenci UG, rekrutacja przez grupy kierunkowe; ostrzeżenie o próbie wygodnej (brak reprezentatywności) |
| Metoda główna | **Van Westendorp PSM**: cztery pytania (za tanie, tanio, drogo, za drogo), punkty przecięcia krzywych (OPP, IPP, PMC, PME). Źródło: van Westendorp 1976 (ESOMAR), rozszerzenie Newton, Miller, Smith 1993 (◐ przez dokumentację CRAN) |
| Metoda uzupełniająca | **Gabor-Granger**: sekwencja pytań „czy kupiłbyś za X zł/mies.?" dla 4–6 cen; krzywa popytu i maksymalizacja przychodu. Źródło: Gabor, Granger 1966, *Economica* ✔ |
| Ceny testowe | 0, 5, 9, 15, 19, 29 zł/mies. oraz plan roczny; punkty odniesienia: Todoist Pro 5 USD, Habitica 5 USD/mies., Focusmate 8 USD (rocznie), mediana Education 9,99 USD/mies. (SOSA 2026) |
| Pytania dodatkowe | obecnie płatne aplikacje, preferowany model (jednorazowo, miesięcznie, rocznie), wpływ zniżki studenckiej, wykorzystanie darmowych alternatyw (Notion Plus dla studentów) |
| Ograniczenia | deklaracje a rzeczywiste zachowania (hipotetyczne WTP zwykle zawyża), kolejność pytań, brak kontekstu konkurencji; wniosek opisać jako orientacyjny |
| Etyka | zgoda, anonimowość, brak danych wrażliwych (RODO art. 5, 6) |

## 8. Opcjonalny dodatek: AI przez API (np. Gemini)

Zweryfikowano dokumentację Google (`ai.google.dev/gemini-api/terms`, ✔, 17.12.2026). To ważne przy local-first:

- Darmowy limit to „unpaid quota". Dla usług bezpłatnych Google może używać danych do ulepszania produktów, a „human reviewers may read, annotate, and process your API input and output". Cytat: „**Do not submit sensitive, confidential, or personal information to the Unpaid Services.**"
- Dla użytkowników z EOG, Szwajcarii i UK obowiązują warunki z płatnych usług także dla darmowej kwoty. Z polskiego punktu widzenia to łagodzi ryzyko, ale warunek dotyczy regionu użytkownika końcowego.
- Wymóg wieku: API Client nie może być „directed towards or likely to be accessed by individuals under the age of 18". Aplikacja dla studentów może mieć użytkowników poniżej 18 lat.
- Strona cennika pokazuje dla części modeli „Free Tier: Not available" (np. w trybach Standard i Batch dla niektórych modeli). Dostępność darmowego poziomu zależy od modelu, sprawdź przed zaplanowaniem.
- Wniosek projektowy (własna ocena): AI jako funkcja opcjonalna z jawną zgodą (RODO art. 6(1)(a)), wysyłająca tylko wybrany fragment, z kluczem użytkownika (BYOK) albo z limitem po stronie serwera pośredniczącego. Notatki nie powinny trafiać do AI domyślnie (art. 9, art. 25).

## 9. Co jeszcze zostaje do ręcznego sprawdzenia

1. SOSA 2026 PDF: liczby Productivity i Education dla trial-to-paid i download-to-paid (formularz RevenueCat).
2. Adjust/AppsFlyer/Sensor Tower: retencja D1/D7/D30 w oryginale (tu nie otwarto).
3. Duolingo: 8-K w SEC (penetracja płatnych) i cennik Super.
4. Tekst wniosku DFA (COM) oraz Simplification Directive ze strony Komisji.
5. Stawki Stripe dla kart spoza EOG i opłaty billingowe; polska wykładnia progu OSS na podatki.gov.pl.
6. Wymogi formalne pracy na UG (regulamin dyplomowania) od promotora.
