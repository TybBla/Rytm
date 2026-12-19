import type { Translation } from './pl';

export const en: Translation = {
  nav: {
    today: 'Today',
    focus: 'Focus',
    notes: 'Notes',
    stats: 'Stats',
    settings: 'Settings',
  },
  screens: {
    today: {
      title: 'Today',
      emptyTitle: 'A calm day',
      emptyBody: 'Nothing is planned for today. Adding tasks will arrive soon.',
      emptyAction: 'Open settings',
    },
    focus: {
      title: 'Focus',
      emptyTitle: 'A session will start here',
      emptyBody: 'Focus sessions will arrive soon. You can come back whenever suits you.',
    },
    notes: {
      title: 'Notes',
      emptyTitle: 'No notes yet',
      emptyBody: 'This is where you will keep thoughts you want to hold on to for later.',
    },
    stats: {
      title: 'Stats',
      emptyTitle: 'Nothing to show yet',
      emptyBody: 'Once there are sessions, you will see your rhythm here.',
    },
    settings: {
      title: 'Settings',
      emptyTitle: 'Settings',
      emptyBody: 'Adjust the app to suit you.',
    },
    notFound: {
      title: 'No such page',
      emptyTitle: 'No such page',
      emptyBody: 'There is nothing at this address. You can go back to Today.',
      emptyAction: 'Back to Today',
    },
  },
  pwa: {
    updateTitle: 'A new version of the app is available.',
    updateAction: 'Refresh',
    offlineReady: 'The app is ready to work offline.',
  },
  errors: {
    storageTitle: 'Your data cannot be saved',
    storageBody:
      'The browser has blocked local storage (for example in private mode), so your data cannot be saved. You can try again.',
    retry: 'Try again',
    routeTitle: 'Something went wrong',
    routeBody: 'This screen could not be shown. Your data is safe.',
    goHome: 'Back to Today',
    notFoundTitle: 'No such page',
    notFoundBody: 'There is nothing at this address. You can go back to Today.',
  },
};
