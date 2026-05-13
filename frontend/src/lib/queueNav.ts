import type { ErpOrderStatus } from './erpOrderStatus';

export type QueueNavItem = {
  id: string;
  label: string;
  statusFilter: ErpOrderStatus;
  hidden?: boolean;
};

export const DOCK_SERIALIZATION_QUEUE_NAV_ITEMS: QueueNavItem[] = [
  { id: 'dock-serialization-scheduled', label: 'Scheduled', statusFilter: 'scheduled' },
  { id: 'dock-serialization-pending', label: 'Serialization Pending', statusFilter: 'serialization_pending' },
  { id: 'dock-serialization-in-progress', label: 'Serialization In Progress', statusFilter: 'serialization_in_progress' },
  { id: 'dock-serialization-completed', label: 'Serialization Completed', statusFilter: 'serialization_completed', hidden: true },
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

/** Dock queues that use serialization workflow UI (calendar, status modal, KPIs). Excludes Scheduled. */
export const DOCK_SERIALIZATION_WORKFLOW_NAV_IDS = [
  'dock-serialization-pending',
  'dock-serialization-in-progress',
  'dock-serialization-completed',
] as const;

export type DockSerializationWorkflowNavId = (typeof DOCK_SERIALIZATION_WORKFLOW_NAV_IDS)[number];

export function isDockSerializationWorkflowNav(navId: string | undefined): navId is DockSerializationWorkflowNavId {
  return !!navId && (DOCK_SERIALIZATION_WORKFLOW_NAV_IDS as readonly string[]).includes(navId);
}

export type SerializationWorkflowKpiVariant =
  | 'serialization_pending'
  | 'serialization_in_progress'
  | 'serialization_completed';

export function serializationWorkflowKpiVariantFromNav(navId: string): SerializationWorkflowKpiVariant | null {
  if (navId === 'dock-serialization-pending') return 'serialization_pending';
  if (navId === 'dock-serialization-in-progress') return 'serialization_in_progress';
  if (navId === 'dock-serialization-completed') return 'serialization_completed';
  return null;
}
