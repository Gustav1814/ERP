import { fetchJson } from '@/src/lib/api';

export type AdminDashboardMetrics = {
  companies_count: number;
  orders_count: number;
  orders_in_progress: number;
  orders_completed: number;
  new_orders_24h: number;
  workflow_attention: number;
  users_count?: number;
  active_users_7d?: number;
};

export type AdminDashboardDockHealth = {
  sorting_in_progress: number;
  scheduled_pickups: number;
};

export type AdminDashboardItadHealth = {
  active_orders: number;
  sla_attention: number;
  marketplace_ready: number;
  uninspected_units: number;
};

export type AdminDashboardMarketplaceHealth = {
  ready_to_push: number;
  pending_processing_rows: number;
  returns_today: number;
};

export type AdminDashboardTrendPoint = {
  date: string;
  day: string;
  orders: number;
};

export type AdminOrderTrendChartPoint = AdminDashboardTrendPoint & {
  shortLabel: string;
  label: string;
};

export type AdminDashboardIndustrySlice = {
  name: string;
  value: number;
};

export type AdminDashboardRecentOrder = {
  id: number;
  source_order_id: string;
  company_id: number;
  company_name: string;
  customer_type: string;
  created_at: string;
};

export type AdminDashboardActivityRow = {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  actor_name: string;
  created_at: string | null;
};

export type AdminDashboardRoleCount = {
  role: string;
  count: number;
};

export type AdminDashboardLink = {
  label: string;
  route: string;
};

export type AdminDashboardPayload = {
  generated_at: string;
  metrics: AdminDashboardMetrics;
  workflow_health: {
    dock: AdminDashboardDockHealth;
    itad: AdminDashboardItadHealth;
    marketplace: AdminDashboardMarketplaceHealth;
  };
  order_trend_7d: AdminDashboardTrendPoint[];
  industry_mix: AdminDashboardIndustrySlice[];
  recent_orders: AdminDashboardRecentOrder[];
  recent_activity: AdminDashboardActivityRow[];
  users_by_role: AdminDashboardRoleCount[];
  admin_links: AdminDashboardLink[];
};

const EMPTY_METRICS: AdminDashboardMetrics = {
  companies_count: 0,
  orders_count: 0,
  orders_in_progress: 0,
  orders_completed: 0,
  new_orders_24h: 0,
  workflow_attention: 0,
};

const EMPTY_DOCK: AdminDashboardDockHealth = {
  sorting_in_progress: 0,
  scheduled_pickups: 0,
};

const EMPTY_ITAD: AdminDashboardItadHealth = {
  active_orders: 0,
  sla_attention: 0,
  marketplace_ready: 0,
  uninspected_units: 0,
};

const EMPTY_MARKETPLACE: AdminDashboardMarketplaceHealth = {
  ready_to_push: 0,
  pending_processing_rows: 0,
  returns_today: 0,
};

function safeCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function startOfLocalDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTrendDayLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTrendShortLabel(dateKey: string, fallbackDay?: string): string {
  const parsed = new Date(`${dateKey}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return fallbackDay || dateKey;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Ensures a complete 7-day chart series with stable labels, merging API points by date.
 */
export function buildAdminOrderTrendSeries(
  points: AdminDashboardTrendPoint[],
  dayCount = 7,
  referenceDate: Date = new Date(),
): AdminOrderTrendChartPoint[] {
  const normalized = points
    .map((point) => {
      const dateKey = String(point.date ?? '').slice(0, 10);
      if (!dateKey) return null;
      return {
        date: dateKey,
        day: String(point.day ?? ''),
        orders: safeCount(point.orders),
        shortLabel: formatTrendShortLabel(dateKey, point.day),
        label: formatTrendDayLabel(dateKey),
      };
    })
    .filter((row): row is AdminOrderTrendChartPoint => row != null);

  if (normalized.length === dayCount) {
    return normalized;
  }

  const end = startOfLocalDay(referenceDate);
  const buckets: AdminOrderTrendChartPoint[] = [];

  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const day = new Date(end);
    day.setDate(end.getDate() - offset);
    const dateKey = toDateKey(day);
    buckets.push({
      date: dateKey,
      day: day.toLocaleDateString('en-US', { weekday: 'short' }),
      orders: 0,
      shortLabel: formatTrendShortLabel(dateKey),
      label: formatTrendDayLabel(dateKey),
    });
  }

  const countsByDate = new Map(normalized.map((point) => [point.date, point.orders]));
  return buckets.map((bucket) => ({
    ...bucket,
    orders: countsByDate.get(bucket.date) ?? 0,
  }));
}

export function adminOrderTrendHasActivity(points: AdminOrderTrendChartPoint[]): boolean {
  return points.some((point) => point.orders > 0);
}

export function adminOrderTrendTotal(points: AdminOrderTrendChartPoint[]): number {
  return points.reduce((sum, point) => sum + point.orders, 0);
}

export function adminOrderTrendPeak(points: AdminOrderTrendChartPoint[]): number {
  return Math.max(1, ...points.map((point) => point.orders));
}

function normalizeTrendPoint(raw: unknown): AdminDashboardTrendPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  return {
    date: String(record.date ?? ''),
    day: String(record.day ?? ''),
    orders: safeCount(record.orders),
  };
}

function normalizeIndustrySlice(raw: unknown): AdminDashboardIndustrySlice | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const name = String(record.name ?? '').trim();
  if (!name) return null;
  return { name, value: safeCount(record.value) };
}

function normalizeRecentOrder(raw: unknown): AdminDashboardRecentOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = safeCount(record.id);
  if (!id) return null;
  return {
    id,
    source_order_id: String(record.source_order_id ?? `#${id}`),
    company_id: safeCount(record.company_id),
    company_name: String(record.company_name ?? 'Unassigned company'),
    customer_type: String(record.customer_type ?? ''),
    created_at: String(record.created_at ?? ''),
  };
}

