export function navigateNotificationLink(linkUrl?: string | null): void {
  if (typeof window === 'undefined' || !linkUrl?.trim()) {
    return;
  }

  const raw = linkUrl.trim();
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    const url = new URL(raw);
    if (url.origin === window.location.origin) {
      const nextHash = url.hash || '#/';
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      return;
    }
    window.location.href = raw;
    return;
  }

  const path = raw.replace(/^#\/?/, '');
  const next = `#/${path}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function normalizeNotificationPath(linkUrl: string): string {
  return linkUrl.trim().replace(/^#\/?/, '').split('?')[0]?.toLowerCase() ?? '';
}

function isSupportedNotificationPath(path: string): boolean {
  return /^orders\/\d+/.test(path) || /^serialization\//.test(path);
}

/** True when the notification has a navigable in-app link. */
export function isActionableNotificationLink(
  linkUrl?: string | null,
  metadata?: Record<string, unknown>,
): boolean {
  const link = resolveNotificationLink(linkUrl, metadata);
  if (!link) {
    return false;
  }

  return isSupportedNotificationPath(normalizeNotificationPath(link));
}

export function notificationLinkLabel(
  linkUrl?: string | null,
  metadata?: Record<string, unknown>,
): string {
  const link = resolveNotificationLink(linkUrl, metadata);
  if (!link) {
    return '';
  }

  const path = normalizeNotificationPath(link);
  if (/^serialization\//.test(path)) {
    return 'View scheduled queue';
  }

  return 'Open order';
}

export function resolveNotificationLink(
  linkUrl?: string | null,
  metadata?: Record<string, unknown>,
): string | null {
  const direct = String(linkUrl ?? '').trim();
  if (direct) {
    if (!isSupportedNotificationPath(normalizeNotificationPath(direct))) {
      return null;
    }
    return direct;
  }

  const erpOrderId = Number(metadata?.erp_order_id);
  if (!Number.isFinite(erpOrderId) || erpOrderId <= 0) {
    return null;
  }

  const summaryRowId = Number(metadata?.summary_row_id);
  if (Number.isFinite(summaryRowId) && summaryRowId > 0) {
    return `orders/${erpOrderId}?summary_row_id=${summaryRowId}`;
  }

  return `orders/${erpOrderId}`;
}
