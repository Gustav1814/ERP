import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearPortalAuth,
  fetchPortalJson,
  isPortalAuthenticated,
  portalLogin,
  readPortalAuthMe,
} from '@/src/lib/portalApi';

export type PortalCompany = {
  id: number;
  name: string;
  primary_contact_name?: string;
  project_manager?: string;
  primary_email?: string;
  primary_phone?: string;
  customer_type?: string;
  addresses?: Array<{
    id: number;
    kind: string;
    line1: string;
    line2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  }>;
  contacts?: Array<{
    id: number;
    name: string;
    email?: string;
    phone?: string;
    role?: string;
    is_primary?: boolean;
  }>;
};

export type PortalUser = {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  is_primary?: boolean;
  company?: PortalCompany | null;
};

export type PortalDashboardData = {
  generated_at: string;
  overall_status: { key: string; label: string; tone: string };
  company: PortalCompany;
  user: { id: number; name: string; email: string };
  metrics: {
    total_orders: number;
    active_orders: number;
    completed_orders: number;
    scheduled_pickups: number;
    in_progress: number;
    needs_attention: number;
    total_devices: number;
    documents_ready: number;
  };
  upcoming_pickups: Array<{
    order_id: number;
    source_order_id: string;
    title: string;
    pickup_date: string | null;
    is_overdue: boolean;
    status: string;
  }>;
  recent_orders: Array<Record<string, unknown>>;
  recent_activity: Array<Record<string, unknown>>;
  inventory: {
    serialized_rows: number;
    pending_serialization_rows: number;
    data_wipe_completed_orders: number;
    total_weight_lbs: number;
    by_device_type: Array<{ device_type: string; count: number }>;
  };
  documents: {
    ready_count: number;
    orders: Array<Record<string, unknown>>;
  };
  device_breakdown: Array<{ device_type: string; count: number }>;
};

type CompanyPortalContextValue = {
  authenticated: boolean;
  user: PortalUser | null;
  dashboard: PortalDashboardData | null;
  dashboardLoading: boolean;
  dashboardError: string;
  refreshMe: () => Promise<void>;
  refreshDashboard: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const CompanyPortalContext = createContext<CompanyPortalContextValue | null>(null);

export function CompanyPortalProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(() => isPortalAuthenticated());
  const [user, setUser] = useState<PortalUser | null>(() => readPortalAuthMe<PortalUser>());
  const [dashboard, setDashboard] = useState<PortalDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const refreshMe = useCallback(async () => {
    const json = await fetchPortalJson('/api/v1/company-portal/auth/me');
    const data = (json?.data ?? null) as PortalUser | null;
    setUser(data);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('erp_portal_auth_me', JSON.stringify(data ?? null));
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const json = await fetchPortalJson('/api/v1/company-portal/dashboard');
      setDashboard((json?.data ?? null) as PortalDashboardData | null);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : 'Unable to load dashboard.');
      setDashboard(null);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const me = (await portalLogin(email, password)) as PortalUser | null;
    setAuthenticated(true);
    setUser(me);
  }, []);

  const logout = useCallback(() => {
    void fetchPortalJson('/api/v1/company-portal/auth/logout', { method: 'POST' }).catch(() => {});
    clearPortalAuth();
    setAuthenticated(false);
    setUser(null);
    setDashboard(null);
    setDashboardError('');
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    void refreshMe().catch(() => {
      clearPortalAuth();
      setAuthenticated(false);
      setUser(null);
    });
  }, [authenticated, refreshMe]);

  const value = useMemo(
    () => ({
      authenticated,
      user,
      dashboard,
      dashboardLoading,
      dashboardError,
      refreshMe,
      refreshDashboard,
      login,
      logout,
    }),
    [
      authenticated,
      user,
      dashboard,
      dashboardLoading,
      dashboardError,
      refreshMe,
      refreshDashboard,
      login,
      logout,
    ],
  );

  return <CompanyPortalContext.Provider value={value}>{children}</CompanyPortalContext.Provider>;
}

export function useCompanyPortal(): CompanyPortalContextValue {
  const ctx = useContext(CompanyPortalContext);
  if (!ctx) {
    throw new Error('useCompanyPortal must be used within CompanyPortalProvider');
  }
  return ctx;
}
