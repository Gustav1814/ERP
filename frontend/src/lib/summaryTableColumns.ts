export type SummaryColumnId =
  | 'created_at'
  | 'type'
  | 'order_id'
  | 'location'
  | 'part_number'
  | 'serial_number'
  | 'model_type'
  | 'processor'
  | 'gpu'
  | 'ram'
  | 'storage'
  | 'os'
  | 'battery_health'
  | 'display'
  | 'touch'
  | 'cosmetic_condition_grade'
  | 'data_wipe_enabled'
  | 'data_wipe_calendar'
  | 'erasure_method_1'
  | 'erasure_result_1'
  | 'hdd_model'
  | 'hdd_serial_number'
  | 'secondary_hdd_model'
  | 'secondary_hdd_serial_number'
  | 'cmos_test_result'
  | 'speaker_test_result'
  | 'lcd_test_result'
  | 'keyboard_test_result'
  | 'touchpad_test_result'
  | 'wifi_test_result'
  | 'battery_test_result'
  | 'webcam_test_result'
  | 'next_step'
  | 'notes'
  | 'returned_date';

import { SUMMARY_TEST_RESULT_FIELDS } from '@/src/lib/summaryTestResultFields';

export type SummarySortDirection = 'asc' | 'desc';

export type SummarySortEntry = {
  id: SummaryColumnId;
  direction: SummarySortDirection;
};

export type SummaryRowSortSource = {
  inventoryType: string;
  summary: {
    created_at: string;
    order_id: string;
    location: string;
    part_number: string;
    device_type: string;
    serial_number: string;
    model_type: string;
    processor: string;
    gpu: string;
    ram: string;
    storage: string;
    os: string;
    battery_health: string;
    display: string;
    touch: string;
    cosmetic_condition_grade: string;
    notes: string;
    data_wipe_enabled: boolean;
    data_wipe_calendar: string;
    erasure_method_1: string;
    erasure_result_1: string;
    hdd_model: string;
    hdd_serial_number: string;
    secondary_hdd_model: string;
    secondary_hdd_serial_number: string;
    cmos_test_result: string;
    speaker_test_result: string;
    lcd_test_result: string;
    keyboard_test_result: string;
    touchpad_test_result: string;
    wifi_test_result: string;
    battery_test_result: string;
    webcam_test_result: string;
    next_step: string;
    returned_date?: string;
  };
};

export const SUMMARY_TABLE_COLUMNS: {
  id: SummaryColumnId;
  label: string;
  defaultVisible: boolean;
}[] = [
  { id: 'created_at', label: 'Created at', defaultVisible: true },
  { id: 'type', label: 'Type', defaultVisible: true },
  { id: 'order_id', label: 'Order ID', defaultVisible: true },
  { id: 'location', label: 'Location', defaultVisible: true },
  { id: 'part_number', label: 'Part #', defaultVisible: true },
  { id: 'serial_number', label: 'Serial', defaultVisible: true },
  { id: 'model_type', label: 'Model', defaultVisible: true },
  { id: 'processor', label: 'Processor', defaultVisible: true },
  { id: 'gpu', label: 'GPU', defaultVisible: true },
  { id: 'ram', label: 'RAM', defaultVisible: true },
  { id: 'storage', label: 'Storage', defaultVisible: true },
  { id: 'os', label: 'OS', defaultVisible: true },
  { id: 'battery_health', label: 'Battery', defaultVisible: true },
  { id: 'display', label: 'Display', defaultVisible: true },
  { id: 'touch', label: 'Touch', defaultVisible: true },
  { id: 'cosmetic_condition_grade', label: 'Grade', defaultVisible: true },
  { id: 'data_wipe_enabled', label: 'Data Wipe', defaultVisible: true },
  { id: 'data_wipe_calendar', label: 'Wipe Date', defaultVisible: true },
  { id: 'erasure_method_1', label: 'Erasure method 1', defaultVisible: true },
  { id: 'erasure_result_1', label: 'Erasure result 1', defaultVisible: true },
  { id: 'hdd_model', label: 'HDD Model', defaultVisible: true },
  { id: 'hdd_serial_number', label: 'HDD Serial', defaultVisible: true },
  { id: 'secondary_hdd_model', label: 'Secondary HDD Model', defaultVisible: true },
  { id: 'secondary_hdd_serial_number', label: 'Secondary HDD Serial', defaultVisible: true },
  ...SUMMARY_TEST_RESULT_FIELDS.map((field) => ({
    id: field.id,
    label: field.label,
    defaultVisible: true,
  })),
  { id: 'next_step', label: 'Next Step', defaultVisible: true },
  { id: 'notes', label: 'Notes', defaultVisible: true },
];

