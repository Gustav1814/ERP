import { fetchWithFallback } from '@/src/lib/api';
import { navigateNotificationLink } from '@/src/lib/notificationLink';
import { dispatchNotificationAlert } from '@/src/lib/notificationAlert';

type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

type FirebaseConfigResponse = {
  configured?: boolean;
  web?: FirebaseWebConfig;
  vapid_key?: string;
};

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

async function loadFirebaseConfig(): Promise<FirebaseConfigResponse | null> {
  const res = await fetchWithFallback('/api/v1/auth/firebase-config', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { data?: FirebaseConfigResponse };
  return json.data ?? null;
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker
      .register('/firebase-messaging-sw.js')
      .catch(() => null);
  }
  return registrationPromise;
}

export async function registerBrowserFcmToken(): Promise<string | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return null;
  }

  const config = await loadFirebaseConfig();
  if (!config?.configured || !config.web?.apiKey || !config.vapid_key) {
    return null;
  }

  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') {
    return null;
  }

  const registration = await ensureServiceWorker();
  if (!registration) {
    return null;
  }

  const { initializeApp } = await import('firebase/app');
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');

  if (!(await isSupported())) {
    return null;
  }

  const app = initializeApp(config.web);
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey: config.vapid_key,
    serviceWorkerRegistration: registration,
  }).catch(() => null);

  const trimmed = String(token ?? '').trim();
  if (!trimmed) {
    return null;
  }

  const res = await fetchWithFallback('/api/v1/auth/fcm-token', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ fcm_token: trimmed }),
  });

  if (!res.ok) {
    return null;
  }

  return trimmed;
}

export async function clearBrowserFcmToken(): Promise<void> {
  await fetchWithFallback('/api/v1/auth/fcm-token', {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
  }).catch(() => undefined);
}

export function setupForegroundFcmMessaging(): () => void {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return () => undefined;
  }

  let disposed = false;
  let unsubscribe: (() => void) | null = null;

  void (async () => {
    const config = await loadFirebaseConfig();
    if (!config?.configured || !config.web?.apiKey || disposed) {
      return;
    }

    const { initializeApp, getApps } = await import('firebase/app');
    const { getMessaging, isSupported, onMessage } = await import('firebase/messaging');
    if (!(await isSupported()) || disposed) {
      return;
    }

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config.web);
    const messaging = getMessaging(app);

    unsubscribe = onMessage(messaging, (payload) => {
      const title = payload.notification?.title || 'HB ERP';
      const body = payload.notification?.body || '';
      const data = payload.data || {};
      const link = String(data.link || data.link_url || '').trim() || null;

      dispatchNotificationAlert({ title, body, link });

      if (Notification.permission === 'granted') {
        const notification = new Notification(title, {
          body,
          icon: '/favicon.ico',
          data,
        });
        notification.onclick = () => {
          window.focus();
          notification.close();
          const target = String(data.link || data.link_url || '').trim();
          if (target) {
            navigateNotificationLink(target);
          }
        };
      }

      window.dispatchEvent(new CustomEvent('erp:notifications-changed'));
    });
  })();

  return () => {
    disposed = true;
    unsubscribe?.();
  };
}
