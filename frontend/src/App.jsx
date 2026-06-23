import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { MagicCard } from './components/ui/magic-card';
import { Menu, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  FileCheck,
  Layers3,
  RefreshCw,
  Shield,
  Truck,
  Zap,
} from 'lucide-react';

import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import NotificationBell from './components/NotificationBell';
import NotificationAlertOverlay from './components/NotificationAlertOverlay';
import { PageLoader, ThemedSelect } from './components/ui';
import { DiaTextReveal } from './components/ui/dia-text-reveal';
import {
  getTheme,
  themeToCssVars,
  THEME_ACCENT_KEY,
  DEFAULT_ACCENT_ID,
  normalizeAccentId,
} from './theme';
import { navItems } from './data/chartData';
import CompaniesPage from './pages/CompaniesPage';
import OrdersPage from './pages/OrdersPage';
import DevicesPage from './pages/DevicesPage';
import MarketplacePage from './pages/MarketplacePage';
import SerializationPage from './pages/SerializationPage';
import InhouseServicesPage from './pages/InhouseServicesPage';
import HandoffTokensPage from './pages/HandoffTokensPage';
import IdempotencyPage from './pages/IdempotencyPage';
import PushStatusPage from './pages/PushStatusPage';
import FieldMappingPage from './pages/FieldMappingPage';
import SettingsPage from './pages/SettingsPage';
import ThemesPage from './pages/ThemesPage';
import CalendarPage from './pages/CalendarPage';
import LoginPage from './pages/LoginPage';
import UserManagementPage from './pages/UserManagementPage';
import ActivityLogsPage from './pages/ActivityLogsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import DynamicReportingPage from './pages/DynamicReportingPage';
import BarcodePrinterPage from './pages/BarcodePrinterPage';
import ItadDashboardPage from './pages/ItadDashboardPage';
import MarketplaceDashboardPage from './pages/MarketplaceDashboardPage';
import { fetchJson, fetchWithFallback } from './lib/api';
import { clearBrowserFcmToken, registerBrowserFcmToken, setupForegroundFcmMessaging } from './lib/firebaseMessaging';
import { isErpAdminLoginHash } from './lib/portalRoutes';
import { orderHasCompletedStatus, orderHasInProgressStatus } from './lib/erpOrderStatus';
import { compareOrdersNewestFirst, sortOrdersByPickupDate, sortOrdersNewestFirst } from '@/src/lib/sortByRecency';
import { normalizeLegacySerializationRoute, QUEUE_NAV_IDS, serializationHashPrefixForStage } from './lib/queueNav';
import { orderIsInScheduledQueue } from './lib/scheduledOrders';
import { dateKeyLocal, pickupDateKey, startOfDay } from './lib/dockWorkflowMetrics';
import { DOCK_STALLED_BUSINESS_HOURS, usBusinessHoursBetween } from './lib/dockStaffAlerts';
import {
  buildInboundAssetProcessingSidebarNav,
  firstInboundQueueNavId,
  inboundHashRouteForNavId,
  inboundNavIdFromRoute,
  isInboundSidebarNavId,
} from './lib/inboundNav';
import {
  canViewPage,
  ERP_NAV_PERMISSIONS,
  isDashboardHashRoute,
  MARKETPLACE_VIEW_PERMISSION,
  readStoredPermissions,
  readStoredRoles,
  shouldShowItadDashboardForRoles,
  shouldShowMarketplaceDashboardForRoles,
} from './lib/erpPermissions';
import {
  buildItadProcessingCenterSidebarNav,
  defaultItadHashRoute,
  inhouseHashPrefix,
  isInhouseSidebarNavId,
  itadServiceNavIdFromRoute,
  parseInhouseServiceFromServiceNavId,
} from './lib/inhouseNav';
import { CompaniesSyncProvider, useCompaniesSync } from './context/CompaniesSyncContext';
import { CrmSharedDataProvider } from './context/CrmSharedDataContext';
import { useUnsavedChanges } from './context/UnsavedChangesContext';
import { fetchWorkspaceTheme, saveWorkspaceTheme } from './lib/workspaceTheme';
import {
  fetchMarketplaceReturnsTodayCount,
  MARKETPLACE_RETURNS_TODAY_EVENT,
} from '@/src/lib/marketplaceReturnsRowsApi';
import {
  buildPipelineChartData,
  currentYearMonth,
  pipelineChartEmptyMessage,
  pipelineChartSubtitle,
  pipelineMonthOptions,
  pipelineYearOptions,
} from '@/src/lib/dashboardPipelineChart';

const AUTH_FLAG_KEY = 'erp_auth_flag';
const AUTH_EMAIL_KEY = 'erp_auth_email';
const AUTH_TOKEN_KEY = 'erp_auth_token';
const AUTH_ME_KEY = 'erp_auth_me';
const THEME_KEY = 'erp_theme_mode';
const DEFAULT_NAV = 'dashboard';
const LOGIN_ROUTE = 'login';
const CHANGE_PASSWORD_ROUTE = 'change-password';
const CRM_OPTIONAL_MODE = String(import.meta.env.VITE_ERP_CRM_OPTIONAL ?? 'true').toLowerCase() === 'true';

/** Session backup when `window.location.hash` is empty after reload (some hosts strip it briefly). */
const ERP_LAST_HASH_KEY = 'erp_last_app_hash';

function readPersistedAppHash() {
  if (typeof window === 'undefined') return null;
  const fromSession = normalizeStoredHash(sessionStorage.getItem(ERP_LAST_HASH_KEY));
  if (fromSession) return fromSession;
  return normalizeStoredHash(localStorage.getItem(ERP_LAST_HASH_KEY));
}

