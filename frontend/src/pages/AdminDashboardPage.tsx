import { useCallback, useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers3,
  Package,
  RefreshCw,
  Shield,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Bell,
  type LucideIcon,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageLoader } from '@/src/components/ui';
import {
  adminDashboardOrderRoute,
  buildAdminOrderTrendSeries,
  adminOrderTrendHasActivity,
  adminOrderTrendPeak,
  adminOrderTrendTotal,
  fetchAdminDashboard,
  type AdminDashboardPayload,
  type AdminDashboardIndustrySlice,
  type AdminOrderTrendChartPoint,
} from '@/src/lib/adminDashboard';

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

type AdminDashboardPageProps = {
  t: ThemeTokens;
  darkMode: boolean;
  userPermissions: string[];
};

type MetricCardConfig = {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
  color: string;
  detail: string;
};

type WorkflowPanelConfig = {
  key: string;
  title: string;
  eyebrow: string;
  accent: string;
  icon: LucideIcon;
  openRoute: string;
  openLabel: string;
  stats: { label: string; value: number }[];
};

const ADMIN_LINK_ICONS: Record<string, LucideIcon> = {
  users: Users,
  activity: Activity,
  'settings/notifications': Bell,
};

function navigateToHashRoute(route: string) {
  if (typeof window === 'undefined') return;
  const next = route.startsWith('#') ? route : `#/${route}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function formatGeneratedAt(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'just now';
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatActivityTime(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatOrderDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function AdminMetricCard({
  label,
  value,
  detail,
  icon: Icon,
  color,
  t,
  darkMode,
}: {
  key?: string;
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  color: string;
  t: ThemeTokens;
  darkMode: boolean;
}) {
  return (
    <MagicCard
      className="dock-metric-card admin-metric-card"
      glowFrom={color}
      glowTo={t.chartB}
      gradientFrom={`${color}22`}
      gradientTo={`${t.chartB}10`}
      glowOpacity={darkMode ? 0.42 : 0.26}
      isDark={darkMode}
    >
      <div className="dock-metric-content">
        <div className="dock-metric-copy">
          <p className="dock-metric-label" style={{ color: t.textSecondary }}>
            {label}
          </p>
          <p className="dock-metric-value" style={{ color: t.text }}>
            {value.toLocaleString()}
          </p>
          <p className="dock-metric-detail" style={{ color: t.textSecondary }}>
            {detail}
          </p>
        </div>
        <div className="dock-metric-icon admin-metric-icon" style={{ color, backgroundColor: `${color}18` }}>
          <Icon size={20} />
        </div>
      </div>
    </MagicCard>
  );
}

function WorkflowHealthPanel({
  title,
  eyebrow,
  accent,
  icon: Icon,
  stats,
  openRoute,
  openLabel,
  t,
  darkMode,
}: WorkflowPanelConfig & { t: ThemeTokens; darkMode: boolean }) {
  const total = stats.reduce((sum, stat) => sum + stat.value, 0);
  const peak = Math.max(1, ...stats.map((stat) => stat.value));

  return (
    <MagicCard
      className="admin-workflow-card"
      glowFrom={accent}
      glowTo={t.chartB}
      gradientFrom={`${accent}16`}
      gradientTo={`${t.chartB}08`}
      glowOpacity={darkMode ? 0.34 : 0.2}
      isDark={darkMode}
    >
      <div
        className="admin-workflow-card-inner"
        style={{ '--admin-panel-accent': accent } as CSSProperties}
      >
        <div className="admin-workflow-card-top">
          <span className="admin-workflow-icon" style={{ color: accent, backgroundColor: `${accent}18` }}>
            <Icon size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="dock-panel-eyebrow">{eyebrow}</p>
            <h3 className="admin-workflow-title" style={{ color: t.text }}>
              {title}
            </h3>
          </div>
          <div className="admin-workflow-total">
            <strong style={{ color: t.text }}>{total.toLocaleString()}</strong>
            <span style={{ color: t.textSecondary }}>signals</span>
          </div>
        </div>

        <div className="admin-workflow-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="admin-workflow-stat">
              <div className="admin-workflow-stat-copy">
                <span style={{ color: t.textSecondary }}>{stat.label}</span>
                <strong style={{ color: t.text }}>{stat.value.toLocaleString()}</strong>
              </div>
              <div className="admin-workflow-meter" aria-hidden>
                <span style={{ width: `${Math.max(8, (stat.value / peak) * 100)}%`, backgroundColor: accent }} />
              </div>
            </div>
          ))}
        </div>

        <button type="button" onClick={() => navigateToHashRoute(openRoute)} className="dock-ghost-action admin-workflow-action">
          {openLabel} <ArrowRight size={13} />
        </button>
      </div>
    </MagicCard>
  );
}

function AdminOrderTrendTooltip({
  active,
  payload,
  t,
}: {
  active?: boolean;
  payload?: Array<{ payload?: AdminOrderTrendChartPoint }>;
  t: ThemeTokens;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="admin-chart-tooltip" style={{ borderColor: `${t.accent}24` }}>
      <span style={{ color: t.textSecondary }}>{point.label}</span>
      <strong style={{ color: t.text }}>{point.orders.toLocaleString()} orders</strong>
    </div>
  );
}

function AdminIndustryTooltip({
  active,
  payload,
  t,
}: {
  active?: boolean;
  payload?: Array<{ payload?: AdminDashboardIndustrySlice & { color: string } }>;
  t: ThemeTokens;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="admin-chart-tooltip" style={{ borderColor: `${t.accent}24` }}>
      <span className="admin-chart-tooltip-dot" style={{ backgroundColor: item.color }} />
      <span style={{ color: t.textSecondary }}>{item.name}</span>
      <strong style={{ color: t.text }}>{item.value.toLocaleString()}</strong>
    </div>
  );
}

export default function AdminDashboardPage({ t, darkMode, userPermissions }: AdminDashboardPageProps) {
  const chartGradientId = useId().replace(/:/g, '');
  const [payload, setPayload] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const canManageUsers = userPermissions.includes('users.manage');
  const canViewAudit = userPermissions.includes('auditlogs.view');

  const industryPalette = useMemo(
    () => [t.chartA, t.chartB, t.chartC, t.chartD, t.green, t.amber],
    [t],
  );

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchAdminDashboard();
      setPayload(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load Admin dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const metrics = payload?.metrics;
  const trendData = useMemo(
    () => buildAdminOrderTrendSeries(payload?.order_trend_7d ?? []),
    [payload],
  );
  const trendPeak = useMemo(() => adminOrderTrendPeak(trendData), [trendData]);
  const trendTotal = useMemo(() => adminOrderTrendTotal(trendData), [trendData]);
  const hasTrendActivity = useMemo(() => adminOrderTrendHasActivity(trendData), [trendData]);
  const industryData = payload?.industry_mix ?? [];
  const industryTotal = useMemo(
    () => industryData.reduce((sum, slice) => sum + slice.value, 0),
    [industryData],
  );
  const donutData = useMemo(
    () =>
      industryData
        .filter((slice) => slice.value > 0)
        .map((slice, index) => ({
          ...slice,
          color: industryPalette[index % industryPalette.length],
        })),
    [industryData, industryPalette],
  );

  if (loading && !payload) {
    return <PageLoader label="Loading Admin dashboard…" layout="screen" />;
  }

  const metricCards: MetricCardConfig[] = [
    {
      key: 'companies',
      label: 'Companies',
      value: metrics?.companies_count ?? 0,
      icon: Building2,
      color: t.chartA,
      detail: 'Organizations in ERP',
    },
    {
      key: 'orders',
      label: 'Orders',
      value: metrics?.orders_count ?? 0,
      icon: Package,
      color: t.chartB,
      detail: 'Total active order records',
    },
    {
      key: 'in_progress',
      label: 'In progress',
      value: metrics?.orders_in_progress ?? 0,
      icon: Clock,
      color: t.amber,
      detail: 'Orders across live workflow stages',
    },
    {
      key: 'workflow_attention',
      label: 'Workflow attention',
      value: metrics?.workflow_attention ?? 0,
      icon: Activity,
      color: t.red,
      detail: 'Dock sorting, ITAD SLA, and returns today',
    },
    {
      key: 'new_24h',
      label: 'New (24h)',
      value: metrics?.new_orders_24h ?? 0,
      icon: Layers3,
      color: t.chartC,
      detail: 'CRM-sourced orders created today',
    },
  ];

  if (canManageUsers && metrics?.users_count != null) {
    metricCards.push({
      key: 'users',
      label: 'Users',
      value: metrics.users_count,
      icon: Users,
      color: t.chartD,
      detail: `${(metrics.active_users_7d ?? 0).toLocaleString()} active in the last 7 days`,
    });
  }

  const dock = payload?.workflow_health.dock;
  const itad = payload?.workflow_health.itad;
  const marketplace = payload?.workflow_health.marketplace;

  const workflowPanels: WorkflowPanelConfig[] = [
    {
      key: 'dock',
      title: 'Dock operations',
      eyebrow: 'Dock workflow',
      accent: t.chartA,
      icon: Truck,
      openRoute: 'orders',
      openLabel: 'Open orders',
      stats: [
        { label: 'Sorting in progress', value: dock?.sorting_in_progress ?? 0 },
        { label: 'Scheduled pickups', value: dock?.scheduled_pickups ?? 0 },
      ],
    },
    {
      key: 'itad',
      title: 'ITAD processing',
      eyebrow: 'ITAD workflow',
      accent: t.amber,
      icon: Shield,
      openRoute: 'inhouse/data-wipe/pending',
      openLabel: 'Open ITAD',
      stats: [
        { label: 'Active orders', value: itad?.active_orders ?? 0 },
        { label: 'SLA attention', value: itad?.sla_attention ?? 0 },
        { label: 'Uninspected Units', value: itad?.uninspected_units ?? 0 },
        { label: 'Marketplace ready', value: itad?.marketplace_ready ?? 0 },
      ],
    },
    {
      key: 'marketplace',
      title: 'Marketplace pipeline',
      eyebrow: 'Marketplace workflow',
      accent: t.chartD,
      icon: Store,
      openRoute: 'marketplace/pending-processing',
      openLabel: 'Open marketplace',
      stats: [
        { label: 'Ready to push', value: marketplace?.ready_to_push ?? 0 },
        { label: 'Pending processing', value: marketplace?.pending_processing_rows ?? 0 },
        { label: 'Returns today', value: marketplace?.returns_today ?? 0 },
      ],
    },
  ];

  return (
    <div className="dock-dashboard admin-dashboard space-y-6">
      <MagicCard
        className="dock-command-hero admin-command-hero"
        glowFrom={t.accent}
        glowTo={t.chartB}
        gradientFrom={`${t.accent}26`}
        gradientTo={`${t.chartB}16`}
        glowOpacity={darkMode ? 0.48 : 0.3}
        isDark={darkMode}
      >
        <div className="dock-command-grid admin-command-grid">
          <div className="relative z-10">
            <div className="dock-hero-kicker">
              <Shield size={12} />
              Admin Command
            </div>
            <h1 className="admin-hero-title mt-5 font-display font-black tracking-tight" style={{ color: t.text }}>
              Admin command center.
            </h1>
            <p className="admin-hero-copy mt-4 max-w-3xl" style={{ color: t.textSecondary }}>
              Organization KPIs, cross-workflow health across Dock, ITAD, and Marketplace, plus admin ops visibility in one view.
            </p>
            <div className="admin-hero-chips">
              <span>{(metrics?.companies_count ?? 0).toLocaleString()} companies</span>
              <span>{(metrics?.orders_in_progress ?? 0).toLocaleString()} in progress</span>
              <span className="admin-hero-chip-attention">
                {(metrics?.workflow_attention ?? 0).toLocaleString()} need attention
              </span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" onClick={() => navigateToHashRoute('orders')} className="dock-primary-action">
                Open orders <ArrowRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => void loadDashboard(true)}
                className="dock-secondary-action"
                disabled={refreshing}
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh board
              </button>
            </div>
          </div>

          <div className="dock-hero-pass">
            <p className="dock-panel-eyebrow">Attention load</p>
            <p className="dock-hero-total">{(metrics?.workflow_attention ?? 0).toLocaleString()}</p>
            <p className="text-xs leading-5" style={{ color: t.textSecondary }}>
              Cross-workflow signals across Dock, ITAD, and Marketplace
            </p>
            <div className="dock-hero-divider" />
            <div className="space-y-3">
              <div className="dock-hero-stat">
                <span>Updated</span>
                <strong>{payload ? formatGeneratedAt(payload.generated_at) : '—'}</strong>
              </div>
              <div className="dock-hero-stat">
                <span>Dock sorting</span>
                <strong>{(dock?.sorting_in_progress ?? 0).toLocaleString()}</strong>
              </div>
              <div className="dock-hero-stat">
                <span>Returns today</span>
                <strong>{(marketplace?.returns_today ?? 0).toLocaleString()}</strong>
              </div>
            </div>
          </div>
        </div>
      </MagicCard>

      {loadError ? (
        <div
          className="mb-4 rounded-xl border px-4 py-3 text-sm"
          style={{ borderColor: `${t.red}30`, color: t.red, backgroundColor: `${t.red}08` }}
        >
          {loadError}{' '}
          <button type="button" className="underline" onClick={() => void loadDashboard(false)}>
            Retry
          </button>
        </div>
      ) : null}

      <section className="dock-control-panel admin-kpi-panel">
        <div className="dock-control-header">
          <div>
            <p className="dock-panel-eyebrow">Live control surface</p>
            <h2 className="dock-control-title" style={{ color: t.text }}>
              Organization KPIs
            </h2>
          </div>
          <span className="dock-updated-pill" style={{ color: t.textSecondary }}>
            {payload ? `Updated ${formatGeneratedAt(payload.generated_at)}` : 'Loading…'}
          </span>
        </div>
        <div className="dock-metric-grid admin-metric-grid">
          {metricCards.map((card) => (
            <AdminMetricCard
              key={card.key}
              label={card.label}
              value={card.value}
              icon={card.icon}
              color={card.color}
              detail={card.detail}
              t={t}
              darkMode={darkMode}
            />
          ))}
        </div>
      </section>

      <section className="admin-workflow-section">
        <div className="admin-section-heading">
          <div>
            <p className="dock-panel-eyebrow">Workflow health</p>
            <h2 className="dock-control-title" style={{ color: t.text }}>
              Cross-team rollups
            </h2>
          </div>
        </div>
        <div className="admin-workflow-grid">
          {workflowPanels.map((panel) => (
            <WorkflowHealthPanel key={panel.key} {...panel} t={t} darkMode={darkMode} />
          ))}
        </div>
      </section>

      <section className="dock-control-panel dock-attention-panel admin-analytics-panel">
        <div className="dock-attention-header">
          <span className="dock-attention-icon is-quality">
            <Layers3 size={17} />
          </span>
          <div className="min-w-0">
            <p className="dock-panel-eyebrow">Trends</p>
            <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
              Orders & industry mix
            </h3>
            <p className="dock-queue-description" style={{ color: t.textSecondary }}>
              Seven-day intake momentum and company distribution by industry.
            </p>
          </div>
          <div className="dock-attention-total">
            <strong>{trendTotal.toLocaleString()}</strong>
            <span>orders this week</span>
          </div>
        </div>

        <div className="admin-analytics-layout">
          <div className="admin-analytics-card">
            <p className="admin-analytics-eyebrow">7-day order trend</p>
            <div className="admin-trend-bars relative">
              <ResponsiveContainer width="100%" height={184}>
                <BarChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="18%">
                  <defs>
                    <linearGradient id={`${chartGradientId}-admin-bars`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={t.accent} stopOpacity={0.92} />
                      <stop offset="100%" stopColor={t.chartB} stopOpacity={0.28} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="shortLabel"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: t.textSecondary, fontSize: 10, fontWeight: 600 }}
                    dy={6}
                    interval={0}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                    domain={[0, trendPeak]}
                    tick={{ fill: t.textSecondary, fontSize: 10, fontWeight: 600 }}
                  />
                  <Tooltip
                    cursor={{ fill: `${t.accent}12`, radius: 6 }}
                    content={<AdminOrderTrendTooltip t={t} />}
                  />
                  <Bar
                    dataKey="orders"
                    radius={[7, 7, 0, 0]}
                    fill={`url(#${chartGradientId}-admin-bars)`}
                    maxBarSize={32}
                    minPointSize={2}
                  />
                </BarChart>
              </ResponsiveContainer>
              {!hasTrendActivity ? (
                <div className="admin-trend-empty" aria-hidden>
                  <p className="font-semibold" style={{ color: t.text }}>
                    No orders in the last 7 days
                  </p>
                  <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                    Bars will populate as new orders are created.
                  </p>
                </div>
              ) : null}
            </div>
            <p className="admin-chart-caption" style={{ color: t.textSecondary }}>
              {hasTrendActivity
                ? `${trendTotal.toLocaleString()} orders created across the last 7 days`
                : 'No orders recorded this week yet'}
            </p>
          </div>

          <div className="admin-analytics-card">
            <p className="admin-analytics-eyebrow">Industry mix</p>
            {industryData.length === 0 ? (
              <div className="dock-empty-state admin-analytics-empty">
                <CheckCircle2 size={18} />
                <div>
                  <p className="font-semibold" style={{ color: t.text }}>
                    No industry data yet
                  </p>
                </div>
              </div>
            ) : (
              <div className="admin-industry-layout">
                <div className="admin-industry-donut">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="62%"
                        outerRadius="88%"
                        paddingAngle={2}
                        startAngle={90}
                        endAngle={-270}
                        stroke="var(--bg-card)"
                        strokeWidth={3}
                      >
                        {donutData.map((slice) => (
                          <Cell key={slice.name} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<AdminIndustryTooltip t={t} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="admin-industry-donut-center">
                    <strong style={{ color: t.text }}>{industryTotal.toLocaleString()}</strong>
                    <span style={{ color: t.textSecondary }}>companies</span>
                  </div>
                </div>
                <div className="admin-industry-legend">
                  {donutData.slice(0, 8).map((slice) => (
                    <div key={slice.name} className="admin-industry-legend-item">
                      <span className="admin-industry-legend-dot" style={{ backgroundColor: slice.color }} />
                      <span style={{ color: t.textSecondary }}>{slice.name}</span>
                      <strong style={{ color: t.text }}>{slice.value.toLocaleString()}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="admin-lower-grid">
        <section className="dock-control-panel dock-queue-panel admin-table-panel flex min-h-[22rem] flex-col">
          <div className="dock-panel-glow" aria-hidden />
          <div className="dock-queue-header">
            <div className="min-w-0">
              <p className="dock-panel-eyebrow">
                <Package size={12} className="inline" /> Recent orders
              </p>
              <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
                Latest order intake
              </h3>
            </div>
            <div className="marketplace-panel-count">
              <strong style={{ color: t.text }}>{(payload?.recent_orders ?? []).length.toLocaleString()}</strong>
              <span>shown</span>
            </div>
          </div>
          <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
            {(payload?.recent_orders ?? []).length === 0 ? (
              <div className="dock-empty-state">
                <CheckCircle2 size={18} />
                <div>
                  <p className="font-semibold" style={{ color: t.text }}>
                    No recent orders
                  </p>
                </div>
              </div>
            ) : (
              <div className="dock-queue-table admin-recent-orders-table" role="table" aria-label="Recent orders">
                <div className="dock-queue-table-head" role="row">
                  <span role="columnheader">Rank</span>
                  <span role="columnheader">Order ID</span>
                  <span role="columnheader">Industry</span>
                  <span role="columnheader">Created</span>
                  <span role="columnheader">Action</span>
                </div>
                <div className="dock-queue-table-body">
                  {(payload?.recent_orders ?? []).slice(0, 10).map((row, index) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => navigateToHashRoute(adminDashboardOrderRoute(row.id))}
                      className="dock-queue-row group"
                      role="row"
                    >
                      <span className="dock-queue-index" role="cell">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="dock-queue-order" role="cell">
                        {row.source_order_id}
                      </span>
                      <span className="dock-queue-stage" role="cell">
                        {row.customer_type || 'Unassigned'}
                      </span>
                      <span className="dock-queue-company" role="cell">
                        {formatOrderDate(row.created_at)}
                      </span>
                      <span className="dock-queue-action" role="cell">
                        View <ChevronRight size={14} className="dock-queue-chevron" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <button type="button" onClick={() => navigateToHashRoute('orders')} className="dock-ghost-action admin-table-footer-action">
            Open orders <ArrowRight size={13} />
          </button>
        </section>

        {canViewAudit ? (
          <section className="dock-control-panel dock-queue-panel admin-table-panel flex min-h-[22rem] flex-col">
            <div className="dock-panel-glow" aria-hidden />
            <div className="dock-queue-header">
              <div className="min-w-0">
                <p className="dock-panel-eyebrow">
                  <Activity size={12} className="inline" /> Audit trail
                </p>
                <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
                  Recent activity
                </h3>
              </div>
              <div className="marketplace-panel-count">
                <strong style={{ color: t.text }}>{(payload?.recent_activity ?? []).length.toLocaleString()}</strong>
                <span>events</span>
              </div>
            </div>
            <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
              {(payload?.recent_activity ?? []).length === 0 ? (
                <div className="dock-empty-state">
                  <CheckCircle2 size={18} />
                  <div>
                    <p className="font-semibold" style={{ color: t.text }}>
                      No recent audit events
                    </p>
                  </div>
                </div>
              ) : (
                <div className="dock-attention-list admin-activity-feed">
                  {(payload?.recent_activity ?? []).slice(0, 12).map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => navigateToHashRoute('activity')}
                      className="dock-attention-row admin-activity-row group"
                    >
                      <span className="admin-activity-accent" style={{ backgroundColor: t.accent }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-semibold" style={{ color: t.text }}>
                            {row.action}
                          </p>
                          <span className="admin-activity-time" style={{ color: t.textSecondary }}>
                            {formatActivityTime(row.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                          {row.actor_name}
                          {row.entity_type ? ` · ${row.entity_type}` : ''}
                          {row.entity_id ? ` #${row.entity_id}` : ''}
                        </p>
                      </div>
                      <ChevronRight size={16} className="shrink-0 opacity-60 transition group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" onClick={() => navigateToHashRoute('activity')} className="dock-ghost-action admin-table-footer-action">
              Open logs <ArrowRight size={13} />
            </button>
          </section>
        ) : null}
      </div>

      {(canManageUsers && (payload?.users_by_role ?? []).length > 0) || (payload?.admin_links ?? []).length > 0 ? (
        <section className="dock-control-panel admin-ops-strip">
          <div className="dock-control-header admin-ops-header">
            <div>
              <p className="dock-panel-eyebrow">Admin ops</p>
              <h2 className="dock-control-title" style={{ color: t.text }}>
                Users & quick links
              </h2>
            </div>
            {canManageUsers ? (
              <button
                type="button"
                onClick={() => navigateToHashRoute('users')}
                className="dock-ghost-action admin-ops-header-action"
              >
                Manage users <ArrowRight size={13} />
              </button>
            ) : null}
          </div>
          {canManageUsers && (payload?.users_by_role ?? []).length > 0 ? (
            <div className="admin-role-chips" role="list" aria-label="Users by role">
              {(payload?.users_by_role ?? []).map((entry) => (
                <button
                  key={entry.role}
                  type="button"
                  role="listitem"
                  onClick={() => navigateToHashRoute('users')}
                  className="admin-role-chip"
                  title={`Open user management — ${entry.role}`}
                >
                  <Users size={12} />
                  <span>{entry.role}</span>
                  <strong>{entry.count.toLocaleString()}</strong>
                </button>
              ))}
            </div>
          ) : null}
          {(payload?.admin_links ?? []).length > 0 ? (
            <div className="admin-quick-links">
              {(payload?.admin_links ?? []).map((link) => {
                const LinkIcon = ADMIN_LINK_ICONS[link.route] ?? ArrowRight;
                return (
                  <button
                    key={link.route}
                    type="button"
                    onClick={() => navigateToHashRoute(link.route)}
                    className="admin-quick-link"
                  >
                    <span className="admin-quick-link-icon" aria-hidden>
                      <LinkIcon size={15} />
                    </span>
                    <span className="admin-quick-link-label">{link.label}</span>
                    <ArrowRight size={14} className="admin-quick-link-chevron" />
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