function normalizeActivityRow(raw: unknown): AdminDashboardActivityRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = safeCount(record.id);
  if (!id) return null;
  return {
    id,
    action: String(record.action ?? ''),
    entity_type: record.entity_type == null ? null : String(record.entity_type),
    entity_id: record.entity_id == null ? null : safeCount(record.entity_id),
    actor_name: String(record.actor_name ?? 'System'),
    created_at: record.created_at == null ? null : String(record.created_at),
  };
}

function normalizeRoleCount(raw: unknown): AdminDashboardRoleCount | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const role = String(record.role ?? '').trim();
  if (!role) return null;
  return { role, count: safeCount(record.count) };
}

function normalizeAdminLink(raw: unknown): AdminDashboardLink | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const route = String(record.route ?? '').trim();
  if (!route) return null;
  return {
    label: String(record.label ?? route),
    route,
  };
}

export function normalizeAdminDashboardPayload(raw: unknown): AdminDashboardPayload {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const metricsRecord =
    record.metrics && typeof record.metrics === 'object'
      ? (record.metrics as Record<string, unknown>)
      : {};
  const workflowRecord =
    record.workflow_health && typeof record.workflow_health === 'object'
      ? (record.workflow_health as Record<string, unknown>)
      : {};
  const dockRecord =
    workflowRecord.dock && typeof workflowRecord.dock === 'object'
      ? (workflowRecord.dock as Record<string, unknown>)
      : {};
  const itadRecord =
    workflowRecord.itad && typeof workflowRecord.itad === 'object'
      ? (workflowRecord.itad as Record<string, unknown>)
      : {};
  const marketplaceRecord =
    workflowRecord.marketplace && typeof workflowRecord.marketplace === 'object'
      ? (workflowRecord.marketplace as Record<string, unknown>)
      : {};

  const metrics: AdminDashboardMetrics = {
    companies_count: safeCount(metricsRecord.companies_count),
    orders_count: safeCount(metricsRecord.orders_count),
    orders_in_progress: safeCount(metricsRecord.orders_in_progress),
    orders_completed: safeCount(metricsRecord.orders_completed),
    new_orders_24h: safeCount(metricsRecord.new_orders_24h),
    workflow_attention: safeCount(metricsRecord.workflow_attention),
  };

  if (metricsRecord.users_count != null) {
    metrics.users_count = safeCount(metricsRecord.users_count);
  }
  if (metricsRecord.active_users_7d != null) {
    metrics.active_users_7d = safeCount(metricsRecord.active_users_7d);
  }

  return {
    generated_at: String(record.generated_at ?? new Date().toISOString()),
    metrics,
    workflow_health: {
      dock: {
        sorting_in_progress: safeCount(dockRecord.sorting_in_progress),
        scheduled_pickups: safeCount(dockRecord.scheduled_pickups),
      },
      itad: {
        active_orders: safeCount(itadRecord.active_orders),
        sla_attention: safeCount(itadRecord.sla_attention),
        marketplace_ready: safeCount(itadRecord.marketplace_ready),
        uninspected_units: safeCount(itadRecord.uninspected_units),
      },
      marketplace: {
        ready_to_push: safeCount(marketplaceRecord.ready_to_push),
        pending_processing_rows: safeCount(marketplaceRecord.pending_processing_rows),
        returns_today: safeCount(marketplaceRecord.returns_today),
      },
    },
    order_trend_7d: Array.isArray(record.order_trend_7d)
      ? record.order_trend_7d
          .map(normalizeTrendPoint)
          .filter((row): row is AdminDashboardTrendPoint => row != null)
      : [],
    industry_mix: Array.isArray(record.industry_mix)
      ? record.industry_mix
          .map(normalizeIndustrySlice)
          .filter((row): row is AdminDashboardIndustrySlice => row != null)
      : [],
    recent_orders: Array.isArray(record.recent_orders)
      ? record.recent_orders
          .map(normalizeRecentOrder)
          .filter((row): row is AdminDashboardRecentOrder => row != null)
      : [],
    recent_activity: Array.isArray(record.recent_activity)
      ? record.recent_activity
          .map(normalizeActivityRow)
          .filter((row): row is AdminDashboardActivityRow => row != null)
      : [],
    users_by_role: Array.isArray(record.users_by_role)
      ? record.users_by_role
          .map(normalizeRoleCount)
          .filter((row): row is AdminDashboardRoleCount => row != null)
      : [],
    admin_links: Array.isArray(record.admin_links)
      ? record.admin_links
          .map(normalizeAdminLink)
          .filter((row): row is AdminDashboardLink => row != null)
      : [],
  };
}

export function emptyAdminDashboardPayload(): AdminDashboardPayload {
  return normalizeAdminDashboardPayload({
    metrics: EMPTY_METRICS,
    workflow_health: {
      dock: EMPTY_DOCK,
      itad: EMPTY_ITAD,
      marketplace: EMPTY_MARKETPLACE,
    },
  });
}

export async function fetchAdminDashboard(): Promise<AdminDashboardPayload> {
  const json = await fetchJson('/api/v1/crm/dashboard/admin');
  const data = json && typeof json === 'object' ? (json as Record<string, unknown>).data : json;
  return normalizeAdminDashboardPayload(data);
}

export function adminDashboardOrderRoute(orderId: number): string {
  return `orders/${orderId}`;
}

export function adminDashboardHashRoute(route: string): string {
  return route.startsWith('#') ? route : `#/${route}`;
}
