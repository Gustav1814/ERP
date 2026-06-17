/** ISO 3166-1 alpha-2 code for API payloads (company_addresses.country is char(2)). */
export function normalizeCountryCode(value: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return 'US';
  return trimmed.toUpperCase().slice(0, 2);
}
