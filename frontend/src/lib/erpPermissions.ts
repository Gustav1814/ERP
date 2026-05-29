/** Order detail panel sections — view/edit pairs for role management. */
export const ORDER_DETAIL_SECTIONS = [
  { id: 'contact', view: 'orders.detail.contact.view', edit: 'orders.detail.contact.edit' },
  { id: 'pickup', view: 'orders.detail.pickup.view', edit: 'orders.detail.pickup.edit' },
  { id: 'status', view: 'orders.detail.status.view', edit: 'orders.detail.status.edit' },
  { id: 'inbound', view: 'orders.detail.inbound.view', edit: 'orders.detail.inbound.edit' },
  { id: 'services', view: 'orders.detail.services.view', edit: 'orders.detail.services.edit' },
  { id: 'certificates', view: 'orders.detail.certificates.view', edit: 'orders.detail.certificates.edit' },
  { id: 'itad', view: 'orders.detail.itad.view', edit: 'orders.detail.itad.edit' },
  { id: 'sorting', view: 'orders.detail.sorting.view', edit: 'orders.detail.sorting.edit' },
  { id: 'summary', view: 'orders.detail.summary.view', edit: 'orders.detail.summary.edit' },
] as const;

export type OrderDetailSectionId = (typeof ORDER_DETAIL_SECTIONS)[number]['id'];

export const ERP_NAV_PERMISSIONS = {
  serializationView: 'serialization.view',
  inboundView: 'inbound.view',
  inhouseView: 'inhouse.view',
  ordersView: 'orders.view',
  ordersEdit: 'orders.edit',
  uploadCertificates: 'orders.upload_certificates',
} as const;

const AUTH_ME_STORAGE_KEY = 'erp_auth_me';

export function readStoredPermissions(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(AUTH_ME_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { permissions?: unknown };
    return Array.isArray(parsed?.permissions) ? parsed.permissions.map(String) : [];
  } catch {
    return [];
  }
}

function sectionDef(section: OrderDetailSectionId) {
  return ORDER_DETAIL_SECTIONS.find((s) => s.id === section)!;
}

export function canViewOrderDetailSection(permissions: string[], section: OrderDetailSectionId): boolean {
  const { view } = sectionDef(section);
  return permissions.includes(view);
}

export function canEditOrderDetailSection(permissions: string[], section: OrderDetailSectionId): boolean {
  const { edit } = sectionDef(section);
  if (section === 'certificates' && permissions.includes(ERP_NAV_PERMISSIONS.uploadCertificates)) {
    return true;
  }
  return permissions.includes(edit);
}

export function orderDetailAccess(permissions: string[]) {
  const view = (section: OrderDetailSectionId) => canViewOrderDetailSection(permissions, section);
  const edit = (section: OrderDetailSectionId) =>
    canEditOrderDetailSection(permissions, section) && view(section);
  return { view, edit };
}

/**
 * Per-leaf sidebar page permissions: each queue / ITAD page has its own view + update-status pair.
 * `navId` matches the sidebar nav identifiers used in App.jsx and the queue/inhouse nav helpers.
 */
export type SidebarPageDef = {
  navId: string;
  view: string;
  update: string;
};

export const SIDEBAR_PAGES: SidebarPageDef[] = [
  { navId: 'dock-serialization-scheduled', view: 'inbound.dock_received.view', update: 'inbound.dock_received.update' },
  { navId: 'dock-serialization-pending', view: 'inbound.pending.view', update: 'inbound.pending.update' },
  { navId: 'dock-serialization-in-progress', view: 'inbound.sorting_in_progress.view', update: 'inbound.sorting_in_progress.update' },
  { navId: 'dock-serialization-completed', view: 'inbound.sorting_complete.view', update: 'inbound.sorting_complete.update' },
  { navId: 'inhouse-svc-itad-serialization', view: 'itad.serialization.view', update: 'itad.serialization.update' },
  { navId: 'inhouse-svc-data-wipe', view: 'itad.data_wipe.view', update: 'itad.data_wipe.update' },
  { navId: 'inhouse-svc-physical-destruction', view: 'itad.physical_destruction.view', update: 'itad.physical_destruction.update' },
  { navId: 'inhouse-svc-buyback', view: 'itad.buyback.view', update: 'itad.buyback.update' },
] as const;

const INBOUND_PAGE_NAV_IDS = new Set([
  'dock-serialization-scheduled',
  'dock-serialization-pending',
  'dock-serialization-in-progress',
  'dock-serialization-completed',
]);

const ITAD_PAGE_NAV_IDS = new Set([
  'inhouse-svc-itad-serialization',
  'inhouse-svc-data-wipe',
  'inhouse-svc-physical-destruction',
  'inhouse-svc-buyback',
]);

export const MARKETPLACE_VIEW_PERMISSION = 'marketplace.view';

function pageDef(navId: string): SidebarPageDef | undefined {
  return SIDEBAR_PAGES.find((p) => p.navId === navId);
}

