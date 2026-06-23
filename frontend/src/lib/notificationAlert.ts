export type NotificationAlertPayload = {
  id: string;
  title: string;
  body: string;
  link?: string | null;
};

export const NOTIFICATION_ALERT_EVENT = 'erp:notification-alert';
export const NOTIFICATION_BELL_PULSE_EVENT = 'erp:notification-bell-pulse';

let lastAlertKey = '';
let lastAlertAt = 0;

export function dispatchNotificationAlert(
  payload: Omit<NotificationAlertPayload, 'id'> & { id?: string },
): void {
  if (typeof window === 'undefined') return;

  const title = String(payload.title ?? 'New notification').trim() || 'New notification';
  const body = String(payload.body ?? '').trim();
  const dedupeKey = `${title}|${body}`;
  const now = Date.now();

  if (dedupeKey === lastAlertKey && now - lastAlertAt < 2500) {
    return;
  }

  lastAlertKey = dedupeKey;
  lastAlertAt = now;

  const detail: NotificationAlertPayload = {
    id: payload.id ?? `${now}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    body,
    link: payload.link ?? null,
  };

  window.dispatchEvent(
    new CustomEvent<NotificationAlertPayload>(NOTIFICATION_ALERT_EVENT, { detail }),
  );
  window.dispatchEvent(new Event(NOTIFICATION_BELL_PULSE_EVENT));
}
