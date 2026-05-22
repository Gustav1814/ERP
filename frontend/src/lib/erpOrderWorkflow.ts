import {
  filterCurrentStatusesBySelectedServices,
  normalizeErpOrderCurrentStatuses,
  type ErpOrderCurrentStatuses,
} from './erpOrderCurrentStatuses';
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
