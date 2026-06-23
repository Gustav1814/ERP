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

export function resolveNotificationLink(
  linkUrl?: string | null,
  metadata?: Record<string, unknown>,
): string | null {
  const direct = String(linkUrl ?? '').trim();
  if (direct) {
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
