# Lista kontrolna testów ręcznych

## Fokus (1d)

### iPhone (PWA dodana do ekranu głównego)
- [ ] Start sesji, zablokowanie ekranu, powrót po czasie dłuższym niż sesja: sesja jest zakończona, widać podsumowanie, a czas „Faktycznie” zgadza się z planem.
- [ ] Wake Lock: ekran nie gaśnie w trakcie biegnącej sesji (iOS ≥ 18.4); po pauzie gaśnie normalnie.
- [ ] W karcie Safari (bez dodania do ekranu głównego) Ustawienia › Fokus pokazują wskazówkę o braku powiadomień, bez błędów.

### Android (Chrome)
- [ ] Start krótkiej sesji, zablokowanie ekranu: na koniec przychodzi jedno powiadomienie i dźwięk; nic w trakcie sesji.
- [ ] Kliknięcie powiadomienia otwiera Rytm na `/fokus`; gdy okno było na innym ekranie, od razu na podsumowaniu tej sesji.
- [ ] Desktop, dwie karty Rytmu, sesja w jednej: przeładowanie karty sesji → pytanie „Wznów / Zakończ” w przeładowanej karcie, druga pokazuje „Sesja trwa w innej karcie”.
- [ ] Odmowa zgody: aplikacja działa dalej, bez komunikatu błędu; dźwięk i widok sesji bez zmian.

## Notatki (1e)

### iPhone (PWA dodana do ekranu głównego)
- [ ] Pasek formatowania przykleja się nad klawiaturą (`visualViewport`), nie zasłania kursora ani ostatniej linii; po schowaniu klawiatury wraca na dół.
- [ ] Zaznaczenie słowa pokazuje pływający pasek w całości na ekranie (także przy krawędzi i pod klawiaturą).
- [ ] Przełączenie aplikacji w trakcie pisania i powrót: cały tekst jest, ewentualnie z toastem „Przywrócono niezapisane zmiany”.
- [ ] Menu „⋯” › „Drukuj / PDF”: otwiera się systemowe okno druku, a „Zapisz do PDF” daje czytelny dokument bez paska „Drukuj/Wróć”.
- [ ] Menu „⋯” › „Pobierz Markdown/HTML”: plik zapisuje się (Pliki / okno udostępniania), nazwa i treść są poprawne.

### Android (Chrome, Gboard)
- [ ] Pasek formatowania przykleja się nad klawiaturą Gboard (`visualViewport`), nie zasłania kursora; po schowaniu klawiatury wraca na dół, a przyciski są ≥ 44 px.
- [ ] Pisanie z autokorektą i podpowiedziami: autozapis w trakcie słowa nie przerywa słowa i nie przeskakuje kursor; Cofnij po zapisie cofa ostatnią zmianę.
- [ ] Wklejka z Dokumentów Google i ze strony WWW: zostaje tekst z podstawowym formatowaniem, bez obrazków, kolorów i niebezpiecznych linków.
- [ ] Dwie karty tej samej notatki: druga pokazuje odczyt na żywo i „Edytuj tutaj”; po przejęciu nic nie ginie.

### Przeglądarki: WebKit i Firefox (komputer i telefon)
- [ ] Przejścia zakładek (View Transition) i przesuwanie palcem między zakładkami: płynne, bez migotania; w przeglądarkach bez View Transition zakładka zmienia się od razu.
- [ ] Podczas przejścia widokowego `pointer-events: none` nie blokuje klików po jego zakończeniu (przycisk w nowej zakładce reaguje od razu).
- [ ] `transform` na `<main>` w trakcie przesuwania nie przesuwa elementów `position: fixed` (pasek nawigacji, pasek formatowania, toasty) i nie zostaje po puszczeniu palca.
- [ ] Przesuwanie nie działa w edytorze, w dialogach, w trakcie sesji Fokus i na `/notatki/:id`; pionowe przewijanie i pasek dni tygodnia działają normalnie.
- [ ] Wyszukiwarka `[[` i menu `/` działają z klawiatury (strzałki, Enter, Esc) oraz dotykiem.


## Statystyki (1f)

### iPhone (PWA dodana do ekranu głównego)
- [ ] Dotknięcie słupka na wykresie minut pokazuje tooltip, a przewijanie strony palcem po wykresie działa (wykres nie przechwytuje gestu).
- [ ] Roślina „Zaniedbana” (tryb ścisły, minimalne zdrowie) wygląda spokojnie, nie alarmująco.
- [ ] W zainstalowanej PWA z trwającą sesją Fokus da się wyjść na inny ekran (brak wyjścia z trwającej sesji Fokus w zainstalowanej PWA — zweryfikowane w kodzie: `FocusSessionView` nie ma linku ani `navigate`, a `AppLayout` ukrywa `NavBar` w trybie immersyjnym; sprawdź, czy da się wyjść systemowym gestem).

### Android (Chrome)
- [ ] Pomiar wejścia w Statystyki na słabym telefonie (stoper od dotknięcia zakładki do pełnej treści, po wcześniejszej wizycie na Dziś): ≤ 3 s.
- [ ] Roślina „Zaniedbana” wygląda spokojnie, nie alarmująco.

### Oba
- [ ] Kolor kropki Czytania na skali współczynnika (#b08a3e, kontrast ok. 2,85:1) jest czytelny w słońcu; kropka ma też etykietę tekstową.
