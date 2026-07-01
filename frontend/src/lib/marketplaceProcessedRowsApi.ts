import { fetchJson } from '@/src/lib/api';
import type { MarketplaceInventoryRow } from '@/src/lib/marketplaceProcessedRows';

export type MarketplaceProcessedRowsMeta = {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  stage_total?: number;
  unique_orders?: number;
  tab_counts?: { all: number; by_type: Record<string, number> };
};

export async function fetchMarketplaceProcessedRows(params: {
  stage: 'processed' | 'listed' | 'sold' | 'lost';
  page?: number;
  perPage?: number;
  search?: string;
  listedType?: string;
}): Promise<{ rows: MarketplaceInventoryRow[]; meta: MarketplaceProcessedRowsMeta }> {
  const qs = new URLSearchParams();
  qs.set('stage', params.stage);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.perPage) qs.set('per_page', String(params.perPage));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.listedType && params.listedType !== 'all') qs.set('listed_type', params.listedType);

  const url = `/api/v1/crm/marketplace/processed-rows?${qs}`;
  const json = await fetchJson(url);
  const data = Array.isArray(json?.data) ? json.data : [];
  const meta = json?.meta ?? { current_page: 1, per_page: 50, total: 0, last_page: 1 };

  const rows: MarketplaceInventoryRow[] = data.map((item: any, idx: number) => ({
    key: `${item.erp_order_id}:${item.id}:${idx}`,
    order: {
      id: item.erp_order_id,
      source_order_id: item.order_source_order_id,
      company_id: item.company_id,
      crm_payload_json: null,
    } as any,
    companyName: item.company_name ?? '',
    deviceId: String(item.id),
    summaryIdx: 0,
    inventoryType: item.inventory_type ?? '',
    summary: item.summary ?? {},
    rawSummary: item.summary ?? {},
  }));

  return { rows, meta };
}

/** Fetches every row for the stage (paginates at 200 until complete). */
export async function fetchAllMarketplaceProcessedRows(params: {
  stage: 'processed' | 'listed' | 'sold' | 'lost';
  search?: string;
  listedType?: string;
}): Promise<MarketplaceInventoryRow[]> {
  const perPage = 200;
  const first = await fetchMarketplaceProcessedRows({ ...params, page: 1, perPage });
  const allRows = [...first.rows];

  for (let page = 2; page <= first.meta.last_page; page += 1) {
    const next = await fetchMarketplaceProcessedRows({ ...params, page, perPage });
    allRows.push(...next.rows);
  }

  return allRows;
}
