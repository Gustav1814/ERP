export const SUPER_ADMIN_DASHBOARD_VIEW_KEY = 'erp.super_admin.dashboard_view';

export type SuperAdminDashboardView = 'dock' | 'itad' | 'marketplace' | 'admin';

const VALID_VIEWS: SuperAdminDashboardView[] = ['dock', 'itad', 'marketplace', 'admin'];

export const SUPER_ADMIN_DASHBOARD_VIEW_LABELS: Record<SuperAdminDashboardView, string> = {
  dock: 'Dock Staff',
  itad: 'ITAD',
  marketplace: 'Marketplace',
  admin: 'Admin',
};

export function isSuperAdminDashboardView(value: unknown): value is SuperAdminDashboardView {
  return typeof value === 'string' && VALID_VIEWS.includes(value as SuperAdminDashboardView);
}

export function readSuperAdminDashboardView(): SuperAdminDashboardView {
  if (typeof window === 'undefined') return 'dock';
  try {
    const stored = window.localStorage.getItem(SUPER_ADMIN_DASHBOARD_VIEW_KEY);
    return isSuperAdminDashboardView(stored) ? stored : 'dock';
  } catch {
    return 'dock';
  }
}

export function writeSuperAdminDashboardView(view: SuperAdminDashboardView): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUPER_ADMIN_DASHBOARD_VIEW_KEY, view);
  } catch {
    // ignore quota / privacy mode
  }
}

export function superAdminDashboardSkipsCompaniesAutoLoad(_view: SuperAdminDashboardView): boolean {
  return true;
}
