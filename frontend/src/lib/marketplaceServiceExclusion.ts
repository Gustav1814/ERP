import type { ErpOrder } from '@/src/data/companies';
import { normalizeManualServices } from '@/src/lib/crmManualServices';
import { isLaptopInventoryType } from '@/src/lib/isLaptopInventoryType';

export const LAPTOP_PHYSICAL_DESTRUCTION_SERVICE = 'Laptop Physical Destruction';
export const NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE = 'Networking Device Physical Destruction';

export type InventoryDataClassification = 'data_bearing' | 'non_data_bearing';

function textValue(value: unknown): string {
  return String(value ?? '').trim();
}

export function orderHasService(
  crmPayloadJson: Record<string, unknown> | null | undefined,
  serviceName: string,
): boolean {
  const needle = serviceName.trim().toLowerCase();
  return normalizeManualServices(crmPayloadJson).some(
    (service) => service.trim().toLowerCase() === needle,
  );
}

export function orderHasLaptopPhysicalDestructionService(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): boolean {
  return orderHasService(crmPayloadJson, LAPTOP_PHYSICAL_DESTRUCTION_SERVICE);
}

export function orderHasNetworkingDevicePhysicalDestructionService(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): boolean {
  return orderHasService(crmPayloadJson, NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE);
}

export function inventoryDataClassificationByTypeFromApi(
  json: unknown,
): Map<string, InventoryDataClassification> {
  const map = new Map<string, InventoryDataClassification>();
  const rows = Array.isArray((json as { data?: unknown[] } | null)?.data)
    ? ((json as { data: unknown[] }).data ?? [])
    : [];
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const name = textValue((row as { name?: unknown }).name).toLowerCase();
    if (!name) continue;
    const classification = (row as { data_classification?: unknown }).data_classification;
    map.set(
      name,
      classification === 'data_bearing' ? 'data_bearing' : 'non_data_bearing',
    );
  }
  return map;
}

export function resolveRowDataClassification(
  summary: Record<string, unknown>,
  inventoryType?: string | null,
  classificationByType?: Map<string, InventoryDataClassification>,
): InventoryDataClassification | '' {
  const fromSummary = textValue(summary.data_classification).toLowerCase();
  if (fromSummary === 'data_bearing' || fromSummary === 'non_data_bearing') {
    return fromSummary;
  }

  const type = textValue(summary.device_type) || textValue(inventoryType);
  if (type && classificationByType) {
    return classificationByType.get(type.toLowerCase()) ?? '';
  }

  return '';
}

export type MarketplaceRowExclusionContext = {
  order: Pick<ErpOrder, 'crm_payload_json'>;
  inventoryType?: string | null;
  summary?: Record<string, unknown>;
  classificationByType?: Map<string, InventoryDataClassification>;
};

export function marketplaceRowExcludedFromMarketplace({
  order,
  inventoryType,
  summary = {},
  classificationByType,
}: MarketplaceRowExclusionContext): boolean {
  const type = textValue(summary.device_type) || textValue(inventoryType);

  if (orderHasLaptopPhysicalDestructionService(order.crm_payload_json) && isLaptopInventoryType(type)) {
    return true;
  }

  if (orderHasNetworkingDevicePhysicalDestructionService(order.crm_payload_json)) {
    const classification = resolveRowDataClassification(summary, type, classificationByType);
    if (classification === 'non_data_bearing') {
      return true;
    }
  }

  return false;
}

/** @deprecated Use marketplaceRowExcludedFromMarketplace */
export function marketplaceRowExcludedByLaptopPhysicalDestruction(
  order: Pick<ErpOrder, 'crm_payload_json'>,
  inventoryType: string | null | undefined,
): boolean {
  return (
    orderHasLaptopPhysicalDestructionService(order.crm_payload_json) &&
    isLaptopInventoryType(inventoryType)
  );
}
