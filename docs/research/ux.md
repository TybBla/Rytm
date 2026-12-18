# UX/UI dla PWA studenta: planer, skupienie, notatki, roślina/pet (local-first)
Data weryfikacji: 2026-12-17. Legenda: ✔ = otworzyłem źródło pierwotne i widziałem fakt; ✗ = nie zweryfikowano (nie cytować bez sprawdzenia). Bez Wikipedii. Cytaty z W3C, NN/g i Apple są dosłowne (angielski).

## 0. Co się nie udało (uczciwie)
- m3.material.io: strony ładują się tylko JS-em (curl zwraca pustą powłokę, WebFetch nie rozwiązuje hosta). Wytyczne Material 3 = ✗. Jedyne ✔: dokument w repo material-web potwierdza, że M3 buduje schemat z "five key colors" i osobnych palet light/dark.
- EUR-Lex (dyrektywa 2019/882) i ISAP: blokada antybotowa (HTTP 202 / Incapsula). Tekst dyrektywy i ustawy = ✗. Zakres PAD potwierdziłem na gov.pl (✔).
- NN/g "timer UI": strona nie istnieje pod zgadywanym URL (404). Nie cytuję artykułu o timerach.
- Progi SUS Bangor 2009 (OK/Good/Excellent): oba PDF-y z JUS dają 404, więc liczby ✗. Faulkner 2003: rekord ✔, wyniki (liczby) ✗.
- Tiimo i Goblin.tools: potwierdzone tylko opisy funkcji ze stron głównych, nie skuteczność.

## 1. Zweryfikowane wytyczne

### 1.1 WCAG 2.2 (W3C Understanding, otwarte 2026-12-17) ✔
| SC | Cytat | Wniosek dla aplikacji |
|---|---|---|
| 2.2.1 Timing Adjustable (A) | "For each time limit that is set by the content, at least one of the following is true: Turn off... Adjust... over a wide range that is at least ten times the length of the default setting; or Extend: The user is warned before time expires and given at least 20 seconds to extend the time limit with a simple action... at least ten times" | Timer skupienia startowany przez użytkownika to jego narzędzie, ale stosujemy zasadę i tak: regulowany czas (np. 1-120 min, to więcej niż 10x domyślnych 25), "+5 min" jednym dotknięciem, pauza, zero automatycznego kasowania pracy po upływie czasu. |
| 2.2.2 Pause, Stop, Hide (A) | "any moving, blinking or scrolling information that (1) starts automatically, (2) lasts more than five seconds, and (3) is presented in parallel with other content, there is a mechanism for the user to pause, stop, or hide it". Uzasadnienie W3C: "Some people with cognitive disabilities and attention deficits are distracted by continuous movement." | Idle-animacja rośliny/peta musi dać się wyłączyć (przełącznik "Spokojny widok"); w trybie skupienia domyślnie statyczna. To bezpośrednio dotyczy ADHD. |
| 2.3.3 Animation from Interactions (AAA) | "Motion animation triggered by interaction can be disabled, unless the animation is essential" | AAA, ale tanie: `prefers-reduced-motion` + ustawienie w aplikacji. |
| 2.5.8 Target Size Minimum (AA) | "The size of the target for pointer inputs is at least 24 by 24 CSS pixels" (wyjątek: odstępy) | Minimum prawne 24 px; projektujemy 44 px (patrz Apple niżej) dla palców i pośpiechu. |
| 1.4.3 Contrast Minimum (AA) | "contrast ratio of at least 4.5:1" (tekst duży 3:1) | Cały tekst, w obu motywach (tabela w pkt 3.2). |
| 1.4.11 Non-text Contrast (AA) | "contrast ratio of at least 3:1 against adjacent color(s)" dla składników UI i grafik niosących informację | Obramowania pól, ikony, pierścień postępu, focus ring. |

