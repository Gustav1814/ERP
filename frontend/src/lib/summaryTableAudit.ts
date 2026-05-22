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
