import { useCallback, useState, type ReactNode } from 'react';
import { Shield } from 'lucide-react';
import SuperAdminDashboardSwitcher from '@/src/components/dashboard/SuperAdminDashboardSwitcher';
import AdminDashboardPage from '@/src/pages/AdminDashboardPage';
import ItadDashboardPage from '@/src/pages/ItadDashboardPage';
import MarketplaceDashboardPage from '@/src/pages/MarketplaceDashboardPage';
import {
  readSuperAdminDashboardView,
  writeSuperAdminDashboardView,
  type SuperAdminDashboardView,
} from '@/src/lib/superAdminDashboard';

type ThemeTokens = {
  text: string;
  textSecondary: string;
  accent: string;
  chartA: string;
  chartB: string;
  chartC: string;
  chartD: string;
  green: string;
  amber: string;
  red: string;
};

type SuperAdminDashboardHubProps = {
  t: ThemeTokens;
  darkMode: boolean;
  userPermissions: string[];
  dockDashboard: ReactNode;
};

export default function SuperAdminDashboardHub({
  t,
  darkMode,
  userPermissions,
  dockDashboard,
}: SuperAdminDashboardHubProps) {
  const [view, setView] = useState<SuperAdminDashboardView>(() => readSuperAdminDashboardView());

  const handleViewChange = useCallback((next: SuperAdminDashboardView) => {
    setView(next);
    writeSuperAdminDashboardView(next);
  }, []);

  return (
    <div className="super-admin-dashboard-hub">
      <div className="super-admin-dashboard-hub-bar">
        <div className="super-admin-dashboard-hub-copy">
          <p className="dock-panel-eyebrow">
            <Shield size={12} />
            Super Admin
          </p>
          <p className="super-admin-dashboard-hub-title" style={{ color: t.text }}>
            Dashboard preview
          </p>
          <p className="super-admin-dashboard-hub-subtitle" style={{ color: t.textSecondary }}>
            Switch between operational dashboard views. Selection is remembered on this device.
          </p>
        </div>
        <SuperAdminDashboardSwitcher value={view} onChange={handleViewChange} />
      </div>

      <div className="super-admin-dashboard-hub-content" role="tabpanel">
        {view === 'dock' ? dockDashboard : null}
        {view === 'itad' ? <ItadDashboardPage t={t} darkMode={darkMode} /> : null}
        {view === 'marketplace' ? <MarketplaceDashboardPage t={t} darkMode={darkMode} /> : null}
        {view === 'admin' ? (
          <AdminDashboardPage t={t} darkMode={darkMode} userPermissions={userPermissions} />
        ) : null}
      </div>
    </div>
  );
}
