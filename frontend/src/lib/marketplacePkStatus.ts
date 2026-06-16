/** Fallback when settings API is unavailable (matches migration seed). */
export const DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS = [
  'FBA Listing Created',
  'FBM Listing Created',
  'Other Markets - listed',
  'eBay with Issues',
  'Move to Recycle',
  'UAE',
  'Sold Wholesale',
] as const;

/** @deprecated Use DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS */
export const MARKETPLACE_PK_STATUS_OPTIONS = DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS;

export type MarketplacePkStatusOption = string;

const LEGACY_PK_STATUS_ALIASES: Record<string, string> = {
  'other markets - listed': 'Other Markets - listed',
  'Other Markets - Listed': 'Other Markets - listed',
  'sold wholesale': 'Sold Wholesale',
  'sold Wholesale': 'Sold Wholesale',
  'SOLD Wholesale': 'Sold Wholesale',
  'ebay with issues': 'eBay with Issues',
  'move to recycle': 'Move to Recycle',
  'fba listing created': 'FBA Listing Created',
  'fbm listing created': 'FBM Listing Created',
  uae: 'UAE',
};

function optionSet(names: string[]): Set<string> {
  return new Set(names.map((n) => n.trim()).filter(Boolean));
}

export function normalizeMarketplacePkStatus(
  value: string | null | undefined,
  allowedNames: string[] = [],
): string {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed === '—') return '';
  const allowed = allowedNames.length > 0 ? allowedNames : [...DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS];
  const set = optionSet(allowed);
  if (set.has(trimmed)) return trimmed;
  const alias = LEGACY_PK_STATUS_ALIASES[trimmed] ?? LEGACY_PK_STATUS_ALIASES[trimmed.toLowerCase()];
  if (alias && set.has(alias)) return alias;
  return trimmed;
}

export function isMarketplacePkStatusOption(
  value: string | null | undefined,
  allowedNames: string[] = [],
): boolean {
  const normalized = normalizeMarketplacePkStatus(value, allowedNames);
  if (normalized === '') return true;
  const allowed = allowedNames.length > 0 ? allowedNames : [...DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS];
  return optionSet(allowed).has(normalized);
}

/** Options for select, including blank and preserving unknown stored values. */
/** PK statuses that mean the row is on a marketplace listing (Listed queue). */
const LISTED_MARKETPLACE_PK_STATUSES = new Set(
  ['FBA Listing Created', 'FBM Listing Created', 'Other Markets - listed'].map((s) => s.toLowerCase()),
);

const marketplacePkStatusCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function marketplacePkStatusIsListed(value: string | null | undefined): boolean {
  const normalized = normalizeMarketplacePkStatus(value).toLowerCase();
  if (!normalized) return false;
  return LISTED_MARKETPLACE_PK_STATUSES.has(normalized);
}

export function marketplacePkStatusSelectOptions(
  allowedNames: string[],
  current?: string | null,
): string[] {
  const base =
    allowedNames.length > 0 ? [...allowedNames] : [...DEFAULT_MARKETPLACE_PK_STATUS_OPTIONS];
  const set = optionSet(base);
  const normalized = normalizeMarketplacePkStatus(current, base);
  const options: string[] = [''];
  if (normalized && !set.has(normalized)) {
    options.push(normalized);
  }
  for (const name of [...base].sort((a, b) => marketplacePkStatusCollator.compare(a, b))) {
    if (!options.includes(name)) options.push(name);
  }
  return options;
}
