/**
 * Firebase Cloud Messaging service worker.
 * Public config only — must match config/firebase.php web values.
 */
importScripts('https://www.gstatic.com/firebasejs/11.9.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.9.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCiofIUtog18nhhXY6kzS_Es_LgZhILBQ0',
  authDomain: 'hb-erp-c4768.firebaseapp.com',
  projectId: 'hb-erp-c4768',
  storageBucket: 'hb-erp-c4768.firebasestorage.app',
  messagingSenderId: '786065811107',
  appId: '1:786065811107:web:2861960070d0de54da8116',
  measurementId: 'G-HEXFHHPDH9',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || 'HB ERP';
  const data = payload?.data || {};
  const options = {
    body: payload?.notification?.body || '',
    icon: '/favicon.ico',
    data,
  };
  self.registration.showNotification(title, options);
});

function resolveNotificationTargetUrl(data) {
  const raw = String(data?.link || data?.link_url || '').trim();
  if (!raw) return null;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  const path = raw.replace(/^#\/?/, '');
  return `${self.location.origin}/#/${path}`;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveNotificationTargetUrl(event.notification?.data || {});
  if (!targetUrl) return;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.postMessage({ type: 'erp:notification-navigate', href: targetUrl });
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    }),
  );
});
