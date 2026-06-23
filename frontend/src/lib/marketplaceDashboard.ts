import { fetchJson } from '@/src/lib/api';

export type MarketplaceDashboardStage =
  | 'pending_processing'
  | 'processed'
  | 'listed'
  | 'sold'
  | 'returns'
  | 'pulled'
  | 'excluded';

export type MarketplaceDashboardOrderSummary = {
  order_id: number;
  source_order_id: string;
  company_id: number | null;
  company_name: string;
  issue?: string;
  updated_at?: string | null;
};

export type MarketplaceDashboardRowSummary = {
  row_id: number;
  order_id: number;
  source_order_id: string;
  company_id: number | null;
  company_name: string;
  line_order_id?: string;
  serial_number?: string;
  device_type?: string;
  model_type?: string;
  stage: MarketplaceDashboardStage;
  pk_status?: string;
  marketplace_listing_status?: string;
  marketplace_pushed_at?: string | null;
  marketplace_processed_at?: string | null;
  returned_date?: string | null;
  issue?: string;
  activity_at?: string;
  activity_label?: string;
};

export type MarketplaceDashboardMetrics = {
  ready_to_push_orders: number;
  pending_processing_rows: number;
  processed_rows: number;
  listed_rows: number;
  sold_rows: number;
  returns_rows: number;
  returns_today: number;
  pulled_rows: number;
};

export type MarketplaceDashboardPayload = {
  generated_at: string;
  metrics: MarketplaceDashboardMetrics;
  order_queues: {
    ready_to_push: MarketplaceDashboardOrderSummary[];
    pending_blocked: MarketplaceDashboardOrderSummary[];
    already_pushed: MarketplaceDashboardOrderSummary[];
  };
  row_queues: Record<MarketplaceDashboardStage, MarketplaceDashboardRowSummary[]>;
  attention: MarketplaceDashboardRowSummary[];
  recent_activity: MarketplaceDashboardRowSummary[];
};

const EMPTY_METRICS: MarketplaceDashboardMetrics = {
  ready_to_push_orders: 0,
  pending_processing_rows: 0,
  processed_rows: 0,
  listed_rows: 0,
  sold_rows: 0,
  returns_rows: 0,
  returns_today: 0,
  pulled_rows: 0,
};

const ROW_STAGES: MarketplaceDashboardStage[] = [
  'pending_processing',
  'processed',
  'listed',
  'sold',
  'returns',
  'pulled',
  'excluded',
];

function safeCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeOrderSummary(raw: unknown): MarketplaceDashboardOrderSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const orderId = safeCount(record.order_id);
  if (!orderId) return null;
  return {
    order_id: orderId,
    source_order_id: String(record.source_order_id ?? `#${orderId}`),
    company_id: record.company_id == null ? null : safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    ...(record.issue == null ? {} : { issue: String(record.issue) }),
    ...(record.updated_at == null ? {} : { updated_at: String(record.updated_at) }),
  };
}

function normalizeOrderSummaryList(raw: unknown): MarketplaceDashboardOrderSummary[] {
  return Array.isArray(raw)
    ? raw.map(normalizeOrderSummary).filter((row): row is MarketplaceDashboardOrderSummary => row != null)
    : [];
}

function normalizeRowSummary(raw: unknown): MarketplaceDashboardRowSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const orderId = safeCount(record.order_id);
  const rowId = safeCount(record.row_id);
  if (!orderId) return null;
  const stage = String(record.stage ?? '').trim() as MarketplaceDashboardStage;
  return {
    row_id: rowId,
    order_id: orderId,
    source_order_id: String(record.source_order_id ?? `#${orderId}`),
    company_id: record.company_id == null ? null : safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    stage: ROW_STAGES.includes(stage) ? stage : 'pending_processing',
    ...(record.line_order_id == null ? {} : { line_order_id: String(record.line_order_id) }),
    ...(record.serial_number == null ? {} : { serial_number: String(record.serial_number) }),
    ...(record.device_type == null ? {} : { device_type: String(record.device_type) }),
    ...(record.model_type == null ? {} : { model_type: String(record.model_type) }),
    ...(record.pk_status == null ? {} : { pk_status: String(record.pk_status) }),
    ...(record.marketplace_listing_status == null
      ? {}
      : { marketplace_listing_status: String(record.marketplace_listing_status) }),
    ...(record.marketplace_pushed_at == null
      ? {}
      : { marketplace_pushed_at: String(record.marketplace_pushed_at) }),
    ...(record.marketplace_processed_at == null
      ? {}
      : { marketplace_processed_at: String(record.marketplace_processed_at) }),
    ...(record.returned_date == null ? {} : { returned_date: String(record.returned_date) }),
    ...(record.issue == null ? {} : { issue: String(record.issue) }),
    ...(record.activity_at == null ? {} : { activity_at: String(record.activity_at) }),
    ...(record.activity_label == null ? {} : { activity_label: String(record.activity_label) }),
  };
}

