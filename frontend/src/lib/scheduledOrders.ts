import type { ErpOrderStatus } from './erpOrderStatus';

export const SCHEDULED_QUEUE_NAV_ID = 'dock-serialization-scheduled';

export function orderIsInScheduledQueue(
  statuses: ErpOrderStatus[] | undefined,
  currentScheduled: ErpOrderStatus | undefined,
): boolean {
  if (currentScheduled) {
    return currentScheduled === 'scheduled';
  }
  const labels = statuses?.length ? statuses : [];
  return labels.includes('scheduled');
}
