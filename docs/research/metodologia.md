# Metodologia pilotażu użyteczności i bibliografia (zweryfikowana) – licencjat UG, informatyka i ekonometria

Data weryfikacji: 2026-12-17. Wszystkie rekordy sprawdzono przez api.crossref.org, Europe PMC / PubMed, OpenAlex albo bezpośrednio na stronach wydawców i instytucji.

**Statusy:** ✔ = rekord otwarty i zgodny (podano URL/DOI); ✔✔ = dodatkowo przeczytano abstrakt lub treść ustaleń; ✗ = nie zweryfikowano lub dane niepewne. Wikipedii nie użyto. Pełnych tekstów płatnych artykułów nie czytano, więc ✔✔ oznacza abstrakt, a nie całą pracę. Linki DOI: `https://doi.org/<DOI>` (doi.org blokuje boty, ale rekordy sprawdzono w Crossref).

## 0. Najważniejsze zmiany względem poprzedniego raportu
1. **Faulkner (2003):** abstrakt (Europe PMC): piątki wykrywały od 55% do 99% problemów; przy 10 osobach minimum wzrasta do **80%**, przy 20 do 95%. Dawne „min. 82%" usuń.
2. **Halkjelsvik i Jørgensen (2012):** DOI 10.1037/a0025996.
3. **Polska PPS to nie opublikowana walidacja:** wg *Current Issues in Personality Psychology* jest to maszynopis Stępień i Cieciucha (2013, UKSW) oraz rozdział Stępień i Topolewskiej (2014); α = 0,89 (4.4).
4. **Strony:** Hevner 75–105 (Crossref: 75–106); Brooke: Crossref ma rekord przedruku (DOI 10.1201/9781498710411-35, s. 207–212), strony 189–194 oryginału ✗.
5. **UG:** regulamin komisji etyki to załącznik do zarządzenia **35/23** (nagłówek PDF), zasady prac dyplomowych: zarządzenie **79/R/25**.
6. **AI przez API:** darmowy poziom Gemini API nie jest dopuszczalny dla aplikacji udostępnianej użytkownikom w EOG (sekcja 8).
7. Liczby α = 0,805 i korelacje dla polskiego SUS z poprzedniego raportu **niepotwierdzone**.

## 1. Ramy projektowo-implementacyjne

**Design Science Research**
- ✔✔ Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems research. *MIS Quarterly, 28*(1), 75–105 (Crossref: 75–106). https://doi.org/10.2307/25148625 (abstrakt nieczytany w Crossref, rekord zgodny ✔).
- ✔ Peffers, K., Tuunanen, T., Rothenberger, M. A., & Chatterjee, S. (2007). A design science research methodology for information systems research. *Journal of Management Information Systems, 24*(3), 45–77. https://doi.org/10.2753/MIS0742-1222240302 (Crossref: data 2007-12).
- ✔ Runeson, P., & Höst, M. (2009). Guidelines for conducting and reporting case study research in software engineering. *Empirical Software Engineering, 14*(2), 131–164. https://doi.org/10.1007/s10664-008-9102-8. Przydatne do opisania pilotażu jako studium przypadku z triangulacją (OpenAlex podaje rok 2008 online; w druku 2009).
- Zastosowanie: DSR daje język „artefakt, ewaluacja, wkład", pilotaż jest krokiem „ewaluacja/demonstracja". Nie obiecuj wkładu teoretycznego.

**Inżynieria wymagań, jakość, architektura**
- ✗ ISO/IEC/IEEE 29148:2018 *Systems and software engineering – Life cycle processes – Requirements engineering*. Strona ISO zwraca 403 botom; istnienie normy znane z poprzedniego raportu. Cytuj numerem normy.
- ✔ ISO/IEC 25010:2023 *Systems and software engineering – SQuaRE – Product quality model* (2nd ed., 2023-11), zastępuje część modelu jakości produktu z wydania 2011. Źródło: https://www.iso.org/standard/78176.html (fragment opisowy: dziewięć cech jakości produktu). Nazw wszystkich dziewięciu cech nie odczytano. Jeśli cytujesz „osiem cech", to jest wersja 2011. Użyteczność jest cechą modelu; w pracy mapuj wymagania niefunkcjonalne na cechy.
- ✔ Wiegers, K., & Beatty, J. (2013). *Software requirements* (3rd ed.). Microsoft Press. ISBN 978-0-7356-7966-5 (Open Library: autorzy, wydawca, data 25.08.2013).
- ✔ Model C4: https://c4model.com/ (strona otwarta, Simon Brown). Cytuj z datą dostępu. UML: specyfikacja OMG (formal/17-12-05, UML 2.5.1) nie była otwierana (✗). Wystarczą: diagram przypadków użycia, diagram klas lub ERD, sekwencja dla kluczowego scenariusza, C4 poziomy 1–2.

## 2. Pilotaże i małe próby

**Pilotaż**
- ✔✔ Lancaster, G. A., Dodd, S., & Williamson, P. R. (2004). Design and analysis of pilot studies: Recommendations for good practice. *Journal of Evaluation in Clinical Practice, 10*(2), 307–312. https://doi.org/10.1111/j..2002.384.doc.x (taki DOI jest w Crossref i PubMed 15189396; abstrakt: pilotaż z jasnymi celami służy planowaniu RCT).
- ✔✔ Thabane, L., Ma, J., Chu, R., Cheng, J., Ismaila, A., Rios, L. P., … Goldsmith, C. H. (2010). A tutorial on pilot studies: the what, why and how. *BMC Medical Research Methodology, 10*, 1. https://doi.org/10.1186/1471-2288-10-1
- Obie prace dotyczą badań klinicznych; dla aplikacji to analogia: pilotaż testuje wykonalność, nie skuteczność.