const STORAGE_KEY = 'erp_detailed_summary_visible_columns';

export const DEFAULT_VISIBLE_SUMMARY_COLUMNS: SummaryColumnId[] = SUMMARY_TABLE_COLUMNS.filter(
  (c) => c.defaultVisible,
).map((c) => c.id);

export function loadVisibleSummaryColumns(): SummaryColumnId[] {
  if (typeof window === 'undefined') return [...DEFAULT_VISIBLE_SUMMARY_COLUMNS];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_VISIBLE_SUMMARY_COLUMNS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_VISIBLE_SUMMARY_COLUMNS];
    const allowed = new Set(SUMMARY_TABLE_COLUMNS.map((c) => c.id));
    const filtered = parsed.filter((id): id is SummaryColumnId => typeof id === 'string' && allowed.has(id as SummaryColumnId));
    if (filtered.length === 0) return [...DEFAULT_VISIBLE_SUMMARY_COLUMNS];
    const merged = new Set<SummaryColumnId>(filtered);
    for (const col of SUMMARY_TABLE_COLUMNS) {
      if (col.defaultVisible) merged.add(col.id);
    }
    return SUMMARY_TABLE_COLUMNS.map((c) => c.id).filter((id) => merged.has(id));
  } catch {
    return [...DEFAULT_VISIBLE_SUMMARY_COLUMNS];
  }
}

export function saveVisibleSummaryColumns(ids: SummaryColumnId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

function sortableText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value).trim().toLowerCase();
}

/** Numeric suffix after `-` in order IDs (e.g. HB047529-12 → 12). */
export function orderIdSubSuffixNumber(orderId: string): number | null {
  const raw = String(orderId ?? '').trim();
  if (!raw) return null;
  const dash = raw.lastIndexOf('-');
  const suffix = dash >= 0 ? raw.slice(dash + 1) : raw;
  const digits = suffix.replace(/\D/g, '');
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}

export function compareSummaryOrderIds(a: string, b: string): number {
  const rawA = String(a ?? '').trim();
  const rawB = String(b ?? '').trim();
  if (!rawA && !rawB) return 0;
  if (!rawA) return 1;
  if (!rawB) return -1;

  const na = orderIdSubSuffixNumber(rawA);
  const nb = orderIdSubSuffixNumber(rawB);
  if (na != null && nb != null && na !== nb) return na - nb;
  if (na != null && nb == null) return -1;
  if (na == null && nb != null) return 1;
  return compareText(rawA, rawB);
}

export function sortSummariesBySubOrderId<T extends { order_id: string }>(summaries: T[]): T[] {
  return [...summaries].sort((left, right) => compareSummaryOrderIds(left.order_id, right.order_id));
}

