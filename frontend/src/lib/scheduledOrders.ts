import type { ErpOrderStatus } from './erpOrderStatus';

export const SCHEDULED_QUEUE_NAV_ID = 'dock-serialization-scheduled';

const SERIALIZATION_STARTED: ErpOrderStatus[] = [
  'serialization_pending',
  'serialization_in_progress',
  'serialization_completed',
];

/** True when serialization workflow has started (picked up or later). */
export function serializationWorkflowStarted(
  currentSerialization: ErpOrderStatus | undefined,
  flatStatuses: ErpOrderStatus[] | undefined,
): boolean {
  if (currentSerialization && SERIALIZATION_STARTED.includes(currentSerialization)) {
    return true;
  }
  const labels = flatStatuses?.length ? flatStatuses : [];
  return labels.some((s) => SERIALIZATION_STARTED.includes(s));
}

/**
 * Scheduled queue = still on calendar pickup workflow only.
 * Once serialization is pending or later, the order leaves this list even if legacy flat `statuses` still contains `scheduled`.
 */
type SerializationArrivalFields = {
  current_statuses?: { serialization?: ErpOrderStatus };
  statuses?: ErpOrderStatus[];
};

/** True after the order is dock-received and in inbound sorting queues (not calendar-only scheduled). */
export function orderHasArrivedAtSerialization(order: SerializationArrivalFields): boolean {
  return serializationWorkflowStarted(order.current_statuses?.serialization, order.statuses);
}

export function orderIsInScheduledQueue(
  statuses: ErpOrderStatus[] | undefined,
  currentScheduled: ErpOrderStatus | undefined,
  currentSerialization?: ErpOrderStatus | undefined,
): boolean {
  if (serializationWorkflowStarted(currentSerialization, statuses)) {
    return false;
  }
  if (currentScheduled) {
    return currentScheduled === 'scheduled';
  }
  const labels = statuses?.length ? statuses : [];
  return labels.includes('scheduled');
}
