import { normalizeWipeCalendarValue } from '@/src/lib/summaryCsvImport';

/** Summary fields included in per-row save baselines (must match backend). */
export const SUMMARY_ROW_BASELINE_FIELDS = [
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
  'notes',
  'hdd_model',
  'hdd_serial_number',
  'secondary_hdd_model',
  'secondary_hdd_serial_number',
  'cmos_test_result',
  'speaker_test_result',
  'lcd_test_result',
  'keyboard_test_result',
  'touchpad_test_result',
  'wifi_test_result',
  'battery_test_result',
  'webcam_test_result',
  'next_step',
  'pk_status',
  'pk_date',
  'asin',
  'pk_team_notes',
  'marketplace_shipment_date',
] as const;

export function summaryRowMergeKey(
  summary: Record<string, unknown>,
  fallbackIndex = 0,
): string {
  const orderId = String(summary.order_id ?? '').trim().toLowerCase();
  if (orderId) return `order:${orderId}`;
  const serial = String(summary.serial_number ?? '').trim().toLowerCase();
  if (serial) return `serial:${serial}`;
  return `idx:${fallbackIndex}`;
}

export function summaryRowContentFingerprint(summary: Record<string, unknown>): string {
  const payload: Record<string, string | boolean> = {};
  for (const field of SUMMARY_ROW_BASELINE_FIELDS) {
    payload[field] = String(summary[field] ?? '').trim();
  }
  payload.data_wipe_enabled = Boolean(summary.data_wipe_enabled);
  payload.data_wipe_calendar = normalizeWipeCalendarValue(String(summary.data_wipe_calendar ?? ''));
  const keys = Object.keys(payload).sort();
  const ordered: Record<string, string | boolean> = {};
  for (const key of keys) {
    ordered[key] = payload[key]!;
  }
  return JSON.stringify(ordered);
}

export function buildSummaryRowBaselinesFromDevices(
  devices: Array<{ summary?: Record<string, unknown> }>,
): Record<string, string> {
  const out: Record<string, string> = {};
  devices.forEach((device, index) => {
    const summary = (device.summary ?? {}) as Record<string, unknown>;
    const key = summaryRowMergeKey(summary, index);
    if (!key) return;
    out[key] = summaryRowContentFingerprint(summary);
  });
  return out;
}

export function buildSummaryRowBaselinesFromEntries(
  entries: Array<{ summaries: Array<Record<string, unknown>> }>,
): Record<string, string> {
  return buildSummaryRowBaselinesFromDevices(
    entries.flatMap((entry) => entry.summaries.map((summary) => ({ summary }))),
  );
}

export function simpleSummaryRowKey(row: {
  device_type?: string;
  order_number?: string;
}): string {
  return `${String(row.device_type ?? '').trim().toLowerCase()}|${String(row.order_number ?? '').trim().toLowerCase()}`;
}

export function simpleSummaryRowFingerprint(row: Record<string, unknown>): string {
  return JSON.stringify({
    order_number: String(row.order_number ?? '').trim(),
    device_type: String(row.device_type ?? '').trim(),
    count: String(row.count ?? '').trim(),
    weight_lbs: String(row.weight_lbs ?? '').trim(),
  });
}

export function buildSimpleSummaryRowBaselines(
  rows: Array<Record<string, unknown>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const key = simpleSummaryRowKey(row as { device_type?: string; order_number?: string });
    if (key === '|') continue;
    out[key] = simpleSummaryRowFingerprint(row);
  }
  return out;
}

export function readSummaryTableUpdatedAt(detail: Record<string, unknown> | null | undefined): string {
  return String(detail?.summary_table_updated_at ?? '').trim();
}
