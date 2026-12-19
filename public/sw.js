/* MenMex Digital Solution Team — Admin Push & Alarm Notification Service Worker */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'NEW APPLICATION RECEIVED!',
    body: 'Someone has just submitted an application on your website.',
    url: '/?view=admin&tab=affidavits',
    tag: 'menmex-new-application-' + Date.now(),
    referenceNumber: '',
    urgent: true
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || ('menmex-alert-' + Date.now()),
    renotify: true,
    requireInteraction: Boolean(payload.urgent !== false),
    vibrate: payload.urgent !== false
      ? [800, 250, 800, 250, 800, 250, 1200]
      : [200, 100, 200],
    silent: false,
    timestamp: Date.now(),
    data: {
      url: payload.url || '/',
      referenceNumber: payload.referenceNumber || '',
      dispatchId: payload.dispatchId || '',
      urgent: Boolean(payload.urgent !== false)
    },
    actions: [
      { action: 'open', title: 'Open Application' },
      { action: 'dismiss', title: 'Dismiss Alarm' }
    ]
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(payload.title, options);
      // Also notify any open admin tabs so they can trigger the continuous Web Audio siren
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        client.postMessage({
          type: 'MENMEX_ALARM_PUSH',
          payload
        });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') {
    return;
  }

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if ('focus' in client) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              await client.focus();
              client.postMessage({
                type: 'MENMEX_OPEN_ADMIN_URL',
                url: targetUrl,
                referenceNumber: (event.notification.data && event.notification.data.referenceNumber) || ''
              });
              return;
            }
          } catch {
            // fall through to openWindow
          }
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
