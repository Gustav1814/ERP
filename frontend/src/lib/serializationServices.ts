export const SERIALIZATION_SERVICE_OPTIONS = [
  'Summary Only',
  'Summary with Serial Numbers of all devices',
  'Summary with Serial Numbers of data devices',
] as const;

export type SerializationServiceOption = (typeof SERIALIZATION_SERVICE_OPTIONS)[number];

export const SUMMARY_ONLY_SERIALIZATION_SERVICE: SerializationServiceOption = 'Summary Only';

const SERIALIZATION_SERVICE_OPTION_KEYS = new Set(
  SERIALIZATION_SERVICE_OPTIONS.map((option) => option.toLowerCase()),
);

function toTrimmedList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function dedupePreserveOrder(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of labels) {
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

export function normalizeSerializationServices(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): string[] {
  if (!crmPayloadJson || typeof crmPayloadJson !== 'object') return [];

  const manual = crmPayloadJson.manual as Record<string, unknown> | undefined;
  if (manual != null && Object.prototype.hasOwnProperty.call(manual, 'serialization_services')) {
    return dedupePreserveOrder(toTrimmedList(manual.serialization_services));
  }

  return [];
}

export function serializationServicesSummaryText(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): string {
  return normalizeSerializationServices(crmPayloadJson).join(' · ');
}

export function isCatalogSerializationService(service: string): boolean {
  return SERIALIZATION_SERVICE_OPTION_KEYS.has(service.trim().toLowerCase());
}

export function customSerializationServices(selected: string[]): string[] {
  return selected.filter((service) => !isCatalogSerializationService(service));
}

export function addCustomSerializationService(selected: string[], rawLabel: string): string[] {
  const label = rawLabel.trim();
  if (!label) return selected;

  if (isCatalogSerializationService(label)) {
    const catalogMatch = SERIALIZATION_SERVICE_OPTIONS.find(
      (option) => option.toLowerCase() === label.toLowerCase(),
    );
    return catalogMatch ? toggleSerializationServiceSelection(selected, catalogMatch) : selected;
  }

  const selectedKeys = new Set(selected.map((item) => item.toLowerCase()));
  if (selectedKeys.has(label.toLowerCase())) {
    return selected;
  }

  return [...selected.filter((item) => item !== SUMMARY_ONLY_SERIALIZATION_SERVICE), label];
}

export function isSerializationServiceDisabled(selected: string[], service: string): boolean {
  if (!selected.includes(SUMMARY_ONLY_SERIALIZATION_SERVICE)) return false;
  return service !== SUMMARY_ONLY_SERIALIZATION_SERVICE;
}

/** Inbound processing is rough-weight-only (no per-unit / serial summary table). */
export function inboundProcessingIsSummaryOnly(serializationServices: string[]): boolean {
  return serializationServices.includes(SUMMARY_ONLY_SERIALIZATION_SERVICE);
}

export function toggleSerializationServiceSelection(selected: string[], service: string): string[] {
  const hasService = selected.includes(service);

  if (service === SUMMARY_ONLY_SERIALIZATION_SERVICE) {
    return hasService ? selected.filter((item) => item !== service) : [SUMMARY_ONLY_SERIALIZATION_SERVICE];
  }

  if (hasService) {
    return selected.filter((item) => item !== service);
  }

  return [...selected.filter((item) => item !== SUMMARY_ONLY_SERIALIZATION_SERVICE), service];
}
