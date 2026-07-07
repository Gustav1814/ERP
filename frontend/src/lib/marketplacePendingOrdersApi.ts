import { fetchJson } from '@/src/lib/api';

export type MarketplacePendingOrder = {
  id: number;
  source_order_id: string | null;
  company_id: number;
  company_name: string;
  order_pushed_at: string | null;
  created_at: string | null;
  total_rows: number;
  pushed_rows: number;
  pending_rows: number;
  today_pushed_rows: number;
  unlisted_rows: number;
};

export type MarketplacePendingOrdersMeta = {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
};

export async function fetchMarketplacePendingOrders(params: {
  page?: number;
  perPage?: number;
  search?: string;
}): Promise<{ orders: MarketplacePendingOrder[]; meta: MarketplacePendingOrdersMeta }> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.perPage) qs.set('per_page', String(params.perPage));
  if (params.search?.trim()) qs.set('search', params.search.trim());

  const url = `/api/v1/crm/marketplace/pending-orders${qs.toString() ? `?${qs}` : ''}`;
  const json = await fetchJson(url);
  const data = Array.isArray(json?.data) ? json.data : [];
  const meta = json?.meta ?? { current_page: 1, per_page: 50, total: 0, last_page: 1 };

  return { orders: data, meta };
}
