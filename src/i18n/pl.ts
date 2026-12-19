/** Polski — źródło kształtu kluczy. Task 6 dopisuje sekcję `settings`. */
export const pl = {
  nav: {
    today: 'Dziś',
    focus: 'Fokus',
    notes: 'Notatki',
    stats: 'Statystyki',
    settings: 'Ustawienia',
  },
  screens: {
    today: {
      title: 'Dziś',
      emptyTitle: 'Spokojny dzień',
      emptyBody: 'Na dziś nic nie zaplanowano. Dodawanie zadań pojawi się wkrótce.',
      emptyAction: 'Zobacz ustawienia',
    },
    focus: {
      title: 'Fokus',
      emptyTitle: 'Tu zacznie się sesja',
      emptyBody: 'Sesje skupienia pojawią się wkrótce. Możesz wrócić tu w swoim czasie.',
    },
    notes: {
      title: 'Notatki',
      emptyTitle: 'Na razie bez notatek',
      emptyBody: 'Tu będziesz zapisywać myśli, które chcesz zatrzymać na później.',
    },
    stats: {
      title: 'Statystyki',
      emptyTitle: 'Jeszcze nic do pokazania',
      emptyBody: 'Gdy pojawią się sesje, zobaczysz tu swój rytm.',
    },
    settings: {
      title: 'Ustawienia',
      emptyTitle: 'Ustawienia',
      emptyBody: 'Dopasuj aplikację do siebie.',
    },
    notFound: {
      title: 'Nie ma takiej strony',
      emptyTitle: 'Nie ma takiej strony',
      emptyBody: 'Ten adres nic nie zawiera. Możesz wrócić do ekranu Dziś.',
      emptyAction: 'Wróć do Dziś',
    },
  },
  pwa: {
    updateTitle: 'Dostępna jest nowa wersja aplikacji.',
    updateAction: 'Odśwież',
    offlineReady: 'Aplikacja jest gotowa do pracy bez internetu.',
  },
  errors: {
    storageTitle: 'Nie można zapisać danych',
    storageBody:
      'Przeglądarka zablokowała pamięć lokalną (np. w trybie prywatnym), więc dane nie mogą zostać zapisane. Możesz spróbować ponownie.',
    retry: 'Spróbuj ponownie',
    routeTitle: 'Coś poszło nie tak',
    routeBody: 'Ten ekran nie mógł się wyświetlić. Twoje dane są bezpieczne.',
    goHome: 'Wróć do Dziś',
    notFoundTitle: 'Nie ma takiej strony',
    notFoundBody: 'Ten adres nic nie zawiera. Możesz wrócić do ekranu Dziś.',
  },
} as const;

export type DeepStringRecord<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringRecord<T[K]>;
};
export type Translation = DeepStringRecord<typeof pl>;