/** True when the user may view the given leaf sidebar page. */
export function canViewPage(permissions: string[], navId: string): boolean {
  const def = pageDef(navId);
  if (!def) return true;
  return permissions.includes(def.view);
}

/** True when the user may update status on the given leaf sidebar page. */
export function canUpdatePageStatus(permissions: string[], navId: string): boolean {
  const def = pageDef(navId);
  if (!def) return false;
  return permissions.includes(def.update) && permissions.includes(def.view);
}

/** True if the user can view any Inbound Asset Processing leaf (group visibility). */
export function canViewAnyInboundPage(permissions: string[]): boolean {
  return SIDEBAR_PAGES.some((p) => INBOUND_PAGE_NAV_IDS.has(p.navId) && permissions.includes(p.view));
}

/** True if the user can view any ITAD Processing Center leaf (group visibility). */
export function canViewAnyItadPage(permissions: string[]): boolean {
  return SIDEBAR_PAGES.some((p) => ITAD_PAGE_NAV_IDS.has(p.navId) && permissions.includes(p.view));
}

/** Maps an inhouse service id to its ITAD leaf nav id. */
export function itadServiceNavIdForService(service: string): string | null {
  switch (service) {
    case 'itad_serialization':
      return 'inhouse-svc-itad-serialization';
    case 'data_wipe':
      return 'inhouse-svc-data-wipe';
    case 'physical_destruction':
      return 'inhouse-svc-physical-destruction';
    case 'buyback':
      return 'inhouse-svc-buyback';
    default:
      return null;
  }
}

/** Resolves the leaf nav id that owns a workflow status (for status-dialog gating). */
export function leafNavIdForStatus(status: string): string | null {
  switch (status) {
    case 'scheduled':
      return 'dock-serialization-scheduled';
    case 'serialization_pending':
      return 'dock-serialization-pending';
    case 'serialization_in_progress':
      return 'dock-serialization-in-progress';
    case 'serialization_completed':
      return 'dock-serialization-completed';
  }
  if (status.startsWith('data_wipe_')) return 'inhouse-svc-data-wipe';
  if (status.startsWith('physical_destruction_')) return 'inhouse-svc-physical-destruction';
  if (status.startsWith('buyback_')) return 'inhouse-svc-buyback';
  return null;
}

/** True when the user may set the given workflow status. */
export function canUpdateStatus(permissions: string[], status: string): boolean {
  const navId = leafNavIdForStatus(status);
  if (!navId) return true;
  return canUpdatePageStatus(permissions, navId);
}

const PERMISSION_ACTION_LABELS: Record<string, string> = {
  view: 'View',
  edit: 'Edit',
  update: 'Update status',
  manage: 'Manage',
  upload_certificates: 'Upload certificates',
};

const PERMISSION_RESOURCE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  companies: 'Companies',
  orders: 'Orders',
  marketplace: 'Marketplace',
  users: 'User Management',
  roles: 'Roles',
  auditlogs: 'Activity Logs',
  settings: 'Settings',
  serialization: 'Serialization',
  inbound: 'Inbound Asset Processing',
  inhouse: 'ITAD Services',
  'orders.detail.contact': 'Order Detail · Contact',
  'orders.detail.pickup': 'Order Detail · Pickup',
  'orders.detail.status': 'Order Detail · Status',
  'orders.detail.inbound': 'Order Detail · Inbound',
  'orders.detail.services': 'Order Detail · Services',
  'orders.detail.certificates': 'Order Detail · Certificates',
  'orders.detail.itad': 'Order Detail · ITAD',
  'orders.detail.sorting': 'Order Detail · Sorting',
  'orders.detail.summary': 'Order Detail · Summary',
  'inbound.dock_received': 'Inbound · Dock Received',
  'inbound.pending': 'Inbound · Pending Processing',
  'inbound.sorting_in_progress': 'Inbound · Sorting In Progress',
  'inbound.sorting_complete': 'Inbound · Sorting Complete',
  'itad.serialization': 'ITAD · Serialization',
  'itad.data_wipe': 'ITAD · Data Wipe',
  'itad.physical_destruction': 'ITAD · Physical Destruction',
  'itad.buyback': 'ITAD · Buyback',
};

function titleCaseSegment(segment: string): string {
  return segment
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Converts a permission key (e.g. `inbound.dock_received.update`) into a human-readable label. */
export function formatPermissionLabel(name: string): string {
  const parts = name.split('.');
  if (parts.length <= 1) return titleCaseSegment(name);

  const action = parts[parts.length - 1];
  const resourceKey = parts.slice(0, -1).join('.');
  const actionLabel = PERMISSION_ACTION_LABELS[action] ?? titleCaseSegment(action);
  const resourceLabel =
    PERMISSION_RESOURCE_LABELS[resourceKey] ??
    resourceKey
      .split('.')
      .map((seg) => PERMISSION_RESOURCE_LABELS[seg] ?? titleCaseSegment(seg))
      .join(' · ');

  return `${resourceLabel} — ${actionLabel}`;
}
