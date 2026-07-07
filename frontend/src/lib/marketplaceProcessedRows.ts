import type { ErpOrder } from '@/src/data/companies';
import { todayIsoLocal } from '@/src/lib/erpOrderDates';
import {
  marketplaceListingStatusIsActive,
  marketplaceListingStatusIsSold,
} from '@/src/lib/marketplaceListingStatus';
import { marketplaceListedTypeRequiresShipment, normalizeMarketplaceListedType } from '@/src/lib/marketplaceListedType';
import {
  marketplaceRowExcludedFromMarketplace,
  type MarketplaceRowExclusionContext,
} from '@/src/lib/marketplaceServiceExclusion';
import { marketplacePkStatusIsListed, normalizeMarketplacePkStatus } from '@/src/lib/marketplacePkStatus';

export type MarketplaceStageRowFilter = 'pending-processing' | 'processed' | 'listed' | 'sold' | 'returns' | 'lost';

export type MarketplaceInventoryRow = {
  key: string;
  order: ErpOrder & { company_name?: string; source_order_id?: string };
  companyName: string;
  deviceId: string;
  summaryIdx: number;
  inventoryType: string;
  summary: Record<string, unknown>;
};

function textValue(value: unknown): string {
  return String(value ?? '').trim();
}

export function isMarketplaceReturnProcessingOrderId(orderId: unknown): boolean {
  return /-R\d+$/i.test(textValue(orderId));
}

/** Returns tab display: `HB037072-2` + return count → `HB037072-2-R1`. */
export function formatReturnedOrderIdDisplay(orderId: unknown, returnCount?: unknown): string {
  const base = textValue(orderId);
  if (!base) return '';
  if (/-R\d+$/i.test(base)) return base;
  const count = Math.max(1, Number(returnCount) || 0);
  return `${base}-R${count}`;
}

function deviceSummaries(device: Record<string, unknown>): Record<string, unknown>[] {
  const summaries = device.summaries;
  if (Array.isArray(summaries) && summaries.length > 0) {
    return summaries.filter(
      (summary) => summary && typeof summary === 'object' && !Array.isArray(summary),
    ) as Record<string, unknown>[];
  }
  const summary = device.summary;
  if (summary && typeof summary === 'object' && !Array.isArray(summary)) {
    return [summary as Record<string, unknown>];
  }
  return [];
}

function resolveInventoryType(device: Record<string, unknown>, summary: Record<string, unknown>): string {
  return textValue(device.inventory_type) || textValue(summary.device_type);
}

export type MarketplaceOrderPushMetrics = {
  totalRows: number;
  pushedRows: number;
  pushedTodayRows: number;
};

