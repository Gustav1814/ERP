export const MARKETPLACE_LISTING_STATUS_OPTIONS = ['Listing Active', 'Sold'] as const;

export type MarketplaceListingStatusOption = (typeof MARKETPLACE_LISTING_STATUS_OPTIONS)[number];

export function normalizeMarketplaceListingStatus(value: string | null | undefined): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed === '—') return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'listing active') return 'Listing Active';
  if (lower === 'sold') return 'Sold';
  if ((MARKETPLACE_LISTING_STATUS_OPTIONS as readonly string[]).includes(trimmed)) return trimmed;
  return trimmed;
}

export function marketplaceListingStatusIsSold(value: string | null | undefined): boolean {
  return normalizeMarketplaceListingStatus(value).toLowerCase() === 'sold';
}

export function marketplaceListingStatusLabel(value: string | null | undefined): string {
  const normalized = normalizeMarketplaceListingStatus(value);
  return normalized || '—';
}
