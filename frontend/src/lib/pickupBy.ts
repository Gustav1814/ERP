/** Legacy single-carrier labels stored on older CRM orders. */
const LEGACY_CARRIER_TOKENS = new Set(['ups', 'usps', 'fedex', 'dhl']);

export function resolveCarrierPickupByOption(apiOptions: string[]): string | null {
  for (const name of apiOptions) {
    const lower = name.trim().toLowerCase();
    if (lower.includes('ups') && lower.includes('fedex')) {
      return name;
    }
  }
  return null;
}

export function normalizePickupBy(value: string, apiOptions: string[]): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (apiOptions.includes(trimmed)) return trimmed;

  const carrier = resolveCarrierPickupByOption(apiOptions);
  if (!carrier) return trimmed;

  const lower = trimmed.toLowerCase();
  if (LEGACY_CARRIER_TOKENS.has(lower) || lower.includes('ups/usps')) {
    return carrier;
  }

  return trimmed;
}

export function isCarrierPickupBy(value: string, apiOptions: string[]): boolean {
  const normalized = normalizePickupBy(value, apiOptions);
  const carrier = resolveCarrierPickupByOption(apiOptions);
  return carrier != null && normalized === carrier;
}

/** Dropdown options: API list plus saved/legacy value so edit always reflects stored data. */
export function pickupBySelectOptions(apiOptions: string[], savedValue: string): string[] {
  const normalized = normalizePickupBy(savedValue, apiOptions);
  const display = normalized || savedValue.trim();
  const merged = [...apiOptions];
  if (display && !merged.includes(display)) {
    merged.push(display);
  }
  return merged;
}

export function pickupInventoryDetailPatch(
  pickupBy: string,
  apiOptions: string[],
  accountManager: string,
  deliveredDate: string,
  bol: string,
  trackingNumber: string,
): {
  pickup_by: string;
  account_manager: string;
  delivered_date: string | null;
  bol: string | null;
  tracking_number: string | null;
} {
  const normalizedPickupBy = normalizePickupBy(pickupBy, apiOptions);
  const carrier = isCarrierPickupBy(normalizedPickupBy, apiOptions);
  const tracking = trackingNumber.trim();

  return {
    pickup_by: normalizedPickupBy,
    account_manager: accountManager,
    delivered_date: deliveredDate || null,
    bol: bol.trim() || null,
    tracking_number: carrier ? tracking : tracking || null,
  };
}
