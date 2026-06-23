import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';

type NotificationRow = {
  id: number;
  title: string;
  body: string;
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
  const anchorRef = useRef<HTMLButtonElement | null>(null);

  const loadUnreadCount = useCallback(async () => {
    try {
      const json = await fetchJson('/api/v1/auth/notifications/unread-count');
      const count = Number(json?.data?.unread_count ?? 0);
      setUnreadCount(Number.isFinite(count) ? count : 0);
    } catch {
      // Ignore polling errors.
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const json = await fetchJson('/api/v1/auth/notifications?limit=30');
      const rows = Array.isArray(json?.data?.notifications) ? json.data.notifications : [];
      setNotifications(rows);
      const count = Number(json?.data?.unread_count ?? 0);
      setUnreadCount(Number.isFinite(count) ? count : 0);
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
    }, 60000);
    return () => window.clearInterval(interval);
  }, [loadUnreadCount]);

  useEffect(() => {
    if (open) {
      void loadNotifications();
    }
  }, [open, loadNotifications]);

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
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border transition-all"
        style={{
          borderColor: t.glassBorder,
          color: open ? t.text : t.textSecondary,
          background: t.inputBg,
          boxShadow: open ? `inset 0 1px 0 ${t.cardShine}` : undefined,
        }}
        aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell size={17} />
        {unreadCount > 0 ? (
          <span
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white"
            style={{ background: t.accent ?? '#3b82f6' }}
          >
            {badgeLabel}
          </span>
        ) : null}
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={anchorRef.current}
        estimatedHeight={420}
        minWidth={320}
        maxWidth={380}
        onClose={() => setOpen(false)}
        aria-label="Notifications"
        role="dialog"
      >
        <div
          className="overflow-hidden rounded-xl border shadow-2xl"
          style={{
            borderColor: t.glassBorder,
            background: t.inputBg,
            boxShadow: `0 12px 40px ${t.cardShadow}`,
          }}
        >
          <div
            className="flex items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: t.glassBorder }}
          >
            <div>
              <div className="text-sm font-semibold" style={{ color: t.text }}>
                Notifications
              </div>
              {unreadCount > 0 ? (
                <div className="text-[11px]" style={{ color: t.textSecondary }}>
                  {unreadCount} unread
                </div>
              ) : null}
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors"
                style={{ color: t.textSecondary }}
                title="Mark all as read"
              >
                <CheckCheck size={13} />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-[360px] overflow-y-auto">
            {loading ? (
              <div className="px-4 py-8 text-center text-sm" style={{ color: t.textSecondary }}>
                Loading…
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm" style={{ color: t.textSecondary }}>
                No notifications yet
              </div>
            ) : (
              <ul className="divide-y" style={{ borderColor: t.glassBorder }}>
                {notifications.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!row.is_read) {
                          void markRead(row.id);
                        }
                      }}
                      className="w-full px-4 py-3 text-left transition-colors"
                      style={{
                        background: row.is_read
                          ? 'transparent'
                          : `color-mix(in srgb, ${t.accent ?? '#3b82f6'} 8%, transparent)`,
                      }}
                    >
                      <div className="flex items-start gap-2">
                        {!row.is_read ? (
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                            style={{ background: t.accent ?? '#3b82f6' }}
                            aria-hidden
                          />
                        ) : (
                          <span className="mt-1.5 h-2 w-2 shrink-0" aria-hidden />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className="text-[13px] font-semibold leading-snug"
                              style={{ color: t.text }}
                            >
                              {row.title}
                            </p>
                            <span className="shrink-0 text-[10px]" style={{ color: t.textSecondary }}>
                              {formatRelativeTime(row.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[12px] leading-relaxed" style={{ color: t.textSecondary }}>
                            {row.body}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </FloatingPortalMenu>
    </>
  );
}
