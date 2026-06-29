import { fetchJson } from '@/src/lib/api';
import type { InhouseService } from '@/src/lib/inhouseNav';
import { inhouseHashPrefix } from '@/src/lib/inhouseNav';

export type ItadDashboardQueueCounts = {
  pending: number;
  in_progress: number;
  completed: number;
};

export type ItadDashboardOrderSummary = {
  order_id: number;
  source_order_id: string;
  company_id: number | null;
  company_name: string;
  track?: InhouseService;
  track_label?: string;
  status?: string;
  updated_at?: string | null;
  issue?: string;
};

export type ItadDashboardQueueRows = {
  pending: ItadDashboardOrderSummary[];
  in_progress: ItadDashboardOrderSummary[];
  completed: ItadDashboardOrderSummary[];
};

export type ItadDashboardServiceQueue = {
  service: InhouseService;
  label: string;
  counts: ItadDashboardQueueCounts;
  rows: ItadDashboardQueueRows;
};

export type ItadDashboardWorkflowCard = {
  key: string;
  label: string;
  count: number;
  orders: ItadDashboardOrderSummary[];
};

export type ItadDashboardAttentionRow = {
  order_id: number;
  source_order_id: string;
  company_id: number | null;
  company_name: string;
  track: InhouseService;
  track_label: string;
  status: string;
  business_days: number;
  updated_at: string | null;
  updated_by_name: string | null;
};

export type ItadDashboardActivityRow = {
  order_id: number;
  source_order_id: string;
  company_id: number | null;
  company_name: string;
  track: InhouseService;
  track_label: string;
  status: string;
  updated_at: string;
  updated_by_name: string | null;
};

export type ItadDashboardPayload = {
  generated_at: string;
  visible_services: InhouseService[];
  metrics: {
    active_orders: number;
    pending_queues: number;
    in_progress: number;
    completed_this_week: number;
    marketplace_ready: number;
    uninspected_units: number;
  };
  service_queues: ItadDashboardServiceQueue[];
  marketplace_queues: {
    ready_to_push: ItadDashboardOrderSummary[];
    already_pushed: ItadDashboardOrderSummary[];
    pending: ItadDashboardOrderSummary[];
  };
  workflow_cards: ItadDashboardWorkflowCard[];
  attention: ItadDashboardAttentionRow[];
  serialization_readiness: {
    summary_table_missing: number;
    summary_table_unlocked: number;
    missing_serials: number;
    locked_or_completed: number;
  };
  marketplace_readiness: {
    ready_to_push: number;
    blocked: number;
    already_pushed: number;
  };
  recent_activity: ItadDashboardActivityRow[];
};

const EMPTY_QUEUE_COUNTS: ItadDashboardQueueCounts = {
  pending: 0,
  in_progress: 0,
  completed: 0,
};

const EMPTY_QUEUE_ROWS: ItadDashboardQueueRows = {
  pending: [],
  in_progress: [],
  completed: [],
};

const EMPTY_METRICS: ItadDashboardPayload['metrics'] = {
  active_orders: 0,
  pending_queues: 0,
  in_progress: 0,
  completed_this_week: 0,
  marketplace_ready: 0,
  uninspected_units: 0,
};

function safeCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeQueueCounts(raw: unknown): ItadDashboardQueueCounts {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_QUEUE_COUNTS };
  const record = raw as Record<string, unknown>;
  return {
    pending: safeCount(record.pending),
    in_progress: safeCount(record.in_progress),
    completed: safeCount(record.completed),
  };
}

