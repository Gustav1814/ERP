import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Bell, X } from 'lucide-react';
import {
  NOTIFICATION_ALERT_EVENT,
  type NotificationAlertPayload,
} from '@/src/lib/notificationAlert';
import { navigateNotificationLink } from '@/src/lib/notificationLink';

type ThemeTokens = {
  accent?: string;
  text: string;
  textSecondary: string;
  glassBorder: string;
  border?: string;
  cardShadow: string;
};

type NotificationAlertOverlayProps = {
  t: ThemeTokens;
  darkMode: boolean;
};

const AUTO_DISMISS_MS = 5500;

export default function NotificationAlertOverlay({ t, darkMode }: NotificationAlertOverlayProps) {
  const [alert, setAlert] = useState<NotificationAlertPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);
  const accent = t.accent ?? '#3b82f6';
  const surface = darkMode ? '#14161f' : '#ffffff';
  const surfaceMuted = darkMode ? '#1c1f2b' : '#f8fafc';
  const borderColor = t.border ?? t.glassBorder;

  const dismiss = useCallback(() => {
    setVisible(false);
    if (dismissTimerRef.current != null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    window.setTimeout(() => setAlert(null), 280);
  }, []);

  const openAlert = useCallback(
    (payload: NotificationAlertPayload) => {
      if (dismissTimerRef.current != null) {
        window.clearTimeout(dismissTimerRef.current);
      }

      setAlert(payload);
      requestAnimationFrame(() => setVisible(true));

      dismissTimerRef.current = window.setTimeout(() => {
        dismiss();
      }, AUTO_DISMISS_MS);
    },
    [dismiss],
  );

  useEffect(() => {
    const onAlert = (event: Event) => {
      const custom = event as CustomEvent<NotificationAlertPayload>;
      if (!custom.detail?.title) return;
      openAlert(custom.detail);
    };

    window.addEventListener(NOTIFICATION_ALERT_EVENT, onAlert);
    return () => {
      window.removeEventListener(NOTIFICATION_ALERT_EVENT, onAlert);
      if (dismissTimerRef.current != null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, [openAlert]);

  if (typeof document === 'undefined' || !alert) {
    return null;
  }

  const handleOpen = () => {
    const link = alert.link?.trim();
    dismiss();
    if (link) {
      navigateNotificationLink(link);
    }
  };

  return createPortal(
    <div
      className={`erp-notification-toast ${visible ? 'is-visible' : ''}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        className="erp-notification-toast-card"
        style={{
          backgroundColor: surface,
          borderColor,
          boxShadow: darkMode
            ? '0 18px 48px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.06)'
            : `0 18px 40px ${t.cardShadow}, 0 0 0 1px rgba(15, 23, 42, 0.06)`,
        }}
      >
        <span className="erp-notification-toast-accent" style={{ backgroundColor: accent }} aria-hidden />

        <button type="button" className="erp-notification-toast-main" onClick={handleOpen}>
          <span
            className="erp-notification-toast-icon"
            style={{ color: accent, backgroundColor: surfaceMuted }}
            aria-hidden
          >
            <Bell size={16} strokeWidth={2.25} />
          </span>

          <span className="erp-notification-toast-content">
            <span className="erp-notification-toast-label" style={{ color: accent }}>
              Notification
            </span>
            <span className="erp-notification-toast-title" style={{ color: t.text }}>
              {alert.title}
            </span>
            {alert.body ? (
              <span className="erp-notification-toast-body" style={{ color: t.textSecondary }}>
                {alert.body}
              </span>
            ) : null}
            {alert.link ? (
              <span className="erp-notification-toast-link" style={{ color: accent }}>
                View details <ArrowRight size={12} strokeWidth={2.5} />
              </span>
            ) : null}
          </span>
        </button>

        <button
          type="button"
          className="erp-notification-toast-close"
          onClick={dismiss}
          aria-label="Dismiss notification"
          style={{ color: t.textSecondary, backgroundColor: surfaceMuted }}
        >
          <X size={14} strokeWidth={2.25} />
        </button>

        <span
          className="erp-notification-toast-timer"
          style={{
            backgroundColor: accent,
            animationDuration: `${AUTO_DISMISS_MS}ms`,
          }}
          aria-hidden
        />
      </div>
    </div>,
    document.body,
  );
}
