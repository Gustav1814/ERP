import { formatIsoAsMdy, isIsoDate, todayIsoLocal } from '@/src/lib/erpOrderDates';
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

export type MarketplaceAdjustmentItem = {
  id: string;
  label: string;
  value: string;
  enabled: boolean;
  custom?: boolean;
};

export function marketplaceAdjustmentDisplayLabel(label: string): string {
  const clean = label.trim();
  if (!clean) return '';
  return /^market\s+place\b/i.test(clean) ? clean : `Market place ${clean}`;
}

export function marketplaceAdjustmentModalLabel(label: string): string {
  return label.trim().replace(/^market\s+place\s+/i, '');
}

export const DEFAULT_MARKETPLACE_ADJUSTMENTS: MarketplaceAdjustmentItem[] = [
  { id: 'processor', label: marketplaceAdjustmentDisplayLabel('processor'), value: '', enabled: false },
  { id: 'ram', label: marketplaceAdjustmentDisplayLabel('ram'), value: '', enabled: false },
  { id: 'gpu', label: marketplaceAdjustmentDisplayLabel('gpu'), value: '', enabled: false },
  { id: 'ssd', label: marketplaceAdjustmentDisplayLabel('ssd'), value: '', enabled: false },
  { id: 'notes', label: marketplaceAdjustmentDisplayLabel('notes'), value: '', enabled: false },
];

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

function slugifyMarketplaceAdjustmentLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeMarketplaceAdjustments(value: unknown): MarketplaceAdjustmentItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const record = item as Record<string, unknown>;
    const rawId = String(record.id ?? '').trim().toLowerCase();
    const custom = Boolean(record.custom);
    const defaultItem = DEFAULT_MARKETPLACE_ADJUSTMENTS.find((base) => base.id === rawId);
    const label = defaultItem?.label ?? marketplaceAdjustmentDisplayLabel(String(record.label ?? ''));
    const id = rawId || `${custom ? 'custom-' : ''}${slugifyMarketplaceAdjustmentLabel(label) || index}`;
    if (!id || !label || seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      label,
      value: String(record.value ?? '').trim(),
      enabled: Boolean(record.enabled),
      custom,
    }];
  });
}

export function marketplaceAdjustmentsForEditing(value: unknown): MarketplaceAdjustmentItem[] {
  const existing = normalizeMarketplaceAdjustments(value);
  const byId = new Map(existing.map((item) => [item.id, item]));
  const defaults = DEFAULT_MARKETPLACE_ADJUSTMENTS.map((item) => ({
    ...item,
    ...(byId.get(item.id) ?? {}),
    label: item.label,
  }));
  const custom = existing.filter((item) => !DEFAULT_MARKETPLACE_ADJUSTMENTS.some((base) => base.id === item.id));
  return [...defaults, ...custom];
}

export function marketplaceAdjustmentColumnKey(label: string): string {
  return `custom-${slugifyMarketplaceAdjustmentLabel(label) || Date.now()}`;
}

export function marketplacePkValuesFromSummary(
  summary: SummaryRowKeySource &
    Partial<MarketplacePkFieldValues> & {
      marketplace_adjustments?: unknown;
    },
): MarketplacePkFieldValues & { marketplace_adjustments: MarketplaceAdjustmentItem[] } {
  return {
    pk_status: String(summary.pk_status ?? '').trim(),
    pk_date: String(summary.pk_date ?? '').trim(),
    asin: String(summary.asin ?? '').trim(),
    pk_team_notes: String(summary.pk_team_notes ?? '').trim(),
    marketplace_adjustments: normalizeMarketplaceAdjustments(summary.marketplace_adjustments),
  };
}

/** Stable fingerprint of all marketplace PK values on the summary table (for dirty detection). */
export function marketplacePkFingerprint(
  rows: Array<{ summary: SummaryRowKeySource & Partial<MarketplacePkFieldValues> }>,
): string {
  const map: Record<string, MarketplacePkFieldValues & { marketplace_adjustments: MarketplaceAdjustmentItem[] }> = {};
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

/** Pending Processing default: today when no PK date saved yet. */
export function marketplacePkDateOrToday(value: string | null | undefined): string {
  const normalized = normalizeMarketplacePkDate(value);
  return normalized || todayIsoLocal();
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