### 1.2 Prawo ✔/✗
- gov.pl (Polski Akt o Dostępności, ost. modyfikacja 14.08.2025) ✔: "Od 28 czerwca 2025 r. podmioty gospodarcze powinny zapewniać dostępność cyfrową. Wynika to z przepisów Ustawy z 26 kwietnia 2024 r." ... "PAD wprowadził do polskiego porządku prawnego Dyrektywę ... zwaną Europejskim Aktem o Dostępności (EAA)". Wyłączenie: "PAD nie stosuje się do usług, które oferuje lub świadczy mikroprzedsiębiorca". Usługi handlu elektronicznego = usługi "na odległość ... na indywidualne żądanie konsumenta w celu zawarcia umowy".
- Wniosek (interpretacja, nie prawo): darmowa aplikacja studencka bez zawierania umów/płatności i tworzona jako projekt zaliczeniowy raczej nie jest e-handlem, a autor może być mikroprzedsiębiorcą/osobą fizyczną. Mimo to WCAG 2.2 AA przyjmujemy jako cel jakościowy. Jeśli uczelnia publikuje aplikację jako własną, może wejść ustawa o dostępności cyfrowej podmiotów publicznych (2019): ✗ (ISAP zablokowany). Tekst dyrektywy 2019/882: ✗.

### 1.3 Nielsen Norman Group (otwarte, daty z metadanych strony) ✔
- **Progressive Disclosure** (Nielsen, 3-4.12.2006, nngroup.com/articles/progressive-disclosure/): "Progressive disclosure defers advanced or rarely used features to a secondary screen, making applications easier to learn and less error-prone." Wniosek: ekran "Dziś" pokazuje jedną rzecz; zaawansowane (tagi, powtarzanie, statystyki szczegółowe) za "Więcej".
- **Mobile-App Onboarding** (21.06.2020, /articles/mobile-app-onboarding/): "Onboarding is the process of getting users familiar with a new interface"; sekcja "Skip Onboarding Whenever Possible": "Higher interaction cost. Onboarding flows require user attention and effort. Even if users decide to skip..." oraz "Memory strain". Wniosek: bez karuzeli; nauka w kontekście (empty states), jedno opcjonalne pytanie startowe.
- **Designing Empty States in Complex Applications** (19.09.2021, /articles/empty-state-interface-design/): "Empty states provide opportunities for designers to communicate system status, increase learnability of the system, and deliver direct pathways for key tasks." Trzy sekcje: system status, learning cues, direct pathways. Wniosek: każdy pusty ekran = 1 zdanie + 1 przycisk.
- **Five Mistakes in Designing Mobile Push Notifications** (18.11.2018, /articles/push-notification/): "Provide value to users before asking them to receive your app's notifications; tell them what the notifications will be about. Don't send notifications in bursts; make it easy to turn them off." Podaje 56 powiadomień/dzień (Pielot 2018). Wniosek: prośba o zgodę dopiero po pierwszym użyciu przypomnienia.
- **3 Design Considerations for Effective Mobile-App Permission Requests** (28.04.2019, /articles/permission-requests/): "Consider the content and timing of these requests, avoid dark patterns, and enable users to reverse their decision." Wniosek: pre-prompt własny (ekran wyjaśniający) przed systemowym i odwracalność w Ustawieniach.
- **Why You Only Need to Test with 5 Users** (Nielsen, 19.03.2000, /articles/why-you-only-need-to-test-with-5-users/): "The best results come from testing no more than 5 users and running as many small tests as you can afford." Zawiera L = 31% (średnia część problemów znajdowana przez jednego użytkownika) i "85%" po 5 użytkownikach; zaleca też więcej użytkowników dla odrębnych grup. Wniosek: testy po 5 osób w 3 iteracjach.
- **10 Usability Heuristics** (1994, aktualizowane, /articles/ten-usability-heuristics/): m.in. "Visibility of System Status: The design should always keep users informed about what is going on, through appropriate feedback within a reasonable amount of time"; także User Control and Freedom, Error Prevention, Aesthetic and Minimalist Design. Podstawa przeglądu eksperckiego.

