import { fetchJson } from '@/src/lib/api';
import type { MarketplaceInventoryRow } from '@/src/lib/marketplaceProcessedRows';
import { parsePaginationMeta, type PaginationMeta } from '@/src/lib/pagination';

export type ReturnsRowsMeta = PaginationMeta & {
  returned_today: number;
  unique_orders: number;
};

function parseReturnsMeta(raw: unknown): ReturnsRowsMeta | null {
  const base = parsePaginationMeta(raw);
  if (!base) return null;
  const source =
    raw && typeof raw === 'object'
      ? (((raw as { meta?: unknown }).meta ?? raw) as Record<string, unknown>)
      : {};
  return {
    ...base,
    returned_today: Math.max(0, Number(source.returned_today) || 0),
    unique_orders: Math.max(0, Number(source.unique_orders) || 0),
  };
}

type ReturnsRowsApiItem = {
  id: number;
  erp_order_id: number;
  company_name?: string;
  order_source_order_id?: string;
  order_title?: string;
  inventory_type?: string;
  summary?: Record<string, unknown>;
};

export function marketplaceInventoryRowFromReturnsApi(item: ReturnsRowsApiItem): MarketplaceInventoryRow {
  const summary = (item.summary ?? {}) as Record<string, unknown>;
  const orderId = Number(item.erp_order_id);
  const serial = String(summary.serial_number ?? '').trim().toLowerCase();
  const orderLineId = String(summary.order_id ?? '').trim().toLowerCase();

  return {
    key: `${orderId}:${item.id}:${serial || orderLineId || item.id}`,
    order: {
      id: orderId,
      source_order_id: String(item.order_source_order_id ?? ''),
      title: String(item.order_title ?? ''),
      company_name: String(item.company_name ?? ''),
    },
    companyName: String(item.company_name ?? ''),
    deviceId: String(item.id),
    summaryIdx: 0,
    inventoryType: String(item.inventory_type ?? summary.device_type ?? ''),
    summary,
  };
}

export async function fetchMarketplaceReturnsRows(opts: {
  page: number;
  perPage: number;
  search?: string;
}): Promise<{ rows: MarketplaceInventoryRow[]; meta: ReturnsRowsMeta | null }> {
  const params = new URLSearchParams({
    page: String(opts.page),
    per_page: String(opts.perPage),
  });
  const search = String(opts.search ?? '').trim();
  if (search) {
    params.set('search', search);
  }

  const json = await fetchJson(`/api/v1/crm/marketplace/returns-rows?${params.toString()}`);

  const data = Array.isArray((json as { data?: unknown }).data)
    ? ((json as { data: ReturnsRowsApiItem[] }).data ?? [])
    : [];

  return {
    rows: data.map(marketplaceInventoryRowFromReturnsApi),
    meta: parseReturnsMeta(json),
  };
}

export async function fetchMarketplaceReturnsTodayCount(): Promise<number> {
  const { meta } = await fetchMarketplaceReturnsRows({ page: 1, perPage: 1 });
  return meta?.returned_today ?? 0;
}

export const MARKETPLACE_RETURNS_TODAY_EVENT = 'erp-returns-today-updated';

export function dispatchMarketplaceReturnsTodayCount(count: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(MARKETPLACE_RETURNS_TODAY_EVENT, {
      detail: { count: Math.max(0, Number(count) || 0) },
    }),
  );
}
