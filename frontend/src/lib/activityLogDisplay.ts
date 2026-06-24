import { ERP_ORDER_STATUSES, formatErpOrderStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';

const ERP_STATUS_SET = new Set<string>(ERP_ORDER_STATUSES);

export type SummaryTableChangedCell = {
  row_key: string;
  field: string;
  side: 'before' | 'after' | 'both';
};

export type ActivityLogChange = {
  field: string;
  old_value: unknown;
  new_value: unknown;
  display?: 'summary_device_rows' | 'summary_simple_rows';
  changed_cells?: SummaryTableChangedCell[];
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

type SummaryAuditRow = Record<string, unknown>;

const DEVICE_AUDIT_FIELDS = [
  'order_id',
  'location',
  'part_number',
  'device_type',
  'serial_number',
  'model_type',
  'processor',
  'gpu',
  'ram',
  'storage',
  'os',
  'battery_health',
  'display',
  'touch',
  'cosmetic_condition_grade',
  'data_wipe_enabled',
  'data_wipe_calendar',
  'hdd_model',
  'hdd_serial_number',
  'secondary_hdd_model',
  'secondary_hdd_serial_number',
  'next_step',
  'notes',
] as const;

const SIMPLE_AUDIT_FIELDS = ['order_number', 'device_type', 'count', 'weight_lbs'] as const;

const SUMMARY_AUDIT_FIELD_LABELS: Record<string, string> = {
  order_id: 'Order ID',
  order_number: 'Order #',
  location: 'Location',
  part_number: 'Part #',
  device_type: 'Device type',
  serial_number: 'Serial #',
  model_type: 'Model',
  processor: 'Processor',
  gpu: 'GPU',
  ram: 'RAM',
  storage: 'Storage',
  os: 'OS',
  battery_health: 'Battery',
  display: 'Display',
  touch: 'Touch',
  cosmetic_condition_grade: 'Grade',
  data_wipe_enabled: 'Data wipe',
  data_wipe_calendar: 'Wipe date',
  hdd_model: 'HDD model',
  hdd_serial_number: 'HDD serial',
  secondary_hdd_model: 'Secondary HDD model',
  secondary_hdd_serial_number: 'Secondary HDD serial',
  next_step: 'Next step',
  notes: 'Notes',
  count: 'Count',
  weight_lbs: 'Weight (lbs)',
};

function isSummaryAuditRow(value: unknown): value is SummaryAuditRow {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function formatSummaryLayout(layout: unknown): string {
  const value = String(layout ?? '').trim();
  if (value === 'simple') return 'Short summary';
  if (value === 'detailed') return 'Full per-unit table';
  return value || '—';
}

function summaryAuditFieldLabel(field: string): string {
  return SUMMARY_AUDIT_FIELD_LABELS[field] ?? field.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function formatSummaryAuditScalar(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function summaryChangeFieldLabel(rowLabel: string, field: string): string {
  return `${rowLabel} · ${summaryAuditFieldLabel(field)}`;
}

export function summaryDeviceRowKey(row: SummaryAuditRow, index: number): string {
  const orderId = String(row.order_id ?? '').trim();
  if (orderId) return orderId;
  const serial = String(row.serial_number ?? '').trim();
  if (serial) return `serial:${serial}`;
  return `idx:${index}`;
}

export function summarySimpleRowKey(row: SummaryAuditRow, index: number): string {
  const orderNumber = String(row.order_number ?? '').trim();
  const deviceType = String(row.device_type ?? '').trim();
  if (orderNumber || deviceType) return `${orderNumber}|${deviceType}`;
  return `idx:${index}`;
}

function deviceRowLabel(row: SummaryAuditRow, fallbackKey: string): string {
  return String(row.order_id ?? '').trim() || fallbackKey;
}

function simpleRowLabel(row: SummaryAuditRow, fallbackKey: string): string {
  const orderNumber = String(row.order_number ?? '').trim();
  if (orderNumber) return orderNumber;
  return fallbackKey;
}

function compareSummaryRowFields(
  rowLabel: string,
  fields: readonly string[],
  beforeRow: SummaryAuditRow | null,
  afterRow: SummaryAuditRow | null,
): ActivityLogChange[] {
  const changes: ActivityLogChange[] = [];

  for (const field of fields) {
    const oldVal = beforeRow?.[field] ?? null;
    const newVal = afterRow?.[field] ?? null;
    if (valuesEqual(oldVal, newVal)) continue;
    changes.push({
      field: summaryChangeFieldLabel(rowLabel, field),
      old_value: oldVal,
      new_value: newVal,
    });
  }

  return changes;
}

function collectSummaryRowChangedCells(
  beforeRows: SummaryAuditRow[],
  afterRows: SummaryAuditRow[],
  fields: readonly string[],
  keyFn: (row: SummaryAuditRow, index: number) => string,
): SummaryTableChangedCell[] {
  const beforeMap = new Map<string, SummaryAuditRow>();
  const afterMap = new Map<string, SummaryAuditRow>();

  beforeRows.forEach((row, index) => beforeMap.set(keyFn(row, index), row));
  afterRows.forEach((row, index) => afterMap.set(keyFn(row, index), row));

  const allKeys = [...new Set([...beforeMap.keys(), ...afterMap.keys()])];
  const cells: SummaryTableChangedCell[] = [];

  for (const key of allKeys) {
    const beforeRow = beforeMap.get(key) ?? null;
    const afterRow = afterMap.get(key) ?? null;

    if (!beforeRow && afterRow) {
      for (const field of fields) {
        cells.push({ row_key: key, field, side: 'after' });
      }
      continue;
    }

    if (beforeRow && !afterRow) {
      for (const field of fields) {
        cells.push({ row_key: key, field, side: 'before' });
      }
      continue;
    }

    if (beforeRow && afterRow) {
      for (const field of fields) {
        if (!valuesEqual(beforeRow[field], afterRow[field])) {
          cells.push({ row_key: key, field, side: 'both' });
        }
      }
    }
  }

  return cells;
}

function diffSummaryRowSets(
  beforeRows: SummaryAuditRow[],
  afterRows: SummaryAuditRow[],
  fields: readonly string[],
  keyFn: (row: SummaryAuditRow, index: number) => string,
  labelFn: (row: SummaryAuditRow, key: string) => string,
): ActivityLogChange[] {
  const beforeMap = new Map<string, SummaryAuditRow>();
  const afterMap = new Map<string, SummaryAuditRow>();

  beforeRows.forEach((row, index) => beforeMap.set(keyFn(row, index), row));
  afterRows.forEach((row, index) => afterMap.set(keyFn(row, index), row));

  const allKeys = [...new Set([...beforeMap.keys(), ...afterMap.keys()])].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );

  const changes: ActivityLogChange[] = [];

  for (const key of allKeys) {
    const beforeRow = beforeMap.get(key) ?? null;
    const afterRow = afterMap.get(key) ?? null;
    const rowLabel = labelFn(afterRow ?? beforeRow ?? {}, key);

    if (!beforeRow && afterRow) {
      changes.push({
        field: `${rowLabel} · Row added`,
        old_value: null,
        new_value: formatSummaryAuditScalar(afterRow.device_type ?? afterRow.serial_number ?? 'New row'),
      });
      continue;
    }

    if (beforeRow && !afterRow) {
      changes.push({
        field: `${rowLabel} · Row removed`,
        old_value: formatSummaryAuditScalar(beforeRow.device_type ?? beforeRow.serial_number ?? 'Row'),
        new_value: null,
      });
      continue;
    }

    if (beforeRow && afterRow) {
      changes.push(...compareSummaryRowFields(rowLabel, fields, beforeRow, afterRow));
    }
  }

  return changes;
}

function changesFromSummaryTableUpdate(metadata: Record<string, unknown>): ActivityLogChange[] {
  const before = metadata.before as Record<string, unknown> | undefined;
  const after = metadata.after as Record<string, unknown> | undefined;
  if (!before && !after) return [];

  const changes: ActivityLogChange[] = [];

  const beforeLayout = before?.summary_layout;
  const afterLayout = after?.summary_layout;
  if (!valuesEqual(beforeLayout, afterLayout)) {
    changes.push({
      field: 'summary_layout',
      old_value: formatSummaryLayout(beforeLayout),
      new_value: formatSummaryLayout(afterLayout),
    });
  }

  const beforeSimple = Array.isArray(before?.simple_rows)
    ? before.simple_rows.filter(isSummaryAuditRow)
    : [];
  const afterSimple = Array.isArray(after?.simple_rows) ? after.simple_rows.filter(isSummaryAuditRow) : [];
  if (!valuesEqual(beforeSimple, afterSimple)) {
    changes.push({
      field: 'simple_rows',
      old_value: beforeSimple,
      new_value: afterSimple,
      display: 'summary_simple_rows',
      changed_cells: collectSummaryRowChangedCells(
        beforeSimple,
        afterSimple,
        SIMPLE_AUDIT_FIELDS,
        summarySimpleRowKey,
      ),
    });
    changes.push(
      ...diffSummaryRowSets(
        beforeSimple,
        afterSimple,
        SIMPLE_AUDIT_FIELDS,
        summarySimpleRowKey,
        simpleRowLabel,
      ),
    );
  }

  const beforeDevice = Array.isArray(before?.device_rows)
    ? before.device_rows.filter(isSummaryAuditRow)
    : [];
  const afterDevice = Array.isArray(after?.device_rows) ? after.device_rows.filter(isSummaryAuditRow) : [];
  if (!valuesEqual(beforeDevice, afterDevice)) {
    changes.push({
      field: 'device_rows',
      old_value: beforeDevice,
      new_value: afterDevice,
      display: 'summary_device_rows',
      changed_cells: collectSummaryRowChangedCells(
        beforeDevice,
        afterDevice,
        DEVICE_AUDIT_FIELDS,
        summaryDeviceRowKey,
      ),
    });
    changes.push(
      ...diffSummaryRowSets(
        beforeDevice,
        afterDevice,
        DEVICE_AUDIT_FIELDS,
        summaryDeviceRowKey,
        deviceRowLabel,
      ),
    );
  }

  return changes;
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
    return explicit.map((row) => {
      const change = row as ActivityLogChange;
      return {
        field: String(change.field ?? ''),
        old_value: change.old_value ?? null,
        new_value: change.new_value ?? null,
        display: change.display,
        changed_cells: change.changed_cells,
      };
    });
  }

  if (log.action === 'erp_order.summary_table_updated') {
    const summaryChanges = changesFromSummaryTableUpdate(metadata);
    if (summaryChanges.length > 0) return summaryChanges;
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
  scope: 'Scope',
  unlocked_by: 'Unlocked by',
  role: 'Role',
  email: 'Email',
  name: 'Name',
  pickup_date: 'Pickup date',
  pickup_address_id: 'Pickup address',
  pickup_inbound_source: 'Inbound source',
  pickup_inbound_count: 'Pallets / bins count',
  pickup_total_weight_lbs: 'Total weight (lbs)',
  pickup_by: 'Pickup by',
  tracking_number: 'Tracking number',
  account_manager: 'Account manager',
  delivered_date: 'Completed date',
  bol: 'BOL',
  primary_contact_name: 'Contact name',
  primary_email: 'Contact email',
  primary_phone: 'Contact phone',
  simple_rows: 'Short summary rows',
  device_rows: 'Device rows',
  file_names: 'Files',
  operation: 'Operation',
  added_file_names: 'Added files',
  removed_file_name: 'Removed file',
  unsaved_sections: 'Unsaved sections',
  choice: 'User choice',
  navigation_target: 'Navigation target',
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
  'actor_email',
  'actor_name',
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
  if (key === 'unsaved_sections' && Array.isArray(value)) {
    const labels = value
      .map((entry) => {
        if (entry === 'summary_table') return 'Summary table';
        if (entry === 'rough_weight') return 'Rough weight table';
        return String(entry);
      })
      .filter(Boolean);
    if (!labels.length) return null;
    return {
      label: CONTEXT_FIELD_LABELS.unsaved_sections,
      type: 'text',
      value: labels.join(', '),
    };
  }
  if (key === 'choice') {
    const choice =
      value === 'leave_without_saving'
        ? 'Leave without saving'
        : value === 'stay_on_page'
          ? 'Stay on page'
          : String(value);
    return { label: CONTEXT_FIELD_LABELS.choice, type: 'text', value: choice };
  }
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

const ACTIVITY_LOG_ACTION_LABELS: Record<string, string> = {
  'users.create': 'User Created',
  'users.update': 'User Updated',
  'users.delete': 'User Deleted',
  'users.login': 'User Login',
  'users.logout': 'User Logout',
  'roles.create': 'Role Created',
  'roles.update': 'Role Updated',
  'roles.delete': 'Role Deleted',
  'companies.create': 'Company Created',
  'companies.update': 'Company Updated',
  'companies.delete': 'Company Deleted',
  'items.create': 'Item Created',
  'items.update': 'Item Updated',
  'items.delete': 'Item Deleted',
  'folders.create': 'Folder Created',
  'folders.update': 'Folder Updated',
  'folders.delete': 'Folder Deleted',
  'tags.create': 'Tag Created',
  'tags.update': 'Tag Updated',
  'tags.delete': 'Tag Deleted',
  'erp_order.status_updated': 'Order Status Updated',
  'erp_order.summary_table_locked': 'Summary Table Locked',
  'erp_order.summary_table_unlocked': 'Summary Table Unlocked',
  'erp_order.summary_table_updated': 'Summary Table Updated',
  'erp_order.rough_summary_completed': 'Rough Summary Completed',
  'erp_order.rough_summary_unlocked': 'Rough Weight Unlocked',
  'erp_order.rough_summary_updated': 'Rough Weight Updated',
  'erp_order.pickup_details_updated': 'Pickup Details Updated',
  'erp_order.contact_updated': 'Contact Details Updated',
  'erp_order.pickup_photos_updated': 'Pickup Photos Updated',
  'erp_order.certificates_updated': 'Certificates Updated',
  'order.marketplace_pushed': 'Pushed to Marketplace',
  'order.marketplace_summary_row_updated': 'Marketplace Row Updated',
  'order.marketplace_summary_row_pushed': 'Marketplace Row Pushed',
  'order.marketplace_summary_row_processed': 'Marketplace Row Processed',
  'erp_order.unsaved_changes_discarded': 'Unsaved Table Changes Discarded',
};

export function formatActivityLogAction(action: string): string {
  const key = String(action ?? '').trim();
  if (!key) return '—';
  if (ACTIVITY_LOG_ACTION_LABELS[key]) return ACTIVITY_LOG_ACTION_LABELS[key];

  const parts = key.split('.');
  if (parts.length === 2) {
    const [model, operation] = parts;
    const readableModel = model.charAt(0).toUpperCase() + model.slice(1);
    const readableOp = operation.charAt(0).toUpperCase() + operation.slice(1);
    return `${readableModel} ${readableOp}`;
  }

  return key
    .split(/[._]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Distinct recorded actions for Activity Log filter dropdowns. */
export function mergeActivityLogActionOptions(...groups: Array<Iterable<string>>): string[] {
  const set = new Set<string>();
  for (const group of groups) {
    for (const action of group) {
      const trimmed = String(action ?? '').trim();
      if (trimmed) set.add(trimmed);
    }
  }
  return [...set].sort((a, b) => formatActivityLogAction(a).localeCompare(formatActivityLogAction(b)));
}

export function formatActivityLogFieldName(field: string): string {
  if (field.includes(' · ')) return field;
  if (CONTEXT_FIELD_LABELS[field]) return CONTEXT_FIELD_LABELS[field];
  return field
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatActivityLogValue(field: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field.includes(' · ') || field === 'summary_layout') {
    return formatSummaryAuditScalar(value);
  }
  if (field.toLowerCase().includes('status')) return formatStatusValue(value);
  if (Array.isArray(value)) {
    if (field === 'simple_rows' || field === 'device_rows') {
      return value.length > 0 ? `${value.length} row(s)` : '—';
    }
    if (field === 'file_names' || field === 'added_file_names') {
      return value.map((entry) => String(entry)).filter(Boolean).join(', ') || '—';
    }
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
  const changes = getActivityLogChanges(log).filter((change) => !change.display);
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
