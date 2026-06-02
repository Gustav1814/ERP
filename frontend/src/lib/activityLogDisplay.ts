import { ERP_ORDER_STATUSES, formatErpOrderStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';

const ERP_STATUS_SET = new Set<string>(ERP_ORDER_STATUSES);

export type ActivityLogChange = {
  field: string;
  old_value: unknown;
  new_value: unknown;
};

export type ActivityLogContextItem =
  | { label: string; type: 'text'; value: string }
  | { label: string; type: 'rough_summary'; value: Record<string, unknown> }
  | { label: string; type: 'user'; value: Record<string, unknown> };

export type ActivityLogLike = {
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  metadata?: Record<string, unknown> | null;
  actor?: { name?: string; email?: string; display_name?: string } | null;
};

export function activityLogActorLabel(
  actor: { name?: string; email?: string; display_name?: string } | null | undefined,
): string {
  const fromApi = String(actor?.display_name ?? '').trim();
  if (fromApi) return fromApi;
  return formatActivityLogActorLabel(actor);
}

const ROLE_LIKE_USER_LABELS = new Set(['super admin', 'admin', 'staff']);

/** When account `name` is a role label, show email (or real name) instead. */
export function isRoleLikeUserLabel(label: string): boolean {
  return ROLE_LIKE_USER_LABELS.has(label.trim().toLowerCase());
}

export function formatActivityLogActorLabel(
  actor: { name?: string; email?: string } | null | undefined,
): string {
  if (!actor) return 'System';
  const name = String(actor.name ?? '').trim();
  const email = String(actor.email ?? '').trim();
  if (name && !isRoleLikeUserLabel(name)) {
    return name;
  }
  return email || name || 'System';
}

const TRACK_LABELS: Record<string, string> = {
  scheduled: 'Scheduled',
  serialization: 'Serialization',
  data_wipe: 'Data wipe',
  physical_destruction: 'Physical destruction',
  buyback: 'Buyback',
};

function formatTrackLabel(track: string): string {
  return TRACK_LABELS[track] ?? track.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function isErpOrderStatusValue(value: unknown): value is ErpOrderStatus {
  return typeof value === 'string' && ERP_STATUS_SET.has(value.trim().toLowerCase());
}

function formatStatusValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' && isErpOrderStatusValue(value)) {
    return formatErpOrderStatus(value);
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' && isErpOrderStatusValue(entry) ? formatErpOrderStatus(entry) : String(entry)))
      .join(', ');
  }
  return String(value);
}

export function getActivityLogOrderId(metadata: Record<string, unknown> | null | undefined): string | null {
  if (!metadata) return null;
  const source = String(metadata.source_order_id ?? '').trim();
  if (source) return source;
  const orderId = String(metadata.order_id ?? '').trim();
  if (orderId) return orderId;
  return null;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === '')) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return String(a ?? '') === String(b ?? '');
}

function changesFromBeforeAfter(metadata: Record<string, unknown>): ActivityLogChange[] {
  const before = metadata.before as Record<string, unknown> | undefined;
  const after = metadata.after as Record<string, unknown> | undefined;
  if (!before && !after) return [];

  const allKeys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);

  return Array.from(allKeys)
    .filter((key) => key !== 'password' && !key.includes('password'))
    .map((key) => ({
      field: key,
      old_value: before?.[key] ?? null,
      new_value: after?.[key] ?? null,
    }))
    .filter((change) => !valuesEqual(change.old_value, change.new_value));
}

