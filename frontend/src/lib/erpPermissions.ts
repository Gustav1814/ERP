/** Order detail panel sections — view/edit pairs for role management. */
export const ORDER_DETAIL_SECTIONS = [
  { id: 'contact', view: 'orders.detail.contact.view', edit: 'orders.detail.contact.edit' },
  { id: 'pickup', view: 'orders.detail.pickup.view', edit: 'orders.detail.pickup.edit' },
  { id: 'status', view: 'orders.detail.status.view', edit: 'orders.detail.status.edit' },
  { id: 'inbound', view: 'orders.detail.inbound.view', edit: 'orders.detail.inbound.edit' },
  { id: 'services', view: 'orders.detail.services.view', edit: 'orders.detail.services.edit' },
  { id: 'certificates', view: 'orders.detail.certificates.view', edit: 'orders.detail.certificates.edit' },
  { id: 'itad', view: 'orders.detail.itad.view', edit: 'orders.detail.itad.edit' },
  { id: 'rough_weight', view: 'orders.detail.rough_weight.view', edit: 'orders.detail.rough_weight.edit' },
  { id: 'summary_table', view: 'orders.detail.summary_table.view', edit: 'orders.detail.summary_table.edit' },
] as const;

export type OrderDetailSectionId = (typeof ORDER_DETAIL_SECTIONS)[number]['id'];

/** Legacy permission names kept for roles not yet migrated. */
const ORDER_DETAIL_LEGACY_ALIASES: Partial<
  Record<OrderDetailSectionId, { view?: string; edit?: string }>
> = {
  rough_weight: {
    view: 'orders.detail.sorting.view',
    edit: 'orders.detail.sorting.edit',
  },
  summary_table: {
    view: 'orders.detail.summary.view',
    edit: 'orders.detail.summary.edit',
  },
};

/** Superseded by rough_weight / summary_table; hidden from role editor UI. */
export const HIDDEN_LEGACY_ROLE_PERMISSIONS = new Set([
  'orders.detail.sorting.view',
  'orders.detail.sorting.edit',
  'orders.detail.summary.view',
  'orders.detail.summary.edit',
]);

/** Drop legacy duplicates when the replacement permission is already assigned. */
export function normalizeRolePermissionsForEditor(permissions: string[]): string[] {
  const set = new Set(permissions);
  if (set.has('orders.detail.rough_weight.view')) {
    set.delete('orders.detail.sorting.view');
  }
  if (set.has('orders.detail.rough_weight.edit')) {
    set.delete('orders.detail.sorting.edit');
  }
  if (set.has('orders.detail.summary_table.view')) {
    set.delete('orders.detail.summary.view');
  }
  if (set.has('orders.detail.summary_table.edit')) {
    set.delete('orders.detail.summary.edit');
  }
  return [...set];
}

/** Permissions shown in the role editor catalog (excludes hidden legacy names). */
export function roleEditorPermissionCatalog(permissions: string[]): string[] {
  return permissions.filter((p) => !HIDDEN_LEGACY_ROLE_PERMISSIONS.has(p));
}

export const ERP_NAV_PERMISSIONS = {
  reportingView: 'reporting.view',
  reportingEdit: 'reporting.edit',
  aiReportingView: 'ai_reporting.view',
  serializationView: 'serialization.view',
  inboundView: 'inbound.view',
  inhouseView: 'inhouse.view',
  ordersView: 'orders.view',
  ordersCreate: 'orders.create',
  ordersEdit: 'orders.edit',
  uploadCertificates: 'orders.upload_certificates',
  uploadPickupPhotos: 'orders.upload_pickup_photos',
} as const;

/** True when the user may create a new order (New Order button / POST /orders). */
export function canCreateOrder(permissions: string[]): boolean {
  return (
    permissions.includes(ERP_NAV_PERMISSIONS.ordersCreate) ||
    permissions.includes(ERP_NAV_PERMISSIONS.ordersEdit)
  );
}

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

export function readStoredRoles(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(AUTH_ME_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { roles?: unknown };
    return Array.isArray(parsed?.roles) ? parsed.roles.map(String) : [];
  } catch {
    return [];
  }
}

export function isSuperAdminRole(roles: string[]): boolean {
  return roles.some((role) => role.trim().toLowerCase() === 'super admin');
}

/** Strict role/API flag check for actions that only the actual Super Admin role may perform. */
export function readStoredIsStrictSuperAdmin(): boolean {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(AUTH_ME_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { is_super_admin?: unknown; roles?: unknown };
        if (parsed?.is_super_admin === true) {
          return true;
        }
        if (Array.isArray(parsed?.roles)) {
          return isSuperAdminRole(parsed.roles.map(String));
        }
      }
    } catch {
      return false;
    }
  }
  return isSuperAdminRole(readStoredRoles());
}

