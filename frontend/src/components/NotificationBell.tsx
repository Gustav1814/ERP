import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Inbox, Trash2 } from 'lucide-react';
import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import {
  isActionableNotificationLink,
  navigateNotificationLink,
  notificationLinkLabel,
  resolveNotificationLink,
} from '@/src/lib/notificationLink';
import { dispatchNotificationAlert, NOTIFICATION_BELL_PULSE_EVENT } from '@/src/lib/notificationAlert';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';

type NotificationRow = {
  id: number;
  title: string;
  body: string;
  link_url?: string | null;
  scenario_slug?: string | null;
  metadata?: Record<string, unknown>;
  read_at?: string | null;
  is_read: boolean;
  created_at?: string | null;
};

type ThemeTokens = {
  glassBorder: string;
  inputBg: string;
  cardShine: string;
  cardShadow: string;
  text: string;
  textSecondary: string;
  accent?: string;
};

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

export default function NotificationBell({ t }: { t: ThemeTokens }) {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [isPulsing, setIsPulsing] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const previousUnreadRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const alertForNewNotifications = useCallback(async (nextCount: number) => {
    const previous = previousUnreadRef.current;
    previousUnreadRef.current = nextCount;
    if (previous === null || nextCount <= previous) {
      return;
    }

    try {
      const json = await fetchJson('/api/v1/auth/notifications?limit=1');
      const rows = Array.isArray(json?.data?.notifications) ? json.data.notifications : [];
      const latest = rows[0] as NotificationRow | undefined;
      if (!latest) {
        dispatchNotificationAlert({
          title: 'New notification',
          body: 'You have a new workflow update.',
        });
        return;
      }

      dispatchNotificationAlert({
        id: String(latest.id),
        title: latest.title,
        body: latest.body,
        link: resolveNotificationLink(latest.link_url, latest.metadata),
      });
    } catch {
      dispatchNotificationAlert({
        title: 'New notification',
        body: 'You have a new workflow update.',
      });
    }
  }, []);

  const loadUnreadCount = useCallback(async () => {
    try {
      const json = await fetchJson('/api/v1/auth/notifications/unread-count');
      const count = Number(json?.data?.unread_count ?? 0);
      const nextCount = Number.isFinite(count) ? Math.max(0, count) : 0;
      setUnreadCount(nextCount);
      await alertForNewNotifications(nextCount);
    } catch {
      // Ignore polling errors.
    }
  }, [alertForNewNotifications]);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const json = await fetchJson('/api/v1/auth/notifications?limit=30');
      const rows = Array.isArray(json?.data?.notifications) ? json.data.notifications : [];
      const count = Number(json?.data?.unread_count ?? 0);
      const nextCount = Number.isFinite(count) ? Math.max(0, count) : 0;
      setNotifications(rows);
      setUnreadCount(nextCount);
      previousUnreadRef.current = nextCount;
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnreadCount();
    const interval = window.setInterval(() => {
      void loadUnreadCount();
    }, 120000);
    const onNotificationsChanged = () => {
      void loadUnreadCount();
      if (open) {
        void loadNotifications();
      }
    };
    const onBellPulse = () => {
      setIsPulsing(true);
      if (pulseTimerRef.current != null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      pulseTimerRef.current = window.setTimeout(() => {
        setIsPulsing(false);
      }, 1200);
    };
    window.addEventListener('erp:notifications-changed', onNotificationsChanged);
    window.addEventListener(NOTIFICATION_BELL_PULSE_EVENT, onBellPulse);
    return () => {
      window.clearInterval(interval);
      if (pulseTimerRef.current != null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      window.removeEventListener('erp:notifications-changed', onNotificationsChanged);
      window.removeEventListener(NOTIFICATION_BELL_PULSE_EVENT, onBellPulse);
    };
  }, [loadUnreadCount, open, loadNotifications]);

  useEffect(() => {
    if (open) {
      void loadNotifications();
    }
  }, [open, loadNotifications]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadUnreadCount();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadUnreadCount]);

  const markRead = async (id: number) => {
    try {
      const res = await fetchWithFallback(`/api/v1/auth/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      setNotifications((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, is_read: true, read_at: new Date().toISOString() } : row,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore.
    }
  };

  const handleNotificationClick = (row: NotificationRow) => {
    if (!row.is_read) {
      void markRead(row.id);
    }

    const link = resolveNotificationLink(row.link_url, row.metadata);
    if (link && isActionableNotificationLink(row.link_url, row.metadata)) {
      setOpen(false);
      navigateNotificationLink(link);
    }
  };

  const deleteNotification = async (id: number, wasUnread: boolean) => {
    try {
      const res = await fetchWithFallback(`/api/v1/auth/notifications/${id}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      setNotifications((prev) => prev.filter((row) => row.id !== id));
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // Ignore.
    }
  };

  const markAllRead = async () => {
    try {
      const res = await fetchWithFallback('/api/v1/auth/notifications/mark-all-read', {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      setNotifications((prev) =>
        prev.map((row) => ({ ...row, is_read: true, read_at: row.read_at ?? new Date().toISOString() })),
      );
      setUnreadCount(0);
    } catch {
      // Ignore.
    }
  };

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${isPulsing ? 'erp-notification-bell-pulse' : ''}`}
        style={{
          borderColor: t.glassBorder,
          color: open ? t.text : t.textSecondary,
          background: open
            ? `linear-gradient(135deg, color-mix(in srgb, ${t.accent ?? '#3b82f6'} 16%, ${t.inputBg}), ${t.inputBg})`
            : t.inputBg,
          boxShadow: open
            ? `0 10px 24px ${t.cardShadow}, inset 0 1px 0 ${t.cardShine}`
            : `inset 0 1px 0 ${t.cardShine}`,
        }}
        aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell size={17} />
        {unreadCount > 0 ? (
          <span
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1 text-[10px] font-bold leading-none text-white shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${t.accent ?? '#3b82f6'}, color-mix(in srgb, ${t.accent ?? '#3b82f6'} 70%, #0f172a))`,
              borderColor: t.cardShine,
              boxShadow: `0 0 0 2px ${t.inputBg}, 0 8px 18px color-mix(in srgb, ${t.accent ?? '#3b82f6'} 45%, transparent)`,
            }}
          >
            {badgeLabel}
          </span>
        ) : null}
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={anchorRef.current}
        estimatedHeight={460}
        minWidth={340}
        maxWidth={410}
        onClose={() => setOpen(false)}
        aria-label="Notifications"
        role="dialog"
      >
        <div
          className="overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl"
          style={{
            borderColor: t.glassBorder,
            background: `linear-gradient(145deg, color-mix(in srgb, ${t.inputBg} 92%, white), color-mix(in srgb, ${t.inputBg} 84%, ${t.accent ?? '#3b82f6'} 6%))`,
            boxShadow: `0 24px 70px ${t.cardShadow}, inset 0 1px 0 ${t.cardShine}`,
          }}
        >
          <div
            className="relative overflow-hidden border-b px-4 py-4"
            style={{ borderColor: t.glassBorder }}
          >
            <div
              className="pointer-events-none absolute -right-12 -top-16 h-36 w-36 rounded-full blur-3xl"
              style={{ background: `color-mix(in srgb, ${t.accent ?? '#3b82f6'} 22%, transparent)` }}
              aria-hidden
            />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border"
                  style={{
                    borderColor: t.glassBorder,
                    background: `color-mix(in srgb, ${t.accent ?? '#3b82f6'} 12%, transparent)`,
                    color: t.accent ?? t.text,
                    boxShadow: `inset 0 1px 0 ${t.cardShine}`,
                  }}
                  aria-hidden
                >
                  <Bell size={18} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold tracking-tight" style={{ color: t.text }}>
                    Notifications
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: t.textSecondary }}>
                    {unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}` : 'You are all caught up'}
                  </div>
                </div>
              </div>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/35 hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  style={{
                    borderColor: t.glassBorder,
                    color: t.textSecondary,
                    background: `color-mix(in srgb, ${t.inputBg} 75%, transparent)`,
                  }}
                  title="Mark all as read"
                >
                  <CheckCheck size={13} />
                  Mark read
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto p-2">
            {loading ? (
              <div className="flex flex-col items-center justify-center rounded-xl px-4 py-10 text-center text-sm" style={{ color: t.textSecondary }}>
                <span
                  className="mb-3 h-8 w-8 animate-pulse rounded-full border"
                  style={{
                    borderColor: t.glassBorder,
                    background: `color-mix(in srgb, ${t.accent ?? '#3b82f6'} 14%, transparent)`,
                  }}
                  aria-hidden
                />
                Loading notifications…
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl px-5 py-10 text-center text-sm" style={{ color: t.textSecondary }}>
                <span
                  className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border"
                  style={{
                    borderColor: t.glassBorder,
                    background: `color-mix(in srgb, ${t.inputBg} 70%, transparent)`,
                    color: t.textSecondary,
                  }}
                  aria-hidden
                >
                  <Inbox size={20} />
                </span>
                <span className="font-semibold" style={{ color: t.text }}>
                  No notifications yet
                </span>
                <span className="mt-1 text-[12px]">New workflow updates will appear here.</span>
              </div>
            ) : (
              <ul className="space-y-2">
                {notifications.map((row) => {
                  const hasLink = isActionableNotificationLink(row.link_url, row.metadata);

                  return (
                  <li key={row.id}>
                    <div
                      className="group relative rounded-xl border transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-lg"
                      style={{
                        borderColor: row.is_read
                          ? `color-mix(in srgb, ${t.glassBorder} 70%, transparent)`
                          : `color-mix(in srgb, ${t.accent ?? '#3b82f6'} 35%, ${t.glassBorder})`,
                        background: row.is_read
                          ? `color-mix(in srgb, ${t.inputBg} 54%, transparent)`
                          : `linear-gradient(135deg, color-mix(in srgb, ${t.accent ?? '#3b82f6'} 13%, transparent), color-mix(in srgb, ${t.inputBg} 68%, transparent))`,
                        boxShadow: row.is_read
                          ? 'none'
                          : `0 10px 28px color-mix(in srgb, ${t.accent ?? '#3b82f6'} 12%, transparent), inset 0 1px 0 ${t.cardShine}`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(row)}
                        className="w-full rounded-xl px-3.5 py-3 pr-10 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                      >
                        <div className="flex items-start gap-3">
                          {!row.is_read ? (
                            <span
                              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_12px_currentColor]"
                              style={{ background: t.accent ?? '#3b82f6', color: t.accent ?? '#3b82f6' }}
                              aria-hidden
                            />
                          ) : (
                            <span
                              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border"
                              style={{ borderColor: `color-mix(in srgb, ${t.textSecondary} 35%, transparent)` }}
                              aria-hidden
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className="min-w-0 text-[13px] font-semibold leading-snug tracking-tight"
                                style={{ color: t.text }}
                              >
                                {row.title}
                              </p>
                              <span
                                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                                style={{
                                  color: t.textSecondary,
                                  background: `color-mix(in srgb, ${t.inputBg} 55%, transparent)`,
                                }}
                              >
                                {formatRelativeTime(row.created_at)}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed" style={{ color: t.textSecondary }}>
                              {row.body}
                            </p>
                            {hasLink ? (
                              <p className="mt-2 text-[11px] font-semibold text-accent group-hover:underline">
                                {notificationLinkLabel(row.link_url, row.metadata)}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void deleteNotification(row.id, !row.is_read);
                        }}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border opacity-0 transition-all duration-200 hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-500 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 group-hover:opacity-100"
                        style={{
                          borderColor: t.glassBorder,
                          color: t.textSecondary,
                          background: `color-mix(in srgb, ${t.inputBg} 80%, transparent)`,
                        }}
                        aria-label={`Delete notification: ${row.title}`}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </FloatingPortalMenu>
    </>
  );
}
