import {
  filterCurrentStatusesBySelectedServices,
  normalizeErpOrderCurrentStatuses,
  type ErpOrderCurrentStatuses,
} from './erpOrderCurrentStatuses';
import {
  orderInhouseCrmTracksCompletedForMarketplace,
  orderRequiresItadSerializationWorkflow,
  resolveOrderServiceLabels,
} from './itadSerializationWorkflow';
import { isSummaryTableLocked } from './summaryTableAudit';
import { normalizeSerializationServices, inboundProcessingIsSummaryOnly } from './serializationServices';
import { tracksForServices } from './inhouseServiceTracks';
import type { ErpOrderStatus } from './erpOrderStatus';

function trackIsCompleted(status: ErpOrderStatus | undefined): boolean {
  return !!status && status.endsWith('_completed');
}

/**
 * Serialization is completed and every inhouse track implied by selected services is completed.
 */
export function orderAllWorkflowStatusesCompleted(
  currentStatuses: ErpOrderCurrentStatuses | null | undefined,
  services: string[],
): boolean {
  const filtered = filterCurrentStatusesBySelectedServices(
    currentStatuses ?? {},
    services,
  );
  if (filtered.serialization !== 'serialization_completed') {
    return false;
  }
  const tracks = tracksForServices(services);
  for (const track of tracks) {
    if (!trackIsCompleted(filtered[track])) {
      return false;
    }
  }
  return true;
}

/**
 * Marketplace push is allowed when inbound sorting is done, every selected Data Wipe /
 * Physical Destruction / Buyback track is completed, and (for serial-summary orders) the summary table is locked.
 */
export function orderMarketplaceReadyFromOrder(order: {
  current_statuses?: ErpOrderCurrentStatuses | null;
  statuses?: ErpOrderStatus[] | null;
  status?: ErpOrderStatus | string | null;
  services?: string[] | null;
  crm_payload_json?: Record<string, unknown> | null;
}): boolean {
  const services = resolveOrderServiceLabels(order);
  const enriched = { ...order, services };

  if (!orderInhouseCrmTracksCompletedForMarketplace(enriched)) {
    return false;
  }

  const current = normalizeErpOrderCurrentStatuses(
    enriched.current_statuses,
    enriched.statuses ?? enriched.status,
  );

  if (current.serialization !== 'serialization_completed') {
    return false;
  }

  const serializationServices = normalizeSerializationServices(enriched.crm_payload_json ?? null);
  if (inboundProcessingIsSummaryOnly(serializationServices)) {
    return true;
  }

  if (orderRequiresItadSerializationWorkflow(enriched)) {
    const detail = enriched.crm_payload_json?.inventory_detail;
    const inventoryDetail =
      detail && typeof detail === 'object' ? (detail as Record<string, unknown>) : undefined;
    return isSummaryTableLocked(inventoryDetail);
  }

  return true;
}

export function orderAllWorkflowStatusesCompletedFromOrder(order: {
  current_statuses?: ErpOrderCurrentStatuses | null;
  statuses?: ErpOrderStatus[] | null;
  status?: ErpOrderStatus | string | null;
  services?: string[] | null;
  crm_payload_json?: Record<string, unknown> | null;
}): boolean {
  const payload = order.crm_payload_json;
  const manual = payload?.manual;
  const servicesFromManual =
    manual && typeof manual === 'object' && Array.isArray((manual as Record<string, unknown>).services)
      ? ((manual as Record<string, unknown>).services as string[])
      : [];
  const services =
    (Array.isArray(order.services) && order.services.length > 0
      ? order.services
      : servicesFromManual) ?? [];
  const current = normalizeErpOrderCurrentStatuses(
    order.current_statuses,
    order.statuses ?? order.status,
  );
  return orderAllWorkflowStatusesCompleted(current, services);
}
