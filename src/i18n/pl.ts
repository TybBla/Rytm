/** Polski — źródło kształtu kluczy.  */
export const pl = {
  nav: {
    label: 'Główna nawigacja',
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
    notFound: {
      title: 'Nie ma takiej strony',
      emptyTitle: 'Nie ma takiej strony',
      emptyBody: 'Pod tym adresem nic nie ma. Możesz wrócić do ekranu Dziś.',
      emptyAction: 'Wróć do Dziś',
    },
  },
  settings: {
    title: 'Ustawienia',
    appearance: {
      title: 'Wygląd',
      language: 'Język',
      languagePl: 'Polski',
      languageEn: 'English',
      languageSystem: 'Systemowy',
      listView: 'Widok listy',
      listViewBlocks: 'Bloki — domyślnie',
      listViewTimeline: 'Oś czasu',
      textScale: 'Rozmiar tekstu',
      textScaleNormal: 'Normalny',
      textScaleLarge: 'Duży',
      textScaleXlarge: 'Bardzo duży',
      textPreview: 'Tak będzie wyglądać tekst w aplikacji.',
      calm: 'Spokojny widok',
      calmHint: 'Mniej animacji.',
    },
    focus: {
      title: 'Fokus',
      sessionMin: 'Długość sesji',
      breakMin: 'Przerwa',
      graceSeconds: 'Karencja przy wyjściu z karty',
      sound: 'Dźwięk',
      unitMin: '{{count}} min',
      unitSec: '{{count}} s',
      decrease: 'Zmniejsz: {{label}}',
      increase: 'Zwiększ: {{label}}',
    },
    data: {
      title: 'Dane',
      status: 'Zapisano lokalnie na tym urządzeniu.',
      export: 'Eksportuj kopię',
      exportFailed: 'Nie udało się zapisać kopii na urządzeniu. Spróbuj ponownie.',
      exportDone: 'Kopia zapisana.',
      import: 'Importuj kopię',
      importTitle: 'Import zastąpi wszystkie dane',
      importBody: 'Obecne dane na tym urządzeniu zostaną zastąpione zawartością wybranego pliku.',
      importConfirm: 'Importuj',
      importDone: 'Kopia została wczytana.',
      importInvalid: 'Nie udało się odczytać tego pliku. Dane zostały bez zmian.',
      importNewer:
        'Ta kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację i spróbuj ponownie. Dane zostały bez zmian.',
      importNotRytm: 'To nie jest kopia z aplikacji Rytm. Dane zostały bez zmian.',
      importFailed: 'Nie udało się zapisać kopii. Dane zostały bez zmian.',
      delete: 'Usuń wszystkie dane',
      deleteTitle: 'Usunąć wszystkie dane?',
      deleteBody: 'Tej operacji nie można cofnąć. Zrób wcześniej kopię, jeśli chcesz coś zachować.',
      deleteConfirm: 'Usuń wszystko',
      deleteDone: 'Dane zostały usunięte.',
      deleteFailed: 'Nie udało się usunąć danych. Spróbuj ponownie.',
      cancel: 'Anuluj',
    },
    about: {
      title: 'O aplikacji',
      version: 'Wersja {{version}}',
      privacy: 'Twoje dane zostają na tym urządzeniu. Aplikacja działa bez konta i bez internetu.',
    },
  },
  pwa: {
    updateTitle: 'Dostępna jest nowa wersja aplikacji.',
    updateAction: 'Odśwież',
    offlineReady: 'Aplikacja jest gotowa do pracy bez internetu.',
  },
  units: {
    min: '{{n}} min',
    h: '{{n}} h',
  },
  errors: {
    storageTitle: 'Nie można zapisać danych',
    storageBody:
      'Przeglądarka zablokowała pamięć lokalną (np. w trybie prywatnym), więc dane nie mogą zostać zapisane. Możesz spróbować ponownie.',
    retry: 'Spróbuj ponownie',
    routeTitle: 'Coś poszło nie tak',
    routeBody: 'Ten ekran nie mógł się wyświetlić.',
    goHome: 'Wróć do Dziś',
  },
} as const;

export type DeepStringRecord<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringRecord<T[K]>;
};
export type Translation = DeepStringRecord<typeof pl>;