### 1.4 Apple HIG (JSON strony developer.apple.com, ✔)
- Accessibility: kontrast tekstu "Up to 17 pts: 4.5:1; 18 pts: 3:1; Bold: 3:1"; domyślna kontrolka iOS "44x44 pt", minimalna "28x28 pt"; "Use recommended defaults for custom type sizes" (iOS: 17 pt domyślnie, 11 pt minimum); wsparcie Dynamic Type.
- Color: "Avoid relying solely on color to differentiate between objects, indicate interactivity, or communicate essential information."
- Motion: "Make motion optional. Not everyone can or wants to experience the motion in your app or game, so it's essential to avoid using it as the only way to communicate important information."
- Notifications: "Avoid sending multiple notifications for the same thing, even if someone hasn't responded." oraz "Avoid sending a notification that tells people to perform specific tasks within your app." oraz "Make sure badging isn't the only method you use to communicate essential information."
- Material Design 3: ✗ (patrz pkt 0). Znana z pamięci reguła 48 dp = nie cytować.

### 1.5 Metody pomiaru, rekordy Crossref ✔
| Źródło | Rekord (Crossref/OpenAlex) | Uwaga |
|---|---|---|
| Brooke (1996) SUS | Rozdział "SUS: A 'Quick and Dirty' Usability Scale", DOI 10.1201/9781498710411-35, data w Crossref 1996-06-11 (wydanie książkowe Usability Evaluation in Industry) | ✔ rekord; autorstwo z pamięci ✗ (Crossref nie zwrócił autora w wynikach wyszukiwania) |
| Bangor, Kortum, Miller (2008) | Int. J. Human-Computer Interaction 24(6):574-594, DOI 10.1080/10447310802205776 | ✔ |
| Lewis (2018) | "The System Usability Scale: Past, Present, and Future", IJHCI, DOI 10.1080/10447318.2018.1455307. Abstrakt: "SUS is the most widely used standardized questionnaire for the assessment of perceived usability... quick but not 'dirty'" | ✔ |
| Lewis & Sauro (2009) | "The Factor Structure of the System Usability Scale", LNCS, DOI 10.1007/978-3-642-02806-9_12 | ✔ rekord |
| Schrepp, Hinderks, Thomaschewski (2017) UEQ-S | IJIMAI 4(6):103-108, DOI 10.9781/ijimai.2017.09.001 | ✔ |
| Hinderks i in. (2018) | Benchmark UEQ-S, WEBIST, s. 373-377, DOI 10.5220/0007188303730377 | ✔ |
| Laugwitz, Held, Schrepp (2008) | UEQ, LNCS, s. 63-76, DOI 10.1007/978-3-540-89350-9_6 | ✔ |
| ueq-online.org | Skale: Attractiveness, Perspicuity, Efficiency, Dependability, Stimulation, Novelty; "Available in more than 30 languages" | ✔ |
| Hart & Staveland (1988) NASA-TLX | "Development of NASA-TLX", Advances in Psychology, s. 139-183, DOI 10.1016/S0166-4115(08)62386-9 (poprzedni agent: ta DOI jest poprawna) | ✔ |
| Hart (2006) | "NASA-TLX: 20 Years Later", HFES Proc., DOI 10.1177/154193120605000909 | ✔ |
| Nielsen & Landauer (1993) | CHI '93, s. 206-213, DOI 10.1145/169059.169166. "detection of usability problems... modeled as a Poisson process... maximum benefit/cost ratio at four" | ✔ |
| Virzi (1992) | Human Factors, DOI 10.1177/001872089203400407. "80% of the usability problems are detected with four or five subjects... the most severe usability problems are likely to have been detected in the first few subjects" | ✔ |
| Faulkner (2003) | Behav. Res. Methods 35(3):379-383, DOI 10.3758/BF03195514, "Beyond the five-user assumption" | ✔ rekord, ✗ liczby |
Wniosek metodologiczny: n=5 per iteracja do znalezienia błędów (Virzi, Nielsen); SUS/UEQ-S do liczby (są niepewne przy małym n, więc raportować jako opis, nie istotność). Cel SUS >= 68 (średnia z literatury, ✗ nie weryfikowane w tym przebiegu) i raportować, której krzywej używasz.

