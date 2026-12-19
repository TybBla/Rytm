/* Dołączany do sw.js przez workbox.importScripts. Kliknięcie powiadomienia: fokus istniejącego
 * okna (bez przeładowania — nie gubi podsumowania `?sesja=`); jeśli okno nie jest na /fokus,
 * prosi aplikację o przejście w SPA (postMessage). Brak okna → openWindow. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const focusUrl = new URL('fokus', self.registration.scope);
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const first = windows[0];
      if (first === undefined) {
        await self.clients.openWindow(focusUrl.href);
        return;
      }
      try {
        await first.focus();
      } catch {
        // fokus mógł zostać odrzucony — i tak poprosimy o przejście
      }
      const onFocus = (() => {
        try {
          const u = new URL(first.url);
          return u.origin === focusUrl.origin && u.pathname === focusUrl.pathname;
        } catch {
          return false;
        }
      })();
      if (!onFocus) first.postMessage({ type: 'rytm:navigate', to: '/fokus' });
    })(),
  );
});