**Liczba użytkowników**
- ✔✔ Virzi, R. A. (1992). *Human Factors, 34*(4), 457–468. https://doi.org/10.1177/001872089203400407 (abstrakt: 80% problemów przy 4–5 osobach, najpoważniejsze wcześnie).
- ✔ Nielsen, J., & Landauer, T. K. (1993). A mathematical model of the finding of usability problems. *Proc. INTERCHI '93*, 206–213. https://doi.org/10.1145/169059.169166; popularnie: https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/ (strona otwarta).
- ✔✔ Faulkner, L. (2003). Beyond the five-user assumption. *Behavior Research Methods, Instruments, & Computers, 35*(3), 379–383. https://doi.org/10.3758/BF03195514
- ✔ Caulton, D. A. (2001). Relaxing the homogeneity assumption in usability testing. *Behaviour & Information Technology, 20*(1), 1–7. https://doi.org/10.1080/01449290010020648
- ✔ Macefield, R. (2009). How to specify the participant group size for usability studies: A practitioner's guide. *Journal of Usability Studies, 5*(1), 34–45 (streszczenie z wyszukiwarki: odkrywanie problemów 3–20 osób, baza 5–10; PDF https://uxpajournal.org/wp-content/uploads/sites/7/pdf/JUS_Macefield_Nov2009.pdf zwrócił mi 404, więc ✔ tylko rekord).
- Wniosek: n≈10 pasuje do literatury o odkrywaniu problemów, ale próba jest wygodna i jednorodna, więc wykrywalność jest zawyżona; piszesz o wykonalności, nie o „pełnej liście problemów".

**Nasycenie i analiza tematyczna**
- ✔✔ Guest, G., Bunce, A., & Johnson, L. (2006). How many interviews are enough? *Field Methods, 18*(1), 59–82. https://doi.org/10.1177/1525822X05279903 (60 wywiadów, Afryka Zachodnia).
- ✔✔ Hennink, M., & Kaiser, B. N. (2022). *Social Science & Medicine, 292*, 114523. https://doi.org/10.1016/j.socscimed.2021.114523 (23 badania; nasycenie kodów w 9–17 wywiadach przy próbach jednorodnych).
- ✔✔ Hennink, M. M., Kaiser, B. N., & Marconi, V. C. (2017). Code saturation versus meaning saturation. *Qualitative Health Research, 27*(4), 591–608. https://doi.org/10.1177/1049732316665344
- ✔✔ Guest, G., Namey, E., & Chen, M. (2020). *PLOS ONE, 15*(5), e0232076. https://doi.org/10.1371/journal.pone.0232076
- ✔✔ Malterud, K., Siersma, V. D., & Guassora, A. D. (2016). Sample size in qualitative interview studies: Guided by information power. *Qualitative Health Research, 26*(13), 1753–1760. https://doi.org/10.1177/1049732315617444
- ✔ Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. *Qualitative Research in Psychology, 3*(2), 77–101. https://doi.org/10.1191/1478088706qp063oa
- ✔ Braun, V., & Clarke, V. (2019). Reflecting on reflexive thematic analysis. *Qualitative Research in Sport, Exercise and Health, 11*(4), 589–597. https://doi.org/10.1080/2159676X.2019.1628806
- ✔ Braun, V., & Clarke, V. (2021). To saturate or not to saturate? *Qualitative Research in Sport, Exercise and Health, 13*(2), 201–216. https://doi.org/10.1080/2159676X.2019.1704846
- ✔ Braun, V., & Clarke, V. (2021). One size fits all? *Qualitative Research in Psychology, 18*(3), 328–352. https://doi.org/10.1080/14780887.2020.1769238
- 
**Single-case / N-of-1 / szeregi przerywane**
- ✔✔ Kratochwill, T. R., Hitchcock, J., Horner, R. H., Levin, J. R., Odom, S. L., Rindskopf, D. M., & Shadish, W. R. (2010). *Single-case designs technical documentation* (v1.0 Pilot). What Works Clearinghouse. https://ies.ed.gov/ncee/WWC/Docs/ReferenceResources/wwc_scd.pdf (PDF pobrany, autorzy ze strony tytułowej; progi liczby punktów danych sprawdź w dokumencie).
- ✔ Lopez Bernal, J., Cummins, S., & Gasparrini, A. (2017). Interrupted time series regression… tutorial. *Int. J. Epidemiology, 46*(1), 348–355 (tom i strony ✗; Crossref: online 2016). https://doi.org/10.1093/ije/dyw098
- Pilotaż bez fazy bazowej NIE jest projektem single-case. Dopiero faza A (bez sugestii) i B (z sugestią) na osobę daje szereg przerywany z 10 replikacjami: opis wizualny.

## 3. Statystyka dla małych prób (z ostrzeżeniami)
- ✔ Efron, B., & Tibshirani, R. J. (1993). *An introduction to the bootstrap*. Chapman & Hall. ISBN 0-412-04231-2 (Open Library).
- ✔ Hesterberg, T. C. (2015). What teachers should know about the bootstrap. *The American Statistician, 69*(4), 371–386. https://doi.org/10.1080/00031305.2015.1089789. **Własne wyniki symulacji (sekcja 7.4):** przy n=10 osób percentylowy przedział bootstrapowy pokrywał prawdziwą wartość w ok. 90% prób (nominalnie 95%), przedział t w ok. 95%. To zgodne z jego ostrzeżeniami (zbyt wąskie przedziały), ale tekstu pracy nie czytałem w całości.
- ✔ Wilcoxon, F. (1945). Individual comparisons by ranking methods. *Biometrics Bulletin, 1*(6), 80–83. https://doi.org/10.2307/3001968 (Crossref: strona 80; strony 80–83 z pamięci ✗). Dokładny test dla n=10 ma minimalną dwustronną p = 2/1024 ≈ 0,002 (obliczono), więc przy parach z remisami i n=10 test ma ograniczoną rozdzielczość. Opisowo OK, wnioskowanie ostrożnie.
- ✔✔ McNeish, D., & Stapleton, L. M. (2016). Modeling clustered data with very few clusters. *Multivariate Behavioral Research, 51*(4), 495–518. https://doi.org/10.1080/00273171.2016.1167008 (abstrakt: małe liczby klastrów, porównanie metod).
- ✔ Cameron, A. C., Gelbach, J. B., & Miller, D. L. (2008). *Rev. Econ. Stat., 90*(3), 414–427. https://doi.org/10.1162/rest.90.3.414 (dzika bootstrap przy mało klastrów). ✔ Kenward, M. G., & Roger, J. H. (1997). *Biometrics, 53*(3), 983–997 (strony ✗). https://doi.org/10.2307/2533558
- ✔ Sauro, J., & Lewis, J. R. (2016). *Quantifying the user experience* (2nd ed.). Morgan Kaufmann. ISBN 978-0-12-802308-2 (Open Library).