### 1.6 ADHD, uwaga, powiadomienia
- Spiel, Hornecker, Williams i in. (CHI 2022) ✔, DOI 10.1145/3491102.3517592: przegląd technologii dla ADHD: "technologies are largely used to 'mitigate' the experiences of ADHD which are perceived as disruptive to neurotypical standards"; "little HCI research in the area invites this population to c[ontribute]". Wniosek: nie "naprawiać" użytkownika; dawać kontrolę, zapraszać osoby neuroróżnorodne do testów. Brak dowodów skuteczności konkretnych wzorców, więc ADHD-friendly = hipotezy do przetestowania.
- Mark, Gudith, Klocke (CHI 2008) ✔, DOI 10.1145/1357054.1357072: osoby przerywane "compensate for interruptions by working faster, but this comes at a price: experiencing more stress, higher frustration, time pressure and effort". Wniosek: tryb skupienia nie wysyła nic w trakcie sesji.
- Weiser & Brown, "The Coming Age of Calm Technology" (1996/1997) ✔ (calmtech.com): "Calm technology engages both the center and the periphery of our attention, and in fact moves back and forth between the two." oraz "Information technology is more often the enemy of calm." Rekord Crossref: rozdział w Beyond Calculation, 1997, DOI 10.1007/978-1-4612-0685-9_6 (wersja 1996 ✔ na calmtech.com). Wniosek: roślina jako peryferyjny wskaźnik stanu, nie źródło alertów.
- Pielot, Church, de Oliveira (2014) ✔ DOI 10.1145/2628363.2628364: "63.5 notifications on average per day... increase in negative emotions". Pielot i in. "Dismissed!" (2018) ✔ DOI 10.1145/3229434.3229445: mediana 56 powiadomień/dzień, konwersja poza komunikatorami ca. 15-25%. Mehrotra i in. (UbiComp 2015) ✔ DOI 10.1145/2750858.2807544: odbiór zależy od treści, nadawcy i kontekstu. Pielot i in. (2017) ✔ DOI 10.1145/3130956: 337 użytkowników, opis "opportune moments". Mehrotra "My Phone and Me" (2016): ✗ (nie znalazłem rekordu).
- Tiimo ✔ (tiimoapp.com, opisy): "Watch time pass with a countdown that keeps you anchored", "Turn your schedule into a visual timeline", "Choose colors, icons, and layouts that reflect how you work best", widgety "See what is next without opening the app". Goblin.tools ✔: "small, simple tools, for when things feel too big or complicated": Magic ToDo (rozbij zadanie), Taskmaster ("Focus on one task at a time"), Estimator (szacowanie czasu), Compiler (braindump w akcje). To wzorce funkcji, nie dowody.

## 2. Proponowana lista funkcji (priorytet wg źródeł)
**Must (MVP)**
1. Ekran "Dziś": 1 aktualny blok + 2 następne; oś dnia (wzór Tiimo ✔); progressive disclosure (NN ✔).
2. Szybkie dodawanie zadania (jedno pole, bez obowiązkowych pól); szacowany czas opcjonalny.
3. Timer skupienia: start 1 dotknięciem, pauza, +5 min, regulowany czas, bez kary za przerwanie (WCAG 2.2.1, Mark 2008).
4. Notatki z linkami `[[...]]` i backlinki; wyszukiwanie lokalne.
5. Local-first: dane na urządzeniu, eksport/import JSON, działanie offline.
6. Roślina/pet: rośnie za ukończone sesje, brak degradacji/śmierci (pkt 4).
7. Dostępność: kontrast AA, cele 44 px, klawiatura, focus, reduced-motion, tryb ciemny.
8. Stany puste z jednym CTA (NN empty states ✔); onboarding <= 1 ekran (NN ✔).
**Should**
9. Rozbijanie zadania na kroki ręcznie (szablony), wzór Magic ToDo.
10. Powiadomienia opt-in: 1 przypomnienie na blok, bez serii; pre-prompt zgody (NN push ✔, NN permission ✔, HIG ✔).
11. Statystyki tygodnia: minuty skupienia, ukończone bloki; bez rankingów; tylko pozytywne ramowanie.
12. Widok tygodnia i terminy zaliczeń/egzaminów (kontekst studenta).
13. Ankiety badawcze w aplikacji: SUS po tygodniu, UEQ-S, NASA-TLX po zadaniu (na potrzeby pracy/testów).
**Could**
14. AI przez API (Gemini, tryb BYOK): "Rozbij zadanie", "Zamień brain-dump na plan", szacunek czasu. Uwagi: opt-in, klucz użytkownika trzymany lokalnie (nie w repo ani w bundlu), pokazać dokładnie co jest wysyłane, działa bez AI, edytowalny wynik. Aktualne limity darmowego tieru ✗ (nie sprawdzano); klucz w przeglądarce jest narażony (XSS), więc ewentualnie lekki proxy. Wzór: Goblin.tools ✔.
15. Widget/skrót (App Shortcuts, manifest `shortcuts`), synchronizacja przez plik/zewnętrzny backend, skiny peta, sesje współdzielone (body doubling).

