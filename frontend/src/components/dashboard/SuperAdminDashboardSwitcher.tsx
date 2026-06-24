import {
  SUPER_ADMIN_DASHBOARD_VIEW_LABELS,
  type SuperAdminDashboardView,
} from '@/src/lib/superAdminDashboard';

type SuperAdminDashboardSwitcherProps = {
  value: SuperAdminDashboardView;
  onChange: (view: SuperAdminDashboardView) => void;
};

const VIEW_ORDER: SuperAdminDashboardView[] = ['dock', 'itad', 'marketplace', 'admin'];

export default function SuperAdminDashboardSwitcher({
  value,
  onChange,
}: SuperAdminDashboardSwitcherProps) {
  return (
    <div
      className="super-admin-dashboard-switcher"
      role="tablist"
      aria-label="Dashboard view"
    >
      {VIEW_ORDER.map((view) => {
        const active = value === view;
        return (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? 'super-admin-dashboard-switcher-btn is-active' : 'super-admin-dashboard-switcher-btn'}
            onClick={() => onChange(view)}
          >
            {SUPER_ADMIN_DASHBOARD_VIEW_LABELS[view]}
          </button>
        );
      })}
    </div>
  );
}
