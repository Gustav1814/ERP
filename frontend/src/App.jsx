import { useEffect, useMemo, useState } from 'react';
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
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck,
  RefreshCw,
  Shield,
  Zap,
} from 'lucide-react';

import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import { getTheme } from './theme';
import { navItems } from './data/chartData';
import CompaniesPage from './pages/CompaniesPage';
import OrdersPage from './pages/OrdersPage';
import HandoffTokensPage from './pages/HandoffTokensPage';
import IdempotencyPage from './pages/IdempotencyPage';
import PushStatusPage from './pages/PushStatusPage';
import FieldMappingPage from './pages/FieldMappingPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';
import { fetchJson, fetchWithFallback } from './lib/api';

const AUTH_FLAG_KEY = 'erp_auth_flag';
const AUTH_EMAIL_KEY = 'erp_auth_email';
const AUTH_TOKEN_KEY = 'erp_auth_token';
const THEME_KEY = 'erp_theme_mode';
const DEFAULT_NAV = 'dashboard';
const LOGIN_ROUTE = 'login';
const CRM_OPTIONAL_MODE = String(import.meta.env.VITE_ERP_CRM_OPTIONAL ?? 'true').toLowerCase() === 'true';

function getHashRoute() {
  if (typeof window === 'undefined') return '';
  const normalized = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return normalized;
}

function getActiveNavFromHash() {
  const route = getHashRoute();
  if (!route || route === LOGIN_ROUTE) return DEFAULT_NAV;
  const section = route.split('/')[0];
  const validRoutes = new Set([
    'dashboard',
    'companies',
    'orders',
    'tokens',
    'idempotency',
    'push',
    'mapping',
    'settings',
  ]);
  return validRoutes.has(section) ? section : DEFAULT_NAV;
}