function changesFromOrderStatus(metadata: Record<string, unknown>): ActivityLogChange[] {
  const fromCurrent = metadata.from_current_statuses as Record<string, string> | undefined;
  const toCurrent = metadata.to_current_statuses as Record<string, string> | undefined;
  const changedTracks = Array.isArray(metadata.changed_tracks)
    ? (metadata.changed_tracks as string[]).filter((t) => typeof t === 'string' && t.trim() !== '')
    : [];

  const trackKeys =
    changedTracks.length > 0
      ? changedTracks
      : [...new Set([...Object.keys(fromCurrent ?? {}), ...Object.keys(toCurrent ?? {})])];

  const changes: ActivityLogChange[] = [];

  for (const track of trackKeys) {
    const oldVal = fromCurrent?.[track] ?? null;
    const newVal = toCurrent?.[track] ?? null;
    if (valuesEqual(oldVal, newVal)) continue;
    changes.push({
      field: `${formatTrackLabel(track)} status`,
      old_value: oldVal != null ? String(oldVal) : null,
      new_value: newVal != null ? String(newVal) : null,
    });
  }

  const fromFlat = metadata.from_statuses;
  const toFlat = metadata.to_statuses;
  if (changes.length === 0 && (fromFlat || toFlat)) {
    const oldList = Array.isArray(fromFlat) ? fromFlat.map(String) : [];
    const newList = Array.isArray(toFlat) ? toFlat.map(String) : [];
    if (!valuesEqual(oldList, newList)) {
      changes.push({
        field: 'All order statuses',
        old_value: oldList.length ? oldList.join(', ') : null,
        new_value: newList.length ? newList.join(', ') : null,
      });
    }
  }

  return changes;
}

export function getActivityLogChanges(log: ActivityLogLike): ActivityLogChange[] {
  const metadata = log.metadata;
  if (!metadata) return [];

  const explicit = metadata.changes;
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.map((row) => ({
      field: String((row as ActivityLogChange).field ?? ''),
      old_value: (row as ActivityLogChange).old_value ?? null,
      new_value: (row as ActivityLogChange).new_value ?? null,
    }));
  }

  const beforeAfter = changesFromBeforeAfter(metadata);
  if (beforeAfter.length > 0) return beforeAfter;

  if (
    log.action === 'erp_order.status_updated' ||
    metadata.from_current_statuses ||
    metadata.to_current_statuses ||
    metadata.from_statuses ||
    metadata.to_statuses
  ) {
    return changesFromOrderStatus(metadata);
  }

  return [];
}

const CONTEXT_FIELD_LABELS: Record<string, string> = {
  source_order_id: 'Order ID',
  erp_order_id: 'ERP order #',
  serial_number: 'Serial number',
  order_id: 'Sub order ID',
  company_id: 'Company ID',
  summary_layout: 'Summary layout',
  serialization_status: 'Serialization status',
  rough_summary: 'Rough summary (inbound processing)',
  role: 'Role',
  email: 'Email',
  name: 'Name',
};

const HIDDEN_METADATA_KEYS = new Set([
  'changes',
  'before',
  'after',
  'description',
  'related_activities',
  'from_current_statuses',
  'to_current_statuses',
  'from_statuses',
  'to_statuses',
  'changed_tracks',
]);

function isRoughSummaryValue(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Array.isArray((value as Record<string, unknown>).lines);
}

function isUserValue(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return ('email' in row || 'name' in row) && 'id' in row;
}

function classifyContextValue(key: string, value: unknown): ActivityLogContextItem | null {
  if (value === null || value === undefined || value === '') return null;
  if (key === 'rough_summary' || isRoughSummaryValue(value)) {
    return { label: CONTEXT_FIELD_LABELS.rough_summary, type: 'rough_summary', value: value as Record<string, unknown> };
  }
  if (key === 'locked_by' || isUserValue(value)) {
    return {
      label: key === 'locked_by' ? 'Locked by' : CONTEXT_FIELD_LABELS[key] ?? key,
      type: 'user',
      value: value as Record<string, unknown>,
    };
  }
  const text =
    key.includes('status') || key === 'serialization_status'
      ? formatStatusValue(value)
      : typeof value === 'object'
        ? null
        : String(value);
  if (text === null) return null;
  return {
    label: CONTEXT_FIELD_LABELS[key] ?? key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    type: 'text',
    value: text,
  };
}