function normalizeOrderSummary(raw: unknown): ItadDashboardOrderSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const orderId = safeCount(record.order_id);
  if (!orderId) return null;
  const track = String(record.track ?? '').trim();
  const updatedAt = record.updated_at == null ? null : String(record.updated_at);
  return {
    order_id: orderId,
    source_order_id: String(record.source_order_id ?? `#${orderId}`),
    company_id: record.company_id == null ? null : safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    ...(track ? { track: track as InhouseService } : {}),
    ...(record.track_label == null ? {} : { track_label: String(record.track_label) }),
    ...(record.status == null ? {} : { status: String(record.status) }),
    ...(updatedAt == null ? {} : { updated_at: updatedAt }),
    ...(record.issue == null ? {} : { issue: String(record.issue) }),
  };
}

function normalizeOrderSummaryList(raw: unknown): ItadDashboardOrderSummary[] {
  return Array.isArray(raw)
    ? raw.map(normalizeOrderSummary).filter((row): row is ItadDashboardOrderSummary => row != null)
    : [];
}

function normalizeQueueRows(raw: unknown): ItadDashboardQueueRows {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_QUEUE_ROWS };
  const record = raw as Record<string, unknown>;
  return {
    pending: normalizeOrderSummaryList(record.pending),
    in_progress: normalizeOrderSummaryList(record.in_progress),
    completed: normalizeOrderSummaryList(record.completed),
  };
}

function normalizeServiceQueue(raw: unknown): ItadDashboardServiceQueue | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const service = String(record.service ?? '').trim() as InhouseService;
  if (!service) return null;
  return {
    service,
    label: String(record.label ?? service),
    counts: normalizeQueueCounts(record.counts),
    rows: normalizeQueueRows(record.rows),
  };
}

function normalizeWorkflowCard(raw: unknown): ItadDashboardWorkflowCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const key = String(record.key ?? '').trim();
  if (!key) return null;
  return {
    key,
    label: String(record.label ?? key),
    count: safeCount(record.count),
    orders: normalizeOrderSummaryList(record.orders),
  };
}

function normalizeAttentionRow(raw: unknown): ItadDashboardAttentionRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const orderId = safeCount(record.order_id);
  if (!orderId) return null;
  return {
    order_id: orderId,
    source_order_id: String(record.source_order_id ?? `#${orderId}`),
    company_id: record.company_id == null ? null : safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    track: String(record.track ?? 'itad_serialization') as InhouseService,
    track_label: String(record.track_label ?? 'ITAD'),
    status: String(record.status ?? ''),
    business_days: safeCount(record.business_days),
    updated_at: record.updated_at == null ? null : String(record.updated_at),
    updated_by_name: record.updated_by_name == null ? null : String(record.updated_by_name),
  };
}

function normalizeActivityRow(raw: unknown): ItadDashboardActivityRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const orderId = safeCount(record.order_id);
  const updatedAt = String(record.updated_at ?? '').trim();
  if (!orderId || !updatedAt) return null;
  return {
    order_id: orderId,
    source_order_id: String(record.source_order_id ?? `#${orderId}`),
    company_id: record.company_id == null ? null : safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    track: String(record.track ?? 'itad_serialization') as InhouseService,
    track_label: String(record.track_label ?? 'ITAD'),
    status: String(record.status ?? ''),
    updated_at: updatedAt,
    updated_by_name: record.updated_by_name == null ? null : String(record.updated_by_name),
  };
}