## 3. Opis wyglądu

### 3.1 Układ i siatka
- Mobile-first, kolumna 1 do 600 px, 2 kolumny (lista + szczegóły) od 840 px. Siatka 4 pt (odstępy 4/8/12/16/24/32/48); marginesy ekranu 16 px (mobile), 24 px (tablet).
- Dolna nawigacja 4 pozycje: Dziś, Plan, Notatki, Ja (roślina + statystyki). Zawsze etykieta tekstowa obok ikony (HIG: nie polegaj tylko na symbolu/kolorze ✔). Pasek 56 px, cele 48x48 px, w rozciągniętych kafelkach.
- "Dziś": nagłówek z datą i jednym zdaniem stanu ("Zostały 3 bloki"), karta bieżącego bloku (duży przycisk Start), lista następnych, pływający przycisk "+" (56 px) w zasięgu kciuka. Roślina jako mała (48-64 px) ikona w nagłówku, nie na środku.
- Karty: promień 16 px, bez cieni w dark mode (podniesienie przez jaśniejsze tło), cień rozproszony 0 1 3 rgba(0,0,0,.12) w light.

### 3.2 Kolory i kontrasty (policzone: WCAG relative luminance)
Light (tło `#FBF8F3`, powierzchnia `#FFFFFF`):
| Rola | Kolor | Kontrast | Norma |
|---|---|---|---|
| Tekst główny `#1F2430` na tle | | 14.65:1 (na białym 15.52) | >= 4.5 ✔ |
| Tekst pomocniczy `#5B6170` | | 5.85:1 (na białym 6.20) | >= 4.5 ✔ |
| Primary (sage) `#2A6B59`, tekst/link na tle | | 5.92:1 | >= 4.5 ✔ |
| Biały na primary (przycisk) | | 6.28:1 | >= 4.5 ✔ |
| Akcent terakota `#A84B1D` (tekst) | | 5.37:1 | >= 4.5 ✔ |
| Obramowania/ikony `#7D8493` | | 3.54:1 | >= 3 (1.4.11) ✔ |
| Focus ring `#1A56DB` (2 px + 2 px offset) | | 5.83:1 | >= 3 ✔ |
| Błąd `#B3261E` / ostrzeżenie `#8A5A00` | | 6.17 / 5.59:1 | >= 4.5 ✔ |
| `#17392F` na kontenerze `#CFE8DE` | | 9.77:1 | ✔ |
| Zieleń grafiki rośliny `#4E9A6B` | | 3.22:1 | grafika >= 3 ✔ (nie dla tekstu) |

Dark (tło `#14171C`, powierzchnia `#1D2128`, nie czysta czerń, mniej "halo" przy astygmatyzmie):
| Rola | Kolor | Kontrast |
|---|---|---|
| Tekst główny `#E8EAF0` | | 14.93:1 (na powierzchni 13.43) |
| Tekst pomocniczy `#A7ADBB` | | 7.99:1 (na powierzchni 7.18) |
| Primary `#7CC7B0` | | 9.11:1; tekst `#0E1A16` na primary 9.04:1 |
| Akcent `#F0A27A` | | 8.69:1 |
| Obramowania `#6B7280` | | 3.72:1 |
| Focus `#8AB4FF` | | 8.60:1 |
| Błąd `#F2B8B5` / ostrzeżenie `#E8C16A` | | 10.52 / 10.49:1 |
| Roślina `#6FBF8B` | | 8.13:1 |
Tryb skupienia (zawsze ciemny, nieuzależniony od motywu): tło `#23283A`, tekst `#E9ECF2` = 12.36:1. Zasada: stan nigdy tylko kolorem (ikona + tekst, HIG ✔). Bez czerwonego "przeterminowane"; używać neutralnego "Do przeniesienia".

