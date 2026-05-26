export type ServicesSelectionAudit = {
  updatedAt: string | null;
  updatedByName: string | null;
  updatedById: number | null;
  lockedAt: string | null;
  lockedByName: string | null;
  lockedById: number | null;
};

const ROLE_LABELS = new Set(['super admin', 'admin', 'staff']);

function resolveActorName(by: Record<string, unknown>): string | null {
  const name = String(by.name ?? '').trim();
  const email = String(by.email ?? '').trim();
  if (name && ROLE_LABELS.has(name.toLowerCase()) && email) {
    return email;
  }
  return name || email || null;
}

function parseActorId(by: Record<string, unknown>): number | null {
  const rawId = by.id;
  if (typeof rawId === 'number' && Number.isFinite(rawId)) {
    return rawId;
  }
  const n = Number(rawId);
  return Number.isFinite(n) ? n : null;
}

export function parseLockRecord(lock: unknown): {
  lockedAt: string | null;
  lockedByName: string | null;
  lockedById: number | null;
} {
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
  return {
    lockedAt,
    lockedByName: resolveActorName(by),
    lockedById: parseActorId(by),
  };
}

export function parseServicesSelectionAuditFromManual(
  manual: Record<string, unknown> | null | undefined,
): ServicesSelectionAudit {
  if (!manual || typeof manual !== 'object') {
    return {
      updatedAt: null,
      updatedByName: null,
      updatedById: null,
      lockedAt: null,
      lockedByName: null,
      lockedById: null,
    };
  }

  const updatedAt = String(manual.services_selection_updated_at ?? '').trim() || null;
  const updatedBy = manual.services_selection_updated_by;
  let updatedByName: string | null = null;
  let updatedById: number | null = null;
  if (updatedBy && typeof updatedBy === 'object') {
    const by = updatedBy as Record<string, unknown>;
    updatedByName = resolveActorName(by);
    updatedById = parseActorId(by);
  }

  const lock = parseLockRecord(manual.services_selection_lock);

  return {
    updatedAt,
    updatedByName,
    updatedById,
    ...lock,
  };
}

export function parseServicesSelectionAudit(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): ServicesSelectionAudit {
  if (!crmPayloadJson || typeof crmPayloadJson !== 'object') {
    return parseServicesSelectionAuditFromManual(null);
  }
  const manual = crmPayloadJson.manual;
  return parseServicesSelectionAuditFromManual(
    manual && typeof manual === 'object' ? (manual as Record<string, unknown>) : null,
  );
}

export function isServicesSelectionLocked(
  audit: Pick<ServicesSelectionAudit, 'lockedAt'> | null | undefined,
): boolean {
  return !!audit?.lockedAt;
}

export function formatServicesSelectionUpdatedAt(iso: string | null): string | null {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
