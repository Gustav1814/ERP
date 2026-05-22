import type { ErpOrderStatus } from './erpOrderStatus';

export type QueueNavItem = {
  id: string;
  label: string;
  statusFilter: ErpOrderStatus;
  hidden?: boolean;
};

export const DOCK_SERIALIZATION_QUEUE_NAV_ITEMS: QueueNavItem[] = [
  { id: 'dock-serialization-scheduled', label: 'Scheduled', statusFilter: 'scheduled' },
  { id: 'dock-serialization-pending', label: 'Inbound Asset Processing Pending', statusFilter: 'serialization_pending' },
  { id: 'dock-serialization-in-progress', label: 'Sorting In Progress', statusFilter: 'serialization_in_progress' },
  { id: 'dock-serialization-completed', label: 'Sorting Complete - Move to Serialization', statusFilter: 'serialization_completed', hidden: true },
];

/** In-app serialization hub (`#/serialization/...`) — maps to legacy queue nav ids for filters and metrics. */
export type SerializationAppStage = 'scheduled' | 'pending' | 'in_progress' | 'completed';

export function serializationHashPrefixForStage(stage: SerializationAppStage): string {
  switch (stage) {
    case 'scheduled':
      return 'serialization/scheduled';
    case 'pending':
      return 'serialization/pending';
    case 'in_progress':
      return 'serialization/in-progress';
    case 'completed':
      return 'serialization/completed';
  }
}

export function serializationQueueNavIdForStage(stage: SerializationAppStage): string {
  switch (stage) {
    case 'scheduled':
      return 'dock-serialization-scheduled';
    case 'pending':
      return 'dock-serialization-pending';
    case 'in_progress':
      return 'dock-serialization-in-progress';
    case 'completed':
      return 'dock-serialization-completed';
  }
}

export function serializationAppStageForQueueNavId(navId: string): SerializationAppStage | null {
  switch (navId) {
    case 'dock-serialization-scheduled':
      return 'scheduled';
    case 'dock-serialization-pending':
      return 'pending';
    case 'dock-serialization-in-progress':
      return 'in_progress';
    case 'dock-serialization-completed':
      return 'completed';
    default:
      return null;
  }
}

export function parseSerializationStageFromRoute(route: string): SerializationAppStage {
  const raw = route.trim().toLowerCase();
  const r = normalizeLegacySerializationRoute(raw) ?? raw;
  if (!r.startsWith('serialization')) return 'scheduled';
  const parts = r.split('/').filter((s) => s.length > 0);
  if (parts.length <= 1) return 'scheduled';
  const seg = parts[1];
  if (seg === 'scheduled') return 'scheduled';
  if (seg === 'pending') return 'pending';
  if (seg === 'in-progress') return 'in_progress';
  if (seg === 'completed') return 'completed';
  if (/^\d+$/.test(seg)) return 'scheduled';
  return 'scheduled';
}

const LEGACY_SERIALIZATION_ROUTE_MAP: Array<{ old: string; next: string }> = [
  { old: 'dock-serialization-scheduled', next: 'serialization/scheduled' },
  { old: 'dock-serialization-pending', next: 'serialization/pending' },
  { old: 'dock-serialization-in-progress', next: 'serialization/in-progress' },
  { old: 'dock-serialization-completed', next: 'serialization/completed' },
];

/** Returns canonical `#/serialization/...` route when `route` uses legacy dock queue hashes. */
export function normalizeLegacySerializationRoute(route: string): string | null {
  const r = route.trim().toLowerCase();
  for (const { old, next } of LEGACY_SERIALIZATION_ROUTE_MAP) {
    if (r === old) return next;
    if (r.startsWith(`${old}/`)) return next + r.slice(old.length);
  }
  return null;
}

export const QUEUE_NAV_ITEMS: QueueNavItem[] = [...DOCK_SERIALIZATION_QUEUE_NAV_ITEMS];

export const QUEUE_NAV_IDS = new Set(QUEUE_NAV_ITEMS.map((item) => item.id));

export function queueStatusFilterForNav(navId: string): ErpOrderStatus | null {
  return QUEUE_NAV_ITEMS.find((item) => item.id === navId)?.statusFilter ?? null;
}

export function queuePageTitle(navId: string): string {
  return QUEUE_NAV_ITEMS.find((item) => item.id === navId)?.label ?? 'Orders';
}

/** Short description for a dock/serialization queue (used on Serialization hub and standalone views). */
export function queuePageDescriptionForNav(navId: string): string {
  switch (navId) {
    case 'dock-serialization-scheduled':
      return 'Review pickup dates, switch between calendar and table, and open orders to update status before inbound asset processing.';
    case 'dock-serialization-pending':
      return 'Orders that have been picked up and are queued to begin inbound asset processing. Search, sort, and open rows to continue the workflow.';
    case 'dock-serialization-in-progress':
      return 'Orders actively in inbound asset processing. Use the table to track progress and open an order for details or status updates.';
    case 'dock-serialization-completed':
      return 'Orders that have finished inbound asset processing. Review outcomes and follow up as needed.';
    default:
      return 'Orders in the dock and inbound asset processing workflow.';
  }
}

export function queuePageDescription(): string {
  return 'Orders in the dock and inbound asset processing workflow.';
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
