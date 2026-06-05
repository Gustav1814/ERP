import type { ErpOrder } from '@/src/data/companies';
import {
  filterCurrentStatusesBySelectedServices,
  flattenErpOrderCurrentStatuses,
  normalizeErpOrderCurrentStatuses,
  type ErpOrderCurrentStatuses,
} from '@/src/lib/erpOrderCurrentStatuses';
import { normalizeErpOrderStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';
import type { OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import { normalizeManualServices, stripEquipmentOnlyServiceLabel } from '@/src/lib/crmManualServices';
import { isRoughSummaryLocked } from '@/src/lib/roughSummaryAudit';
import { orderHasArrivedAtSerialization } from '@/src/lib/scheduledOrders';
import {
  parseServicesSelectionAudit,
  parseServicesSelectionAuditFromManual,
} from '@/src/lib/servicesSelectionAudit';
import { isSummaryTableLocked, summaryTableHasContent } from '@/src/lib/summaryTableAudit';

export type OrderStatusFields = Pick<ErpOrder, 'status' | 'statuses' | 'current_statuses'>;

type OrderLike = OrderStatusFields & {
  type_of_equipment?: string;
  crm_payload_json?: Record<string, unknown> | null;
  services?: string[];
  serialization_pending_at?: string | null;
  picked_up_at?: string | null;
};

/** Match dock / sorting queue filters using `current_statuses.serialization` when present. */
export function orderMatchesQueueStatusFilter(order: OrderLike, filter: ErpOrderStatus): boolean {
  if (filter.startsWith('serialization_')) {
    if (!orderHasArrivedAtSerialization(order)) return false;
    const serialization = order.current_statuses?.serialization;
    if (serialization) return serialization === filter;
  }
  const labels = order.statuses?.length ? order.statuses : order.status ? [order.status] : [];
  return labels.includes(filter);
}

function serviceLabelsForOrder(order: OrderLike, patch: OrderSavedPatch): string[] {
  if (patch.crm_payload_json !== undefined) {
    return stripEquipmentOnlyServiceLabel(
      normalizeManualServices(patch.crm_payload_json),
      String(order.type_of_equipment ?? ''),
    );
  }
  return order.services ?? [];
}

function normalizeCurrentForOrder(
  order: OrderLike,
  patch: OrderSavedPatch,
  raw: ErpOrderCurrentStatuses,
): ErpOrderCurrentStatuses {
  const payload =
    patch.crm_payload_json && typeof patch.crm_payload_json === 'object'
      ? patch.crm_payload_json
      : order.crm_payload_json;
  return filterCurrentStatusesBySelectedServices(
    normalizeErpOrderCurrentStatuses(raw, patch.statuses ?? patch.status ?? order.status),
    serviceLabelsForOrder(order, patch),
    payload ?? null,
  );
}

function servicesSelectionLockedForOrder(order: OrderLike, patch: OrderSavedPatch): boolean {
  const fromPatchManual =
    patch.crm_payload_json && typeof patch.crm_payload_json === 'object'
      ? (patch.crm_payload_json.manual as Record<string, unknown> | undefined)
      : undefined;
  if (fromPatchManual && parseServicesSelectionAuditFromManual(fromPatchManual).lockedAt) {
    return true;
  }
  const fromOrderManual =
    order.crm_payload_json && typeof order.crm_payload_json === 'object'
      ? (order.crm_payload_json.manual as Record<string, unknown> | undefined)
      : undefined;
  return !!(fromOrderManual && parseServicesSelectionAuditFromManual(fromOrderManual).lockedAt);
}

/**
 * Request sorting in progress when saving summary table rows (Save Table / Save Changes).
 * Uses `current_statuses.serialization` (legacy track key for the sorting workflow).
 */
export function sortingInProgressPatchForSummarySave(
  order: OrderLike,
  inventoryDetail: Record<string, unknown>,
  opts: { servicesSelectionLocked: boolean; isRecycleSummaryOnly: boolean },
): Pick<OrderSavedPatch, 'current_statuses'> | Record<string, never> {
  if (!opts.servicesSelectionLocked || opts.isRecycleSummaryOnly) {
    return {};
  }
  const prev = order.current_statuses?.serialization;
  if (prev === 'serialization_in_progress' || prev === 'serialization_completed') {
    return {};
  }
  if (prev !== 'serialization_pending' && prev !== undefined && prev !== null) {
    return {};
  }
  if (!summaryTableHasContent(inventoryDetail)) {
    return {};
  }
  return {
    current_statuses: {
      ...(order.current_statuses ?? {}),
      serialization: 'serialization_in_progress',
    },
  };
}

/**
 * When the API returns `crm_payload_json` but omits top-level `current_statuses`, infer sorting-workflow
 * transitions (track key `serialization`) from services lock, summary save, or rough lock so queues update.
 */
export function enrichOrderSavedPatch(order: OrderLike, patch: OrderSavedPatch): OrderSavedPatch {
  const patchSerialization = patch.current_statuses?.serialization;
  if (
    patchSerialization === 'serialization_in_progress' ||
    patchSerialization === 'serialization_completed'
  ) {
    return patch;
  }

  const inventoryDetail =
    patch.crm_payload_json && typeof patch.crm_payload_json === 'object'
      ? (patch.crm_payload_json.inventory_detail as Record<string, unknown> | undefined)
      : undefined;

  if (inventoryDetail && isSummaryTableLocked(inventoryDetail)) {
    return {
      ...patch,
      current_statuses: {
        ...(order.current_statuses ?? {}),
        serialization: 'serialization_completed',
      },
    };
  }

  if (inventoryDetail && isRoughSummaryLocked(inventoryDetail)) {
    return {
      ...patch,
      current_statuses: {
        ...(order.current_statuses ?? {}),
        serialization: 'serialization_completed',
      },
    };
  }

  const servicesLocked = servicesSelectionLockedForOrder(order, patch);
  const prevSerialization = order.current_statuses?.serialization;
  const shouldPromoteToInProgress =
    prevSerialization === 'serialization_pending' ||
    prevSerialization === undefined ||
    prevSerialization === null;

  if (
    servicesLocked &&
    inventoryDetail &&
    summaryTableHasContent(inventoryDetail) &&
    shouldPromoteToInProgress &&
    orderHasArrivedAtSerialization(order)
  ) {
    return {
      ...patch,
      current_statuses: {
        ...(order.current_statuses ?? {}),
        serialization: 'serialization_in_progress',
      },
    };
  }

  return patch;
}

/** Merge PATCH response fields and keep `statuses` / `status` aligned with `current_statuses`. */
export function mergeOrderSavedPatch<T extends OrderLike>(order: T, patch: OrderSavedPatch): T {
  let next: T = { ...order };

  if (patch.crm_payload_json !== undefined) {
    next = {
      ...next,
      crm_payload_json: patch.crm_payload_json,
      services: serviceLabelsForOrder(order, patch),
    } as T;
  }

  if (patch.current_statuses !== undefined) {
    const current_statuses = normalizeCurrentForOrder(order, patch, patch.current_statuses);
    const statuses = patch.statuses ?? flattenErpOrderCurrentStatuses(current_statuses);
    const status = patch.status ?? normalizeErpOrderStatus(statuses);
    next = { ...next, current_statuses, statuses, status } as T;
  } else if (patch.statuses !== undefined) {
    const statuses = patch.statuses;
    next = {
      ...next,
      statuses,
      status: patch.status ?? normalizeErpOrderStatus(statuses),
    } as T;
  } else if (patch.status !== undefined) {
    next = { ...next, status: patch.status } as T;
  }

  if (patch.pickup_address_id !== undefined) {
    next = { ...next, pickup_address_id: patch.pickup_address_id } as T;
  }
  if (patch.pickup_date !== undefined) {
    next = {
      ...next,
      pickup_date: patch.pickup_date != null ? patch.pickup_date : '',
    } as T;
  }
  if (patch.pickup_inbound_source !== undefined) {
    next = { ...next, pickup_inbound_source: patch.pickup_inbound_source } as T;
  }
  if (patch.pickup_inbound_count !== undefined) {
    next = { ...next, pickup_inbound_count: patch.pickup_inbound_count } as T;
  }
  if (patch.pickup_total_weight_lbs !== undefined) {
    next = { ...next, pickup_total_weight_lbs: patch.pickup_total_weight_lbs } as T;
  }
  if (patch.pickup_photos_json !== undefined) {
    next = { ...next, pickup_photos_json: patch.pickup_photos_json ?? [] } as T;
  }
  if (patch.pickup_notes !== undefined) {
    next = { ...next, pickup_notes: patch.pickup_notes } as T;
  }
  if (patch.pickup_signature !== undefined) {
    next = { ...next, pickup_signature: patch.pickup_signature } as T;
  }
  if (patch.marketplace_pushed_at !== undefined) {
    next = { ...next, marketplace_pushed_at: patch.marketplace_pushed_at } as T;
  }

  return next;
}
