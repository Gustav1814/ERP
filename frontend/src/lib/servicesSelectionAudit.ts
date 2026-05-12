export type ServicesSelectionAudit = {
  updatedAt: string | null;
  updatedByName: string | null;
  updatedById: number | null;
};

const ROLE_LABELS = new Set(['super admin', 'admin', 'staff']);

function resolveServicesSelectionUpdatedByName(by: Record<string, unknown>): string | null {
  const name = String(by.name ?? '').trim();
  const email = String(by.email ?? '').trim();
  if (name && ROLE_LABELS.has(name.toLowerCase()) && email) {
    return email;
  }
  return name || email || null;
}

export function parseServicesSelectionAudit(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): ServicesSelectionAudit {
  if (!crmPayloadJson || typeof crmPayloadJson !== 'object') {
    return { updatedAt: null, updatedByName: null, updatedById: null };
  }

  const manual = crmPayloadJson.manual;
  if (!manual || typeof manual !== 'object') {
    return { updatedAt: null, updatedByName: null, updatedById: null };
  }

  const manualRecord = manual as Record<string, unknown>;
  const updatedAt = String(manualRecord.services_selection_updated_at ?? '').trim() || null;
  const updatedBy = manualRecord.services_selection_updated_by;
  if (!updatedBy || typeof updatedBy !== 'object') {
    return { updatedAt, updatedByName: null, updatedById: null };
  }

  const by = updatedBy as Record<string, unknown>;
  const rawId = by.id;
  const updatedById =
    typeof rawId === 'number' && Number.isFinite(rawId)
      ? rawId
      : Number.isFinite(Number(rawId))
        ? Number(rawId)
        : null;

  return {
    updatedAt,
    updatedByName: resolveServicesSelectionUpdatedByName(by),
    updatedById,
  };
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
