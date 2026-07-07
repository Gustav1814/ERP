export const MARKETPLACE_LISTING_STATUS_OPTIONS = ['Active Listing', 'Pending Listing', 'Sold'] as const;

export type MarketplaceListingStatusOption = (typeof MARKETPLACE_LISTING_STATUS_OPTIONS)[number];

export function marketplaceListingStatusOptions(allowedNames?: string[]): string[] {
  const options = (allowedNames ?? []).map((name) => String(name ?? '').trim()).filter(Boolean);
  return options.length > 0 ? options : [...MARKETPLACE_LISTING_STATUS_OPTIONS];
}

export function normalizeMarketplaceListingStatus(
  value: string | null | undefined,
  allowedNames?: string[],
): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed === '—') return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'active listing' || lower === 'listing active') return 'Active Listing';
  if (lower === 'pending listing') return 'Pending Listing';
  if (lower === 'sold') return 'Sold';
  if (marketplaceListingStatusOptions(allowedNames).includes(trimmed)) return trimmed;
  return trimmed;
}

export function marketplaceListingStatusIsSold(value: string | null | undefined): boolean {
  return normalizeMarketplaceListingStatus(value).toLowerCase() === 'sold';
}

export function marketplaceListingStatusIsActive(value: string | null | undefined): boolean {
  return normalizeMarketplaceListingStatus(value).toLowerCase() === 'active listing';
}

export function marketplaceListingStatusIsPending(value: string | null | undefined): boolean {
  return normalizeMarketplaceListingStatus(value).toLowerCase() === 'pending listing';
}

export function marketplaceListingStatusIsUnlist(value: string | null | undefined): boolean {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '') === 'unlist';
}

export function marketplaceListingStatusLabel(value: string | null | undefined, allowedNames?: string[]): string {
  const normalized = normalizeMarketplaceListingStatus(value, allowedNames);
  return normalized || '—';
}