function marketplacePushDateKey(value: unknown): string {
  const raw = textValue(value);
  if (!raw) return '';
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (isoPrefix) return isoPrefix[1]!;
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function marketplaceOrderPushMetrics(
  order: ErpOrder & { company_name?: string },
  todayIso: string = todayIsoLocal(),
): MarketplaceOrderPushMetrics {
  const rows = marketplaceInventoryRowsFromOrder(order);
  const pushedRows = rows.filter((row) => marketplaceRowIsPushed(row.summary));
  const pushedTodayRows = pushedRows.filter(
    (row) => marketplacePushDateKey(row.summary.marketplace_pushed_at) === todayIso,
  );
  return {
    totalRows: rows.length,
    pushedRows: pushedRows.length,
    pushedTodayRows: pushedTodayRows.length,
  };
}

export function marketplaceInventoryRowsFromOrder(
  order: ErpOrder & { company_name?: string },
): MarketplaceInventoryRow[] {
  const inventoryDetail = (order.crm_payload_json?.inventory_detail ?? {}) as Record<string, unknown>;
  const devices = Array.isArray(inventoryDetail.devices) ? inventoryDetail.devices : [];
  const rows: MarketplaceInventoryRow[] = [];

  devices.forEach((device, deviceIndex) => {
    if (!device || typeof device !== 'object' || Array.isArray(device)) return;
    const entry = device as Record<string, unknown>;
    const deviceId = textValue(entry.id) || String(deviceIndex);
    const summaries = deviceSummaries(entry);
    summaries.forEach((summary, summaryIdx) => {
      const serial = textValue(summary.serial_number).toLowerCase();
      const orderLineId = textValue(summary.order_id).toLowerCase();
      rows.push({
        key: `${order.id}:${deviceId}:${summaryIdx}:${serial || orderLineId || summaryIdx}`,
        order,
        companyName: textValue(order.company_name),
        deviceId,
        summaryIdx,
        inventoryType: resolveInventoryType(entry, summary),
        summary,
      });
    });
  });

  return rows.filter(
    (row) =>
      !marketplaceRowExcludedFromMarketplace({
        order,
        inventoryType: row.inventoryType,
        summary: row.summary,
      }),
  );
}

export function marketplaceRowIsProcessed(summary: Record<string, unknown>): boolean {
  return textValue(summary.marketplace_processed_at) !== '';
}

/** Row is on Marketplace only when it carries its own push stamp — never inferred from the order. */
export function marketplaceRowIsPushed(summary: Record<string, unknown>): boolean {
  return textValue(summary.marketplace_pushed_at) !== '';
}

export function marketplaceRowIsPulled(summary: Record<string, unknown>): boolean {
  const value = summary.pulled;
  if (value === true || value === 1 || value === '1') return true;
  return false;
}

export function marketplaceRowIsLost(summary: Record<string, unknown>): boolean {
  const value = summary.lost;
  if (value === true || value === 1 || value === '1') return true;
  return false;
}

export function marketplaceRowIsUnlisted(summary: Record<string, unknown>): boolean {
  return textValue(summary.marketplace_unlisted_at) !== '';
}

export function marketplaceRowUnlistReason(summary: Record<string, unknown>): string {
  return textValue(summary.marketplace_unlist_reason);
}

export function marketplaceRowIsReturned(summary: Record<string, unknown>): boolean {
  const value = summary.returned;
  if (value === true || value === 1 || value === '1') return true;
  return false;
}

export function orderMarketplacePushedAtOrderLevel(order: ErpOrder): boolean {
  return order.marketplace_pushed_at != null && textValue(order.marketplace_pushed_at) !== '';
}

export function orderHasMarketplaceRowPushes(
  order: ErpOrder & { company_name?: string },
): boolean {
  return marketplaceInventoryRowsFromOrder(order).some((row) => marketplaceRowIsPushed(row.summary));
}

export function marketplaceRowIsPending(summary: Record<string, unknown>): boolean {
  if (!marketplaceRowIsPushed(summary)) return false;
  if (marketplaceRowIsProcessed(summary)) return false;
  return !marketplacePkStatusIsListed(textValue(summary.pk_status));
}

function marketplaceRowExcluded(
  summary: Record<string, unknown>,
  context?: Omit<MarketplaceRowExclusionContext, 'summary' | 'order'> & {
    order?: Pick<ErpOrder, 'crm_payload_json'>;
  },
): boolean {
  if (!context?.order) return false;
  return marketplaceRowExcludedFromMarketplace({
    order: context.order,
    inventoryType: context.inventoryType ?? textValue(summary.device_type),
    summary,
    classificationByType: context.classificationByType,
  });
}

export function marketplaceRowCanPushToMarketplace(
  summary: Record<string, unknown>,
  context?: Omit<MarketplaceRowExclusionContext, 'summary' | 'order'> & {
    order?: Pick<ErpOrder, 'crm_payload_json'>;
  },
): boolean {
  if (marketplaceRowIsPushed(summary)) return false;
  if (marketplaceRowExcluded(summary, context)) return false;
  return true;
}

export function marketplaceRowIsSold(summary: Record<string, unknown>): boolean {
  return marketplaceListingStatusIsSold(textValue(summary.marketplace_listing_status));
}

export function marketplaceRowIsListed(summary: Record<string, unknown>): boolean {
  return marketplaceListingStatusIsActive(textValue(summary.marketplace_listing_status));
}

export function marketplaceRowsForStage(
  orders: Array<ErpOrder & { company_name?: string }>,
  stage: MarketplaceStageRowFilter,
): MarketplaceInventoryRow[] {
  const all = orders.flatMap((order) => marketplaceInventoryRowsFromOrder(order));
  if (stage === 'processed') {
    return all.filter(
      (row) =>
        marketplaceRowIsProcessed(row.summary) &&
        !marketplaceRowIsListed(row.summary) &&
        !marketplaceRowIsSold(row.summary) &&
        !marketplaceRowIsLost(row.summary),
    );
  }
  if (stage === 'listed') {
    return all.filter(
      (row) =>
        marketplaceRowIsProcessed(row.summary) &&
        marketplaceRowIsListed(row.summary) &&
        !marketplaceRowIsReturned(row.summary),
    );
  }
  if (stage === 'sold') {
    return all.filter((row) => marketplaceRowIsSold(row.summary));
  }
  if (stage === 'returns') {
    return all.filter((row) => marketplaceRowIsReturned(row.summary));
  }
  if (stage === 'lost') {
    return all.filter((row) => marketplaceRowIsLost(row.summary));
  }
  return all.filter((row) => marketplaceRowIsPending(row.summary));
}

export function marketplaceRowCanMoveToProcessed(
  summary: Record<string, unknown>,
  context?: Omit<MarketplaceRowExclusionContext, 'summary' | 'order'> & {
    order?: Pick<ErpOrder, 'crm_payload_json'>;
  },
): boolean {
  if (marketplaceRowExcluded(summary, context)) return false;
  if (!marketplaceRowIsPushed(summary)) return false;
  const pkStatus = normalizeMarketplacePkStatus(String(summary.pk_status ?? ''));
  return pkStatus !== '' && textValue(summary.marketplace_processed_at) === '';
}

export function marketplaceRowCanMoveToListed(
  summary: Record<string, unknown>,
  context?: Omit<MarketplaceRowExclusionContext, 'summary' | 'order'> & {
    order?: Pick<ErpOrder, 'crm_payload_json'>;
  },
): boolean {
  if (marketplaceRowExcluded(summary, context)) return false;
  if (!marketplaceRowIsProcessed(summary)) return false;
  if (marketplaceRowIsListed(summary) || marketplaceRowIsSold(summary)) return false;
  const listedType = normalizeMarketplaceListedType(String(summary.marketplace_listed_type ?? ''));
  if (listedType === '') return false;
  if (marketplaceListedTypeRequiresShipment(listedType)) {
    if (textValue(summary.marketplace_shipment_id) === '') return false;
    if (textValue(summary.marketplace_shipment_date) === '') return false;
  }
  return true;
}

export function marketplaceDisplayNextStep(summary: Record<string, unknown>): string {
  const returnsNextStep = textValue(summary.returns_next_step);
  if (returnsNextStep !== '') return returnsNextStep;
  return textValue(summary.next_step);
}

export function marketplaceDisplayNotes(summary: Record<string, unknown>): string {
  const returnsNotes = textValue(summary.returns_notes);
  if (returnsNotes !== '') return returnsNotes;
  return textValue(summary.notes);
}

export function marketplaceRowSearchBlob(row: MarketplaceInventoryRow): string {
  return [
    row.order.source_order_id,
    row.companyName,
    row.inventoryType,
    row.summary.order_id,
    row.summary.serial_number,
    row.summary.location,
    row.summary.part_number,
    row.summary.model_type,
    row.summary.asin,
    row.summary.pk_status,
    row.summary.pk_team_notes,
    row.summary.next_step,
    row.summary.notes,
    row.summary.returns_next_step,
    row.summary.returns_notes,
    row.summary.pk_date,
    row.summary.marketplace_shipment_id,
    row.summary.marketplace_shipment_date,
    row.summary.marketplace_listing_status,
    row.summary.marketplace_listed_type,
    row.summary.returned_date,
  ]
    .map((value) => textValue(value).toLowerCase())
    .join(' ');
}
