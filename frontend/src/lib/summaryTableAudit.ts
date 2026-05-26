import { formatServicesSelectionUpdatedAt } from './servicesSelectionAudit';

export type SummaryTableAudit = {
  lockedAt: string | null;
  lockedByName: string | null;
  lockedById: number | null;
};

const ROLE_LABELS = new Set(['super admin', 'admin', 'staff']);

function resolveLockedByName(by: Record<string, unknown>): string | null {
  const name = String(by.name ?? '').trim();
  const email = String(by.email ?? '').trim();
  if (name && ROLE_LABELS.has(name.toLowerCase()) && email) {
    return email;
  }
  return name || email || null;
}

export function parseSummaryTableAudit(
  inventoryDetail: Record<string, unknown> | null | undefined,
): SummaryTableAudit {
  const lock = inventoryDetail?.summary_table_lock;
  if (!lock || typeof lock !== 'object') {
    return { lockedAt: null, lockedByName: null, lockedById: null };
  }
  const record = lock as Record<string, unknown>;
  const lockedAt = String(record.locked_at ?? '').trim() || null;
  const lockedBy = record.locked_by;
  if (!lockedBy || typeof lockedBy !== 'object') {
    return { lockedAt, lockedByName: null, lockedById: null };
  }
  const by = lockedBy as Record<string, unknown>;
  const rawId = by.id;
  const lockedById =
    typeof rawId === 'number' && Number.isFinite(rawId)
      ? rawId
      : Number.isFinite(Number(rawId))
        ? Number(rawId)
        : null;
  return {
    lockedAt,
    lockedByName: resolveLockedByName(by),
    lockedById,
  };
}

export function isSummaryTableLocked(inventoryDetail: Record<string, unknown> | null | undefined): boolean {
  return !!parseSummaryTableAudit(inventoryDetail).lockedAt;
}

/** True when the summary table has at least one complete row (matches API lock validation). */
export function summaryTableHasContent(inventoryDetail: Record<string, unknown> | null | undefined): boolean {
  if (!inventoryDetail || typeof inventoryDetail !== 'object') return false;
  const summaryLayout = String(inventoryDetail.summary_layout ?? '').trim();
  if (summaryLayout === 'simple') {
    for (const row of (inventoryDetail.simple_summary ?? []) as unknown[]) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      const deviceType = String(record.device_type ?? '').trim();
      const count = String(record.count ?? '').trim();
      const weight = Number(record.weight_lbs ?? 0);
      if (deviceType !== '' && count !== '' && weight > 0) return true;
    }
    return false;
  }
  for (const device of (inventoryDetail.devices ?? []) as unknown[]) {
    if (!device || typeof device !== 'object') continue;
    const record = device as Record<string, unknown>;
    const summary =
      record.summary && typeof record.summary === 'object'
        ? (record.summary as Record<string, unknown>)
        : {};
    const inventoryType = String(record.inventory_type ?? summary.device_type ?? '').trim();
    const orderId = String(summary.order_id ?? '').trim();
    const serial = String(summary.serial_number ?? '').trim();
    if (inventoryType !== '' || orderId !== '' || serial !== '') return true;
  }
  return false;
}