### 3.3 Typografia
- Czcionka systemowa (`system-ui`) = zero ładowania, wsparcie Dynamic Type/skali przeglądarki; opcjonalnie jedna sans o wysokiej czytelności (np. Atkinson Hyperlegible, ✗ licencja/cechy nie weryfikowane). Rozmiary w `rem`, bazowy 17 px (HIG iOS domyślnie 17 pt ✔, minimum 11 pt ✔; nie schodzić poniżej 14 px).
- Skala: 14 / 17 / 20 / 24 / 32 (timer 56-72 px, cyfry tabelaryczne `font-variant-numeric: tabular-nums`). Interlinia 1.5 dla treści, 1.25 dla nagłówków; długość linii 60-75 znaków; wyrównanie do lewej; brak WIELKICH LITER w długich tekstach.
- Układ musi znieść 200% powiększenia tekstu bez utraty treści (HIG: Dynamic Type ✔).

### 3.4 Mikrointerakcje
- Czas: 150-200 ms potwierdzenia, 250-300 ms przejścia; easing ease-out; bez odbijania i migotania. Wszystkie za `@media (prefers-reduced-motion: reduce)` => zamiana na zanik (opacity) lub brak; ustawienie w aplikacji ma pierwszeństwo.
- Odhaczenie zadania: ptaszek rysowany 200 ms + delikatna wibracja (opcjonalna), zadanie wsuwa się do "Zrobione" z cofnięciem 5 s (NN User Control ✔).
- Roślina: urośnięcie po ukończonej sesji jedną animacją 1 s; poza tym statyczna; przełącznik "Spokojny widok" (WCAG 2.2.2 ✔).
- Timer: pierścień postępu + liczba; koniec sesji = łagodny dzwonek 1x (można wyciszyć) + komunikat w UI, bez migania; ostrzeżenie "zostało 1 min" dyskretne (WCAG 2.2.1 Extend ✔).
- Haptyka tylko tam, gdzie ma znaczenie (start/koniec), zawsze wyłączalna.

### 3.5 Tryb skupienia
- Pełny ekran, jedna rzecz: nazwa zadania, duży timer, 3 przyciski (Pauza, +5 min, Zakończ). Reszta nawigacji ukryta. Bez powiadomień, bez licznika serii, bez roślin w ruchu (Mark 2008 ✔, Weiser ✔).
- Opcja "Zapisz myśl" (pole szybkiej notatki, "parking lot" na rozpraszacze) bez wychodzenia z sesji.
- Wake Lock API opcjonalnie, gdy dostępne (✗ nie weryfikowane); timer liczony od znacznika czasu (nie `setInterval`), by przetrwał uśpienie karty.
- Przerwa: sugerowana, nigdy wymuszona; "Kontynuuj bez przerwy" równie widoczne jak "Przerwa".
- Przerwana sesja zapisuje się jako częściowa i też liczy się roślinie (bez kary).

### 3.6 Stany puste
Wzór (NN ✔): 1) co to jest (1 zdanie), 2) dlaczego puste, 3) jeden przycisk. Przykłady:
- Dziś: "Dzień jest pusty. Zaplanuj pierwszy blok na 25 minut." [Dodaj blok]
- Notatki: "Notatki łączysz linkami [[tak]]. Zacznij od jednej." [Nowa notatka]
- Statystyki: "Pierwsza sesja pojawi się tu jako słupek." (bez zawstydzania zerem)
- Roślina: "To nasionko. Rośnie, gdy skupisz się na zadaniu."
Ilustracje proste, o małym kontraście tła, bez animacji.

### 3.7 Dark mode
- Domyślnie zgodnie z `prefers-color-scheme`, ręczny przełącznik 3-stanowy (Jasny / Ciemny / Auto) i `color-scheme` w CSS; `<meta name="theme-color">` per motyw.
- Powierzchnie rozjaśniane zamiast cieni (M3 podobne podejście ✗ nie weryfikowane na m3.material.io; z dokumentu material-web ✔ tylko: osobne palety light/dark z tych samych kolorów kluczowych).
- Pełne wartości z pkt 3.2; obrazki/ikony SVG z `currentColor`, by nie dublować zasobów.

