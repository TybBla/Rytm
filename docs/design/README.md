# Design Rytm

Wybrany kierunek (etap 0): **wariant 2 „Ogród o świcie”**, czyli dopracowana wersja „A — Spokój”. Canvas ze wszystkimi wariantami: https://claude.ai/artifact/Vqi6LYMH5LHszUkh28BCh7 (strona „Runda 2”). Pliki wybranych ekranów są w `docs/mockups/wybrany/`.

## Zasady
- Jedna pełna, zielona plama na ekran: blok „Teraz” na Dziś, całe tło Fokusu, wyróżniony słupek w Statystykach. Reszta leży na papierze, bez kart z ramkami.
- Papier ma delikatne ziarno (SVG `feTurbulence` fractalNoise, 2 oktawy, krycie 0,09–0,10, `mix-blend-mode: multiply`).
- Asymetryczne zaokrąglenia: jeden róg (dolny lewy) mniej zaokrąglony (`rounded-field`, `rounded-button`, `rounded-tab`).
- Fraunces (miękki, `SOFT 100`) na nagłówki i duże liczby, Figtree na resztę. Godziny i liczby z `tabular-nums`.
- „Następne” to kropkowana ścieżka z kropkami w kolorach kategorii. „Dodaj zadanie” jest ostatnim przystankiem na ścieżce, bez pływającego przycisku.
- Kontrast tekstu ≥ 4,5:1. Glina `clay` służy tylko do grafiki, a tekst w tym kolorze ma `clay-text`.
- Dotyk ≥ 44 px (przycisk główny 48, przyciski Fokusu 52). Pasek kart: 72 px, 5 kolumn, linia u góry.
- Odstępy: ekran 18 px u góry i 20 px po bokach (Fokus 26/24/22), pole „Teraz” 18×20, rytm pionowy 4–28 px, wiersz listy min. 46 px.

## Roślina
5 etapów, progi jak w domenie (`STAGE_THRESHOLDS` = 0, 3, 8, 15, 25 sesji): Kiełek, Pierwsze liście, Młoda roślina, Krzew, Kwitnie. Do tego stan „Zaniedbana” (tylko tryb ścisły): przygaszona, opadające liście, bez dramatyzmu.
- Kolory na papierze: łodyga #3F5A44, liście #6F8F6C/#55735A, żyłka #A9BEA3, rant doniczki #C27650, doniczka #A65C36.
- Kolory na polu: łodyga #2F4535, liście #93AF8E/#B7CAAE, żyłka #55735A.
- Kwiaty: płatki #D9895F, środek #F3DDAE.
- Zaniedbana: łodyga #6F7564, liście #A4A98E/#8F977E.

## Tokeny
Źródłem prawdy jest `src/styles/theme.css` (blok `@theme` dla Tailwind 4, wartości z finałowych makiet rundy 8). `docs/design/theme.css` jest tylko wskaźnikiem. Rozmiary tekstu mnoży `--text-scale` (`html[data-text-scale]`: 1 / 1,125 / 1,25). Ciemny motyw powstanie później na bazie tych tokenów. Kolory rysunku rośliny (`PlantRing`) to tokeny `--color-plant-*` w tym samym pliku; w komponentach tylko przez klasy (`fill-plant-*`, `stroke-*`), bez wartości hex.

## Zasady z rund 3–8
Rozmiary i kolory z rund 3–8 nadpisują wartości z sekcji „Zasady” powyżej tam, gdzie się różnią.
- Tekst podstawowy 16 px, minimum 13 px (przy skali normalnej).
- Bloki „Następne” to białe karty (`surface`, linia `hairline`) z plakietką godziny w kolorze `cat-*-text`; tekst kategorii w kolorach `cat-*-text` (układ końcowy: sekcja „Ekran Dziś” niżej).
- „Dodaj zadanie” to przerywany kafelek pod blokami.
- Pływający pasek kart (tło `surface`, `rounded-nav`) z etykietami zawsze widocznymi.
- Pierścień wzrostu rośliny z podpisem „Etap N z 5”.
- Obok dużego „Start fokusu” mały link „Zmień czas”.
- Przełącznik Dziś | Tydzień jako pigułka, po lewej; nagłówek wariant 1: roślina z pierścieniem pięciu pasków po prawej, data jednym wierszem (Fraunces) pod spodem.

Canvas: https://claude.ai/artifact/Vqi6LYMH5LHszUkh28BCh7 (strona „Runda 8”).

## Ekran Dziś — układ końcowy (wybór autora)
Wariant 1 z blokami zadań z wariantu 2: pigułka Dziś|Tydzień po lewej, roślina z pierścieniem pięciu pasków i podpisem „Etap N z 5 / N dni z rzędu” po prawej; bloki zadań to białe karty (`bg-surface`, linia `hairline`) z wypełnioną plakietką godziny w kolorze tekstu kategorii (`--color-cat-*-text`, tekst `on-field`; kontrast ≥ 6:1, test w `src/styles/theme.test.ts`). Zadanie bez godziny / zrobione: plakietka `bg-sunk`. Makieta: `docs/mockups/dzis-wariant1.png` (390 px).
