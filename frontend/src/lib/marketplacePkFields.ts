import { formatIsoAsMdy, isIsoDate } from '@/src/lib/erpOrderDates';
import { normalizeWipeCalendarValue } from '@/src/lib/summaryCsvImport';

/**
 * Marketplace-only PK columns on summary rows. These must not be sent on general
 * order/inventory PATCH — use PATCH .../marketplace-summary-row instead.
 */
export const MARKETPLACE_PK_SUMMARY_KEYS = [
  'pk_status',
  'pk_date',
  'asin',
  'pk_team_notes',
] as const;

export type MarketplacePkSummaryKey = (typeof MARKETPLACE_PK_SUMMARY_KEYS)[number];

export function stripMarketplacePkFromSummary<T extends Record<string, unknown>>(summary: T): T {
  const next = { ...summary };
  for (const key of MARKETPLACE_PK_SUMMARY_KEYS) {
    delete next[key];
  }
  return next;
}

/** Remove PK fields before general inventory save so they cannot overwrite order-linked dates. */
export function stripMarketplacePkFromInventoryDetail(
  body: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...body };

  if (next.summary && typeof next.summary === 'object' && !Array.isArray(next.summary)) {
    next.summary = stripMarketplacePkFromSummary(next.summary as Record<string, unknown>);
  }

  if (Array.isArray(next.devices)) {
    next.devices = next.devices.map((device) => {
      if (!device || typeof device !== 'object' || Array.isArray(device)) return device;
      const row = device as Record<string, unknown>;
      if (!row.summary || typeof row.summary !== 'object' || Array.isArray(row.summary)) {
        return device;
      }
      return {
        ...row,
        summary: stripMarketplacePkFromSummary(row.summary as Record<string, unknown>),
      };
    });
  }

  return next;
}

export function shouldStripMarketplacePkOnInventorySave(
  isMarketplaceView: boolean,
  marketplacePushedAt: string | null | undefined,
): boolean {
  return isMarketplaceView && Boolean(String(marketplacePushedAt ?? '').trim());
}

export type MarketplacePkFieldValues = {
  pk_status: string;
  pk_date: string;
  asin: string;
  pk_team_notes: string;
};

type SummaryRowKeySource = {
  serial_number?: string;
  order_id?: string;
};

export function marketplacePkRowKey(summary: SummaryRowKeySource): string {
  const serial = String(summary.serial_number ?? '').trim().toLowerCase();
  const orderId = String(summary.order_id ?? '').trim().toLowerCase();
  if (serial) return `serial:${serial}`;
  if (orderId) return `order:${orderId}`;
  return '';
}

export function marketplacePkValuesFromSummary(summary: SummaryRowKeySource & Partial<MarketplacePkFieldValues>): MarketplacePkFieldValues {
  return {
    pk_status: String(summary.pk_status ?? '').trim(),
    pk_date: String(summary.pk_date ?? '').trim(),
    asin: String(summary.asin ?? '').trim(),
    pk_team_notes: String(summary.pk_team_notes ?? '').trim(),
  };
}

/** Stable fingerprint of all marketplace PK values on the summary table (for dirty detection). */
export function marketplacePkFingerprint(
  rows: Array<{ summary: SummaryRowKeySource & Partial<MarketplacePkFieldValues> }>,
): string {
  const map: Record<string, MarketplacePkFieldValues> = {};
  for (const row of rows) {
    const key = marketplacePkRowKey(row.summary);
    if (!key) continue;
    map[key] = marketplacePkValuesFromSummary(row.summary);
  }
  return JSON.stringify(map);
}

/** Normalize marketplace PK date to YYYY-MM-DD for the calendar control. */
export function normalizeMarketplacePkDate(value: string | null | undefined): string {
  return normalizeWipeCalendarValue(String(value ?? '').trim());
}

export function formatMarketplacePkDateDisplay(value: string | null | undefined): string {
  const iso = normalizeMarketplacePkDate(value);
  if (!iso) return '—';
  return isIsoDate(iso) ? formatIsoAsMdy(iso) : iso;
}

export function findMarketplacePkRowsToPersist<
  T extends SummaryRowKeySource & Partial<MarketplacePkFieldValues>,
>(
  rows: Array<{ deviceId: string; summaryIdx: number; summary: T }>,
  savedFingerprint: string,
): Array<{ deviceId: string; summaryIdx: number; summary: T }> {
  let saved: Record<string, MarketplacePkFieldValues> = {};
  try {
    saved = JSON.parse(savedFingerprint || '{}') as Record<string, MarketplacePkFieldValues>;
  } catch {
    saved = {};
  }
  return rows.filter(({ summary }) => {
    const key = marketplacePkRowKey(summary);
    if (!key) return false;
    const current = marketplacePkValuesFromSummary(summary);
    const previous = saved[key];
    return !previous || JSON.stringify(previous) !== JSON.stringify(current);
  });
}