function navigateToRoute(route) {
  if (typeof window === 'undefined') return;
  const next = route.startsWith('#') ? route : `#/${route}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function ChartTooltip({ active, payload, label, t }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      className="rounded-xl border px-3 py-2 shadow-lg"
      style={{ backgroundColor: t.bgCard, borderColor: t.border }}
    >
      {label && (
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>
          {label}
        </div>
      )}
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-2 text-xs">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="capitalize" style={{ color: t.textSecondary }}>{entry.dataKey}:</span>
          <span className="font-semibold" style={{ color: t.text }}>{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

function KpiCard({ card, t, darkMode, index }) {
  const positive = card.delta >= 0;
  const gradientId = `kpi-gradient-${index}`;
  return (
    <div
      className="group relative overflow-hidden rounded-3xl p-6 transition-all duration-300 hover:scale-[1.02]"
      style={{
        background: darkMode ? t.bgCard : `linear-gradient(145deg, ${t.bgCard}, color-mix(in srgb, ${t.bgCard} 95%, ${t.accent} 5%))`,
        border: `1px solid ${t.border}`,
        boxShadow: `0 4px 24px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.03)`,
      }}
    >
      <div
        className="absolute -right-12 -top-12 h-32 w-32 rounded-full opacity-10 blur-3xl transition-opacity duration-500 group-hover:opacity-20"
        style={{ backgroundColor: t.accent }}
      />
      <div className="relative">
        <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: t.textSecondary }}>
          {card.label}
        </div>
        <div className="mt-4 flex items-end justify-between">
          <div className="flex items-baseline gap-1.5">
            <span className="hero-number" style={{ color: t.text }}>
              {typeof card.value === 'number' ? card.value.toLocaleString() : card.value}
            </span>
            {card.suffix && (
              <span className="text-lg font-semibold" style={{ color: t.textSecondary }}>
                {card.suffix}
              </span>
            )}
          </div>
          <div
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{
              backgroundColor: positive ? `${t.green}20` : `${t.red}20`,
              color: positive ? t.green : t.red,
            }}
          >
            {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            {Math.abs(card.delta).toFixed(1)}%
          </div>
        </div>
        <div className="mt-5 h-14">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={card.points}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={t.accent} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={t.accent} stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <Area
                dataKey="y"
                type="monotone"
                stroke={t.accent}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function OrderStatusCard({ t, pieData }) {
  const safePieData = pieData?.length
    ? pieData
    : [
        { name: 'New', value: 0, color: t.amber },
        { name: 'In Progress', value: 0, color: '#6366F1' },
        { name: 'Completed', value: 0, color: t.green },
      ];
  const total = safePieData.reduce((sum, d) => sum + d.value, 0);
  const completedValue = safePieData.find((item) => item.name.toLowerCase().includes('completed'))?.value ?? 0;
  const completedRate = total > 0 ? Math.round((completedValue / total) * 100) : 0;

  return (
    <div
      className="rounded-3xl p-6"
      style={{
        backgroundColor: t.bgCard,
        border: `1px solid ${t.border}`,
        boxShadow: `0 4px 24px ${t.glow}`,
      }}
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="mb-1 text-sm font-semibold" style={{ color: t.text }}>Order Status</h3>
          <p className="text-xs" style={{ color: t.textSecondary }}>Distribution this week</p>
        </div>
        <div
          className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: t.green, backgroundColor: `${t.green}18` }}
        >
          {completedRate}% complete
        </div>
      </div>
      <div className="flex items-center justify-center">
        <div className="relative h-44 w-44">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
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
                {safePieData.map((entry) => (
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
            <span className="text-[10px] uppercase tracking-wider" style={{ color: t.textSecondary }}>Total</span>
          </div>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {safePieData.map((item) => (
          <div key={item.name} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span style={{ color: t.text }}>{item.name}</span>
              </div>
              <span className="font-semibold" style={{ color: t.textSecondary }}>
                {item.value} ({Math.round((item.value / total) * 100)}%)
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

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(THEME_KEY) === 'dark';
  });
  const [activeNav, setActiveNav] = useState(() => getActiveNavFromHash());
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(AUTH_FLAG_KEY) === '1' && !!window.localStorage.getItem(AUTH_TOKEN_KEY);
  });
  const [userEmail, setUserEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(AUTH_EMAIL_KEY) ?? '';
  });
  const t = useMemo(() => getTheme(darkMode), [darkMode]);
  const cssVars = {
    '--bg': t.bg,
    '--bg-card': t.bgCard,
    '--fg': t.text,
    '--muted': t.textSecondary,
    '--divider': t.border,
    '--subtle': t.inputBg,
    '--subtle-strong': darkMode ? 'rgba(240, 239, 248, 0.08)' : 'rgba(15, 10, 46, 0.08)',
    '--accent': t.accent,
    '--emerald': t.green,
    '--amber': t.amber,
    '--rose': t.red,
    '--cyan': '#22d3ee',
    '--sky': '#38bdf8',
    '--indigo': '#6366f1',
    '--pink': '#ec4899',
  };

  useEffect(() => {
    const onHashChange = () => {
      const route = getHashRoute();
      if (route === LOGIN_ROUTE) {
        setActiveNav(DEFAULT_NAV);
        return;
      }
      setActiveNav(getActiveNavFromHash());
    };

    window.addEventListener('hashchange', onHashChange);
    onHashChange();
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      navigateToRoute(LOGIN_ROUTE);
      return;
    }
    const current = getHashRoute();
    if (!current || current === LOGIN_ROUTE) {
      navigateToRoute(activeNav);
    }
  }, [isAuthenticated, activeNav]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const handleNavChange = (nextNav) => {
    setActiveNav(nextNav);
    navigateToRoute(nextNav);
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
    const nextNav = getActiveNavFromHash();
    setActiveNav(nextNav);
    navigateToRoute(nextNav);
    return null;
  };

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(AUTH_FLAG_KEY);
      window.localStorage.removeItem(AUTH_EMAIL_KEY);
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    setIsAuthenticated(false);
    setUserEmail('');
    navigateToRoute(LOGIN_ROUTE);
  };

  const renderPage = () => {
    switch (activeNav) {
      case 'companies':
        return <CompaniesPage />;
      case 'orders':
        return <OrdersPage />;
      case 'tokens':
        return <HandoffTokensPage />;
      case 'idempotency':
        return <IdempotencyPage />;
      case 'push':
        return <PushStatusPage />;
      case 'mapping':
        return <FieldMappingPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage t={t} darkMode={darkMode} />;
    }
  };

  return (
    !isAuthenticated ? (
      <LoginPage darkMode={darkMode} onLogin={handleLogin} />
    ) : (
    <div className="relative flex h-screen w-screen overflow-hidden" style={{ ...cssVars, backgroundColor: t.bg }}>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: darkMode
            ? 'radial-gradient(ellipse 800px 600px at 70% 0%, rgba(52,211,153,0.05), transparent 50%)'
            : 'radial-gradient(ellipse 900px 700px at 65% 5%, rgba(16,185,129,0.15), transparent 55%), radial-gradient(ellipse 700px 500px at 5% 90%, rgba(52,211,153,0.10), transparent 55%)',
        }}
      />
      <Sidebar navItems={navItems} activeNav={activeNav} setActiveNav={handleNavChange} t={t} />

      <main className="relative z-10 flex flex-1 flex-col overflow-auto">
        <div className="px-6">
          <TopBar darkMode={darkMode} setDarkMode={setDarkMode} t={t} userEmail={userEmail} onLogout={handleLogout} />
        </div>

        <div className="flex-1 overflow-auto px-6 pb-6">{renderPage()}</div>
      </main>
    </div>
    )
  );
}

function DashboardPage({ t, darkMode }) {
  const [companies, setCompanies] = useState([]);
  const [pendingIntakes, setPendingIntakes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const loadDashboard = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [companiesRes, intakeRes] = await Promise.all([
        CRM_OPTIONAL_MODE
          ? fetchJson('/api/v1/crm/companies?per_page=200').catch(() => ({ data: [] }))
          : fetchJson('/api/v1/crm/companies?per_page=200'),
        CRM_OPTIONAL_MODE
          ? fetchJson('/api/v1/crm/intake/pending').catch(() => ({ data: [] }))
          : fetchJson('/api/v1/crm/intake/pending'),
      ]);
      setCompanies(Array.isArray(companiesRes?.data) ? companiesRes.data : []);
      // Supports both { data: [] } and { items: [] } payload styles.
      const pendingData = Array.isArray(intakeRes?.data)
        ? intakeRes.data
        : Array.isArray(intakeRes?.items)
          ? intakeRes.items
          : [];
      setPendingIntakes(pendingData);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load dashboard.');
      setCompanies([]);
      setPendingIntakes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const dashboardData = useMemo(() => {
    const orders = companies.flatMap((company) =>
      (Array.isArray(company?.orders) ? company.orders : []).map((order) => ({
        ...order,
        company_name: company?.name ?? 'Unknown company',
      })),
    );

    const estimateTotal = orders.reduce((sum, order) => sum + Number(order?.estimate_value ?? 0), 0);
    const inProgress = orders.filter((order) => String(order?.status ?? '') === 'in_progress').length;
    const completed = orders.filter((order) => String(order?.status ?? '') === 'completed').length;
    const newCompanies = companies.filter((company) => company?.is_new === true || company?.is_new === 1).length;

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

    const recentOrders = [...orders]
      .sort((a, b) => new Date(String(b?.created_at ?? '')).getTime() - new Date(String(a?.created_at ?? '')).getTime())
      .slice(0, 5)
      .map((order) => ({
        id: order?.source_order_id || `ERP-${order?.id ?? ''}`,
        company: order?.company_name ?? 'Unknown company',
        orders: Number(order?.quantity ?? 1) || 1,
        status: String(order?.status ?? 'pending'),
        time: relativeTimeFromIso(String(order?.created_at ?? '')),
      }));

    const statusData = [
      { name: 'New', value: orders.filter((o) => o?.status === 'new').length, color: t.amber },
      { name: 'In Progress', value: inProgress, color: '#6366F1' },
      { name: 'Completed', value: completed, color: t.green },
    ];

    const kpiCardsLive = [
      {
        label: 'Active Companies',
        value: companies.length,
        delta: 0,
        suffix: '',
        points: last7Days.map((d) => ({ y: d.committed })),
      },
      {
        label: 'Total Orders',
        value: orders.length,
        delta: 0,
        suffix: '',
        points: last7Days.map((d) => ({ y: d.committed })),
      },
      {
        label: 'Pending Intake',
        value: pendingIntakes.length,
        delta: 0,
        suffix: '',
        points: last7Days.map((d) => ({ y: d.crm })),
      },
      {
        label: 'Estimate Value',
        value: formatMoneyCompact(estimateTotal),
        delta: 0,
        suffix: '',
        points: last7Days.map((d) => ({ y: d.committed })),
      },
    ];

    return {
      orders,
      estimateTotal,
      inProgress,
      completed,
      newCompanies,
      importFlowData: last7Days.map(({ day, crm, validated, committed }) => ({ day, crm, validated, committed })),
      recentOrders,
      statusData,
      kpiCardsLive,
    };
  }, [companies, pendingIntakes, t.amber, t.green]);

  const latestImport = dashboardData.importFlowData[dashboardData.importFlowData.length - 1] ?? { committed: 0 };
  const previousImport = dashboardData.importFlowData[dashboardData.importFlowData.length - 2] ?? { committed: 0 };
  const importDelta = latestImport.committed - previousImport.committed;

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div
            className="mb-2 inline-flex items-center gap-2 rounded-full px-3 py-1"
            style={{ backgroundColor: `${t.accent}15`, border: `1px solid ${t.border}` }}
          >
            <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.accent, boxShadow: `0 0 6px ${t.accent}` }} />
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: t.accent }}>
              CRM Bridge Active
            </span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl" style={{ color: t.text }}>
            Operations
          </h1>
          <p className="mt-1 text-sm" style={{ color: t.textSecondary, opacity: 0.7 }}>
            Monitor intake, token validation, and order processing
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium" style={{ color: t.textSecondary, opacity: 0.6 }}>
            {loading ? 'Loading...' : `Updated ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`}
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition-all duration-200 hover:scale-105"
            style={{
              backgroundColor: t.bgCard,
              border: `1px solid ${t.border}`,
              color: t.text,
              boxShadow: `0 4px 12px ${t.glow}`,
            }}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {dashboardData.kpiCardsLive.map((card, i) => (
          <KpiCard key={card.label} card={card} t={t} darkMode={darkMode} index={i} />
        ))}
      </div>
      {loadError ? (
        <div className="mb-4 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: t.border, color: t.red }}>
          {loadError}
        </div>
      ) : null}

      <div className="flex flex-col gap-8">
      <div className="order-2 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div
          className="col-span-1 lg:col-span-2 rounded-3xl p-6"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 24px ${t.glow}`,
          }}
        >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold" style={{ color: t.text }}>Import Flow Pipeline</h3>
                  <p className="text-xs" style={{ color: t.textSecondary }}>
                    CRM leads → Token validation → ERP commit
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div
                    className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      color: importDelta >= 0 ? t.green : t.red,
                      backgroundColor: importDelta >= 0 ? `${t.green}18` : `${t.red}18`,
                    }}
                  >
                    {importDelta >= 0 ? '+' : ''}
                    {importDelta} vs yesterday
                  </div>
                  {[
                    { label: 'CRM Pushes', color: t.accent },
                    { label: 'Validated', color: t.amber },
                    { label: 'Committed', color: t.green },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-[10px] font-medium" style={{ color: t.textSecondary }}>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboardData.importFlowData} barGap={2}>
                    <defs>
                      <linearGradient id="crmGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={t.accent} stopOpacity={0.95} />
                        <stop offset="100%" stopColor={t.accent} stopOpacity={0.65} />
                      </linearGradient>
                      <linearGradient id="validatedGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={t.amber} stopOpacity={0.95} />
                        <stop offset="100%" stopColor={t.amber} stopOpacity={0.65} />
                      </linearGradient>
                      <linearGradient id="committedGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={t.green} stopOpacity={0.95} />
                        <stop offset="100%" stopColor={t.green} stopOpacity={0.65} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke={t.border}
                      opacity={0.5}
                    />
                    <XAxis
                      dataKey="day"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: t.textSecondary }}
                    />
                    <YAxis hide />
                    <Tooltip content={(props) => <ChartTooltip {...props} t={t} />} />
                    <Bar dataKey="crm" fill="url(#crmGradient)" radius={[7, 7, 0, 0]} />
                    <Bar dataKey="validated" fill="url(#validatedGradient)" radius={[7, 7, 0, 0]} />
                    <Bar dataKey="committed" fill="url(#committedGradient)" radius={[7, 7, 0, 0]} />
                    <Line
                      type="monotone"
                      dataKey="committed"
                      stroke={t.text}
                      strokeOpacity={0.35}
                      strokeWidth={1.5}
                      dot={false}
                      activeDot={{ r: 4, fill: t.green, stroke: t.bgCard, strokeWidth: 2 }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

        <OrderStatusCard t={t} pieData={dashboardData.statusData} />
      </div>

      <div className="order-2 mb-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div
          className="rounded-3xl p-6"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 24px ${t.glow}`,
          }}
        >
              <div className="mb-4 flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${t.accent}15` }}
                >
                  <Shield size={18} style={{ color: t.accent }} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: t.text }}>Company Breakdown</h3>
                  <p className="text-[11px]" style={{ color: t.textSecondary }}>New vs existing</p>
                </div>
              </div>
              <div className="mt-3 flex justify-between border-t pt-3" style={{ borderColor: t.border }}>
                {[
                  { label: 'Existing', value: Math.max(companies.length - dashboardData.newCompanies, 0), color: t.green },
                  { label: 'New', value: dashboardData.newCompanies, color: t.amber },
                  { label: 'Pending Intake', value: pendingIntakes.length, color: t.red },
                ].map((item) => (
                  <div key={item.label} className="text-center">
                    <div className="text-lg font-bold" style={{ color: item.color }}>{item.value}</div>
                    <div className="text-[10px]" style={{ color: t.textSecondary }}>{item.label}</div>
                  </div>
                ))}
              </div>
            </div>

        <div
          className="rounded-3xl p-6"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 24px ${t.glow}`,
          }}
        >
              <div className="mb-4 flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${t.green}15` }}
                >
                  <FileCheck size={18} style={{ color: t.green }} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: t.text }}>Order Pipeline</h3>
                  <p className="text-[11px]" style={{ color: t.textSecondary }}>Live order counters</p>
                </div>
              </div>
              <div className="space-y-4">
                {[
                  { label: 'Completed Orders', value: dashboardData.completed, icon: CheckCircle2, color: t.green },
                  { label: 'In Progress', value: dashboardData.inProgress, icon: RefreshCw, color: t.amber },
                  { label: 'Pending Intake', value: pendingIntakes.length, icon: Clock, color: t.accent },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center justify-between rounded-xl border px-3 py-2.5"
                      style={{ borderColor: t.border }}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-lg"
                          style={{ backgroundColor: `${item.color}18` }}
                        >
                          <Icon size={14} style={{ color: item.color }} />
                        </div>
                        <span className="text-xs font-medium" style={{ color: t.text }}>{item.label}</span>
                      </div>
                      <span className="text-lg font-bold" style={{ color: item.color }}>{item.value}</span>
                    </div>
                  );
                })}
              </div>
            </div>

        <div
          className="rounded-3xl p-6"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 24px ${t.glow}`,
          }}
        >
              <div className="mb-4 flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${t.green}15` }}
                >
                  <Zap size={18} style={{ color: t.green }} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: t.text }}>Data Quality</h3>
                  <p className="text-[11px]" style={{ color: t.textSecondary }}>Live API payload coverage</p>
                </div>
              </div>
              <div className="space-y-2">
                {[
                  { service: 'Companies Loaded', latency: String(companies.length) },
                  { service: 'Orders Loaded', latency: String(dashboardData.orders.length) },
                  { service: 'Pending Intake', latency: String(pendingIntakes.length) },
                  { service: 'Estimate Total', latency: formatMoneyCompact(dashboardData.estimateTotal) },
                ].map((service) => (
                  <div
                    key={service.service}
                    className="flex items-center justify-between rounded-xl border px-3 py-2"
                    style={{ borderColor: t.border }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.green, boxShadow: `0 0 6px ${t.green}` }}
                      />
                      <span className="text-xs" style={{ color: t.text }}>{service.service}</span>
                    </div>
                    <span className="text-[10px] font-mono" style={{ color: t.textSecondary }}>{service.latency}</span>
                  </div>
                ))}
              </div>
        </div>
      </div>

      <div className="order-1 grid grid-cols-1 gap-5 lg:grid-cols-1">
        <div
          className="rounded-3xl p-6"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 24px ${t.glow}`,
          }}
        >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-sm font-semibold" style={{ color: t.text }}>Recent Orders</h3>
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs font-medium transition-colors hover:opacity-80"
                  style={{ color: t.accent }}
                >
                  View all <ChevronRight size={14} />
                </button>
              </div>
              <div className="space-y-2">
                {dashboardData.recentOrders.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border px-3 py-2.5 transition-colors hover:border-opacity-60"
                    style={{ borderColor: t.border }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${t.accent}12` }}
                      >
                        <Building2 size={16} style={{ color: t.accent }} />
                      </div>
                      <div>
                        <div className="text-xs font-semibold" style={{ color: t.text }}>{item.company}</div>
                        <div className="text-[10px]" style={{ color: t.textSecondary }}>
                          {item.id} • {item.orders} orders
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={item.status} t={t} />
                      <span className="text-[10px]" style={{ color: t.textSecondary }}>{item.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

      </div>
      </div>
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
