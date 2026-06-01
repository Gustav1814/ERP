import type { OrderDetailRow } from '@/src/data/companies';
import { formatOrderDisplayDate, isIsoDate } from '@/src/lib/erpOrderDates';
import { normalizeMarketplacePkStatus } from '@/src/lib/marketplacePkStatus';

export type MarketplaceSummaryCells = {
  pkStatus: string;
  date: string;
  asin: string;
  pkTeamNotes: string;
};

type SummaryLike = {
  order_id?: string;
  serial_number?: string;
  pk_status?: string;
  pk_date?: string;
  asin?: string;
  pk_team_notes?: string;
};

function norm(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase();
}

function display(value: string | null | undefined): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

/**
 * Marketplace Date column only uses explicitly saved `pk_date`.
 * Not linked to order pickup/delivered dates, wipe calendar, or marketplace_pushed_at.
 */
function formatMarketplacePkDate(summary: SummaryLike): string {
  const explicit = String(summary.pk_date ?? '').trim();
  if (!explicit) return '—';
  return isIsoDate(explicit) ? formatOrderDisplayDate(explicit) : explicit;
}

function matchDetailRow(
  detailRows: OrderDetailRow[],
  summary: SummaryLike,
  rowIndex: number,
): OrderDetailRow | undefined {
  const serial = norm(summary.serial_number);
  const orderId = norm(summary.order_id);

  if (serial) {
    const bySerial = detailRows.find((row) => norm(row.serial_number) === serial);
    if (bySerial) return bySerial;
  }

  if (orderId) {
    const byOrder = detailRows.find((row) => {
      const seq = norm(row.order_seq);
      return seq === orderId || seq.endsWith(orderId) || orderId.endsWith(seq);
    });
    if (byOrder) return byOrder;
  }

  return detailRows[rowIndex];
}

export function resolveMarketplaceSummaryCells(
  detailRows: OrderDetailRow[],
  summary: SummaryLike,
  rowIndex: number,
  allowedPkStatuses: string[] = [],
): MarketplaceSummaryCells {
  const detail = matchDetailRow(detailRows, summary, rowIndex);

  return {
    pkStatus: display(
      normalizeMarketplacePkStatus(summary.pk_status, allowedPkStatuses) ||
        normalizeMarketplacePkStatus(detail?.pk_status, allowedPkStatuses),
    ),
    date: formatMarketplacePkDate(summary),
    asin: display(summary.asin || detail?.asin),
    pkTeamNotes: display(summary.pk_team_notes),
  };
}
