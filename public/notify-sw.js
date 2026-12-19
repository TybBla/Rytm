/* Dołączany do sw.js przez workbox.importScripts. Kliknięcie powiadomienia: fokus okna + /fokus. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const first = windows[0];
      if (first !== undefined) {
        await first.focus();
        if ('navigate' in first) {
          try {
            await first.navigate('/fokus');
          } catch {
            // klient niekontrolowany — samo ustawienie fokusu wystarczy
          }
        }
        return;
      }
      await self.clients.openWindow('/fokus');
    })(),
  );
});