/** True when the signed-in user has the Super Admin role (may edit locked order-detail content). */
export function readStoredIsSuperAdmin(): boolean {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(AUTH_ME_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { is_super_admin?: unknown };
        if (parsed?.is_super_admin === true) {
          return true;
        }
      }
    } catch {
      // fall through to role check
    }
  }
  if (readStoredPermissions().includes(ERP_NAV_PERMISSIONS.ordersEdit)) {
    return true;
  }
  return isSuperAdminRole(readStoredRoles());
}

function sectionDef(section: OrderDetailSectionId) {
  return ORDER_DETAIL_SECTIONS.find((s) => s.id === section)!;
}

export function canViewOrderDetailSection(permissions: string[], section: OrderDetailSectionId): boolean {
  const { view } = sectionDef(section);
  const legacyView = ORDER_DETAIL_LEGACY_ALIASES[section]?.view;
  return (
    permissions.includes(view) || (legacyView != null && permissions.includes(legacyView))
  );
}

export function canEditOrderDetailSection(permissions: string[], section: OrderDetailSectionId): boolean {
  const { edit } = sectionDef(section);
  const legacyEdit = ORDER_DETAIL_LEGACY_ALIASES[section]?.edit;
  if (section === 'certificates' && permissions.includes(ERP_NAV_PERMISSIONS.uploadCertificates)) {
    return true;
  }
  return (
    permissions.includes(edit) || (legacyEdit != null && permissions.includes(legacyEdit))
  );
}

export function orderDetailAccess(permissions: string[]) {
  const view = (section: OrderDetailSectionId) => canViewOrderDetailSection(permissions, section);
  const edit = (section: OrderDetailSectionId) =>
    canEditOrderDetailSection(permissions, section) && view(section);
  return { view, edit };
}

/** Summary-row device photos — not gated on summary table edit or lock (Dock Staff, viewers). */
export function canUploadSummaryRowPictures(permissions: string[], isMarketplaceView: boolean): boolean {
  if (isMarketplaceView) return false;
  return (
    canViewOrderDetailSection(permissions, 'summary_table') ||
    canViewAnyInboundPage(permissions) ||
    canEditOrderDetailSection(permissions, 'inbound') ||
    permissions.includes(ERP_NAV_PERMISSIONS.ordersView)
  );
}

export function canUploadPickupPhotos(permissions: string[], isMarketplaceView: boolean): boolean {
  if (isMarketplaceView) return false;
  return (
    permissions.includes(ERP_NAV_PERMISSIONS.ordersEdit) ||
    permissions.includes(ERP_NAV_PERMISSIONS.uploadPickupPhotos)
  );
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
export const MARKETPLACE_EDIT_PERMISSION = 'orders.detail.marketplace.edit';

export function canViewMarketplace(permissions: string[]): boolean {
  return permissions.includes(MARKETPLACE_VIEW_PERMISSION);
}

export function canEditMarketplace(permissions: string[]): boolean {
  if (readStoredIsStrictSuperAdmin()) return true;
  return permissions.includes(MARKETPLACE_EDIT_PERMISSION);
}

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

/** Maps inbound asset processing stage values to workflow status keys. */
export function inboundStageToWorkflowStatus(stage: string): string {
  if (stage === 'dock_received') return 'scheduled';
  return stage;
}

/** Order detail inbound stage dropdown — leaf update permission or section edit. */
export function canUpdateInboundProcessingStage(permissions: string[], stage: string): boolean {
  if (canEditOrderDetailSection(permissions, 'inbound')) return true;
  return canUpdateStatus(permissions, inboundStageToWorkflowStatus(stage));
}

export function canUpdateAnyInboundProcessingStatus(permissions: string[]): boolean {
  if (canEditOrderDetailSection(permissions, 'inbound')) return true;
  return SIDEBAR_PAGES.some(
    (page) => INBOUND_PAGE_NAV_IDS.has(page.navId) && canUpdatePageStatus(permissions, page.navId),
  );
}

/** Order detail ITAD track dropdown — leaf update permission or section edit. */
export function canUpdateInhouseTrackStatus(
  permissions: string[],
  track: 'itad_serialization' | 'data_wipe' | 'physical_destruction' | 'buyback',
): boolean {
  if (canEditOrderDetailSection(permissions, 'itad')) return true;
  const navId = itadServiceNavIdForService(track);
  return navId ? canUpdatePageStatus(permissions, navId) : false;
}

const PERMISSION_ACTION_LABELS: Record<string, string> = {
  view: 'View',
  edit: 'Edit',
  create: 'Create',
  update: 'Update status',
  manage: 'Manage',
  upload_certificates: 'Upload certificates',
  upload_pickup_photos: 'Upload pickup photos',
};

const PERMISSION_RESOURCE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  reporting: 'Dynamic Reporting',
  ai_reporting: 'Generative AI Reporting',
  companies: 'Companies',
  orders: 'Orders',
  marketplace: 'Marketplace',
  pickup: 'Pickup',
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
  'orders.detail.rough_weight': 'Order Detail · Rough Weight Estimate',
  'orders.detail.summary_table': 'Order Detail · Summary Table',
  'orders.detail.marketplace': 'Marketplace',
  'orders.detail.sorting': 'Order Detail · Rough Weight Estimate',
  'orders.detail.summary': 'Order Detail · Summary Table',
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

const PERMISSION_EDITOR_GROUP_ORDER = [
  'dashboard',
  'reporting',
  'ai_reporting',
  'companies',
  'orders',
  'orders.detail',
  'marketplace',
  'inbound',
  'itad',
  'inhouse',
  'serialization',
  'users',
  'roles',
  'auditlogs',
  'settings',
] as const;

const PERMISSION_EDITOR_GROUP_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  reporting: 'Dynamic reporting',
  ai_reporting: 'Generative AI reporting',
  companies: 'Companies',
  orders: 'Orders',
  'orders.detail': 'Order detail',
  marketplace: 'Marketplace',
  inbound: 'Inbound workflow',
  itad: 'ITAD services',
  inhouse: 'In-house services',
  serialization: 'Serialization',
  users: 'User management',
  roles: 'Roles',
  auditlogs: 'Activity logs',
  settings: 'Settings',
  other: 'Other',
};