function normalizeRowSummaryList(raw: unknown): MarketplaceDashboardRowSummary[] {
  return Array.isArray(raw)
    ? raw.map(normalizeRowSummary).filter((row): row is MarketplaceDashboardRowSummary => row != null)
    : [];
}

function emptyRowQueues(): MarketplaceDashboardPayload['row_queues'] {
  return ROW_STAGES.reduce(
    (queues, stage) => {
      queues[stage] = [];
      return queues;
    },
    {} as MarketplaceDashboardPayload['row_queues'],
  );
}

export function normalizeMarketplaceDashboardPayload(raw: unknown): MarketplaceDashboardPayload {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const metricsRaw = record.metrics && typeof record.metrics === 'object' ? record.metrics : {};
  const metricsRecord = metricsRaw as Record<string, unknown>;
  const orderQueuesRaw =
    record.order_queues && typeof record.order_queues === 'object'
      ? (record.order_queues as Record<string, unknown>)
      : {};
  const rowQueuesRaw =
    record.row_queues && typeof record.row_queues === 'object'
      ? (record.row_queues as Record<string, unknown>)
      : {};

  const rowQueues = emptyRowQueues();
  for (const stage of ROW_STAGES) {
    rowQueues[stage] = normalizeRowSummaryList(rowQueuesRaw[stage]);
  }

  return {
    generated_at: String(record.generated_at ?? new Date().toISOString()),
    metrics: {
      ready_to_push_orders: safeCount(metricsRecord.ready_to_push_orders),
      pending_processing_rows: safeCount(metricsRecord.pending_processing_rows),
      processed_rows: safeCount(metricsRecord.processed_rows),
      listed_rows: safeCount(metricsRecord.listed_rows),
      sold_rows: safeCount(metricsRecord.sold_rows),
      returns_rows: safeCount(metricsRecord.returns_rows),
      returns_today: safeCount(metricsRecord.returns_today),
      pulled_rows: safeCount(metricsRecord.pulled_rows),
    },
    order_queues: {
      ready_to_push: normalizeOrderSummaryList(orderQueuesRaw.ready_to_push),
      pending_blocked: normalizeOrderSummaryList(orderQueuesRaw.pending_blocked),
      already_pushed: normalizeOrderSummaryList(orderQueuesRaw.already_pushed),
    },
    row_queues: rowQueues,
    attention: normalizeRowSummaryList(record.attention),
    recent_activity: normalizeRowSummaryList(record.recent_activity),
  };
}

export function emptyMarketplaceDashboardPayload(): MarketplaceDashboardPayload {
  return normalizeMarketplaceDashboardPayload({
    metrics: EMPTY_METRICS,
    order_queues: {
      ready_to_push: [],
      pending_blocked: [],
      already_pushed: [],
    },
    row_queues: emptyRowQueues(),
    attention: [],
    recent_activity: [],
  });
}

export async function fetchMarketplaceDashboard(): Promise<MarketplaceDashboardPayload> {
  const json = await fetchJson('/api/v1/crm/dashboard/marketplace');
  const data = json && typeof json === 'object' ? (json as Record<string, unknown>).data : json;
  return normalizeMarketplaceDashboardPayload(data);
}

export type MarketplaceStageRoute =
  | 'pending-processing'
  | 'processed'
  | 'listed'
  | 'sold'
  | 'returns';

export function marketplaceDashboardStageRoute(stage: MarketplaceStageRoute): string {
  return `marketplace/${stage}`;
}

export function marketplaceDashboardOrderRoute(orderId: number): string {
  return `orders/${orderId}`;
}

export function marketplaceDashboardRowRoute(
  stage: MarketplaceStageRoute,
  orderId: number,
): string {
  return `marketplace/${stage}/${orderId}`;
}

export function marketplaceDashboardStageLabel(stage: MarketplaceDashboardStage): string {
  const labels: Record<MarketplaceDashboardStage, string> = {
    pending_processing: 'Pending Processing',
    processed: 'Processed',
    listed: 'Listed',
    sold: 'Sold',
    returns: 'Returns',
    pulled: 'Pulled',
    excluded: 'Excluded',
  };

  return labels[stage];
}

export function marketplaceDashboardStageRouteForRowStage(
  stage: MarketplaceDashboardStage,
): MarketplaceStageRoute | null {
  if (stage === 'pending_processing') return 'pending-processing';
  if (stage === 'processed') return 'processed';
  if (stage === 'listed') return 'listed';
  if (stage === 'sold') return 'sold';
  if (stage === 'returns') return 'returns';
  return null;
}
