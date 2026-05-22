import { formatServicesSelectionUpdatedAt } from './servicesSelectionAudit';

export type RoughSummaryAudit = {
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

export function parseRoughSummaryAudit(
  inventoryDetail: Record<string, unknown> | null | undefined,
): RoughSummaryAudit {
  const rs = inventoryDetail?.rough_summary;
  if (!rs || typeof rs !== 'object') {
    return { lockedAt: null, lockedByName: null, lockedById: null };
  }
  const record = rs as Record<string, unknown>;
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

export function isRoughSummaryLocked(inventoryDetail: Record<string, unknown> | null | undefined): boolean {
  return !!parseRoughSummaryAudit(inventoryDetail).lockedAt;
}

export function formatRoughSummaryLockedLabel(audit: RoughSummaryAudit): string | null {
  const when = formatServicesSelectionUpdatedAt(audit.lockedAt);
  if (!when) return null;
  const who = audit.lockedByName?.trim();
  return who
    ? `Inbound asset processing completed by ${who} on ${when}`
    : `Inbound asset processing completed on ${when}`;
}

export type RoughSummaryLinePayload = {
  device_type: string;
  count: string;
  weight_lbs: string;
  weight_mode: 'settings' | 'manual';
};

export function storedRoughSummaryPayload(
  inventoryDetail: Record<string, unknown> | null | undefined,
): { lines: RoughSummaryLinePayload[] } {
  const rs = inventoryDetail?.rough_summary;
  if (!rs || typeof rs !== 'object') {
    return { lines: [] };
  }
  const rawLines = Array.isArray((rs as Record<string, unknown>).lines)
    ? ((rs as Record<string, unknown>).lines as unknown[])
    : [];
  const lines: RoughSummaryLinePayload[] = rawLines
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
    .map((row) => ({
      device_type: String(row.device_type ?? '').trim(),
      count: String(row.count ?? '').trim(),
      weight_lbs: String(row.weight_lbs ?? '').trim(),
      weight_mode: String(row.weight_mode ?? '').toLowerCase() === 'manual' ? 'manual' : 'settings',
    }));
  return buildRoughSummaryPayload(lines);
}

export function buildRoughSummaryPayload(lines: RoughSummaryLinePayload[]): { lines: RoughSummaryLinePayload[] } {
  return {
    lines: lines
      .map((l) => ({
        device_type: String(l.device_type ?? '').trim(),
        count: String(l.count ?? '').trim(),
        weight_lbs: String(l.weight_lbs ?? '').trim(),
        weight_mode: l.weight_mode === 'manual' ? 'manual' : 'settings',
      }))
      .filter((l) => {
        if (!l.device_type || !/^\d{1,5}(?:\s*[A-Za-z][A-Za-z\s-]*)?$/i.test(l.count)) {
          return false;
        }
        if (l.weight_mode === 'manual') {
          const wt = Number.parseFloat(l.weight_lbs);
          return Number.isFinite(wt) && wt > 0;
        }
        return true;
      })
      .map((l) => ({
        device_type: l.device_type,
        count: l.count,
        weight_lbs: l.weight_mode === 'manual' ? l.weight_lbs : '',
        weight_mode: l.weight_mode,
      })),
  };
}
