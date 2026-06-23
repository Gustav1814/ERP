import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, X } from 'lucide-react';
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
  inputBg: string;
  cardShine: string;
  cardShadow: string;
};

const AUTO_DISMISS_MS = 5200;

export default function NotificationAlertOverlay({ t }: { t: ThemeTokens }) {
  const [alert, setAlert] = useState<NotificationAlertPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);
  const accent = t.accent ?? '#3b82f6';

  const dismiss = useCallback(() => {
    setVisible(false);
    if (dismissTimerRef.current != null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    window.setTimeout(() => setAlert(null), 320);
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
    <>
      <div className={`erp-notification-edge-glow ${visible ? 'is-visible' : ''}`} aria-hidden>
        <span className="erp-notification-edge-sweep" style={{ background: accent }} />
        <span
          className="erp-notification-edge-aura"
          style={{
            background: `radial-gradient(ellipse 80% 120% at 50% 0%, color-mix(in srgb, ${accent} 28%, transparent), transparent 72%)`,
          }}
        />
      </div>

      <div
        className={`erp-notification-toast ${visible ? 'is-visible' : ''}`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <button
          type="button"
          className="erp-notification-toast-dismiss"
          onClick={dismiss}
          aria-label="Dismiss notification alert"
        >
          <X size={14} />
        </button>

        <button
          type="button"
          className="erp-notification-toast-body"
          onClick={handleOpen}
          style={{
            borderColor: `color-mix(in srgb, ${accent} 34%, ${t.glassBorder})`,
            background: `linear-gradient(145deg, color-mix(in srgb, ${t.inputBg} 94%, white), color-mix(in srgb, ${accent} 8%, ${t.inputBg}))`,
            boxShadow: `0 24px 60px ${t.cardShadow}, 0 0 0 1px color-mix(in srgb, ${accent} 18%, transparent), inset 0 1px 0 ${t.cardShine}`,
          }}
        >
          <span
            className="erp-notification-toast-icon"
            style={{
              color: accent,
              background: `color-mix(in srgb, ${accent} 14%, transparent)`,
              boxShadow: `0 0 0 1px color-mix(in srgb, ${accent} 24%, transparent), 0 0 28px color-mix(in srgb, ${accent} 28%, transparent)`,
            }}
            aria-hidden
          >
            <Bell size={18} />
          </span>

          <span className="erp-notification-toast-copy">
            <span className="erp-notification-toast-kicker" style={{ color: accent }}>
              New notification
            </span>
            <span className="erp-notification-toast-title" style={{ color: t.text }}>
              {alert.title}
            </span>
            {alert.body ? (
              <span className="erp-notification-toast-message" style={{ color: t.textSecondary }}>
                {alert.body}
              </span>
            ) : null}
            {alert.link ? (
              <span className="erp-notification-toast-action" style={{ color: accent }}>
                Open update
              </span>
            ) : null}
          </span>
        </button>

        <span
          className="erp-notification-toast-progress"
          style={{
            background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 55%, white))`,
            animationDuration: `${AUTO_DISMISS_MS}ms`,
          }}
          aria-hidden
        />
      </div>
    </>,
    document.body,
  );
}