export function getActivityLogContextItems(
  metadata: Record<string, unknown> | null | undefined,
): ActivityLogContextItem[] {
  if (!metadata) return [];

  const hasSourceOrderId = String(metadata.source_order_id ?? '').trim() !== '';

  return Object.entries(metadata)
    .filter(([key, value]) => {
      if (HIDDEN_METADATA_KEYS.has(key)) return false;
      if (key === 'erp_order_id' && hasSourceOrderId) return false;
      return value !== null && value !== undefined && value !== '';
    })
    .map(([key, value]) => classifyContextValue(key, value))
    .filter((row): row is ActivityLogContextItem => row !== null);
}

/** @deprecated Use getActivityLogContextItems for UI rendering */
export function getActivityLogContextRows(
  metadata: Record<string, unknown> | null | undefined,
): Array<{ label: string; value: string }> {
  return getActivityLogContextItems(metadata)
    .filter((item): item is ActivityLogContextItem & { type: 'text' } => item.type === 'text')
    .map((item) => ({ label: item.label, value: item.value }));
}

export function formatActivityLogFieldName(field: string): string {
  return field
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatActivityLogValue(field: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field.toLowerCase().includes('status')) return formatStatusValue(value);
  if (Array.isArray(value)) {
    return value.map((entry) => formatStatusValue(entry)).join(', ') || '—';
  }
  if (typeof value === 'object') return '';
  if (typeof value === 'string' && isErpOrderStatusValue(value)) return formatErpOrderStatus(value);
  return String(value);
}

export type UserAgentSummary = {
  browser: string;
  os: string;
  device: string;
};

export function summarizeUserAgent(userAgent: string): UserAgentSummary {
  const ua = userAgent.trim();
  let browser = 'Unknown browser';
  if (/Edg\/([\d.]+)/.test(ua)) {
    const version = ua.match(/Edg\/([\d.]+)/)?.[1] ?? '';
    browser = version ? `Microsoft Edge ${version.split('.')[0]}` : 'Microsoft Edge';
  } else if (/Chrome\/([\d.]+)/.test(ua) && !/Edg\//.test(ua)) {
    const version = ua.match(/Chrome\/([\d.]+)/)?.[1] ?? '';
    browser = version ? `Chrome ${version.split('.')[0]}` : 'Chrome';
  } else if (/Firefox\/([\d.]+)/.test(ua)) {
    const version = ua.match(/Firefox\/([\d.]+)/)?.[1] ?? '';
    browser = version ? `Firefox ${version.split('.')[0]}` : 'Firefox';
  } else if (/Version\/([\d.]+).*Safari/.test(ua)) {
    const version = ua.match(/Version\/([\d.]+)/)?.[1] ?? '';
    browser = version ? `Safari ${version.split('.')[0]}` : 'Safari';
  }

  let os = 'Unknown OS';
  if (/Windows NT 10/.test(ua)) os = 'Windows 10/11';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let device = 'Desktop';
  if (/Mobile|Android.*Mobile/i.test(ua)) device = 'Mobile';
  else if (/iPad|Tablet/i.test(ua)) device = 'Tablet';

  return { browser, os, device };
}

export function getActivityLogStatusSummary(log: ActivityLogLike): string | null {
  const changes = getActivityLogChanges(log);
  if (!changes.length) return null;
  const parts = changes
    .slice(0, 3)
    .map((c) => {
      const before = formatActivityLogValue(c.field, c.old_value);
      const after = formatActivityLogValue(c.field, c.new_value);
      if (before && after) return `${formatActivityLogFieldName(c.field)}: ${before} → ${after}`;
      if (after) return `${formatActivityLogFieldName(c.field)}: ${after}`;
      return formatActivityLogFieldName(c.field);
    })
    .filter(Boolean);
  if (!parts.length) return null;
  const suffix = changes.length > 3 ? ` (+${changes.length - 3} more)` : '';
  return parts.join('; ') + suffix;
}
