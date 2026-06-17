import { fetchWithFallback } from '@/src/lib/api';
import { orderPatchFromApiData } from '@/src/lib/orderPatchFromApi';
import type { OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import type { MarketplaceInventoryRow } from '@/src/lib/marketplaceProcessedRows';
import type { MarketplaceAdjustmentItem } from '@/src/lib/marketplacePkFields';

function extractApiErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const message = (payload as { message?: unknown }).message;
  if (typeof message === 'string' && message.trim()) return message;
  const errors = (payload as { errors?: Record<string, string[]> }).errors;
  if (errors && typeof errors === 'object') {
    const flat = Object.values(errors).flat().join(' ');
    if (flat.trim()) return flat;
  }
  return fallback;
}

export type MarketplaceSummaryRowPatchBody = {
  serial_number?: string;
  order_id?: string;
  pk_status?: string;
  pk_date?: string;
  asin?: string;
  pk_team_notes?: string;
  marketplace_shipment_id?: string;
  marketplace_shipment_date?: string;
  marketplace_listing_status?: string;
  marketplace_listed_type?: string;
  marketplace_adjustments?: MarketplaceAdjustmentItem[];
  move_to_processed?: boolean;
  move_to_listed?: boolean;
  push_to_marketplace?: boolean;
  mark_pulled?: boolean;
};

export async function patchMarketplaceSummaryRow(
  orderId: number,
  body: MarketplaceSummaryRowPatchBody,
): Promise<{ patch: OrderSavedPatch; data: Record<string, unknown> }> {
  const res = await fetchWithFallback(`/api/v1/crm/orders/${orderId}/marketplace-summary-row`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, 'Unable to update marketplace row.'));
  }
  const data =
    json?.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : {};
  return { patch: orderPatchFromApiData(data), data };
}

export async function moveMarketplaceInventoryRowsToProcessed(
  rows: MarketplaceInventoryRow[],
): Promise<{ patch: OrderSavedPatch; data: Record<string, unknown> } | null> {
  let last: { patch: OrderSavedPatch; data: Record<string, unknown> } | null = null;
  for (const row of rows) {
    last = await patchMarketplaceSummaryRow(Number(row.order.id), {
      serial_number: String(row.summary.serial_number ?? ''),
      order_id: String(row.summary.order_id ?? ''),
      move_to_processed: true,
    });
  }
  return last;
}

export async function moveMarketplaceInventoryRowsToListed(
  rows: MarketplaceInventoryRow[],
): Promise<{ patch: OrderSavedPatch; data: Record<string, unknown> } | null> {
  let last: { patch: OrderSavedPatch; data: Record<string, unknown> } | null = null;
  for (const row of rows) {
    last = await patchMarketplaceSummaryRow(Number(row.order.id), {
      serial_number: String(row.summary.serial_number ?? ''),
      order_id: String(row.summary.order_id ?? ''),
      move_to_listed: true,
    });
  }
  return last;
}

export async function pushMarketplaceInventoryRows(
  orderId: number,
  rows: Array<{ summary: Record<string, unknown> }>,
): Promise<{ patch: OrderSavedPatch; data: Record<string, unknown> } | null> {
  let last: { patch: OrderSavedPatch; data: Record<string, unknown> } | null = null;
  for (const row of rows) {
    last = await patchMarketplaceSummaryRow(orderId, {
      serial_number: String(row.summary.serial_number ?? ''),
      order_id: String(row.summary.order_id ?? ''),
      push_to_marketplace: true,
    });
  }
  return last;
}
