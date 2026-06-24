import { fetchJson } from '@/src/lib/api';

export type DockDashboardOrderRow = {
  id: number;
  sourceOrderId: string;
  companyName: string;
  pickupDate: string;
  stage?: string;
  stageLabel?: string;
  lastActivityMs?: number | null;
  businessHours?: number;
  issues?: string[];
  ageDays?: number | null;
  startedMs?: number | null;
};

export type DockDashboardDayBucket = {
  key: string;
  weekday: string;
  dateLabel: string;
  isToday: boolean;
  orders: DockDashboardOrderRow[];
};

export type DockDashboardData = {
  generatedAt: string;
  weekPickupsCount: number;
  dockReceivedCount: number;
  pendingProcessingCount: number;
  pendingCount: number;
  inProgressCount: number;
  dataQualityInProgressCount: number;
  busiestDay: DockDashboardDayBucket;
  nextPickup: DockDashboardOrderRow | null;
  pickupsByDay: DockDashboardDayBucket[];
  pendingRows: DockDashboardOrderRow[];
  inProgressRows: DockDashboardOrderRow[];
  stalledRows: DockDashboardOrderRow[];
  dataQualityRows: DockDashboardOrderRow[];
  agingRows: DockDashboardOrderRow[];
};

export type DockDashboardPayload = {
  generated_at: string;
  metrics: {
    week_pickups_count: number;
    dock_received_count: number;
    pending_processing_count: number;
    pending_count: number;
    in_progress_count: number;
    data_quality_in_progress_count: number;
  };
  busiest_day: {
    weekday: string;
    date_label: string;
    key: string;
    is_today: boolean;
    orders: Array<Record<string, unknown>>;
  };
  next_pickup: Record<string, unknown> | null;
  pickups_by_day: Array<Record<string, unknown>>;
  pending_rows: Array<Record<string, unknown>>;
  in_progress_rows: Array<Record<string, unknown>>;
  stalled_rows: Array<Record<string, unknown>>;
  data_quality_rows: Array<Record<string, unknown>>;
  aging_rows: Array<Record<string, unknown>>;
};

function safeCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeOrderRow(raw: unknown): DockDashboardOrderRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = safeCount(record.id);
  if (!id) return null;

  const row: DockDashboardOrderRow = {
    id,
    sourceOrderId: String(record.source_order_id ?? `ERP-${id}`),
    companyName: String(record.company_name ?? ''),
    pickupDate: String(record.pickup_date ?? ''),
  };

  if (record.stage != null) row.stage = String(record.stage);
  if (record.stage_label != null) row.stageLabel = String(record.stage_label);
  if (record.last_activity_ms != null) row.lastActivityMs = safeCount(record.last_activity_ms);
  if (record.business_hours != null) row.businessHours = safeCount(record.business_hours);
  if (Array.isArray(record.issues)) {
    row.issues = record.issues.map((issue) => String(issue));
  }
  if (record.age_days != null) row.ageDays = safeCount(record.age_days);
  if (record.started_ms != null) row.startedMs = safeCount(record.started_ms);

  return row;
}

function normalizeOrderRows(raw: unknown): DockDashboardOrderRow[] {
  return Array.isArray(raw)
    ? raw.map(normalizeOrderRow).filter((row): row is DockDashboardOrderRow => row != null)
    : [];
}

function normalizeDayBucket(raw: unknown): DockDashboardDayBucket {
  if (!raw || typeof raw !== 'object') {
    return { key: '', weekday: '—', dateLabel: '', isToday: false, orders: [] };
  }
  const record = raw as Record<string, unknown>;
  return {
    key: String(record.key ?? ''),
    weekday: String(record.weekday ?? '—'),
    dateLabel: String(record.date_label ?? ''),
    isToday: Boolean(record.is_today),
    orders: normalizeOrderRows(record.orders),
  };
}

export function normalizeDockDashboardPayload(raw: unknown): DockDashboardData {
  const payload = (raw ?? {}) as Partial<DockDashboardPayload>;
  const metrics = payload.metrics ?? {
    week_pickups_count: 0,
    dock_received_count: 0,
    pending_processing_count: 0,
    pending_count: 0,
    in_progress_count: 0,
    data_quality_in_progress_count: 0,
  };

  const pickupsByDay = Array.isArray(payload.pickups_by_day)
    ? payload.pickups_by_day.map(normalizeDayBucket)
    : [];

  const busiestDay = normalizeDayBucket(payload.busiest_day);
  const nextPickup = normalizeOrderRow(payload.next_pickup);

  return {
    generatedAt: String(payload.generated_at ?? new Date().toISOString()),
    weekPickupsCount: safeCount(metrics.week_pickups_count),
    dockReceivedCount: safeCount(metrics.dock_received_count),
    pendingProcessingCount: safeCount(metrics.pending_processing_count),
    pendingCount: safeCount(metrics.pending_count),
    inProgressCount: safeCount(metrics.in_progress_count),
    dataQualityInProgressCount: safeCount(metrics.data_quality_in_progress_count),
    busiestDay,
    nextPickup,
    pickupsByDay,
    pendingRows: normalizeOrderRows(payload.pending_rows),
    inProgressRows: normalizeOrderRows(payload.in_progress_rows),
    stalledRows: normalizeOrderRows(payload.stalled_rows),
    dataQualityRows: normalizeOrderRows(payload.data_quality_rows),
    agingRows: normalizeOrderRows(payload.aging_rows),
  };
}

export async function fetchDockDashboard(): Promise<DockDashboardData> {
  const response = await fetchJson('/api/v1/crm/dashboard/dock');
  return normalizeDockDashboardPayload(response?.data);
}
