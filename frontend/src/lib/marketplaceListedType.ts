export const MARKETPLACE_LISTED_TYPE_OPTIONS = ['FBA', 'FBM', 'eBay/Others'] as const;

export type MarketplaceListedTypeOption = (typeof MARKETPLACE_LISTED_TYPE_OPTIONS)[number];

export function marketplaceListedTypeOptions(allowedNames?: string[]): string[] {
  const options = (allowedNames ?? []).map((name) => String(name ?? '').trim()).filter(Boolean);
  return options.length > 0 ? options : [...MARKETPLACE_LISTED_TYPE_OPTIONS];
}

export function normalizeMarketplaceListedType(
  value: string | null | undefined,
  allowedNames?: string[],
): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed === '—') return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'fba') return 'FBA';
  if (lower === 'fbm') return 'FBM';
  if (lower === 'ebay/others' || lower === 'ebay others' || lower === 'ebay') return 'eBay/Others';
  if (marketplaceListedTypeOptions(allowedNames).includes(trimmed)) return trimmed;
  return trimmed;
}

export function marketplaceListedTypeRequiresShipment(value: string | null | undefined): boolean {
  return normalizeMarketplaceListedType(value).toLowerCase() === 'fba';
}

export function marketplaceListedTypeLabel(value: string | null | undefined, allowedNames?: string[]): string {
  const normalized = normalizeMarketplaceListedType(value, allowedNames);
  return normalized || '—';
}

export function marketplaceRowListedType(
  summary: Record<string, unknown>,
  allowedNames?: string[],
): string {
  return normalizeMarketplaceListedType(String(summary.marketplace_listed_type ?? ''), allowedNames);
}

export function marketplaceRowMatchesListedTypeTab(
  summary: Record<string, unknown>,
  tab: string,
  allowedNames?: string[],
): boolean {
  if (tab === 'all') return true;
  return marketplaceRowListedType(summary, allowedNames) === tab;
}

export function marketplaceListedTypeTabCounts(
  rows: Array<{ summary: Record<string, unknown> }>,
  allowedNames?: string[],
): { all: number; byType: Record<string, number> } {
  const byType: Record<string, number> = {};
  for (const option of marketplaceListedTypeOptions(allowedNames)) {
    byType[option] = 0;
  }
  let all = 0;
  for (const row of rows) {
    all += 1;
    const listedType = marketplaceRowListedType(row.summary, allowedNames);
    if (listedType && listedType in byType) {
      byType[listedType] += 1;
    }
  }
  return { all, byType };
}