Zasady: (1) n=10 to 10 niezależnych osób, nie 10×k obserwacji; (2) przedziały t na średnich osobowych lub BCa/studentyzowany bootstrap osób, nie percentylowy; (3) model mieszany tylko eksploracyjnie, z poprawką Kenwarda–Rogera; (4) Wilcoxon/test znaków jako opis kierunku zmiany; (5) miary i wykluczenia ustal przed zebraniem danych; (6) bez wielokrotnych testów poza oznaczoną eksploracją.

### 4.1 SUS
- ✔ Brooke, J. (1996). SUS: A "quick and dirty" usability scale. W P. W. Jordan i in. (red.), *Usability evaluation in industry*. Taylor & Francis. https://doi.org/10.1201/9781498710411-35 (rekord przedruku; strony 189–194 oryginału ✗).
- ✔ Bangor, A., Kortum, P. T., & Miller, J. T. (2008). An empirical evaluation of the System Usability Scale. *IJHCI, 24*(6), 574–594. https://doi.org/10.1080/10447310802205776
- ✔ Lewis, J. R., & Sauro, J. (2009). The factor structure of the System Usability Scale. *LNCS*, 94–103. https://doi.org/10.1007/978-3-642-02806-9_12
- ✔✔ Lewis, J. R., & Sauro, J. (2017). Revisiting the factor structure of the System Usability Scale. *Journal of Usability Studies, 12*(4), 183–192. https://uxpajournal.org/wp-content/uploads/sites/7/pdf/JUS_Lewis_August2017.pdf (12(4), s. 183–192 wg PDF; MeasuringU podaje inaczej, błędnie). Wniosek: SUS jako jeden czynnik.
- ✔ **Polska wersja:** Borkowska, A., & Jach, K. (2016). Pre-testing of Polish translation of System Usability Scale (SUS). *Advances in Intelligent Systems and Computing, 521*, 143–153. https://doi.org/10.1007/978-3-319-46583-8_12 (Crossref ✔; tytuł mówi „pre-testing"). Nie pisz „zwalidowana polska wersja", tylko „przetestowane tłumaczenie"; pełnej walidacji (CFA, test–retest) nie znalazłem. Treści artykułu nie otwierałem, pozycje pobierz z niego.

### 4.2 UEQ / UEQ-S
- ✔ Laugwitz, B., Held, T., & Schrepp, M. (2008). Construction and evaluation of a user experience questionnaire. *LNCS 5298*, 63–76. https://doi.org/10.1007/978-3-540-89350-9_6 (kolejność autorów w Crossref: Laugwitz, Held, Schrepp).
- ✔ Schrepp, M., Hinderks, A., & Thomaschewski, J. (2017). Design and evaluation of a short version of the User Experience Questionnaire (UEQ-S). *IJIMAI, 4*(6), 103–108. https://doi.org/10.9781/ijimai.2017.09.001
- ✔✔ Polska wersja istnieje na https://www.ueq-online.org/ (UEQ_All_Languages.zip → UEQ_Polish.pdf: pełny kwestionariusz 26 par; UEQS_Items.pdf: osiem par UEQ-S po polsku). **Uwaga:** para „zwykły – skrajny” w polskim UEQ-S to dziwne tłumaczenie „usual – leading edge”. Walidacji psychometrycznej polskiej wersji nie znaleziono (✗). Przy n=10 UEQ jest zbyt długi; ewentualnie UEQ-S.

### 4.3 NASA-TLX, TAM/UTAUT
- ✔ Hart, S. G., & Staveland, L. E. (1988). Development of NASA-TLX. W P. A. Hancock & N. Meshkati (red.), *Human mental workload* (s. 139–183). North-Holland. https://doi.org/10.1016/S0166-4115(08)62386-9 (Crossref ✔; autorów w rekordzie brak). ✔ Hart, S. G. (2006), *Proc. HFES Annual Meeting, 50*(9), 904–908, https://doi.org/10.1177/154193120605000909. Polskiej wersji nie znalazłem (✗); raczej zbędny, chyba że badasz obciążenie.
- ✔✔ Davis, F. D. (1989). Perceived usefulness, perceived ease of use, and user acceptance of information technology. *MIS Quarterly, 13*(3), 319–340. https://doi.org/10.2307/249008 (abstrakt: skale walidowane na 152 użytkownikach, cztery programy).
- ✔ Venkatesh, V., Morris, M. G., Davis, G. B., & Davis, F. D. (2003). User acceptance of information technology: Toward a unified view. *MIS Quarterly, 27*(3), 425–478. https://doi.org/10.2307/30036540. Przy n=10 używaj 2–4 pozycji (przydatność, łatwość, intencja) jako opisu, bez deklaracji walidacji.