export function formatSummaryCreatedAt(value: string): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '—';
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function summaryCellSortValue(row: SummaryRowSortSource, columnId: SummaryColumnId): string {
  const s = row.summary;
  switch (columnId) {
    case 'created_at':
      return sortableText(s.created_at);
    case 'type':
      return sortableText(row.inventoryType || s.device_type);
    case 'order_id':
      return sortableText(s.order_id);
    case 'location':
      return sortableText(s.location);
    case 'part_number':
      return sortableText(s.part_number);
    case 'serial_number':
      return sortableText(s.serial_number);
    case 'model_type':
      return sortableText(s.model_type);
    case 'processor':
      return sortableText(s.processor);
    case 'gpu':
      return sortableText(s.gpu);
    case 'ram':
      return sortableText(s.ram);
    case 'storage':
      return sortableText(s.storage);
    case 'os':
      return sortableText(s.os);
    case 'battery_health':
      return sortableText(s.battery_health);
    case 'display':
      return sortableText(s.display);
    case 'touch':
      return sortableText(s.touch);
    case 'cosmetic_condition_grade':
      return sortableText(s.cosmetic_condition_grade);
    case 'data_wipe_enabled':
      return sortableText(s.data_wipe_enabled);
    case 'data_wipe_calendar':
      return sortableText(s.data_wipe_calendar);
    case 'erasure_method_1':
      return sortableText(s.erasure_method_1);
    case 'erasure_result_1':
      return sortableText(s.erasure_result_1);
    case 'hdd_model':
      return sortableText(s.hdd_model);
    case 'hdd_serial_number':
      return sortableText(s.hdd_serial_number);
    case 'secondary_hdd_model':
      return sortableText(s.secondary_hdd_model);
    case 'secondary_hdd_serial_number':
      return sortableText(s.secondary_hdd_serial_number);
    case 'cmos_test_result':
      return sortableText(s.cmos_test_result);
    case 'speaker_test_result':
      return sortableText(s.speaker_test_result);
    case 'lcd_test_result':
      return sortableText(s.lcd_test_result);
    case 'keyboard_test_result':
      return sortableText(s.keyboard_test_result);
    case 'touchpad_test_result':
      return sortableText(s.touchpad_test_result);
    case 'wifi_test_result':
      return sortableText(s.wifi_test_result);
    case 'battery_test_result':
      return sortableText(s.battery_test_result);
    case 'webcam_test_result':
      return sortableText(s.webcam_test_result);
    case 'next_step':
      return sortableText(s.next_step);
    case 'notes':
      return sortableText(s.notes);
    case 'returned_date':
      return sortableText(s.returned_date);
    default:
      return '';
  }
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareSummaryRowsForColumn(
  left: SummaryRowSortSource,
  right: SummaryRowSortSource,
  columnId: SummaryColumnId,
): number {
  if (columnId === 'order_id') {
    return compareSummaryOrderIds(left.summary.order_id, right.summary.order_id);
  }
  return compareText(summaryCellSortValue(left, columnId), summaryCellSortValue(right, columnId));
}

export function sortSummaryRows<T extends SummaryRowSortSource>(rows: T[], stack: SummarySortEntry[]): T[] {
  if (stack.length === 0) {
    return [...rows].sort((left, right) => compareSummaryOrderIds(left.summary.order_id, right.summary.order_id));
  }
  return [...rows].sort((left, right) => {
    for (const entry of stack) {
      const cmp = compareSummaryRowsForColumn(left, right, entry.id);
      if (cmp !== 0) return entry.direction === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

export function summaryRowSearchHaystack(row: SummaryRowSortSource): string {
  return SUMMARY_TABLE_COLUMNS.map((column) => summaryCellSortValue(row, column.id)).join(' ');
}

export function summaryRowMatchesSearch(row: SummaryRowSortSource, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return summaryRowSearchHaystack(row).includes(normalized);
}

export function nextSummarySortStack(
  stack: SummarySortEntry[],
  columnId: SummaryColumnId,
  shiftKey: boolean,
): SummarySortEntry[] {
  const index = stack.findIndex((entry) => entry.id === columnId);
  if (!shiftKey) {
    if (index === -1) return [{ id: columnId, direction: 'asc' }];
    const current = stack[index];
    if (stack.length === 1 && current.direction === 'asc') {
      return [{ id: columnId, direction: 'desc' }];
    }
    if (stack.length === 1 && current.direction === 'desc') {
      return [];
    }
    return [{ id: columnId, direction: 'asc' }];
  }
  if (index === -1) return [...stack, { id: columnId, direction: 'asc' }];
  const current = stack[index];
  if (current.direction === 'asc') {
    return stack.map((entry, i) => (i === index ? { ...entry, direction: 'desc' } : entry));
  }
  return stack.filter((_, i) => i !== index);
}