export function permissionEditorGroupKey(permission: string): string {
  if (permission.startsWith('orders.detail.marketplace.')) return 'marketplace';
  if (permission.startsWith('orders.detail.')) return 'orders.detail';
  if (permission.startsWith('inbound.')) return 'inbound';
  if (permission.startsWith('itad.')) return 'itad';
  if (permission.startsWith('inhouse.')) return 'inhouse';
  if (permission.startsWith('serialization.')) return 'serialization';
  if (permission.startsWith('orders.')) return 'orders';
  return permission.split('.')[0] ?? 'other';
}

export type PermissionEditorGroup = {
  id: string;
  label: string;
  permissions: string[];
};

export function groupPermissionsForEditor(permissions: string[]): PermissionEditorGroup[] {
  const buckets = new Map<string, string[]>();

  for (const permission of roleEditorPermissionCatalog(permissions)) {
    const key = permissionEditorGroupKey(permission);
    const list = buckets.get(key);
    if (list) {
      list.push(permission);
    } else {
      buckets.set(key, [permission]);
    }
  }

  const sortPermissions = (a: string, b: string) => {
    const labelCmp = formatPermissionLabel(a).localeCompare(formatPermissionLabel(b));
    return labelCmp !== 0 ? labelCmp : a.localeCompare(b);
  };

  const orderedIds = [
    ...PERMISSION_EDITOR_GROUP_ORDER.filter((id) => buckets.has(id)),
    ...[...buckets.keys()].filter(
      (id) => !PERMISSION_EDITOR_GROUP_ORDER.includes(id as (typeof PERMISSION_EDITOR_GROUP_ORDER)[number]),
    ),
  ];

  return orderedIds.map((id) => ({
    id,
    label: PERMISSION_EDITOR_GROUP_LABELS[id] ?? titleCaseSegment(id),
    permissions: (buckets.get(id) ?? []).sort(sortPermissions),
  }));
}

export function isItadRole(role: unknown): boolean {
  return String(role ?? '').trim().toLowerCase() === 'itad';
}

export function shouldShowItadDashboardForRoles(roles: unknown): boolean {
  return Array.isArray(roles) && roles.some(isItadRole);
}

export function isMarketplaceRole(role: unknown): boolean {
  return String(role ?? '').trim().toLowerCase() === 'marketplace';
}

export function shouldShowMarketplaceDashboardForRoles(roles: unknown): boolean {
  return Array.isArray(roles) && roles.some(isMarketplaceRole);
}

export function isAdminRole(role: unknown): boolean {
  const normalized = String(role ?? '').trim().toLowerCase();
  return normalized === 'admin' || normalized === 'super admin';
}

export function isAdminOnlyRole(role: unknown): boolean {
  return String(role ?? '').trim().toLowerCase() === 'admin';
}

export function isSuperAdminRoleName(role: unknown): boolean {
  return String(role ?? '').trim().toLowerCase() === 'super admin';
}

export function shouldShowAdminDashboardForRoles(roles: unknown): boolean {
  return Array.isArray(roles) && roles.some(isAdminOnlyRole);
}

export function shouldShowSuperAdminDashboardHubForRoles(roles: unknown): boolean {
  return Array.isArray(roles) && roles.some(isSuperAdminRoleName);
}

export function isDashboardHashRoute(route: string): boolean {
  const normalized = String(route ?? '').replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
  return normalized === '' || normalized === 'dashboard';
}
