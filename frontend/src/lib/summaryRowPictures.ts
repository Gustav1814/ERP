export type SummaryRowPhotoItem = {
  name: string;
  path?: string | null;
  url?: string | null;
};

export function normalizeSummaryRowPhotos(raw: unknown): SummaryRowPhotoItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SummaryRowPhotoItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = String(row.name ?? '').trim();
    if (!name) continue;
    out.push({
      name,
      path: row.path != null ? String(row.path) : null,
      url: row.url != null ? String(row.url) : null,
    });
  }
  return out;
}

export type SummaryRowPhotoIdentity = {
  serial_number: string;
  order_id: string;
};

export function summaryRowPhotoIdentityFromSummary(summary: {
  serial_number?: string;
  order_id?: string;
}): SummaryRowPhotoIdentity {
  return {
    serial_number: String(summary.serial_number ?? '').trim(),
    order_id: String(summary.order_id ?? '').trim(),
  };
}

export function summaryRowPhotoQuery(identity: SummaryRowPhotoIdentity): string {
  const params = new URLSearchParams();
  const serial = identity.serial_number.trim();
  const orderId = identity.order_id.trim();
  if (serial) params.set('serial_number', serial);
  if (orderId) params.set('order_id', orderId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
