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
