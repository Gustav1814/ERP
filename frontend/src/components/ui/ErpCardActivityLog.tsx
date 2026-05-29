import type { ReactNode } from 'react';
import { cn } from '@/src/lib/utils';

export type ErpCardActivityLogVariant = 'milestone' | 'error' | 'info' | 'neutral';
export type ErpCardActivityLogSize = 'default' | 'compact';

/** @deprecated Use milestone */
export type ErpCardActivityLogLegacyVariant = 'success' | ErpCardActivityLogVariant;

function resolveVariant(variant: ErpCardActivityLogLegacyVariant): ErpCardActivityLogVariant {
  return variant === 'success' ? 'milestone' : variant;
}

export function ErpCardActivityLog({
  variant = 'neutral',
  size = 'default',
  title,
  badge,
  detail,
  message,
  className,
}: {
  variant?: ErpCardActivityLogLegacyVariant;
  size?: ErpCardActivityLogSize;
  title?: string;
  badge?: string;
  detail?: ReactNode;
  message?: ReactNode;
  className?: string;
  /** @deprecated Ignored — logs use minimal inline layout */
  hideIcon?: boolean;
}) {
  const resolved = resolveVariant(variant);
  const body = message ?? detail;
  const isCompact = size === 'compact';

  if (!title && !body) return null;

  return (
    <aside
      className={cn(
        'erp-card-activity-log',
        `erp-card-activity-log--${resolved}`,
        isCompact && 'erp-card-activity-log--compact',
        className,
      )}
      role={resolved === 'error' ? 'alert' : 'status'}
      aria-label={title ?? undefined}
    >
      {title ? (
        <p className="erp-card-activity-log__title">
          {title}
          {badge ? <span className="erp-card-activity-log__badge">{badge}</span> : null}
        </p>
      ) : null}
      {body ? <p className="erp-card-activity-log__detail">{body}</p> : null}
    </aside>
  );
}