### 4.4 Prokrastynacja
- ✔✔ Steel, P. (2010). Arousal, avoidant and decisional procrastinators: Do they exist? *Personality and Individual Differences, 48*(8), 926–934. https://doi.org/10.1016/j.paid.2010.02.025 (rekord ✔; DOI poprzedniego raportu był niepewny, ten potwierdzony; abstraktu nie odczytano, informacje o 12 pozycjach 1–5 z cytujących prac).
- ✔✔ Svartdal, F., Pfuhl, G., Nordby, K., Foschi, G., Klingsieck, K., Rozental, A., Carlbring, P., Lindblom-Ylänne, S., i in. (2016). On the measurement of procrastination: Comparing two scales in six European countries. *Frontiers in Psychology, 7*, 1307. https://doi.org/10.3389/fpsyg.2016.01307 (lista autorów skrócona; N = 2893, w tym Polska; jednoczynnikowy model PPS ma niedostateczne dopasowanie, trzy czynniki lepiej; inwariancja tylko konfiguracyjna). Czyli PPS jako suma ma ograniczoną trafność międzykulturową.
- ✔✔ Polska adaptacja PPS: Stępień, M., & Cieciuch, J. (2013). *Pure procrastination scale* [maszynopis niepublikowany]. Warszawa: UKSW (wg Oniszczenko & Stanisławiak, 2020, *Current Issues in Personality Psychology, 8*(2), 92–99, https://doi.org/10.5114/cipp.2020.96086); Stępień, M., & Topolewska, E. (2014). Style tożsamości w ujęciu Berzonsky'ego a prokrastynacja. W E. Topolewska, E. Skimina, & S. Skrzek (red.), *Młoda psychologia* (t. 2, s. 145–160). Wydawnictwo Stowarzyszenia Filomatów (wg Markiewicz & Oryshchyn-Buzhdyhan, 2023, *CIiPP, 11*(2), 98–107, https://doi.org/10.5114/cipp/159168). α = 0,89. Brak opublikowanej walidacji; prośba do autorów o zgodę na użycie narzędzia jest bezpieczniejsza niż publikowanie pozycji.
- ✔ Lay, C. H. (1986). At last, my research article on procrastination. *Journal of Research in Personality, 20*(4), 474–495. https://doi.org/10.1016/0092-6566(86)90127-3 (GPS). ✔ Tuckman, B. W. (1991). The development and concurrent validity of the Procrastination Scale. *Educational and Psychological Measurement, 51*(2), 473–480. https://doi.org/10.1177/0013164491512022. Polskich walidacji GPS ani Tuckmana nie znalazłem (✗).
- Cecha vs stan: PPS mierzy cechę, w 5–7 dni nie spodziewaj się zmiany. Mierz zachowanie (logi) i pojedyncze pozycje stanu (nie-walidowane, oznacz to w pracy).

### 4.5 Błąd planowania i szacowanie czasu
- ✔ Buehler, R., Griffin, D., & Ross, M. (1994). Exploring the "planning fallacy". *JPSP, 67*(3), 366–381. https://doi.org/10.1037/0022-3514.67.3.366
- ✔ Buehler, R., Griffin, D., & Peetz, J. (2010). The planning fallacy: Cognitive, motivational, and social origins. *Advances in Experimental Social Psychology, 43*, 1–62. https://doi.org/10.1016/S0065-2601(10)43001-4
- ✔✔ Halkjelsvik, T., & Jørgensen, M. (2012). From origami to software development. *Psychological Bulletin, 138*(2), 238–271. https://doi.org/10.1037/a0025996 (abstrakt: w inżynierii częściej niedoszacowanie, w literaturze psychologicznej nie).
- ✔ Kruger, J., & Evans, M. (2004). If you don't want to be late, enumerate: Unpacking reduces the planning fallacy. *Journal of Experimental Social Psychology, 40*(5), 586–598. https://doi.org/10.1016/j.jesp.2003.11.001 (uzasadnia podział zadań na kroki).
- ✔ Aranda, J., & Easterbrook, S. (2005). Anchoring and adjustment in software estimation. *Proc. ESEC/FSE-13*, 346–355. https://doi.org/10.1145/1081706.1081761. **Istotne dla projektu:** sugestia aplikacji działa jak kotwica; trzeba odróżnić „trafniejsze szacunki" od „zbliżenia do kotwicy" (sekcja 7.3). (Treści nie czytałem, tylko rekord.)

## 5. Etyka i dane osobowe

### 5.1 RODO (✔✔ treść przeczytana)
Tekst z oficjalnego wydania Urzędu Publikacji UE (Cellar, PL, Dz.U. L 119, 4.5.2016, s. 1); EUR-Lex odpowiada botom pustą odpowiedzią 202. Cytuj: Rozporządzenie (UE) 2016/679, https://eur-lex.europa.eu/eli/reg/2016/679/oj.
- **Art. 6 ust. 1 lit. a:** zgoda jako podstawa przetwarzania; to nie to samo co zgoda etyczna na udział, choć można je połączyć w jednym formularzu z rozdzielonymi polami.
- **Art. 9 ust. 1:** zakaz przetwarzania m.in. danych o zdrowiu. Stres i prokrastynacja nie mogą być diagnozą; nie zbieraj danych zdrowotnych (np. ADHD).
- **Art. 89 ust. 1:** zabezpieczenia i minimalizacja, ewentualnie pseudonimizacja; jeśli cel da się osiągnąć na danych nieidentyfikujących, tak należy.
- **Motyw 26:** dane spseudonimizowane, które można przypisać osobie za pomocą dodatkowych informacji, są danymi osobowymi; anonimizacja wymaga uwzględnienia „wszelkich rozsądnie prawdopodobnych sposobów" identyfikacji.
- EDPB, *Guidelines 01/2025 on Pseudonymisation* (przyjęte w styczniu 2025; status wersji końcowej niepotwierdzony; treści nie czytałem ✗): https://www.edpb.europa.eu/our-work-tools/documents/public-consultations/2025/guidelines-012025-pseudonymisation_en
- **Wniosek:** przy 10 osobach, które znasz, z nagranym wywiadem, JSON z losowym ID jest *pseudonimizowany*, nie anonimowy. Do publikacji udostępnij dane okrojone i opisz uczciwie, że anonimowości nie można zagwarantować.

### 5.2 Zasady UG (✔✔ PDF przeczytane)
- Regulamin Komisji ds. Etyki Badań Naukowych UG (zarządzenie Rektora nr 35/23): https://ug.edu.pl/sites/ug.edu.pl/files/_nodes/strona/120172/files/reg-komisji-ds-etyki-projektow-badawczych.pdf
  - § 1 ust. 6: za etykę badań do prac dyplomowych (licencjackich też) odpowiada **promotor**.
  - § 1 ust. 7: projekt studencki wymaga opinii Komisji tylko gdy badani są niepełnoletni lub chorzy, wymaga tego instytucja finansująca albo badani nie wyrażają świadomej zgody.
  - § 1 ust. 3 i 9: kodeks etyki UG i kodeks PAN; obowiązek aktualnych standardów ochrony danych.
  - Pełnoletni zdrowi studenci ze zgodą nie wymagają opinii, ale zdobądź pisemne potwierdzenie promotora.
- Zarządzenie Rektora UG nr 79/R/25 (tekst ujednolicony 10.07.2025): https://bip.ug.edu.pl/sites/default/files/nodes/akty_normatywne/119038/files/t.j._z79r25.pdf. § 6 ust. 4: student składa w eUczelni **oświadczenie o samodzielności i o stosowaniu narzędzi AI**. Praca projektowa (program lub system) jest przewidziana w zarządzeniu; opisz w pracy użycie AI (np. generowanie kodu).
- ✗ Wymagania Wydziału Zarządzania (kierunek IiE) co do szablonu i zgód: karty przedmiotów wspominają „wymogi etyczne i standard pisania dziekana"; instrukcji dziekana nie czytałem. Zapytaj promotora.
- ✔ Kodeks etyczny psychologa PTP (2018): https://www.ptp.org.pl/dla-psychologow/kodeks-etyczny (def. „zgoda świadoma: zgoda wyrażona w sposób dobrowolny, w oparciu o wystarczające, zrozumiane informacje"). Wiąże psychologów; tu tylko wzorzec.

### 5.3 Rekrutacja
Nie rekrutuj osób od siebie zależnych (np. osoby ocenianej przez promotora, jeśli promotor je uczy); brak nagród wpływających na decyzję; wycofanie bez konsekwencji. Źródła na ten punkt (EDPB Guidelines 05/2020 on consent, nierównowaga sił) nie zostały otwarte (✗).

## 6. Efekty uczestnictwa
- ✔✔ McCambridge, J., Witton, J., & Elbourne, D. R. (2014). Systematic review of the Hawthorne effect. *Journal of Clinical Epidemiology, 67*(3), 267–277. https://doi.org/10.1016/j.jclinepi.2013.08.015
- ✔ Levitt, S. D., & List, J. A. (2011). Was there really a Hawthorne effect at the Hawthorne plant? *American Economic Journal: Applied Economics, 3*(1), 224–238. https://doi.org/10.1257/app.3.1.224
- ✔✔ Efekt nowości: Shin, G., Feng, Y., Jarrahi, M. H., & Gafinowitz, N. (2019). Beyond novelty effect. *JAMIA Open, 2*(1), 62–72. https://doi.org/10.1093/jamiaopen/ooy048 (trackery aktywności; okres nowości ok. 3 miesięcy; krótkie badania go nie widzą). Pilotaż 5–7 dni to w całości „okres nowości": nie wnioskuj o utrzymaniu użycia. Dla ogólnych tez o nowości w edukacji nie mam źródła ✗.
- Efekt aprobaty: autor aplikacji prowadzi wywiad; pytaj o konkretne zdarzenia i dodaj anonimową ankietę.

## 7. Propozycja pilotażu

### 7.1 Cel i pytania (opisowe)
Jest to pilotaż wykonalności i użyteczności, nie test skuteczności. PB1: czy uczestnicy potrafią wykonać kluczowe zadania i co sprawia trudność? PB2: jak aplikacja jest używana w 5–7 dni (logi)? PB3 (eksploracyjne): jak wyglądają błędy szacowania czasu i czy w fazie z sugestią szacunki zbliżają się do czasu rzeczywistego? Brak hipotez do testowania istotności.

### 7.2 Harmonogram (7 dni, z fazą bazową)
- **Dzień 0 (20 min):** informacja i zgoda (7.5), losowy kod uczestnika (bez imienia w aplikacji), ankieta wstępna (7.6), 5 min demonstracji, bez prowadzenia za rękę.
- **Dni 1–2 (faza A):** aplikacja zbiera szacunek i czas rzeczywisty, bez sugestii.
- **Dni 3–6 (faza B):** włączona sugestia; zapisuj szacunek wstępny (przed sugestią) i końcowy (po niej), 7.3.
- **Dni 6–7:** SUS, TAM, pozycje stanu, eksport JSON wykonany przez uczestnika; wywiad 20–30 min (nagranie za zgodą, transkrypcja, usunięcie nagrania w ustalonym terminie).
- Opcjonalnie A→B vs B→A po 5 osób; przy n=10 tylko opis. Rekrutuj 12–14 osób, by zostało ≥10.

### 7.3 Miary
1. **Użyteczność:** SUS (polskie tłumaczenie z 4.1; wynik 0–100 wg Brooke). Wynik każdej osoby jako punkt, mediana, średnia z przedziałem t. Benchmark ≈ 68 przywołuj tylko ze źródła, które sprawdzisz (Sauro & Lewis 2016; nie weryfikowałem ✗).
2. **Akceptacja:** 3 pozycje TAM (przydatność, łatwość, intencja dalszego użycia), 7-stopniowe, opis.
3. **Zachowanie (logi):** dni aktywne, sesje, liczba zadań z szacunkiem, ukończone/porzucone, czas z zegara aplikacji.
4. **Dokładność szacunków:** dla zadania i osoby *i* z szacunkiem E_i i czasem T_i: log-współczynnik realizmu ρ_i = ln(T_i/E_i) (Tofallis, C. (2015). *J. Operational Research Society, 66*(8), 1352–1362, ✔ https://doi.org/10.1057/jors.2014.103). Unikaj MAPE jako miary głównej (asymetria, wrażliwość na małe wartości; Hyndman, R. J., & Koehler, A. B. (2006). *Int. J. Forecasting, 22*(4), 679–688, ✔ https://doi.org/10.1016/j.ijforecast.2006.03.001). Zamiast tego medianę |ρ| i medianę błędu bezwzględnego w minutach.
5. **Kotwica:** zapisuj szacunek wstępny E⁰ (przed sugestią), sugestię S oraz szacunek końcowy E¹. Miary: (a) czy |ln(T/E¹)| < |ln(T/E⁰)| (trafniejszy), (b) „przyjęcie": (E¹−E⁰)/(S−E⁰), wartość 1 = pełne przejęcie sugestii. Jeśli sugestia jest dobra, ale uczestnicy ją po prostu kopiują, trafność rośnie bez „uczenia się".
6. **Stan:** 2 pozycje 1–5 („dziś czułem się przytłoczony zadaniami", „dziś zrealizowałem to, co zaplanowałem"), jednoznacznie oznaczone jako nie-walidowane.
7. **Wywiad:** schemat półustrukturyzowany (trudności, funkcje, rola sugestii, momenty rezygnacji, co zmieniłbyś).

### 7.4 Plan analizy
- **Plan z góry:** zapisz w repozytorium przed pierwszym uczestnikiem miary, kryteria wykluczeń i wykresy.
- **Opis:** tabela uczestników (bez danych identyfikujących), SUS jako punkty, wykresy „spaghetti" ρ po dniach, faza A vs B jako para punktów na osobę.
- **Zmiana A→B:** różnica median ρ na osobę (n par), znak i wielkość, **bez** p-wartości lub z dokładnym Wilcoxonem/testem znaków opisanym jako eksploracja. Przy dwóch dniach bazowych na osobę stabilność jest niska, więc raportuj wątpliwości.
- **Model eksploracyjny (dodatek):** ρ_it = β₀ + β₁·B_t + u_i + ε_it, z losowym wyrazem wolnym osoby; Kenward–Roger (lme4/lmerTest); przedziały jako opis; porównaj z bootstrapem osób. Nie interpretuj p.
- **Wywiady:** refleksyjna analiza tematyczna (Braun & Clarke, 2006, 2019), raportuj liczbę osób przy motywie; „joint display" (Fetters, M. D., Curry, L. A., & Creswell, J. W. (2013). *Health Services Research, 48*(6 Pt 2), 2134–2156, ✔ https://doi.org/10.1111/1475-6773.12117) łączy SUS/logi/cytaty.
- **Backtest na danych syntetycznych (✔ wykonany; kod: /tmp/claude-0/s/371751407306/scratchpad/final/symulacja_realizm.py):** założenia moje, nie z literatury: n=10, 12 zadań na osobę, prawdziwy współczynnik realizmu 1,35 (ln 0,30), SD efektu osoby 0,25, SD szumu zadania 0,45, szacunki log-normalne wokół 45 min. W 3000 powtórzeniach przedział t dla średniej osobowej pokrył prawdę w **95,2%**, percentylowy bootstrap osób w **90,4%** (węższy: 0,32 vs 0,39 w skali log). Korekta „mediana współczynnika z pierwszych 6 zadań × szacunek" zmniejszyła medianę błędu bezwzględnego tylko o **ok. 2,5%** (19,7 do 19,2 min), bo szum zadaniowy dominuje nad systematycznym niedoszacowaniem. Wniosek: nie oczekuj dużego efektu sugestii; zmieniaj parametry w analizie wrażliwości (SD szumu 0,2–0,6, 6–20 zadań).
- **Dodatkowe, lekkie narzędzia „ekonometryczne":** (a) regresja Mincera–Zarnowitza ln T = a + b ln E (a≠0 oznacza stałe niedoszacowanie, b≠1 niedopasowanie skali; ✗ źródło oryginalne nie weryfikowane) z klastrowaniem przez bootstrap osób; (b) Diebold–Mariano (Diebold, F. X., & Mariano, R. S. (1995). *J. Business & Economic Statistics, 13*(3), 253–263, ✔ https://doi.org/10.1080/07350015.1995.10524599) do porównania E⁰ i E¹ **jako ilustracja** – przy 10×12 zależnych obserwacjach nie nadaje się do wnioskowania; (c) szereg przerywany (✔ Lopez Bernal i in.) na poziomie osoby z fazą A/B; (d) analiza wrażliwości na wykluczenie jednej osoby (leave-one-out) – prosta i uczciwa przy n=10.

### 7.5 Formularz informacji i zgody (szkic, nie porada prawna)
**Badanie:** pilotaż użyteczności aplikacji do planowania zadań. **Prowadzący:** [imię, nazwisko, student IiE UG], promotor [nazwisko]. **Administrator danych:** [uzgodnij z promotorem/IOD UG]. **Cel:** ocena aplikacji, nie Pani/Pana. **Przebieg:** 7 dni korzystania z aplikacji, dwie krótkie ankiety, wywiad ok. 30 min (nagranie za osobną zgodą). **Dane:** aplikacja zapisuje szacunki, czasy i sesje pod losowym kodem; nie zbieramy imienia, e-maila ani danych zdrowotnych. Klucz kod–osoba przechowuje [kto, gdzie] do [data]. Dane są *spseudonimizowane*, nie anonimowe. **Dobrowolność:** udział nie wpływa na studia ani oceny; można wycofać się w każdej chwili i zażądać usunięcia danych do czasu zniszczenia klucza. **Przechowywanie:** nagranie do transkrypcji (maks. [N] dni), JSON do [data]. **Ryzyko/korzyść:** minimalne ryzyko, [brak/rodzaj wynagrodzenia]. **Wyniki:** w pracy dyplomowej, cytaty bez cech identyfikujących. **AI:** [dostawca i jakie dane przekazywane; zob. sekcja 8]. **Prawa:** dostęp, sprostowanie, usunięcie, ograniczenie (art. 15–18 RODO), skarga do Prezesa UODO; kontakt [e-mail], IOD UG [dane]. ☐ Zgoda na udział ☐ Zgoda na nagranie wywiadu ☐ Zgoda na cytowanie. Data, podpis.

### 7.6 Ankiety
Wstępna: rok studiów (zakres), dotychczasowe narzędzia planowania, 2 pozycje o nawykach szacowania, opcjonalnie PPS (mierzy cechę; zgoda autorów polskiej wersji, 4.4). Końcowa: SUS, TAM (3), stan (2), 3 pytania otwarte.

### 7.7 Schemat eksportu JSON (bez danych osobowych)
```json
{
  "schema_version": "1.0",
  "participant_code": "P-7F3K",
  "app_version": "0.9.2",
  "export_created_utc": "2027-01-12T10:00:00Z",
  "consent": {"study_version": "1.0", "consented_utc_day": "2027-01-05"},
  "phase_assignment": "A_then_B",
  "tasks": [
    {"task_id": "t-001", "created_day": 1, "category": "study",
     "estimate_initial_min": 30, "suggestion_min": null,
     "estimate_final_min": 30, "actual_min": 42,
     "completed": true, "estimate_changed_after_suggestion": null}
  ],
  "sessions": [{"day": 1, "start_hour_local": 14, "duration_min": 12, "n_events": 9}],
  "survey_state": [{"day": 2, "overwhelmed_1_5": 3, "planned_done_1_5": 4}]
}
```
Zasady: kod losowy (nie z indeksu ani e-maila), daty jako numer dnia badania (nie data kalendarzowa; ewentualnie tylko godzina lokalna), brak nazw zadań i treści swobodnego tekstu (mogą zawierać dane osobowe) lub przechowywanie ich lokalnie bez eksportu; brak User-Agenta, IP, identyfikatorów urządzeń. Przed publikacją sprawdź unikalność kombinacji (k-anonimowość „na oko" przy n=10 jest iluzoryczna). Plik waliduj JSON Schema; wersjonuj `schema_version`.

### 7.8 Ograniczenia do opisania
Mała próba wygodna (studenci jednego kierunku), brak grupy kontrolnej i randomizacji, krótka faza A; efekt nowości i Hawthorne; kotwica (sugestia to nie nauka); samoopis; autor aplikacji jako badacz (aprobata, potwierdzenie); tłumaczenia kwestionariuszy bez pełnej walidacji; PPS jako cecha; ryzyko reidentyfikacji; brak wniosków przyczynowych; modele z niewiarygodnymi SE przy 10 klastrach (McNeish & Stapleton 2016); kalendarz sesji i egzaminów w tygodniu pilotażu.

### 7.9 Definicje zmiennych w aplikacji
Opis liczb, które aplikacja pokazuje uczestnikowi i eksportuje (stan po etapie 1f). Definicje są w `src/domain` (`stats.ts`, `realism.ts`); zmiana któregokolwiek punktu po starcie pilotażu zmienia znaczenie zmiennej.
1. **Czas faktyczny zadania i minuty skupienia (dwie różne wielkości).** Obie liczą sesje ukończone **i zakończone wcześniej (porzucone) o czasie aktywnym ≥ 1 min** (decyzja autora z etapu 1d); sesje < 1 min są pominięte, a sesje trwające i wstrzymane nie są liczone, dopóki się nie zakończą. Czas aktywny jest obcięty do planowanego (≤ 180 min).
   - `actual_min` zadania: przy zakończeniu sesji jej czas aktywny jest zaokrąglany do 0,1 min (`countedActiveMin`) i dodawany do `actual_min` zadania, a suma jest zaokrąglana ponownie do 0,1 min. Rośnie tylko, gdy sesja jest powiązana z żywym (nieusuniętym) zadaniem.
   - Minuty skupienia w Statystykach: czas aktywny wszystkich sesji liczonych w tygodniu (także bez zadania), sumowany bez zaokrąglania; zaokrąglenie jest dopiero przy wyświetlaniu.
2. **Dzień i tydzień.** Sesja należy do dnia swojego startu w strefie czasowej z ustawień, także gdy kończy się po północy. Tydzień to tydzień ISO (poniedziałek–niedziela). Zmiana strefy przelicza historię w nowej strefie. Bieżący tydzień jest porównywany z tym samym odcinkiem poprzedniego tygodnia, a tydzień miniony z pełnym poprzednim.
3. **Współczynnik realizmu k.** r = czas faktyczny / szacunek końcowy zadania; r poza [0,2; 5] jest odrzucane. k = mediana r z ostatnich 10 ważnych zadań, wymagane co najmniej 3. W sugestii najpierw kategoria, potem wartość globalna. W Statystykach k per kategoria liczone jest tylko z zadań tej kategorii (wiersz „Wszystkie” to k globalne) i nie zależy od wybranego tygodnia; usunięta kategoria nie ma wiersza, ale jej zadania liczą się do „Wszystkie”.
4. **„Trafnie”.** |k − 1| ≤ 0,1 z tolerancją numeryczną EPS = 1e-9 na granicy (np. 1,1 jest jeszcze „trafnie”), oceniane na wartości nieobciętej i niezaokrąglonej. Skala wykresu jest obcięta do [×0,5; ×2] wyłącznie graficznie. Wyświetlany k ma 1 miejsce po przecinku (np. „×1,4”); gdy jedno miejsce dałoby 0,9–1,1, a wartość nie jest „trafnie”, pokazywane są 2 miejsca zaokrąglone od 1 (1,104 → „×1,11”), żeby napis nie zaprzeczał słowu (`formatRatioVerdict`).
5. **Trafność tygodnia i zdanie podsumowania.** Trafność tygodnia = mediana r zadań ukończonych w tym tygodniu ISO (r poza [0,2; 5] odrzucane jak w k), co najmniej 3 zadania, inaczej brak punktu (przerwa na wykresie); wykres obejmuje 8 tygodni kończących się wybranym. Zdanie „Szacunki były bliżej faktycznego czasu” pojawia się, gdy minuty skupienia tygodnia po zaokrągleniu ≠ 0 i mediana |ln r| (min. 3 zadania w obu tygodniach) spadła o co najmniej 10% względem poprzedniego tygodnia (`m_ten · 10 ≤ m_poprz · 9`). Ma pierwszeństwo przed zdaniami o minutach (także „dobry początek”). Gdy minuty po zaokrągleniu = 0, jest zdanie „bez sesji”.
6. **Faza A.** Dotyczy tylko uczestnika zapisanego do badania i po wyrażeniu zgody (dzień badania 1–2). Ukryte są wtedy wszystkie komunikaty o szacunkach: oprócz sugestii także sekcje „Trafność szacunków” i „Współczynnik realizmu” w Statystykach oraz zdanie o szacunkach w podsumowaniu tygodnia. Nie ma komunikatu „ukryte”, ekran jest po prostu krótszy. Widoczne zostają minuty skupienia, sesje, roślina, seria i sugestia długości sesji (§7.2).
7. **`notes.links`.** Eksport badawczy liczy tylko pary: żywa notatka → żywy cel, różny od niej samej (usunięte notatki i linki do nich nie wchodzą; zmiana z etapu 1e, przed startem pilotażu).
8. **Dzień aktywny (jedna definicja).** Seria (Dziś i Statystyki) i „dni z sesją” w podsumowaniu tygodnia liczą ten sam dzień aktywny: dzień z co najmniej jedną sesją liczoną, czyli żywą, `completed` lub `abandoned` (zakończoną wcześniej), o czasie aktywnym ≥ 1 min (`isCountedSession` w `domain/session.ts`), zgodnie z decyzją autora z 1d (Ruling 1). Wzrost rośliny jest osobną regułą: tylko sesje `completed` ≥ 10 min (pkt 9). Seria: dni aktywne z rzędu od dziś (lub od wczoraj), z jednym „wybaczonym” brakującym dniem na tydzień ISO, o ile dzień poprzedni jest aktywny; wybaczony dzień wlicza się do długości. Koszt ujednolicenia: seria w nagłówku Dziś jest łagodniejsza niż w 1c (dzień z samą sesją zakończoną wcześniej ją przedłuża); autor może to cofnąć, zawężając `activeDays` do `completed`.
9. **Roślina i tryb ścisły.** Rośnie za **ukończone** sesje o czasie aktywnym ≥ 10 min; etapy 1–5 przy 0 / 3 / 8 / 15 / 25 punktach wzrostu, etap nigdy nie spada, a dzień bez sesji niczego nie zmienia. Tryb ścisły jest opcjonalny (Ustawienia › Fokus): zakończenie sesji wcześniej (od 1 min) osłabia zdrowie rośliny, a wyłączenie trybu przywraca zdrowie do maksimum.

## 8. Użycie AI przez API (✔✔ treść przeczytana)
Gemini API Additional Terms, https://ai.google.dev/gemini-api/terms (warunki się zmieniają; sprawdź przed użyciem):
- Dla „Unpaid Services" (Google AI Studio, bezpłatny limit Gemini API) Google używa treści i odpowiedzi do ulepszania produktów, a recenzenci mogą je czytać; „Do not submit sensitive, confidential, or personal information to the Unpaid Services".
- „You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom". Aplikacja dla studentów w Polsce nie może więc używać darmowego poziomu.
- **Konsekwencje:** (1) nie wysyłaj do darmowego poziomu treści zadań uczestników; (2) opcje: płatny poziom (podmiot przetwarzający, wpisz w zgodę i uzgodnij z IOD), model lokalny albo AI tylko po stronie badacza na danych syntetycznych (np. scenariusze testowe); (3) jeśli LLM podpowiada szacunki, to dodatkowa zmienna: loguj wersję modelu i prompt, odpowiedzi nie są deterministyczne; (4) teza „AI poprawia szacunki" wymaga grupy lub fazy bez AI, inaczej to demonstracja; (5) opisz użycie AI w pracy i w oświadczeniu z § 6 ust. 4 zarządzenia 79/R/25.
- Literatury o skuteczności LLM w szacowaniu czasu zadań nie weryfikowałem (✗).

## 9. Nadal niepewne
1. Wymagania Wydziału Zarządzania UG co do zgód i szablonu pracy (✗): zapytaj promotora.
2. Treść polskiego SUS i zgoda autorów polskiej PPS (✗); normy ISO 29148 i 25010 (nazwy cech) oraz UML/OMG (✗).
3. Pytania do Ciebie: czy aplikacja zapisze E⁰, S, E¹ i fazę A bez sugestii? Czy LLM będzie w aplikacji, i czy użytkownicy wpiszą swobodny tekst?
