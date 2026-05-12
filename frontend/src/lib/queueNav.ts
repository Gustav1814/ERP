import type { ErpOrderStatus } from './erpOrderStatus';

export type QueueNavItem = {
  id: string;
  label: string;
  statusFilter: ErpOrderStatus;
};

export const DOCK_SERIALIZATION_QUEUE_NAV_ITEMS: QueueNavItem[] = [
  { id: 'dock-serialization-scheduled', label: 'Scheduled', statusFilter: 'scheduled' },
  { id: 'dock-serialization-pending', label: 'Serialization Pending', statusFilter: 'serialization_pending' },
  { id: 'dock-serialization-in-progress', label: 'Serialization In Progress', statusFilter: 'serialization_in_progress' },
  { id: 'dock-serialization-completed', label: 'Serialization Completed', statusFilter: 'serialization_completed' },
];

export const QUEUE_NAV_ITEMS: QueueNavItem[] = [...DOCK_SERIALIZATION_QUEUE_NAV_ITEMS];

export const QUEUE_NAV_IDS = new Set(QUEUE_NAV_ITEMS.map((item) => item.id));

export function queueStatusFilterForNav(navId: string): ErpOrderStatus | null {
  return QUEUE_NAV_ITEMS.find((item) => item.id === navId)?.statusFilter ?? null;
}

export function queuePageTitle(navId: string): string {
  return QUEUE_NAV_ITEMS.find((item) => item.id === navId)?.label ?? 'Orders';
}

export function queuePageDescription(): string {
  return 'Orders in the dock and serialization workflow.';
}
