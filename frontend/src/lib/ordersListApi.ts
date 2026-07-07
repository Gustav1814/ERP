import { fetchJson } from '@/src/lib/api';
import type { OrdersListFilters } from '@/src/lib/ordersListFilters';

export type OrdersListMeta = {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  totals: { total: number; completed: number; new_24h: number };
  filter_option_counts: {
    statuses: Record<string, number>;
    companies: Record<string, number>;
    services: Record<string, number>;
  };
};

const EMPTY_META: OrdersListMeta = {
  current_page: 1,
  per_page: 50,
  total: 0,
  last_page: 1,
  totals: { total: 0, completed: 0, new_24h: 0 },
  filter_option_counts: { statuses: {}, companies: {}, services: {} },
};

export async function fetchOrdersList(params: {
  page?: number;
  perPage?: number;
  search?: string;
  filters?: OrdersListFilters;
}): Promise<{ orders: any[]; meta: OrdersListMeta }> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.perPage) qs.set('per_page', String(params.perPage));
  if (params.search?.trim()) qs.set('search', params.search.trim());

  const filters = params.filters;
  if (filters) {
    for (const status of filters.statuses) qs.append('statuses[]', status);
    for (const company of filters.companies) qs.append('companies[]', company);
    for (const service of filters.services) qs.append('services[]', service);
    if (filters.pickupFrom) qs.set('pickup_from', filters.pickupFrom);
    if (filters.pickupTo) qs.set('pickup_to', filters.pickupTo);
  }

  const query = qs.toString();
  const url = `/api/v1/crm/orders${query ? `?${query}` : ''}`;
  const json = await fetchJson(url);
  const orders = Array.isArray(json?.data) ? json.data : [];
  const meta: OrdersListMeta = { ...EMPTY_META, ...(json?.meta ?? {}) };

  return { orders, meta };
}