### 3.8 Zasady ADHD-friendly (hipotezy, do testów)
1. Jedna rzecz naraz (ekran "Teraz"), reszta za rozwinięciem (NN progressive disclosure ✔).
2. Niski koszt startu: ≤ 2 dotknięcia do rozpoczęcia sesji; zadanie bez wymaganych pól.
3. Czas widoczny, nie abstrakcyjny: oś dnia i odliczanie (wzór Tiimo ✔), szacowanie czasu (Goblin Estimator ✔).
4. Rozbijanie dużych zadań na kroki (Goblin Magic ToDo ✔).
5. Brak kar: bez serii, które się "tracą", bez umierającej rośliny, bez czerwonych liczników zaległości.
6. Mało bodźców: brak autoodtwarzania, dźwięki domyślnie ciche, ruch wyłączalny (WCAG 2.2.2 ✔).
7. Powiadomienia rzadkie, grupowane, kontrolowane przez użytkownika (NN ✔, HIG ✔, Pielot ✔).
8. Elastyczność: edycja czasu bloku w trakcie, "przesuń na jutro" 1 dotknięciem.
9. Współtworzenie: testować z osobami z ADHD i nie zakładać deficytowego ujęcia (Spiel 2022 ✔).

## 4. Wzorce do uniknięcia
- Serie (streaks) z utratą postępu, umierający pet, poczucie winy ("Twoja roślina więdnie!"). Brak źródła skuteczności; sprzeczne z HIG/NN o niewymuszaniu i z Weiserem (technologia jako wróg spokoju ✔).
- Powiadomienia seryjne, ponawianie "bo nie odpowiedział" (HIG ✔: "Avoid sending multiple notifications for the same thing"), push proszący o konkretne zadanie w aplikacji (HIG ✔), zgoda na push przy pierwszym uruchomieniu (NN ✔).
- Wieloekranowy onboarding i modalne tutoriale (NN ✔: interaction cost, memory strain).
- Ciągła animacja rośliny, konfetti przy każdej akcji, migotanie (WCAG 2.2.2 ✔, 2.3.3 ✔, HIG ✔).
- Informacja tylko kolorem (HIG ✔, WCAG 1.4.1: ✗ nie otwierane).
- Cele < 44 px lub gęste listy z małymi checkboxami (WCAG 2.5.8 ✔, HIG ✔).
- Czysta czerń/biel o maksymalnym kontraście wszędzie, szary tekst < 4.5:1 (WCAG 1.4.3 ✔).
- Timer, który kasuje lub liczy "porażkę" po opuszczeniu karty; automatyczny koniec bez możliwości przedłużenia (WCAG 2.2.1 ✔, Mark 2008 ✔).
- Zbyt wiele zakładek i ustawień na starcie (NN progressive disclosure ✔); ukryte ustawienia prywatności.
- Dark patterns przy zgodach, brak cofnięcia zgody (NN permission ✔).
- AI "domyślnie włączone", wysyłanie notatek bez wiedzy użytkownika (zasada projektowa, brak źródła do cytowania; prywatność ma znaczenie przy local-first).
- Rankingi i porównania ze znajomymi jako domyślne; wskaźniki zawstydzające ("0 minut!").
- Poleganie na rzeczach niezweryfikowanych: konkretnych progach SUS z pamięci, wytycznych M3 (✗).

## 5. Sugerowany plan walidacji
1. Przegląd ekspercki wg 10 heurystyk NN ✔ + lista WCAG 2.2 AA (kontrola kontrastów, 2.2.1, 2.2.2, 2.5.8).
2. Trzy rundy testów po 5 osób (Virzi ✔, Nielsen ✔), w tym 2-3 osoby z ADHD; zadania: zaplanować dzień, odbyć sesję, dodać notatkę z linkiem.
3. Po tygodniu użycia: SUS (Lewis 2018 ✔ jako uzasadnienie) + UEQ-S (ueq-online ✔), NASA-TLX po zaplanowaniu dnia (Hart 1988 ✔). Opisowo, bez testów istotności przy n~15.
4. Metryki techniczne: Lighthouse a11y, axe, test z VoiceOver/TalkBack, zoom 200%, reduced-motion.