export function normalizeItadDashboardPayload(raw: unknown): ItadDashboardPayload {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const metricsRaw = record.metrics && typeof record.metrics === 'object' ? record.metrics : {};
  const metricsRecord = metricsRaw as Record<string, unknown>;
  const serializationRaw =
    record.serialization_readiness && typeof record.serialization_readiness === 'object'
      ? record.serialization_readiness
      : {};
  const serializationRecord = serializationRaw as Record<string, unknown>;
  const marketplaceRaw =
    record.marketplace_readiness && typeof record.marketplace_readiness === 'object'
      ? record.marketplace_readiness
      : {};
  const marketplaceRecord = marketplaceRaw as Record<string, unknown>;
  const marketplaceQueuesRaw =
    record.marketplace_queues && typeof record.marketplace_queues === 'object'
      ? (record.marketplace_queues as Record<string, unknown>)
      : {};

  return {
    generated_at: String(record.generated_at ?? new Date().toISOString()),
    visible_services: Array.isArray(record.visible_services)
      ? record.visible_services.map((service) => String(service) as InhouseService)
      : [],
    metrics: {
      active_orders: safeCount(metricsRecord.active_orders),
      pending_queues: safeCount(metricsRecord.pending_queues),
      in_progress: safeCount(metricsRecord.in_progress),
      completed_this_week: safeCount(metricsRecord.completed_this_week),
      marketplace_ready: safeCount(metricsRecord.marketplace_ready),
      uninspected_units: safeCount(metricsRecord.uninspected_units),
    },
    service_queues: Array.isArray(record.service_queues)
      ? record.service_queues
          .map(normalizeServiceQueue)
          .filter((queue): queue is ItadDashboardServiceQueue => queue != null)
      : [],
    marketplace_queues: {
      ready_to_push: normalizeOrderSummaryList(marketplaceQueuesRaw.ready_to_push),
      already_pushed: normalizeOrderSummaryList(marketplaceQueuesRaw.already_pushed),
      pending: normalizeOrderSummaryList(marketplaceQueuesRaw.pending),
    },
    workflow_cards: Array.isArray(record.workflow_cards)
      ? record.workflow_cards
          .map(normalizeWorkflowCard)
          .filter((card): card is ItadDashboardPayload['workflow_cards'][number] => card != null)
      : [],
    attention: Array.isArray(record.attention)
      ? record.attention
          .map(normalizeAttentionRow)
          .filter((row): row is ItadDashboardAttentionRow => row != null)
      : [],
    serialization_readiness: {
      summary_table_missing: safeCount(serializationRecord.summary_table_missing),
      summary_table_unlocked: safeCount(serializationRecord.summary_table_unlocked),
      missing_serials: safeCount(serializationRecord.missing_serials),
      locked_or_completed: safeCount(serializationRecord.locked_or_completed),
    },
    marketplace_readiness: {
      ready_to_push: safeCount(marketplaceRecord.ready_to_push),
      blocked: safeCount(marketplaceRecord.blocked),
      already_pushed: safeCount(marketplaceRecord.already_pushed),
    },
    recent_activity: Array.isArray(record.recent_activity)
      ? record.recent_activity
          .map(normalizeActivityRow)
          .filter((row): row is ItadDashboardActivityRow => row != null)
      : [],
  };
}

export function emptyItadDashboardPayload(): ItadDashboardPayload {
  return normalizeItadDashboardPayload({
    metrics: EMPTY_METRICS,
    service_queues: [],
    marketplace_queues: {
      ready_to_push: [],
      already_pushed: [],
      pending: [],
    },
    workflow_cards: [],
    attention: [],
    recent_activity: [],
  });
}

export async function fetchItadDashboard(): Promise<ItadDashboardPayload> {
  const json = await fetchJson('/api/v1/crm/dashboard/itad');
  const data = json && typeof json === 'object' ? (json as Record<string, unknown>).data : json;
  return normalizeItadDashboardPayload(data);
}

export function itadDashboardOrderRoute(orderId: number): string {
  return `orders/${orderId}`;
}

export function itadDashboardQueueRoute(service: InhouseService, stage: 'pending' | 'in_progress' | 'completed'): string {
  const mappedStage = stage === 'pending' ? 'scheduled' : stage;
  return inhouseHashPrefix(service, mappedStage);
}

export function itadDashboardStageLabel(stage: string): string {
  if (stage === 'pending' || stage.endsWith('_pending') || stage.endsWith('_scheduled')) return 'Pending';
  if (stage === 'in_progress' || stage.endsWith('_in_progress')) return 'In Progress';
  if (stage === 'completed' || stage.endsWith('_completed')) return 'Completed';
  return stage.replace(/_/g, ' ');
}