function readPersistedAppRoute() {
  const restored = readPersistedAppHash();
  if (!restored) return null;
  const route = restored.replace(/^#\/?/, '').trim().toLowerCase();
  return route && route !== LOGIN_ROUTE ? route : null;
}

function persistAppHash(rawHash) {
  if (typeof window === 'undefined') return;
  const normalized = normalizeStoredHash(rawHash);
  if (!normalized) return;
  const route = normalized.replace(/^#\/?/, '').trim().toLowerCase();
  if (!route || route === LOGIN_ROUTE) return;
  sessionStorage.setItem(ERP_LAST_HASH_KEY, normalized);
  localStorage.setItem(ERP_LAST_HASH_KEY, normalized);
}

/** Restore last in-app route before React paints (avoids flash to dashboard on F5). */
function bootstrapAppHashFromStorage() {
  if (typeof window === 'undefined') return;
  const current = normalizeStoredHash(window.location.hash);
  if (current) return;
  const route = readPersistedAppRoute();
  if (!route) return;
  window.location.replace(`#/${route}`);
}

bootstrapAppHashFromStorage();

function withMarketplaceReturnsBadges(items, returnsTodayCount) {
  const count = Math.max(0, Number(returnsTodayCount) || 0);
  if (count <= 0) return items;

  return items.map((item) => {
    if (item.id !== 'marketplace' || !Array.isArray(item.children)) {
      return item;
    }

    return {
      ...item,
      badge: count,
      children: item.children.map((child) =>
        child.id === 'marketplace-returns' ? { ...child, badge: count } : child,
      ),
    };
  });
}

function normalizeStoredHash(raw) {
  if (raw == null || raw === '' || raw === '#' || raw === '#/') return null;
  const s = String(raw).trim();
  if (s.startsWith('#')) return s;
  return `#/${s.replace(/^\//, '')}`;
}

function getHashRoute() {
  if (typeof window === 'undefined') return '';
  const normalized = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return normalized;
}

function resolveActiveNavFromRoute(route) {
  if (!route || route === LOGIN_ROUTE || route === CHANGE_PASSWORD_ROUTE) return DEFAULT_NAV;
  const inboundNavId = inboundNavIdFromRoute(route);
  if (inboundNavId) return inboundNavId;
  const itadServiceNavId = itadServiceNavIdFromRoute(route);
  if (itadServiceNavId) return itadServiceNavId;
  const marketplaceNavId = marketplaceNavIdFromRoute(route);
  if (marketplaceNavId) return marketplaceNavId;
  for (const queueId of QUEUE_NAV_IDS) {
    const legacyInboundNavId = inboundNavIdFromRoute(queueId);
    if (legacyInboundNavId && (route === queueId || route.startsWith(`${queueId}/`))) {
      return legacyInboundNavId;
    }
  }
  const section = route.split('/')[0];
  const validRoutes = new Set([
    'dashboard',
    'companies',
    'orders',
    'devices',
    'reporting',
    'marketplace',
    'serialization',
    'users',
    'activity',
    'tokens',
    'idempotency',
    'push',
    'mapping',
    'settings',
    'themes',
    'calendar',
    'barcode-printer',
  ]);
  return validRoutes.has(section) ? section : DEFAULT_NAV;
}

function marketplaceNavIdFromRoute(route) {
  const normalized = String(route ?? '').replace(/^#\/?/, '').trim().toLowerCase();
  if (normalized === 'marketplace' || /^marketplace\/\d+$/.test(normalized)) return 'marketplace-pending-processing';
  if (normalized === 'marketplace/pending-processing' || normalized.startsWith('marketplace/pending-processing/')) {
    return 'marketplace-pending-processing';
  }
  if (normalized === 'marketplace/processed' || normalized.startsWith('marketplace/processed/')) {
    return 'marketplace-processed';
  }
  if (normalized === 'marketplace/listed' || normalized.startsWith('marketplace/listed/')) {
    return 'marketplace-listed';
  }
  if (normalized === 'marketplace/sold' || normalized.startsWith('marketplace/sold/')) {
    return 'marketplace-sold';
  }
  if (normalized === 'marketplace/returns' || normalized.startsWith('marketplace/returns/')) {
    return 'marketplace-returns';
  }
  return null;
}

function marketplaceHashRouteForNavId(navId) {
  if (navId === 'marketplace-pending-processing') return 'marketplace/pending-processing';
  if (navId === 'marketplace-processed') return 'marketplace/processed';
  if (navId === 'marketplace-listed') return 'marketplace/listed';
  if (navId === 'marketplace-sold') return 'marketplace/sold';
  if (navId === 'marketplace-returns') return 'marketplace/returns';
  return null;
}

/** First hash route the user is allowed to open (from visible sidebar items). */
function defaultRouteForUser(visibleNavItems) {
  for (const item of visibleNavItems) {
    if (item.id === 'inbound-asset-processing') {
      const child = item.children?.[0];
      if (child) {
        const route = inboundHashRouteForNavId(child.id);
        if (route) return route;
      }
      continue;
    }
    if (item.id === 'inhouse-root') {
      const child = item.children?.[0];
      if (child) {
        const svc = parseInhouseServiceFromServiceNavId(child.id);
        if (svc) return inhouseHashPrefix(svc, 'scheduled');
      }
      continue;
    }
    return item.id;
  }
  return DEFAULT_NAV;
}

function userCanAccessRoute(route, permissions) {
  const section = String(route ?? '').split('/')[0];
  if (!route || route === 'dashboard' || section === 'dashboard') {
    return permissions.includes('dashboard.view');
  }
  if (section === 'companies') {
    return permissions.includes('companies.view');
  }
  if (section === 'orders') {
    return permissions.includes('orders.view');
  }
  if (section === 'devices') {
    return permissions.includes('orders.view');
  }
  if (section === 'reporting') {
    return (
      permissions.includes(ERP_NAV_PERMISSIONS.reportingView) ||
      permissions.includes(ERP_NAV_PERMISSIONS.reportingEdit)
    );
  }
  if (section === 'marketplace') {
    return permissions.includes(MARKETPLACE_VIEW_PERMISSION);
  }
  if (route === 'serialization' || route.startsWith('serialization/')) {
    const leafNavId = inboundNavIdFromRoute(route);
    return !leafNavId || canViewPage(permissions, leafNavId);
  }
  if (route === 'inhouse' || route.startsWith('inhouse/')) {
    const itadServiceNavId = itadServiceNavIdFromRoute(route);
    return !itadServiceNavId || canViewPage(permissions, itadServiceNavId);
  }
  if (section === 'settings') {
    return permissions.includes('settings.view') || permissions.includes('settings.manage');
  }
  if (section === 'users') {
    return permissions.includes('users.manage') || permissions.includes('roles.manage');
  }
  if (section === 'activity') {
    return permissions.includes('auditlogs.view');
  }
  return true;
}

function isOrderDetailLikeRoute(route) {
  const normalized = String(route ?? '').replace(/^#\/?/, '').trim().toLowerCase();
  if (/^orders\/\d+$/.test(normalized)) return true;
  if (/^marketplace\/\d+$/.test(normalized)) return true;
  if (/^marketplace\/[^/]+\/\d+$/.test(normalized)) return true;
  if (/^serialization\/[^/]+\/\d+$/.test(normalized)) return true;
  if (/^inhouse\/[^/]+\/[^/]+\/\d+$/.test(normalized)) return true;
  return false;
}

function isMarketplacePendingRoute(route) {
  const normalized = String(route ?? '').replace(/^#\/?/, '').trim().toLowerCase();
  return /^marketplace(\/pending-processing)?$/.test(normalized);
}

function getActiveNavFromHash() {
  return resolveActiveNavFromRoute(getHashRoute());
}

function navigateToRoute(route) {
  if (typeof window === 'undefined') return;
  const next = route.startsWith('#') ? route : `#/${route}`;
  persistAppHash(next);
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function ChartTooltip({ active, payload, label, t }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      className="rounded-xl border px-3 py-2 shadow-lg"
      style={{ backgroundColor: t.bgCard, borderColor: t.border, backdropFilter: 'blur(12px)' }}
    >
      {label && (
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>
          {label}
        </div>
      )}
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-2 text-xs">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span style={{ color: t.textSecondary }}>{entry.dataKey === 'crm' ? 'Received' : entry.dataKey === 'validated' ? 'Validated' : 'Committed'}:</span>
          <span className="font-semibold" style={{ color: t.text }}>{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

function GlassPanel({ children, className = '', style = {}, animate = false, delay = 0 }) {
  return (
    <div
      className={`glass-card rounded-2xl p-6 ${animate ? 'glass-panel-animated' : ''} ${className}`}
      style={{
        ...(animate ? { animation: `float-gentle ${6.5 + delay}s ease-in-out infinite`, animationDelay: `${-delay * 1.5}s` } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function KpiCard({ card, t, darkMode, index }) {
  const positive = card.delta >= 0;
  const gradientId = `kpi-gradient-${index}`;
  return (
    <MagicCard
      className="glass-card kpi-float-animated rounded-2xl"
      glowFrom={card.color || t.accent}
      glowTo={t.chartB}
      gradientFrom={`${card.color || t.accent}40`}
      gradientTo={`${t.chartB}28`}
      glowOpacity={darkMode ? 0.55 : 0.35}
      isDark={darkMode}
      style={{
        animation: `float-gentle ${6 + index * 0.7}s ease-in-out infinite`,
        animationDelay: `${index * -1.2}s`,
      }}
    >
      <div className="p-5 transition-all duration-300 ease-out motion-safe:hover:scale-[1.02] motion-safe:hover:-translate-y-0.5">
      <div
        className="absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-[0.07] blur-2xl transition-opacity duration-500 group-hover:opacity-[0.14]"
        style={{ backgroundColor: card.color || t.accent }}
      />
      <div className="relative">
        <div className="flex items-center gap-2">
          {card.icon && (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${card.color || t.accent}15` }}>
              <card.icon size={16} style={{ color: card.color || t.accent }} />
            </div>
          )}
          <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>
            {card.label}
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <span className="hero-number" style={{ color: t.text }}>
            {typeof card.value === 'number' ? card.value.toLocaleString() : card.value}
          </span>
          {card.delta !== undefined && card.delta !== 0 && (
            <div
              className="flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: positive ? `${t.green}15` : `${t.red}15`,
                color: positive ? t.green : t.red,
              }}
            >
              {positive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
              {Math.abs(card.delta).toFixed(1)}%
            </div>
          )}
        </div>
        <div className="mt-3 h-10">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={card.points}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={card.color || t.accent} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={card.color || t.accent} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <Area dataKey="y" type="monotone" stroke={card.color || t.accent} strokeWidth={1.5} fill={`url(#${gradientId})`} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      </div>
    </MagicCard>
  );
}

function IndustryTypesCard({ t, items }) {
  const safeItems = Array.isArray(items) && items.length ? items : [{ name: 'Unassigned', value: 0, color: t.border }];
  const total = safeItems.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  return (
    <div className="glass-card animate-order-float rounded-2xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="mb-1 text-sm font-semibold" style={{ color: t.text }}>Industry types</h3>
          <p className="text-xs" style={{ color: t.textSecondary }}>Companies by industry</p>
        </div>
        <div className="text-xs font-semibold tabular-nums" style={{ color: t.textSecondary }}>
          Total {total}
        </div>
      </div>
      <div className="flex items-center justify-center">
        <div className="relative h-44 w-44">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safeItems}
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={76}
                paddingAngle={2}
                startAngle={90}
                endAngle={-270}
                dataKey="value"
                stroke={t.bgCard}
                strokeWidth={3}
              >
                {safeItems.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div
                      className="rounded-xl border px-3 py-2 shadow-lg"
                      style={{ backgroundColor: t.bgCard, borderColor: t.border }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                        <span className="text-xs font-medium" style={{ color: t.text }}>
                          {d.name}: {d.value}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-extrabold" style={{ color: t.text }}>{total}</span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: t.textSecondary }}>Companies</span>
          </div>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {safeItems.map((item) => (
          <div key={item.name} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span style={{ color: t.text }}>{item.name}</span>
              </div>
              <span className="font-semibold tabular-nums" style={{ color: t.textSecondary }}>
                {item.value}{total > 0 ? ` (${Math.round((item.value / total) * 100)}%)` : ''}
              </span>
            </div>
            <div className="h-1.5 rounded-full" style={{ backgroundColor: `${t.border}` }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${(item.value / total) * 100}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ status, t }) {
  const styles = {
    committed: { bg: `${t.green}20`, color: t.green, label: 'Committed' },
    validating: { bg: `${t.accent}20`, color: t.accent, label: 'Validating' },
    pending: { bg: `${t.amber}20`, color: t.amber, label: 'Pending' },
    healthy: { bg: `${t.green}20`, color: t.green, label: 'Healthy' },
  };
  const s = styles[status] || styles.pending;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
      style={{ backgroundColor: s.bg, color: s.color, boxShadow: `0 2px 6px ${s.color}25` }}
    >
      <span
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: s.color, boxShadow: `0 0 4px ${s.color}` }}
      />
      {s.label}
    </span>
  );
}

function bootstrapMainAppNavigation() {
  if (typeof window === 'undefined') return false;

  const route = getHashRoute();
  if (isErpAdminLoginHash(route)) {
    return false;
  }

  if (route === 'portal' || route.startsWith('portal/')) {
    window.location.hash = `#/${LOGIN_ROUTE}`;
    return false;
  }

  return false;
}

export default function App() {
  const [redirectingPortal] = useState(() => bootstrapMainAppNavigation());
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(THEME_KEY) === 'dark';
  });
  const [hashRoute, setHashRoute] = useState(() => getHashRoute());
  const activeNav = useMemo(() => resolveActiveNavFromRoute(hashRoute), [hashRoute]);
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(AUTH_FLAG_KEY) === '1' && !!window.localStorage.getItem(AUTH_TOKEN_KEY);
  });
  const [userEmail, setUserEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(AUTH_EMAIL_KEY) ?? '';
  });
  const [authMe, setAuthMe] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(AUTH_ME_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [accentId, setAccentIdState] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_ACCENT_ID;
    return normalizeAccentId(window.localStorage.getItem(THEME_ACCENT_KEY));
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [marketplaceReturnsTodayCount, setMarketplaceReturnsTodayCount] = useState(0);
  const { guardNavigation } = useUnsavedChanges();
  const setAccentId = (next) => {
    const id = normalizeAccentId(next);
    setAccentIdState(id);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_ACCENT_KEY, id);
    }
  };
  const setDarkModePersisted = (next) => {
    const resolved = typeof next === 'function' ? next(darkMode) : next;
    setDarkMode(resolved);
    if (isAuthenticated) {
      void saveWorkspaceTheme({
        accent_id: normalizeAccentId(accentId),
        theme_mode: resolved ? 'dark' : 'light',
      }).catch(() => {});
    }
  };
  const t = useMemo(() => getTheme(darkMode, accentId), [darkMode, accentId]);
  const cssVars = themeToCssVars(t, darkMode);

  useEffect(() => {
    const loadWorkspaceTheme = async () => {
      const theme = await fetchWorkspaceTheme();
      if (!theme) return;
      const accent = normalizeAccentId(theme.accent_id);
      const isDark = theme.theme_mode === 'dark';
      setAccentIdState(accent);
      setDarkMode(isDark);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(THEME_ACCENT_KEY, accent);
        window.localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
      }
    };
    void loadWorkspaceTheme();
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const route = getHashRoute();
      if (route === LOGIN_ROUTE) {
        setHashRoute(route);
        return;
      }
      const legacyNormalized = normalizeLegacySerializationRoute(route);
      if (legacyNormalized) {
        navigateToRoute(legacyNormalized);
        return;
      }
      setHashRoute(route);
    };

    window.addEventListener('hashchange', onHashChange);
    onHashChange();
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const persistHash = () => {
      const route = getHashRoute();
      if (!route || route === LOGIN_ROUTE) return;
      persistAppHash(window.location.hash);
    };
    persistHash();
    window.addEventListener('hashchange', persistHash);
    return () => window.removeEventListener('hashchange', persistHash);
  }, []);

  // Listen for mobile sidebar close event
  useEffect(() => {
    const handleCloseSidebar = () => setMobileSidebarOpen(false);
    window.addEventListener('closeMobileSidebar', handleCloseSidebar);
    return () => window.removeEventListener('closeMobileSidebar', handleCloseSidebar);
  }, []);

  useLayoutEffect(() => {
    if (!isAuthenticated) {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(ERP_LAST_HASH_KEY);
      }
      const route = getHashRoute();
      if (!isErpAdminLoginHash(route)) {
        navigateToRoute(LOGIN_ROUTE);
      }
      return;
    }
    const route = getHashRoute();
    if (!route) {
      const restoredRoute = readPersistedAppRoute();
      if (restoredRoute) {
        navigateToRoute(restoredRoute);
        setHashRoute(restoredRoute);
        return;
      }
      navigateToRoute(DEFAULT_NAV);
      return;
    }
    if (route === LOGIN_ROUTE) {
      const restoredRoute = readPersistedAppRoute();
      const nextRoute = restoredRoute ?? DEFAULT_NAV;
      navigateToRoute(nextRoute);
      setHashRoute(nextRoute);
      return;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setAuthCheckComplete(false);
      return;
    }
    setAuthCheckComplete(false);
    const hydrate = async () => {
      try {
        const json = await fetchJson('/api/v1/auth/me');
        const data = json?.data ?? null;
        setAuthMe(data);
        if (typeof window !== 'undefined') window.localStorage.setItem(AUTH_ME_KEY, JSON.stringify(data ?? null));
        if (data?.must_change_password) {
          navigateToRoute(CHANGE_PASSWORD_ROUTE);
        } else {
          void registerBrowserFcmToken();
        }
      } catch {
        // Token invalid or expired.
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(AUTH_FLAG_KEY);
          window.localStorage.removeItem(AUTH_EMAIL_KEY);
          window.localStorage.removeItem(AUTH_TOKEN_KEY);
          window.localStorage.removeItem(AUTH_ME_KEY);
        }
        setIsAuthenticated(false);
        setUserEmail('');
        setAuthMe(null);
      } finally {
        setAuthCheckComplete(true);
      }
    };
    void hydrate();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return undefined;
    const disposeFcm = setupForegroundFcmMessaging();
    const onSwMessage = (event) => {
      const href = event.data?.href;
      if (event.data?.type !== 'erp:notification-navigate' || typeof href !== 'string' || !href) {
        return;
      }
      const url = new URL(href, window.location.origin);
      if (url.origin === window.location.origin) {
        const nextHash = url.hash || '#/';
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
      } else {
        window.location.href = href;
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    return () => {
      disposeFcm();
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');

    // Apply theme variables globally so that portals (like modals) receive them
    document.documentElement.setAttribute('data-erp-theme', darkMode ? 'dark' : 'light');
    Object.entries(cssVars).forEach(([key, value]) => {
      document.documentElement.style.setProperty(key, value);
    });
    document.body.style.backgroundColor = t.bg;
  }, [darkMode, cssVars, t.bg]);

  const handleNavChange = (nextNav) => {
    let route = nextNav;
    const perms = authMe?.permissions ?? [];
    const includeSerialization = canViewPage(perms, 'inhouse-svc-itad-serialization');
    const includeInhouseServices = ['inhouse-svc-data-wipe', 'inhouse-svc-physical-destruction', 'inhouse-svc-buyback'].some(
      (navId) => canViewPage(perms, navId),
    );

    const inboundRouteFromNav = inboundHashRouteForNavId(nextNav);
    if (inboundRouteFromNav) {
      route = inboundRouteFromNav;
      if (typeof window !== 'undefined' && isInboundSidebarNavId(nextNav)) {
        window.sessionStorage.setItem('erp_inbound_last_nav', nextNav);
      }
    } else if (marketplaceHashRouteForNavId(nextNav)) {
      route = marketplaceHashRouteForNavId(nextNav);
    } else if (nextNav === 'inbound-asset-processing') {
      const rememberedInbound =
        typeof window !== 'undefined' ? window.sessionStorage.getItem('erp_inbound_last_nav') : null;
      const inboundNavId =
        rememberedInbound && isInboundSidebarNavId(rememberedInbound)
          ? rememberedInbound
          : firstInboundQueueNavId();
      route = inboundHashRouteForNavId(inboundNavId) ?? 'serialization/scheduled';
    } else if (nextNav === 'inhouse-root') {
      const remembered =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem('erp_itad_last_route')
          : null;
      const firstViewableService = [
        { navId: 'inhouse-svc-itad-serialization', svc: 'itad_serialization' },
        { navId: 'inhouse-svc-data-wipe', svc: 'data_wipe' },
        { navId: 'inhouse-svc-physical-destruction', svc: 'physical_destruction' },
        { navId: 'inhouse-svc-buyback', svc: 'buyback' },
      ].find((entry) => canViewPage(perms, entry.navId));
      route =
        remembered && remembered.startsWith('inhouse/')
          ? remembered
          : firstViewableService
            ? inhouseHashPrefix(firstViewableService.svc, 'scheduled')
            : defaultItadHashRoute({ includeSerialization, includeInhouseServices });
    } else if (nextNav.startsWith('inhouse-svc-')) {
      const svc = parseInhouseServiceFromServiceNavId(nextNav);
      if (svc) {
        route = inhouseHashPrefix(svc, 'scheduled');
      }
    }

    const normalized = String(route).replace(/^#\/?/, '').trim().toLowerCase();
    guardNavigation(() => {
      navigateToRoute(normalized);
      setHashRoute(normalized);
    }, normalized);
  };

  const handleLogin = async (email, password) => {
    const response = await fetchWithFallback('/api/v1/auth/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return payload?.message || 'Invalid admin credentials.';
    }

    const token = String(payload?.token ?? '').trim();
    const accountEmail = String(payload?.email ?? email).trim().toLowerCase();
    if (!token) {
      return 'Login failed. Missing auth token.';
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(AUTH_FLAG_KEY, '1');
      window.localStorage.setItem(AUTH_EMAIL_KEY, accountEmail);
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
    setUserEmail(accountEmail);
    setIsAuthenticated(true);
    const meData = {
      id: typeof payload?.id === 'number' ? payload.id : undefined,
      name: String(payload?.name ?? ''),
      email: accountEmail,
      roles: Array.isArray(payload?.roles) ? payload.roles : [],
      permissions: Array.isArray(payload?.permissions) ? payload.permissions : [],
      is_super_admin: !!payload?.is_super_admin,
      must_change_password: !!payload?.must_change_password,
    };
    setAuthMe(meData);
    if (typeof window !== 'undefined') window.localStorage.setItem(AUTH_ME_KEY, JSON.stringify(meData));
    if (meData.must_change_password) {
      navigateToRoute(CHANGE_PASSWORD_ROUTE);
      setHashRoute(getHashRoute());
      return null;
    }
    void registerBrowserFcmToken();
    const rawRoute = typeof window !== 'undefined' ? getHashRoute() : '';
    let routeAfter = rawRoute && rawRoute !== LOGIN_ROUTE ? rawRoute : (readPersistedAppRoute() ?? DEFAULT_NAV);
    const serNorm = normalizeLegacySerializationRoute(routeAfter);
    if (serNorm) routeAfter = serNorm;
    navigateToRoute(routeAfter);
    setHashRoute(getHashRoute());
    return null;
  };

  const handleLogout = () => {
    guardNavigation(() => {
    void clearBrowserFcmToken();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(AUTH_FLAG_KEY);
      window.localStorage.removeItem(AUTH_EMAIL_KEY);
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      window.localStorage.removeItem(AUTH_ME_KEY);
      sessionStorage.removeItem(ERP_LAST_HASH_KEY);
    }
    setIsAuthenticated(false);
    setUserEmail('');
    setAuthMe(null);
    navigateToRoute(LOGIN_ROUTE);
    }, 'logout');
  };

  const userPermissions = useMemo(() => {
    const live = authMe?.permissions;
    if (Array.isArray(live) && live.length > 0) return live;
    return readStoredPermissions();
  }, [authMe]);
  const userRoles = useMemo(() => {
    if (Array.isArray(authMe?.roles) && authMe.roles.length > 0) return authMe.roles;
    return readStoredRoles();
  }, [authMe]);
  const showItadDashboardForLoad =
    shouldShowItadDashboardForRoles(userRoles) && !shouldShowDockDashboardForRoles(userRoles);
  const showMarketplaceDashboardForLoad =
    shouldShowMarketplaceDashboardForRoles(userRoles) &&
    !shouldShowDockDashboardForRoles(userRoles) &&
    !shouldShowItadDashboardForRoles(userRoles);
  const shouldAutoLoadCompanies =
    !isOrderDetailLikeRoute(hashRoute) &&
    !isMarketplacePendingRoute(hashRoute) &&
    !isDashboardHashRoute(hashRoute) &&
    !(
      (showItadDashboardForLoad || showMarketplaceDashboardForLoad) &&
      isDashboardHashRoute(hashRoute)
    );

  const visibleNavItems = useMemo(() => {
    const filtered = navItems.filter((i) => {
      if (i.id === 'marketplace') {
        return userPermissions.includes(MARKETPLACE_VIEW_PERMISSION);
      }
      if (Array.isArray(i.requireAnyPermission) && i.requireAnyPermission.length > 0) {
        return i.requireAnyPermission.some((p) => userPermissions.includes(p));
      }
      if (Array.isArray(i.requireAllPermissions) && i.requireAllPermissions.length > 0) {
        return i.requireAllPermissions.every((p) => userPermissions.includes(p));
      }
      return true;
    });
    const ordersIdx = filtered.findIndex((i) => i.id === 'orders');
    let insertAt = ordersIdx >= 0 ? ordersIdx + 1 : filtered.length;
    const extra = [];

    // Inbound Asset Processing: keep only leaves the user can view.
    const inboundNav = buildInboundAssetProcessingSidebarNav();
    const inboundChildren = (inboundNav.children ?? []).filter((c) => canViewPage(userPermissions, c.id));
    if (inboundChildren.length > 0) {
      extra.push({ ...inboundNav, children: inboundChildren });
    }

    // ITAD Processing Center: keep only service leaves the user can view.
    const itadNav = buildItadProcessingCenterSidebarNav({
      includeSerialization: true,
      includeInhouseServices: true,
    });
    if (itadNav) {
      const itadChildren = (itadNav.children ?? []).filter((c) => canViewPage(userPermissions, c.id));
      if (itadChildren.length > 0) {
        extra.push({ ...itadNav, children: itadChildren });
      }
    }

    if (extra.length === 0) return withMarketplaceReturnsBadges(filtered, marketplaceReturnsTodayCount);
    return withMarketplaceReturnsBadges(
      [...filtered.slice(0, insertAt), ...extra, ...filtered.slice(insertAt)],
      marketplaceReturnsTodayCount,
    );
  }, [userPermissions, marketplaceReturnsTodayCount]);

  useEffect(() => {
    if (!isAuthenticated) {
      setMarketplaceReturnsTodayCount(0);
      return;
    }
    if (!userPermissions.includes(MARKETPLACE_VIEW_PERMISSION)) {
      setMarketplaceReturnsTodayCount(0);
      return;
    }

    let cancelled = false;

    const loadReturnsTodayCount = () => {
      void fetchMarketplaceReturnsTodayCount()
        .then((count) => {
          if (!cancelled) setMarketplaceReturnsTodayCount(count);
        })
        .catch(() => {
          if (!cancelled) setMarketplaceReturnsTodayCount(0);
        });
    };

    loadReturnsTodayCount();

    const onReturnsTodayUpdated = (event) => {
      const count = Number(event?.detail?.count);
      if (Number.isFinite(count)) {
        setMarketplaceReturnsTodayCount(Math.max(0, count));
        return;
      }
      loadReturnsTodayCount();
    };

    window.addEventListener(MARKETPLACE_RETURNS_TODAY_EVENT, onReturnsTodayUpdated);
    const intervalId = window.setInterval(loadReturnsTodayCount, 300_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(MARKETPLACE_RETURNS_TODAY_EVENT, onReturnsTodayUpdated);
    };
  }, [isAuthenticated, userPermissions]);

  useEffect(() => {
    if (!isAuthenticated || !authCheckComplete) return;
    const route = hashRoute;
    const fallback = defaultRouteForUser(visibleNavItems);

    if (!userCanAccessRoute(route, userPermissions)) {
      navigateToRoute(fallback);
      setHashRoute(fallback);
      return;
    }

    // Inbound / serialization queue routes: gate by the resolved leaf's view permission.
    if (route === 'serialization' || route.startsWith('serialization/')) {
      const leafNavId = inboundNavIdFromRoute(route);
      if (leafNavId && !canViewPage(userPermissions, leafNavId)) {
        navigateToRoute(fallback);
        setHashRoute(fallback);
        return;
      }
    }

    // ITAD service routes: gate by the resolved service leaf's view permission.
    if (route === 'inhouse' || route.startsWith('inhouse/')) {
      const itadServiceNavId = itadServiceNavIdFromRoute(route);
      if (itadServiceNavId && !canViewPage(userPermissions, itadServiceNavId)) {
        navigateToRoute(fallback);
        setHashRoute(fallback);
        return;
      }
    }

    if (
      route === 'settings' &&
      !userPermissions.includes('settings.view') &&
      !userPermissions.includes('settings.manage')
    ) {
      navigateToRoute(fallback);
      setHashRoute(fallback);
    }
  }, [isAuthenticated, authCheckComplete, hashRoute, userPermissions, visibleNavItems]);

  useEffect(() => {
    const handler = () => {
      try {
        const raw = window.localStorage.getItem(AUTH_ME_KEY);
        setAuthMe(raw ? JSON.parse(raw) : null);
      } catch {
        setAuthMe(null);
      }
    };
    window.addEventListener('erp-auth-refresh', handler);
    return () => window.removeEventListener('erp-auth-refresh', handler);
  }, []);

  const renderPage = () => {
    const roles = userRoles;
    const showDockDashboard = shouldShowDockDashboardForRoles(roles);
    const showItadDashboard = !showDockDashboard && shouldShowItadDashboardForRoles(roles);
    const showMarketplaceDashboard =
      !showDockDashboard && !showItadDashboard && shouldShowMarketplaceDashboardForRoles(roles);

    if (isInboundSidebarNavId(activeNav)) {
      return <SerializationPage />;
    }
    if (isInhouseSidebarNavId(activeNav)) {
      return <InhouseServicesPage />;
    }
    switch (activeNav) {
      case 'companies': {
        const compHashRoute = getHashRoute();
        const showCompDel = compHashRoute === 'companies/?del' || compHashRoute.startsWith('companies/?del');
        return <CompaniesPage showDeleteColumn={showCompDel} />;
      }
      case 'orders': {
        const hashRoute = getHashRoute();
        const showDelete = hashRoute === 'orders/?del' || hashRoute.startsWith('orders/?del');
        return <OrdersPage showDeleteColumn={showDelete} />;
      }
      case 'devices':
        return <DevicesPage />;
      case 'marketplace':
      case 'marketplace-pending-processing':
      case 'marketplace-processed':
      case 'marketplace-listed':
      case 'marketplace-sold':
      case 'marketplace-returns':
        return <MarketplacePage />;
      case 'reporting':
        return <DynamicReportingPage />;
      case 'users':
        return <UserManagementPage />;
      case 'activity':
        return <ActivityLogsPage />;
      case 'tokens':
        return <HandoffTokensPage />;
      case 'idempotency':
        return <IdempotencyPage />;
      case 'push':
        return <PushStatusPage />;
      case 'mapping':
        return <FieldMappingPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'barcode-printer':
        return <BarcodePrinterPage />;
      case 'settings':
        return <SettingsPage />;
      case 'themes':
        return (
          <ThemesPage
            accentId={accentId}
            darkMode={darkMode}
            onAccentChange={setAccentId}
            onDarkModeChange={setDarkMode}
          />
        );
      default:
        if (showItadDashboard && userPermissions.includes('dashboard.view')) {
          return <ItadDashboardPage t={t} darkMode={darkMode} />;
        }
        if (
          showMarketplaceDashboard &&
          userPermissions.includes('dashboard.view') &&
          userPermissions.includes(MARKETPLACE_VIEW_PERMISSION)
        ) {
          return <MarketplaceDashboardPage t={t} darkMode={darkMode} />;
        }
        return userPermissions.includes('dashboard.view') ? (
          <DashboardPage t={t} darkMode={darkMode} showDockDashboard={showDockDashboard} />
        ) : null;
    }
  };

  if (redirectingPortal) {
    return null;
  }

  return !isAuthenticated ? (
    <LoginPage darkMode={darkMode} accentId={accentId} onLogin={handleLogin} />
  ) : (
    <CompaniesSyncProvider enabled autoLoad={shouldAutoLoadCompanies}>
      <CrmSharedDataProvider enabled>
        <div
          className="relative flex h-screen w-screen overflow-hidden"
          data-erp-theme={darkMode ? 'dark' : 'light'}
          style={{ ...cssVars, backgroundColor: t.bg }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: darkMode
                ? [
                    `radial-gradient(ellipse 1200px 900px at 18% 8%, ${t.meshAccent}, transparent 58%)`,
                    `radial-gradient(ellipse 880px 640px at 82% 78%, ${t.meshSecondary}, transparent 56%)`,
                    `radial-gradient(ellipse 560px 440px at 48% 40%, color-mix(in srgb, ${t.chartA} 5%, transparent), transparent 52%)`,
                  ].join(', ')
                : [
                    `radial-gradient(ellipse 1200px 860px at 62% -12%, ${t.meshAccent}, transparent 64%)`,
                    `radial-gradient(ellipse 980px 680px at 8% 96%, ${t.meshSecondary}, transparent 68%)`,
                    `radial-gradient(ellipse 720px 520px at 94% 20%, color-mix(in srgb, ${t.accent} 3%, transparent), transparent 62%)`,
                  ].join(', '),
            }}
          />
          <div className="hidden h-full shrink-0 lg:block">
            <Sidebar
              layout="desktop"
              navItems={visibleNavItems}
              activeNav={activeNav}
              setActiveNav={handleNavChange}
              t={t}
            />
          </div>

          {mobileSidebarOpen ? (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
                onClick={() => setMobileSidebarOpen(false)}
                aria-hidden
              />
              <div className="fixed left-0 top-0 z-50 h-full lg:hidden">
                <Sidebar
                  layout="drawer"
                  navItems={visibleNavItems}
                  activeNav={activeNav}
                  setActiveNav={(id) => {
                    handleNavChange(id);
                    setMobileSidebarOpen(false);
                  }}
                  t={t}
                />
              </div>
            </>
          ) : null}

          <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-auto">
            <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 lg:px-6 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border transition-all"
                style={{
                  borderColor: t.glassBorder,
                  color: t.textSecondary,
                  background: t.inputBg,
                }}
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>
              <div className="flex items-center gap-2">
                <NotificationBell t={t} />
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold"
                  style={{
                    background: `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`,
                    color: '#fff',
                  }}
                >
                  {userEmail?.split('@')[0]?.slice(0, 2).toUpperCase() || 'HB'}
                </div>
              </div>
            </div>

            <div className="hidden shrink-0 lg:block px-6">
              <TopBar
                darkMode={darkMode}
                setDarkMode={setDarkModePersisted}
                t={t}
                userEmail={userEmail}
                onLogout={handleLogout}
              />
            </div>

            <div className="flex-1 overflow-auto px-4 pb-4 lg:px-6 lg:pb-6">
              {getHashRoute() === CHANGE_PASSWORD_ROUTE && authMe?.must_change_password ? (
                <ChangePasswordPage
                  onDone={async () => {
                    try {
                      const json = await fetchJson('/api/v1/auth/me');
                      const data = json?.data ?? null;
                      setAuthMe(data);
                      if (typeof window !== 'undefined') {
                        window.localStorage.setItem(AUTH_ME_KEY, JSON.stringify(data ?? null));
                      }
                    } finally {
                      navigateToRoute(DEFAULT_NAV);
                    }
                  }}
                />
              ) : (
                <div key={hashRoute}>{renderPage()}</div>
              )}
            </div>
          </main>
          <NotificationAlertOverlay t={t} darkMode={darkMode} />
        </div>
      </CrmSharedDataProvider>
    </CompaniesSyncProvider>
  );
}

function isDockStaffRole(role) {
  return String(role ?? '').trim().toLowerCase() === 'dock staff';
}

function shouldShowDockDashboardForRoles(roles) {
  return Array.isArray(roles) && roles.some(isDockStaffRole);
}

function orderFlatStatuses(order) {
  return Array.isArray(order?.statuses) ? order.statuses : order?.status ? [order.status] : [];
}

function orderMatchesSerializationStatus(order, status) {
  if (order?.current_statuses?.serialization === status) return true;
  return orderFlatStatuses(order).includes(status);
}

function buildCurrentWeekDayBuckets() {
  const today = startOfDay(new Date());
  const todayKey = dateKeyLocal(today);
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    const key = dateKeyLocal(date);
    return {
      key,
      weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
      dateLabel: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      isToday: key === todayKey,
    };
  });
}

function mapDockOrderRow(order) {
  return {
    id: order.id,
    sourceOrderId: String(order.source_order_id || `ERP-${order.id ?? ''}`),
    companyName: String(order.company_name ?? ''),
    pickupDate: String(order.pickup_date ?? ''),
  };
}

const DOCK_STALE_WORK_MS = 14 * 24 * 60 * 60 * 1000;

function parseDockWorkStartedMs(order) {
  const activity = order?.crm_payload_json?.current_status_activity;
  const activityUpdatedAt =
    activity && typeof activity === 'object'
      ? activity.serialization?.updated_at
      : null;
  const candidates = [
    activityUpdatedAt,
    order?.serialization_pending_at,
    order?.picked_up_at,
    order?.updated_at,
    order?.created_at,
  ];

  for (const raw of candidates) {
    const value = String(raw ?? '').trim();
    if (!value) continue;
    const ms = new Date(value).getTime();
    if (Number.isFinite(ms)) return ms;
  }

  return null;
}

function latestDockActivityMs(order) {
  const activity = order?.crm_payload_json?.current_status_activity;
  const candidates = [
    activity && typeof activity === 'object' ? activity.serialization?.updated_at : null,
    activity && typeof activity === 'object' ? activity.scheduled?.updated_at : null,
    order?.serialization_pending_at,
    order?.picked_up_at,
    order?.updated_at,
  ];

  return candidates.reduce((latest, raw) => {
    const ms = new Date(String(raw ?? '')).getTime();
    return Number.isFinite(ms) ? Math.max(latest, ms) : latest;
  }, 0) || null;
}

function dockInventorySummaryRows(order) {
  const inventory = order?.crm_payload_json?.inventory_detail;
  const devices = inventory && typeof inventory === 'object' && Array.isArray(inventory.devices)
    ? inventory.devices
    : [];
  const rows = [];

  devices.forEach((rawDevice) => {
    if (!rawDevice || typeof rawDevice !== 'object' || Array.isArray(rawDevice)) return;
    const summaries = Array.isArray(rawDevice.summaries)
      ? rawDevice.summaries
      : rawDevice.summary && typeof rawDevice.summary === 'object'
        ? [rawDevice.summary]
        : [];
    summaries.forEach((rawSummary) => {
      if (!rawSummary || typeof rawSummary !== 'object' || Array.isArray(rawSummary)) return;
      rows.push({
        ...rawSummary,
        inventory_type: rawDevice.inventory_type ?? '',
      });
    });
  });

  return rows;
}

function dockDataQualityIssues(order) {
  const rows = dockInventorySummaryRows(order);
  const missingNextSteps = rows.filter(
    (row) => String(row.next_step ?? '').trim() === '',
  ).length;
  const issues = [];
  if (missingNextSteps > 0) {
    issues.push(`${missingNextSteps} next ${missingNextSteps === 1 ? 'step' : 'steps'} missing`);
  }
  return issues;
}

function mapDockAgingOrderRow(order, stage, nowMs) {
  const startedMs = parseDockWorkStartedMs(order);
  const ageDays = startedMs == null ? null : Math.max(0, Math.floor((nowMs - startedMs) / (24 * 60 * 60 * 1000)));

  return {
    ...mapDockOrderRow(order),
    stage,
    stageLabel: stage === 'pending' ? 'Pending' : 'In progress',
    startedMs,
    ageDays,
  };
}

function buildDockDashboardData(orders) {
  const weekDays = buildCurrentWeekDayBuckets();
  const weekKeySet = new Set(weekDays.map((day) => day.key));
  const nowMs = Date.now();

  const scheduledRows = orders.filter((order) =>
    orderIsInScheduledQueue(
      orderFlatStatuses(order),
      order?.current_statuses?.scheduled,
      order?.current_statuses?.serialization,
    ),
  );

  const weekPickups = sortOrdersByPickupDate(
    scheduledRows.filter((order) => {
      const key = pickupDateKey(String(order?.pickup_date ?? ''));
      return key != null && weekKeySet.has(key);
    }),
  );

  const pickupsByDay = weekDays.map((day) => ({
    ...day,
    orders: weekPickups
      .filter((order) => pickupDateKey(String(order.pickup_date ?? '')) === day.key)
      .map(mapDockOrderRow),
  }));

  const dockReceivedRows = scheduledRows.map((order) => ({
    order,
    stage: 'dock_received',
    stageLabel: 'Dock Received',
  }));
  const pendingProcessingRows = orders
    .filter((order) => orderMatchesSerializationStatus(order, 'serialization_pending'))
    .map((order) => ({
      order,
      stage: 'pending_processing',
      stageLabel: 'Pending Processing',
    }));
  const pendingRows = [...dockReceivedRows, ...pendingProcessingRows]
    .sort((left, right) => compareOrdersNewestFirst(left.order, right.order))
    .map(({ order, stage, stageLabel }) => ({
      ...mapDockOrderRow(order),
      stage,
      stageLabel,
    }));

  const inProgressRows = sortOrdersNewestFirst(
    orders.filter((order) => orderMatchesSerializationStatus(order, 'serialization_in_progress')),
  ).map((order) => ({
    ...mapDockOrderRow(order),
    stage: 'in_progress',
    stageLabel: 'In Progress',
  }));
  const stalledRows = [
    ...scheduledRows
      .filter((order) => String(order?.picked_up_at ?? '').trim() !== '')
      .map((order) => ({ order, stage: 'dock_received', stageLabel: 'Dock Received' })),
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_pending'))
      .map((order) => ({ order, stage: 'pending_processing', stageLabel: 'Pending Processing' })),
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_in_progress'))
      .map((order) => ({ order, stage: 'in_progress', stageLabel: 'Sorting In Progress' })),
  ]
    .map(({ order, stage, stageLabel }) => {
      const lastActivityMs = latestDockActivityMs(order);
      const businessHours = lastActivityMs == null
        ? 0
        : usBusinessHoursBetween(lastActivityMs, nowMs, 240);
      return {
        ...mapDockOrderRow(order),
        stage,
        stageLabel,
        lastActivityMs,
        businessHours,
      };
    })
    .filter((row) => row.lastActivityMs != null && row.businessHours >= DOCK_STALLED_BUSINESS_HOURS)
    .sort((left, right) => right.businessHours - left.businessHours);

  const dataQualityRows = [
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_pending'))
      .map((order) => ({ order, stage: 'pending_processing' })),
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_in_progress'))
      .map((order) => ({ order, stage: 'in_progress' })),
  ]
    .sort((left, right) => compareOrdersNewestFirst(left.order, right.order))
    .map(({ order, stage }) => ({
      ...mapDockOrderRow(order),
      stage,
      issues: dockDataQualityIssues(order),
    }))
    .filter((row) => row.issues.length > 0);
  const dataQualityInProgressCount = orders.filter((order) =>
    orderMatchesSerializationStatus(order, 'serialization_pending')
    || orderMatchesSerializationStatus(order, 'serialization_in_progress'),
  ).length;

  const agingRows = [
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_pending'))
      .filter((order) => {
        const startedMs = parseDockWorkStartedMs(order);
        return startedMs != null && nowMs - startedMs > DOCK_STALE_WORK_MS;
      })
      .map((order) => mapDockAgingOrderRow(order, 'pending', nowMs)),
    ...orders
      .filter((order) => orderMatchesSerializationStatus(order, 'serialization_in_progress'))
      .filter((order) => {
        const startedMs = parseDockWorkStartedMs(order);
        return startedMs != null && nowMs - startedMs > DOCK_STALE_WORK_MS;
      })
      .map((order) => mapDockAgingOrderRow(order, 'in_progress', nowMs)),
  ].sort((a, b) => (a.startedMs ?? nowMs) - (b.startedMs ?? nowMs));

  const busiestDay = pickupsByDay.reduce(
    (best, day) => (day.orders.length > best.orders.length ? day : best),
    pickupsByDay[0] ?? { weekday: '—', dateLabel: '', orders: [] },
  );
  const nextPickup =
    weekPickups
      .map(mapDockOrderRow)
      .find((order) => {
        const key = pickupDateKey(order.pickupDate);
        if (!key) return false;
        return key >= dateKeyLocal(startOfDay(new Date()));
      }) ?? null;

  return {
    weekPickupsCount: weekPickups.length,
    dockReceivedCount: dockReceivedRows.length,
    pendingProcessingCount: pendingProcessingRows.length,
    pendingCount: pendingRows.length,
    inProgressCount: inProgressRows.length,
    busiestDay,
    nextPickup,
    pickupsByDay,
    pendingRows,
    inProgressRows,
    stalledRows,
    dataQualityRows,
    dataQualityInProgressCount,
    agingRows,
  };
}

function DockOrderIdTable({ title, description, rows, routePrefix, routeForRow, t, onViewAll }) {
  return (
    <section className="dock-control-panel dock-queue-panel flex h-full min-h-[22rem] flex-col">
      <div className="dock-panel-glow" aria-hidden />
      <div className="dock-queue-header">
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Queue control</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>{title}</h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>{description}</p>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="dock-ghost-action"
        >
          Open queue <ArrowRight size={13} />
        </button>
      </div>

      <div className="dock-queue-summary">
        <div className="dock-queue-summary-copy">
          <p className="dock-queue-count">{rows.length.toLocaleString()}</p>
          <p className="dock-queue-count-label" style={{ color: t.textSecondary }}>active orders</p>
        </div>
        <div className="dock-queue-meter" aria-hidden>
          {Array.from({ length: 8 }).map((_, index) => (
            <span key={index} style={{ opacity: rows.length > index ? 1 : 0.24 }} />
          ))}
        </div>
      </div>

      <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
        {rows.length === 0 ? (
          <div className="dock-empty-state">
            <CheckCircle2 size={18} />
            <div>
              <p className="font-semibold" style={{ color: t.text }}>Queue is clear</p>
              <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>No order IDs are waiting here right now.</p>
            </div>
          </div>
        ) : (
          <div className="dock-queue-table" role="table" aria-label={`${title} orders`}>
            <div className="dock-queue-table-head" role="row">
              <span role="columnheader">Rank</span>
              <span role="columnheader">Order ID</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Company</span>
              <span role="columnheader">Action</span>
            </div>
            <div className="dock-queue-table-body">
              {rows.map((row, index) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => navigateToRoute(`${routeForRow?.(row) ?? routePrefix}/${row.id}`)}
                  className="dock-queue-row group"
                  role="row"
                >
                  <span className="dock-queue-index" role="cell">{String(index + 1).padStart(2, '0')}</span>
                  <span className="dock-queue-order" role="cell">{row.sourceOrderId}</span>
                  <span className={`dock-queue-stage is-${row.stage}`} role="cell">{row.stageLabel}</span>
                  <span className="dock-queue-company" role="cell">{row.companyName || 'Unassigned company'}</span>
                  <span className="dock-queue-action" role="cell">
                    View <ChevronRight size={14} className="dock-queue-chevron" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function DockAgingOrdersCard({ rows, pendingRoute, inProgressRoute, t }) {
  return (
    <section className="dock-control-panel dock-aging-panel">
      <div className="dock-queue-header">
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Aging dock work</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            Pending or in progress over 2 weeks
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            Order IDs that have stayed in Sorting Pending or Sorting In Progress longer than 14 days.
          </p>
        </div>
        <div className="dock-aging-summary">
          <p className="dock-queue-count">{rows.length.toLocaleString()}</p>
          <p className="dock-queue-count-label" style={{ color: t.textSecondary }}>overdue orders</p>
        </div>
      </div>

      <div className="relative z-10">
        {rows.length === 0 ? (
          <div className="dock-empty-state">
            <CheckCircle2 size={18} />
            <div>
              <p className="font-semibold" style={{ color: t.text }}>No aging dock work</p>
              <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                Pending and in-progress orders are all under the two-week threshold.
              </p>
            </div>
          </div>
        ) : (
          <div className="dock-aging-table" role="table" aria-label="Aging dock work over two weeks">
            <div className="dock-aging-table-head" role="row">
              <span role="columnheader">Age</span>
              <span role="columnheader">Order ID</span>
              <span role="columnheader">Stage</span>
              <span role="columnheader">Company</span>
              <span role="columnheader">Action</span>
            </div>
            <div className="dock-aging-table-body">
              {rows.map((row) => {
                const routePrefix = row.stage === 'pending' ? pendingRoute : inProgressRoute;
                return (
                  <button
                    key={`${row.stage}-${row.id}`}
                    type="button"
                    onClick={() => navigateToRoute(`${routePrefix}/${row.id}`)}
                    className="dock-aging-row group"
                    role="row"
                  >
                    <span className="dock-aging-age" role="cell">
                      {row.ageDays == null ? '14+ days' : `${row.ageDays}d`}
                    </span>
                    <span className="dock-queue-order" role="cell">{row.sourceOrderId}</span>
                    <span className="dock-aging-stage" role="cell">{row.stageLabel}</span>
                    <span className="dock-queue-company" role="cell">{row.companyName || 'Unassigned company'}</span>
                    <span className="dock-queue-action" role="cell">
                      View <ChevronRight size={14} className="dock-queue-chevron" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function DockStalledSortingCard({ rows, scheduledRoute, pendingRoute, inProgressRoute, t }) {
  const routeForStage = (stage) => {
    if (stage === 'dock_received') return scheduledRoute;
    if (stage === 'pending_processing') return pendingRoute;
    return inProgressRoute;
  };

  return (
    <section className="dock-control-panel dock-attention-panel">
      <div className="dock-attention-header">
        <span className="dock-attention-icon is-warning"><AlertTriangle size={17} /></span>
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Workflow watch</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>Stalled sorting</h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            No ERP activity for 24 U.S. business hours. Weekends and observed federal holidays are excluded.
          </p>
        </div>
        <div className="dock-attention-total">
          <strong>{rows.length.toLocaleString()}</strong>
          <span>action required</span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="dock-empty-state dock-attention-empty">
          <CheckCircle2 size={18} />
          <div>
            <p className="font-semibold" style={{ color: t.text }}>No stalled orders</p>
            <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>Active dock work remains inside the business-time grace period.</p>
          </div>
        </div>
      ) : (
        <div className="dock-attention-list">
          {rows.map((row) => (
            <button
              key={`${row.stage}-${row.id}`}
              type="button"
              className="dock-attention-row"
              onClick={() => navigateToRoute(`${routeForStage(row.stage)}/${row.id}`)}
            >
              <span className="dock-attention-order">{row.sourceOrderId}</span>
              <span className={`dock-queue-stage is-${row.stage}`}>{row.stageLabel}</span>
              <span className="dock-attention-detail">
                {(row.businessHours / 24).toLocaleString(undefined, { maximumFractionDigits: 1 })} business days idle
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function DockDataQualityCard({ rows, inProgressCount, pendingRoute, inProgressRoute, t }) {
  return (
    <section className="dock-control-panel dock-attention-panel">
      <div className="dock-attention-header">
        <span className="dock-attention-icon is-quality"><Database size={17} /></span>
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">ERP record quality</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>Data quality alerts</h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            Active inventory rows missing a next step. Completed orders are excluded.
          </p>
        </div>
        <div className="dock-attention-total">
          <strong>{rows.length.toLocaleString()}</strong>
          <span>active orders</span>
        </div>
      </div>

      <div className="dock-quality-context">
        <span>{inProgressCount.toLocaleString()} currently processing</span>
        <span>Completed orders hidden</span>
      </div>

      {rows.length === 0 ? (
        <div className="dock-empty-state dock-attention-empty">
          <CheckCircle2 size={18} />
          <div>
            <p className="font-semibold" style={{ color: t.text }}>Active records are clean</p>
            <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>No active inventory rows are missing a next step.</p>
          </div>
        </div>
      ) : (
        <div className="dock-attention-list">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className="dock-attention-row"
              onClick={() => navigateToRoute(`${row.stage === 'pending_processing' ? pendingRoute : inProgressRoute}/${row.id}`)}
            >
              <span className="dock-attention-order">{row.sourceOrderId}</span>
              <span className="dock-attention-issues">{row.issues.join(' · ')}</span>
              <span className="dock-attention-detail">{row.companyName || 'Unassigned company'}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function DockDashboardView({ t, darkMode, dockData, loadError, loadDashboard }) {
  const scheduledRoute = serializationHashPrefixForStage('scheduled');
  const pendingRoute = serializationHashPrefixForStage('pending');
  const inProgressRoute = serializationHashPrefixForStage('in_progress');
  const totalActive = dockData.pendingCount + dockData.inProgressCount;
  const metricCards = [
    {
      label: 'Pickups this week',
      value: dockData.weekPickupsCount,
      icon: Truck,
      color: t.chartA,
      detail: `${dockData.busiestDay.weekday} is the busiest day`,
    },
    {
      label: 'Dock received + pending',
      value: dockData.pendingCount,
      icon: Clock,
      color: t.amber,
      detail: `${dockData.dockReceivedCount} received · ${dockData.pendingProcessingCount} pending`,
    },
    {
      label: 'Sorting in progress',
      value: dockData.inProgressCount,
      icon: Layers3,
      color: t.chartC,
      detail: 'Active inbound sorting',
    },
  ];

  return (
    <div className="dock-dashboard space-y-6">
      <MagicCard
        className="dock-command-hero"
        glowFrom={t.accent}
        glowTo={t.chartB}
        gradientFrom={`${t.accent}24`}
        gradientTo={`${t.chartB}18`}
        glowOpacity={darkMode ? 0.45 : 0.28}
        isDark={darkMode}
      >
        <div className="dock-command-grid">
          <div className="relative z-10">
            <div className="dock-hero-kicker">
              <Shield size={12} />
              Dock Staff Command
            </div>
            <h1 className="mt-5 font-display text-4xl font-black tracking-tight md:text-6xl" style={{ color: t.text }}>
              Today’s inbound floor, at a glance.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 md:text-base" style={{ color: t.textSecondary }}>
              Current-week pickups, pending order IDs, and live sorting work for the dock team.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" onClick={() => navigateToRoute(scheduledRoute)} className="dock-primary-action">
                Open pickup calendar <ArrowRight size={14} />
              </button>
              <button type="button" onClick={() => void loadDashboard()} className="dock-secondary-action">
                <RefreshCw size={13} /> Refresh board
              </button>
            </div>
          </div>

          <div className="dock-hero-pass">
            <p className="dock-panel-eyebrow">Shift load</p>
            <p className="dock-hero-total">{totalActive.toLocaleString()}</p>
            <p className="text-xs leading-5" style={{ color: t.textSecondary }}>active dock commitments across pickup and sorting work</p>
            <div className="dock-hero-divider" />
            <div className="space-y-3">
              <div className="dock-hero-stat">
                <span>Next pickup</span>
                <strong>{dockData.nextPickup?.sourceOrderId ?? 'None scheduled'}</strong>
              </div>
              <div className="dock-hero-stat">
                <span>Peak day</span>
                <strong>{dockData.busiestDay.weekday} · {dockData.busiestDay.orders.length}</strong>
              </div>
            </div>
          </div>
        </div>
      </MagicCard>

      {loadError ? (
        <div className="mb-4 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: `${t.red}30`, color: t.red, backgroundColor: `${t.red}08` }}>
          {loadError}
        </div>
      ) : null}

      <section className="dock-control-panel">
        <div className="dock-control-header">
          <div>
            <p className="dock-panel-eyebrow">Live control surface</p>
            <h2 className="dock-control-title" style={{ color: t.text }}>Dock Staff Dashboard</h2>
          </div>
          <span className="dock-updated-pill" style={{ color: t.textSecondary }}>
            {`Updated ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`}
          </span>
        </div>

        <div className="dock-metric-grid">
          {metricCards.map((card) => (
            <MagicCard
              key={card.label}
              className="dock-metric-card"
              glowFrom={card.color}
              glowTo={t.chartB}
              gradientFrom={`${card.color}18`}
              gradientTo={`${t.bgCard}76`}
              glowOpacity={darkMode ? 0.3 : 0.14}
              isDark={darkMode}
            >
              <div className="dock-metric-content">
                <div className="dock-metric-copy">
                  <p className="dock-metric-label">{card.label}</p>
                  <p className="dock-metric-value" style={{ color: t.text }}>{card.value.toLocaleString()}</p>
                  <p className="dock-metric-detail" style={{ color: t.textSecondary }}>{card.detail}</p>
                </div>
                <span className="dock-metric-icon" style={{ color: card.color, backgroundColor: `${card.color}12` }}>
                  <card.icon size={17} />
                </span>
              </div>
            </MagicCard>
          ))}
        </div>
      </section>

      <section className="dock-control-panel dock-week-panel">
        <div className="relative z-10 mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="dock-panel-eyebrow">New pickups</p>
            <h3 className="mt-1 font-display text-2xl font-bold tracking-tight" style={{ color: t.text }}>Current week receiving board</h3>
            <p className="mt-1 text-xs leading-5" style={{ color: t.textSecondary }}>Seven-day dock view with scheduled order IDs grouped by pickup day.</p>
          </div>
          <button
            type="button"
            onClick={() => navigateToRoute(scheduledRoute)}
            className="dock-ghost-action"
          >
            Open calendar <ArrowRight size={13} />
          </button>
        </div>

        <div className="dock-week-grid">
          {dockData.pickupsByDay.map((day) => (
            <div key={day.key} className={`dock-day-card ${day.isToday ? 'is-today' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="dock-day-name">{day.weekday}</p>
                  <p className="dock-day-date">{day.dateLabel}</p>
                </div>
                <span className="dock-day-count">{day.orders.length}</span>
              </div>
              <div className="mt-4 space-y-2">
                {day.orders.length === 0 ? (
                  <p className="dock-day-empty">No pickups</p>
                ) : (
                  day.orders.slice(0, 4).map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => navigateToRoute(`${scheduledRoute}/${order.id}`)}
                      className="dock-order-chip"
                      title={order.companyName}
                    >
                      <span>{order.sourceOrderId}</span>
                    </button>
                  ))
                )}
                {day.orders.length > 4 ? (
                  <button type="button" onClick={() => navigateToRoute(scheduledRoute)} className="dock-day-more">
                    + {day.orders.length - 4} more
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DockOrderIdTable
          title="Dock Received & Pending"
          description="Orders received at the dock or waiting to start inbound sorting"
          rows={dockData.pendingRows}
          routePrefix={pendingRoute}
          routeForRow={(row) => (row.stage === 'dock_received' ? scheduledRoute : pendingRoute)}
          t={t}
          onViewAll={() => navigateToRoute(pendingRoute)}
        />
        <DockOrderIdTable
          title="Sorting In Progress"
          description="Orders actively being sorted on the dock"
          rows={dockData.inProgressRows}
          routePrefix={inProgressRoute}
          t={t}
          onViewAll={() => navigateToRoute(inProgressRoute)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DockStalledSortingCard
          rows={dockData.stalledRows}
          scheduledRoute={scheduledRoute}
          pendingRoute={pendingRoute}
          inProgressRoute={inProgressRoute}
          t={t}
        />
        <DockDataQualityCard
          rows={dockData.dataQualityRows}
          inProgressCount={dockData.dataQualityInProgressCount}
          pendingRoute={pendingRoute}
          inProgressRoute={inProgressRoute}
          t={t}
        />
      </div>

      <DockAgingOrdersCard
        rows={dockData.agingRows}
        pendingRoute={pendingRoute}
        inProgressRoute={inProgressRoute}
        t={t}
      />
    </div>
  );
}

function DashboardPage({ t, darkMode, showDockDashboard = false }) {
  const { companies, companiesLoaded, refreshCompanies } = useCompaniesSync();
  const userPermissions = readStoredPermissions();
  const canViewOrders = userPermissions.includes(ERP_NAV_PERMISSIONS.ordersView);
  const { year: defaultPipelineYear, month: defaultPipelineMonth } = currentYearMonth();
  const [pipelineRange, setPipelineRange] = useState('weekly');
  const [pipelineYear, setPipelineYear] = useState(defaultPipelineYear);
  const [pipelineMonth, setPipelineMonth] = useState(defaultPipelineMonth);
  const [pendingIntakes, setPendingIntakes] = useState([]);
  const [intakeLoading, setIntakeLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoaded, setSummaryLoaded] = useState(false);

  const loadIntake = async () => {
    try {
      const intakeRes = CRM_OPTIONAL_MODE
        ? await fetchJson('/api/v1/crm/intake/pending').catch(() => ({ data: [] }))
        : await fetchJson('/api/v1/crm/intake/pending');
      const pendingData = Array.isArray(intakeRes?.data)
        ? intakeRes.data
        : Array.isArray(intakeRes?.items)
          ? intakeRes.items
          : [];
      setPendingIntakes(pendingData);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load intake queue.');
      setPendingIntakes([]);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await fetchJson('/api/v1/crm/dashboard/summary');
      if (res?.data) setSummaryData(res.data);
    } catch (_) {
      // fall back to companies-based data
    } finally {
      setSummaryLoaded(true);
    }
  };

  useEffect(() => {
    if (showDockDashboard) {
      setIntakeLoading(false);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      setIntakeLoading(true);
      try {
        await Promise.all([loadIntake(), loadSummary()]);
      } finally {
        if (!cancelled) setIntakeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showDockDashboard]);

  const loading = (!summaryLoaded && !companiesLoaded) || (!showDockDashboard && intakeLoading);

  const loadDashboard = async () => {
    setLoadError('');
    if (!showDockDashboard) {
      setIntakeLoading(true);
    }
    try {
      await Promise.all([
        showDockDashboard ? refreshCompanies({ silent: false }) : loadSummary(),
        !showDockDashboard ? loadIntake() : Promise.resolve(),
      ]);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load dashboard.');
      if (!showDockDashboard) {
        setPendingIntakes([]);
      }
    } finally {
      if (!showDockDashboard) {
        setIntakeLoading(false);
      }
    }
  };

  const dashboardData = useMemo(() => {
    if (summaryData && !showDockDashboard) {
      const palette = [t.chartA, t.chartB, t.chartC, t.chartD, t.accent, t.green, t.amber];
      const last7Days = (summaryData.last_7_days ?? []).map((d) => ({
        key: d.date,
        day: d.day,
        orders: d.orders ?? 0,
      }));

      const recentOrders = (summaryData.recent_orders ?? []).map((order) => ({
        id: order.source_order_id || `ERP-${order.id ?? ''}`,
        orderId: order.id ?? null,
        companyId: order.company_id ?? null,
        company: order.company_name ?? 'Unknown company',
        industryType: String(order.customer_type || ''),
        time: relativeTimeFromIso(String(order.created_at ?? '')),
      }));

      const rawIndustry = summaryData.industry_data ?? [];
      const top = rawIndustry.slice(0, 6);
      const rest = rawIndustry.slice(6);
      const otherValue = rest.reduce((sum, i) => sum + (i.value ?? 0), 0);
      const industryData = [...top, ...(otherValue > 0 ? [{ name: 'Other', value: otherValue }] : [])].map((i, idx) => ({
        ...i,
        color: palette[idx % palette.length],
      }));

      const kpiCardsLive = [
        {
          label: 'Companies',
          value: summaryData.companies_count ?? 0,
          delta: 0,
          icon: Building2,
          color: t.chartA,
          points: last7Days.map((d) => ({ y: d.orders })),
        },
        {
          label: 'Orders',
          value: summaryData.orders_count ?? 0,
          delta: 0,
          icon: FileCheck,
          color: t.chartB,
          points: last7Days.map((d) => ({ y: d.orders })),
        },
        {
          label: 'Completed',
          value: summaryData.completed ?? 0,
          delta: 0,
          icon: CheckCircle2,
          color: t.chartC,
          points: last7Days.map((d) => ({ y: d.orders })),
        },
        {
          label: 'New (24h)',
          value: summaryData.new_from_crm_24h ?? 0,
          delta: 0,
          icon: Clock,
          color: t.chartD,
          points: last7Days.map((d) => ({ y: d.orders })),
        },
      ];

      return {
        orders: [],
        inProgress: summaryData.in_progress ?? 0,
        completed: summaryData.completed ?? 0,
        newCompanies: summaryData.new_companies ?? 0,
        newFromCrm24h: summaryData.new_from_crm_24h ?? 0,
        recentOrders,
        industryData,
        kpiCardsLive,
      };
    }

    const orders = companies.flatMap((company) =>
      (Array.isArray(company?.orders) ? company.orders : []).map((order) => ({
        ...order,
        company_id: order?.company_id ?? company?.id ?? null,
        company_name: company?.name ?? 'Unknown company',
        company_customer_type: company?.customer_type ?? '',
      })),
    );

    const inProgress = orders.filter((order) =>
      orderHasInProgressStatus(Array.isArray(order?.statuses) ? order.statuses : [order?.status]),
    ).length;
    const completed = orders.filter((order) =>
      orderHasCompletedStatus(Array.isArray(order?.statuses) ? order.statuses : [order?.status]),
    ).length;
    const newCompanies = companies.filter((company) => company?.is_new === true || company?.is_new === 1).length;
    const now = Date.now();
    const newFromCrm24h = orders.filter((order) => {
      const source = String(order?.source_system ?? '').toLowerCase();
      if (!source.includes('crm')) return false;
      const createdMs = new Date(String(order?.created_at ?? '')).getTime();
      if (!Number.isFinite(createdMs)) return false;
      return now - createdMs <= 24 * 60 * 60 * 1000;
    }).length;

    const last7Days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      const key = d.toISOString().slice(0, 10);
      const day = d.toLocaleDateString('en-US', { weekday: 'short' });
      return { key, day, crm: 0, validated: 0, committed: 0 };
    });

    const dayIndex = new Map(last7Days.map((item, idx) => [item.key, idx]));
    orders.forEach((order) => {
      const createdAt = String(order?.created_at ?? '');
      const key = createdAt.slice(0, 10);
      const idx = dayIndex.get(key);
      if (idx == null) return;
      last7Days[idx].crm += 1;
      last7Days[idx].validated += 1;
      last7Days[idx].committed += 1;
    });

    const recentOrders = [...orders].sort(compareOrdersNewestFirst).slice(0, 5)
      .map((order) => ({
        id: order?.source_order_id || `ERP-${order?.id ?? ''}`,
        orderId: order?.id ?? null,
        companyId: order?.company_id ?? null,
        company: order?.company_name ?? 'Unknown company',
        industryType: String((order?.company_customer_type ?? order?.customer_type ?? '') || ''),
        time: relativeTimeFromIso(String(order?.created_at ?? '')),
      }));

    const industryCounts = new Map();
    for (const c of companies) {
      const raw = String(c?.customer_type ?? '').trim();
      const label = raw ? raw : 'Unassigned';
      industryCounts.set(label, (industryCounts.get(label) ?? 0) + 1);
    }
    const palette = [t.chartA, t.chartB, t.chartC, t.chartD, t.accent, t.green, t.amber];
    const sortedIndustries = [...industryCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
    const top = sortedIndustries.slice(0, 6);
    const rest = sortedIndustries.slice(6);
    const otherValue = rest.reduce((sum, i) => sum + i.value, 0);
    const industryData = [...top, ...(otherValue > 0 ? [{ name: 'Other', value: otherValue }] : [])].map((i, idx) => ({
      ...i,
      color: palette[idx % palette.length],
    }));

    const kpiCardsLive = [
      {
        label: 'Companies',
        value: companies.length,
        delta: 0,
        icon: Building2,
        color: t.chartA,
        points: last7Days.map((d) => ({ y: d.committed })),
      },
      {
        label: 'Orders',
        value: orders.length,
        delta: 0,
        icon: FileCheck,
        color: t.chartB,
        points: last7Days.map((d) => ({ y: d.committed })),
      },
      {
        label: 'Completed',
        value: completed,
        delta: 0,
        icon: CheckCircle2,
        color: t.chartC,
        points: last7Days.map((d) => ({ y: d.committed })),
      },
      {
        label: 'New (24h)',
        value: newFromCrm24h,
        delta: 0,
        icon: Clock,
        color: t.chartD,
        points: last7Days.map((d) => ({ y: d.crm })),
      },
    ];
    return {
      orders,
      inProgress,
      completed,
      newCompanies,
      newFromCrm24h,
      recentOrders,
      industryData,
      kpiCardsLive,
    };
  }, [companies, summaryData, showDockDashboard, pendingIntakes, t.chartA, t.chartB, t.chartC, t.chartD]);

  const dockDashboardData = useMemo(() => {
    if (!showDockDashboard) return null;
    return buildDockDashboardData(dashboardData.orders);
  }, [showDockDashboard, dashboardData.orders]);

  const pipelineYearChoices = useMemo(
    () => pipelineYearOptions(dashboardData.orders),
    [dashboardData.orders],
  );

  const pipelineChart = useMemo(() => {
    const data = buildPipelineChartData(
      pipelineRange,
      pipelineYear,
      pipelineMonth,
      dashboardData.orders,
    );
    const hasActivity = data.some((row) => row.crm > 0 || row.validated > 0 || row.committed > 0);
    return {
      data,
      hasActivity,
      subtitle: pipelineChartSubtitle(pipelineRange, pipelineYear, pipelineMonth),
      emptyMessage: pipelineChartEmptyMessage(pipelineRange, pipelineYear, pipelineMonth),
      denseLabels: pipelineRange === 'month' && data.length > 20,
    };
  }, [dashboardData.orders, pipelineRange, pipelineYear, pipelineMonth]);

  const latestImport = pipelineChart.data[pipelineChart.data.length - 1] ?? { committed: 0 };
  const previousImport = pipelineChart.data[pipelineChart.data.length - 2] ?? { committed: 0 };
  const importDelta = latestImport.committed - previousImport.committed;

  if (loading) {
    return <PageLoader label="Loading dashboard…" layout="screen" />;
  }

  if (showDockDashboard && dockDashboardData) {
    return (
      <DockDashboardView
        t={t}
        darkMode={darkMode}
        dockData={dockDashboardData}
        loadError={loadError}
        loadDashboard={loadDashboard}
      />
    );
  }

  return (
    <>
      {/* ── Page Header ── */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-5xl font-bold tracking-tight leading-none">
            <DiaTextReveal
              text="Dashboard"
              textColor={t.text}
              colors={[t.accent, t.sky ?? t.accent, t.text]}
              duration={1.2}
            />
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium" style={{ color: t.textSecondary }}>
            {loading ? 'Loading…' : `Updated ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`}
          </span>
          <button type="button" onClick={() => void loadDashboard()} className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mb-4 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: `${t.red}30`, color: t.red, backgroundColor: `${t.red}08` }}>
          {loadError}
        </div>
      )}

      {/* ── KPI Cards ── */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {dashboardData.kpiCardsLive.map((card, i) => (
          <KpiCard key={card.label} card={card} t={t} darkMode={darkMode} index={i} />
        ))}
      </div>

      {/* ── Charts Row ── */}
      <div className="mb-6 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        {/* Bar Chart */}
        <GlassPanel className="lg:col-span-2 flex h-full min-h-[22rem] flex-col">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-[13px] font-bold" style={{ color: t.text }}>Order Pipeline</h3>
              <p className="text-[11px]" style={{ color: t.textSecondary }}>{pipelineChart.subtitle}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="flex flex-row flex-wrap items-center gap-2">
                <ThemedSelect
                  value={pipelineRange}
                  onChange={(e) => setPipelineRange(e.target.value)}
                  wrapperClassName="w-auto"
                  className="h-9 min-w-[7.5rem] text-xs font-medium"
                  aria-label="Chart range"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="month">Select month</option>
                </ThemedSelect>
                {(pipelineRange === 'monthly' || pipelineRange === 'month') && (
                  <ThemedSelect
                    value={pipelineYear}
                    onChange={(e) => setPipelineYear(Number(e.target.value))}
                    wrapperClassName="w-auto"
                    className="h-9 min-w-[5.5rem] text-xs font-medium"
                    aria-label="Chart year"
                  >
                    {pipelineYearChoices.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </ThemedSelect>
                )}
                {pipelineRange === 'month' && (
                  <ThemedSelect
                    value={pipelineMonth}
                    onChange={(e) => setPipelineMonth(Number(e.target.value))}
                    wrapperClassName="w-auto"
                    className="h-9 min-w-[8.5rem] text-xs font-medium"
                    aria-label="Chart month"
                  >
                    {pipelineMonthOptions().map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </ThemedSelect>
                )}
              </div>
              {[
                { label: 'Received', color: t.chartA },
                { label: 'Validated', color: t.chartB },
                { label: 'Committed', color: t.chartC },
              ].map((l) => (
                <div key={l.label} className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: l.color }} />
                  <span className="text-[10px] font-medium" style={{ color: t.textSecondary }}>{l.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="relative min-h-[18rem] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={pipelineChart.data}
                barGap={3}
                margin={{ top: 8, right: 12, left: 0, bottom: pipelineChart.denseLabels ? 4 : 0 }}
              >
                <defs>
                  <linearGradient id="crmGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={t.chartA} stopOpacity={0.9} />
                    <stop offset="100%" stopColor={t.chartA} stopOpacity={0.45} />
                  </linearGradient>
                  <linearGradient id="valGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={t.chartB} stopOpacity={0.9} />
                    <stop offset="100%" stopColor={t.chartB} stopOpacity={0.45} />
                  </linearGradient>
                  <linearGradient id="comGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={t.chartC} stopOpacity={0.9} />
                    <stop offset="100%" stopColor={t.chartC} stopOpacity={0.45} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={t.border} opacity={0.4} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: t.textSecondary }}
                  interval={pipelineChart.denseLabels ? 2 : 0}
                  angle={pipelineChart.denseLabels ? -40 : 0}
                  textAnchor={pipelineChart.denseLabels ? 'end' : 'middle'}
                  height={pipelineChart.denseLabels ? 52 : 30}
                />
                <YAxis hide domain={[0, pipelineChart.hasActivity ? 'dataMax' : 1]} />
                <Tooltip content={(props) => <ChartTooltip {...props} t={t} />} cursor={{ fill: t.accent + '12', rx: 6 }} />
                <Bar dataKey="crm" fill="url(#crmGrad)" radius={[5, 5, 0, 0]} />
                <Bar dataKey="validated" fill="url(#valGrad)" radius={[5, 5, 0, 0]} />
                <Bar dataKey="committed" fill="url(#comGrad)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            {!pipelineChart.hasActivity ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className="rounded-xl border px-4 py-2 text-center shadow-sm"
                  style={{ borderColor: t.border, backgroundColor: `${t.bgCard}E6` }}
                >
                  <p className="text-xs font-semibold" style={{ color: t.text }}>{pipelineChart.emptyMessage}</p>
                  <p className="mt-0.5 text-[10px]" style={{ color: t.textSecondary }}>Try another range or when new orders arrive.</p>
                </div>
              </div>
            ) : null}
          </div>
        </GlassPanel>

        {/* Industry */}
        <div className="flex h-full min-h-[22rem] flex-col">
          <IndustryTypesCard t={t} items={dashboardData.industryData} />
        </div>
      </div>

      {canViewOrders ? (
      <GlassPanel>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[13px] font-bold" style={{ color: t.text }}>Recent Orders</h3>
          <button
            type="button"
            onClick={() => navigateToRoute('orders')}
            className="flex items-center gap-1 text-xs font-semibold hover:opacity-80"
            style={{ color: t.accent }}
          >
            View all <ArrowRight size={13} />
          </button>
        </div>
        <div className="table-elevated overflow-hidden rounded-xl">
          <table className="w-full text-xs">
            <thead>
              <tr className="table-head-row">
                <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>Company</th>
                <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>Order</th>
                <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>Industry</th>
                <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>Time</th>
              </tr>
            </thead>
            <tbody>
              {dashboardData.recentOrders.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      className="flex items-center gap-2 text-left hover:opacity-90"
                      onClick={() => item.companyId && navigateToRoute(`companies/${item.companyId}`)}
                    >
                      <div className="flex h-6 w-6 items-center justify-center rounded-md" style={{ backgroundColor: `${t.accent}10` }}>
                        <Building2 size={12} style={{ color: t.accent }} />
                      </div>
                      <span className="font-semibold" style={{ color: t.text }}>{item.company}</span>
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      className="font-mono hover:underline"
                      style={{ color: t.textSecondary }}
                      onClick={() => item.orderId && navigateToRoute(`orders/${item.orderId}`)}
                    >
                      {item.id}
                    </button>
                  </td>
                  <td className="px-4 py-2.5" style={{ color: t.textSecondary }}>
                    {item.industryType ? item.industryType : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right" style={{ color: t.textSecondary }}>{item.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassPanel>
      ) : null}
    </>
  );
}

function formatMoneyCompact(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
    notation: 'compact',
  }).format(Number(value || 0));
}

function relativeTimeFromIso(iso) {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'now';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
