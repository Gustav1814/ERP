import { useCallback, useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Tag,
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
  buildMarketplaceActivityTrend,
  buildMarketplacePipelineSegments,
  marketplaceActivityTrendHasEvents,
  marketplacePipelineTotal,
  marketplaceStageColor,
  MARKETPLACE_STAGE_COLORS,
  type MarketplacePipelineStageKey,
} from '@/src/lib/marketplaceActivityChart';
import {
  fetchMarketplaceDashboard,
  marketplaceDashboardOrderRoute,
  marketplaceDashboardRowRoute,
  marketplaceDashboardStageLabel,
  marketplaceDashboardStageRoute,
  marketplaceDashboardStageRouteForRowStage,
  emptyMarketplaceDashboardPayload,
  type MarketplaceDashboardPayload,
  type MarketplaceDashboardMetrics,
  type MarketplaceDashboardRowSummary,
  type MarketplaceStageRoute,
} from '@/src/lib/marketplaceDashboard';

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

type MarketplaceDashboardPageProps = {
  t: ThemeTokens;
  darkMode: boolean;
};

type MarketplaceMetricCardConfig = {
  label: string;
  value: number;
  icon: LucideIcon;
  color: string;
  detail: string;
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

function formatOptionalDate(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function MarketplaceMetricCard({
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
      className="dock-metric-card marketplace-metric-card"
      glowFrom={color}
      glowTo={t.chartB}
      gradientFrom={`${color}18`}
      gradientTo={`${t.chartB}12`}
      glowOpacity={darkMode ? 0.42 : 0.24}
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
        <span className="dock-metric-icon" style={{ color, backgroundColor: `${color}16` }}>
          <Icon size={20} />
        </span>
      </div>
    </MagicCard>
  );
}

function MarketplaceRowTable({
  title,
  description,
  rows,
  stage,
  t,
  accent,
  onViewAll,
}: {
  title: string;
  description: string;
  rows: MarketplaceDashboardRowSummary[];
  stage: MarketplaceStageRoute;
  t: ThemeTokens;
  accent: string;
  onViewAll: () => void;
}) {
  return (
    <section
      className="dock-control-panel dock-queue-panel marketplace-panel flex min-h-[24rem] flex-col"
      style={{ '--marketplace-panel-accent': accent } as CSSProperties}
    >
      <div className="dock-panel-glow" aria-hidden />
      <div className="dock-queue-header">
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">
            <Package size={12} className="inline" /> Row workflow
          </p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            {title}
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            {description}
          </p>
        </div>
        <div className="marketplace-panel-count">
          <strong>{rows.length.toLocaleString()}</strong>
          <span>rows</span>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="dock-ghost-action"
        >
          Open stage <ArrowRight size={13} />
        </button>
      </div>

      <div className="relative z-10 min-h-0 flex-1 overflow-hidden">
        {rows.length === 0 ? (
          <div className="dock-empty-state">
            <CheckCircle2 size={18} />
            <div>
              <p className="font-semibold" style={{ color: t.text }}>
                Queue is clear
              </p>
              <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                No rows are waiting in {title.toLowerCase()} right now.
              </p>
            </div>
          </div>
        ) : (
          <div className="dock-queue-table" role="table" aria-label={title}>
            <div className="dock-queue-table-head" role="row">
              <span role="columnheader">Rank</span>
              <span role="columnheader">Order ID</span>
              <span role="columnheader">Asset</span>
              <span role="columnheader">Action</span>
            </div>
            <div className="dock-queue-table-body">
              {rows.slice(0, 12).map((row, index) => (
                <button
                  key={`${stage}-${row.row_id}-${row.order_id}`}
                  type="button"
                  onClick={() =>
                    navigateToHashRoute(marketplaceDashboardRowRoute(stage, row.order_id))
                  }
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
                    {row.serial_number || row.line_order_id || row.device_type || '—'}
                    <small className="marketplace-row-subtext">
                      {[row.model_type, row.pk_status || row.marketplace_listing_status].filter(Boolean).join(' · ') ||
                        marketplaceDashboardStageLabel(row.stage)}
                    </small>
                    <small className="marketplace-row-subtext">
                      {formatOptionalDate(row.marketplace_processed_at ?? row.marketplace_pushed_at ?? row.returned_date) ||
                        row.device_type ||
                        ''}
                    </small>
                  </span>
                  <span className="dock-queue-action" role="cell">
                    Open <ChevronRight size={14} className="dock-queue-chevron" />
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

function formatActivityTime(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const PIPELINE_STAGE_COLORS: Record<MarketplacePipelineStageKey, string> = MARKETPLACE_STAGE_COLORS;

function MarketplaceBarTooltip({
  active,
  payload,
  label,
  t,
}: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
  t: ThemeTokens;
}) {
  if (!active || !payload?.length) return null;
  const value = Number(payload[0]?.value ?? 0);
  if (value <= 0) return null;

  return (
    <div
      className="marketplace-activity-tooltip"
      style={{ borderColor: `${t.accent}24`, backgroundColor: 'color-mix(in srgb, var(--bg-card) 92%, transparent)' }}
    >
      {label ? <p className="marketplace-activity-tooltip-label">{label}</p> : null}
      <div className="marketplace-activity-tooltip-row">
        <span className="marketplace-activity-tooltip-dot" style={{ backgroundColor: t.accent }} />
        <span style={{ color: t.textSecondary }}>Events</span>
        <strong style={{ color: t.text }}>{value.toLocaleString()}</strong>
      </div>
    </div>
  );
}

function MarketplaceDonutTooltip({
  active,
  payload,
  t,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { label: string; value: number; color: string } }>;
  t: ThemeTokens;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div
      className="marketplace-activity-tooltip"
      style={{ borderColor: `${t.accent}24`, backgroundColor: 'color-mix(in srgb, var(--bg-card) 92%, transparent)' }}
    >
      <div className="marketplace-activity-tooltip-row">
        <span className="marketplace-activity-tooltip-dot" style={{ backgroundColor: item.color }} />
        <span style={{ color: t.textSecondary }}>{item.label}</span>
        <strong style={{ color: t.text }}>{item.value.toLocaleString()}</strong>
      </div>
    </div>
  );
}

function MarketplaceActivityPanel({
  rows,
  metrics,
  t,
}: {
  rows: MarketplaceDashboardRowSummary[];
  metrics: MarketplaceDashboardMetrics;
  t: ThemeTokens;
}) {
  const chartGradientId = useId().replace(/:/g, '');
  const trendData = useMemo(() => buildMarketplaceActivityTrend(rows), [rows]);
  const pipelineSegments = useMemo(() => buildMarketplacePipelineSegments(metrics), [metrics]);
  const pipelineTotal = marketplacePipelineTotal(pipelineSegments);
  const hasTrend = marketplaceActivityTrendHasEvents(trendData);
  const donutData = useMemo(
    () =>
      pipelineSegments
        .filter((segment) => segment.value > 0)
        .map((segment) => ({
          ...segment,
          color: PIPELINE_STAGE_COLORS[segment.key],
        })),
    [pipelineSegments],
  );
  const trendPeak = useMemo(
    () => Math.max(1, ...trendData.map((point) => point.total)),
    [trendData],
  );

  return (
    <section className="dock-control-panel dock-attention-panel marketplace-activity-panel">
      <div className="dock-attention-header">
        <span className="dock-attention-icon is-quality">
          <Activity size={17} />
        </span>
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Live pulse</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            Recent activity
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            Pipeline mix, weekly movement, and the latest marketplace row events.
          </p>
        </div>
        <div className="dock-attention-total">
          <strong>{rows.length.toLocaleString()}</strong>
          <span>recent events</span>
        </div>
      </div>

      <div className="marketplace-activity-layout">
        <div className="marketplace-activity-chart-card">
          <div className="marketplace-activity-chart-header">
            <div>
              <p className="marketplace-activity-chart-eyebrow">Workflow pulse</p>
              <p className="marketplace-activity-chart-title" style={{ color: t.text }}>
                Pipeline mix & weekly events
              </p>
            </div>
          </div>

          <div className="marketplace-activity-visual-grid">
            <div className="marketplace-pipeline-donut-wrap">
              <div className="marketplace-pipeline-donut">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="label"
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
                      {donutData.map((segment) => (
                        <Cell key={segment.key} fill={segment.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<MarketplaceDonutTooltip t={t} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="marketplace-pipeline-donut-center">
                  <strong style={{ color: t.text }}>{pipelineTotal.toLocaleString()}</strong>
                  <span style={{ color: t.textSecondary }}>active rows</span>
                </div>
              </div>
              <p className="marketplace-chart-caption" style={{ color: t.textSecondary }}>
                Live inventory by stage
              </p>
            </div>

            <div className="marketplace-activity-bars-wrap">
              <div className="marketplace-activity-bars">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendData} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id={`${chartGradientId}-bars`} x1="0" y1="0" x2="0" y2="1">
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
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      width={24}
                      domain={[0, trendPeak]}
                      tick={{ fill: t.textSecondary, fontSize: 10, fontWeight: 600 }}
                    />
                    <Tooltip content={<MarketplaceBarTooltip t={t} />} />
                    <Bar
                      dataKey="total"
                      radius={[7, 7, 0, 0]}
                      fill={`url(#${chartGradientId}-bars)`}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="marketplace-chart-caption" style={{ color: t.textSecondary }}>
                {hasTrend ? 'Row events over the last 7 days' : 'No row events recorded this week yet'}
              </p>
            </div>
          </div>

          <div className="marketplace-activity-legend">
            {pipelineSegments.map((segment) => {
              const color = PIPELINE_STAGE_COLORS[segment.key];
              return (
                <div key={segment.key} className="marketplace-activity-legend-item">
                  <span className="marketplace-activity-legend-dot" style={{ backgroundColor: color }} />
                  <span style={{ color: t.textSecondary }}>{segment.label}</span>
                  <strong style={{ color: t.text }}>{segment.value.toLocaleString()}</strong>
                </div>
              );
            })}
          </div>
        </div>

        <div className="marketplace-activity-feed">
          <div className="marketplace-activity-feed-header">
            <p className="marketplace-activity-chart-eyebrow">Recent activity</p>
            <p className="marketplace-activity-feed-title" style={{ color: t.text }}>
              Latest row updates
            </p>
          </div>

          {rows.length === 0 ? (
            <div className="dock-empty-state dock-attention-empty">
              <CheckCircle2 size={18} />
              <div>
                <p className="font-semibold" style={{ color: t.text }}>
                  No recent marketplace movement
                </p>
                <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                  Row updates will appear here as work moves through Marketplace.
                </p>
              </div>
            </div>
          ) : (
            <div className="dock-attention-list marketplace-activity-feed-list">
              {rows.slice(0, 12).map((row) => {
                const stageRoute = marketplaceDashboardStageRouteForRowStage(row.stage);
                const route = stageRoute
                  ? marketplaceDashboardRowRoute(stageRoute, row.order_id)
                  : marketplaceDashboardOrderRoute(row.order_id);
                const stageColor = marketplaceStageColor(row.stage);

                return (
                  <button
                    key={`${row.row_id}-${row.activity_at ?? row.issue ?? row.stage}`}
                    type="button"
                    onClick={() => navigateToHashRoute(route)}
                    className="dock-attention-row marketplace-activity-feed-row group"
                  >
                    <span
                      className="marketplace-activity-feed-accent"
                      style={{ backgroundColor: stageColor }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold" style={{ color: t.text }}>
                          {row.source_order_id}
                        </p>
                        <span className="marketplace-activity-feed-time" style={{ color: t.textSecondary }}>
                          {formatActivityTime(row.activity_at ?? row.returned_date)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                        {row.activity_label ?? row.issue ?? marketplaceDashboardStageLabel(row.stage)}
                      </p>
                      <p className="mt-1 text-[11px]" style={{ color: t.textSecondary }}>
                        {row.serial_number || row.line_order_id || row.device_type || 'Marketplace row'}
                      </p>
                    </div>
                    <ChevronRight size={16} className="shrink-0 opacity-60 transition group-hover:opacity-100" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function MarketplaceDashboardPage({ t, darkMode }: MarketplaceDashboardPageProps) {
  const [payload, setPayload] = useState<MarketplaceDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchMarketplaceDashboard();
      setPayload(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load Marketplace dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const metrics = payload?.metrics;
  const totalActiveRows = useMemo(
    () =>
      (metrics?.pending_processing_rows ?? 0) +
      (metrics?.processed_rows ?? 0) +
      (metrics?.listed_rows ?? 0),
    [metrics],
  );

  const attentionRows = useMemo(() => {
    if (!payload) return [];
    const merged = [...payload.attention, ...payload.recent_activity];
    const seen = new Set<string>();
    return merged.filter((row) => {
      const key = `${row.row_id}-${row.order_id}-${row.activity_at ?? row.issue ?? row.stage}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [payload]);

  if (loading && !payload) {
    return <PageLoader label="Loading Marketplace dashboard…" layout="screen" />;
  }

  const metricCards: MarketplaceMetricCardConfig[] = [
    {
      label: 'Ready to push',
      value: metrics?.ready_to_push_orders ?? 0,
      icon: ShoppingBag,
      color: t.chartD,
      detail: 'Orders cleared for marketplace push',
    },
    {
      label: 'Pending processing',
      value: metrics?.pending_processing_rows ?? 0,
      icon: Clock,
      color: t.amber,
      detail: 'Pushed rows waiting for PK / processing',
    },
    {
      label: 'Listed',
      value: metrics?.listed_rows ?? 0,
      icon: Tag,
      color: t.chartC,
      detail: 'Active marketplace listings',
    },
    {
      label: 'Returns today',
      value: metrics?.returns_today ?? 0,
      icon: RotateCcw,
      color: t.red,
      detail: 'Rows returned today',
    },
  ];

  return (
    <div className="dock-dashboard marketplace-dashboard space-y-6">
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
              <Store size={12} />
              Marketplace Command
            </div>
            <h1 className="marketplace-hero-title mt-5 font-display font-black tracking-tight" style={{ color: t.text }}>
              Marketplace command center.
            </h1>
            <p className="marketplace-hero-copy mt-4 max-w-3xl" style={{ color: t.textSecondary }}>
              Push-ready orders, live row queues, listing momentum, sold inventory, and return attention in one fast view.
            </p>
            <div className="marketplace-hero-chips">
              <span>{(metrics?.ready_to_push_orders ?? 0).toLocaleString()} ready to push</span>
              <span>{(metrics?.pending_processing_rows ?? 0).toLocaleString()} pending processing</span>
              <span>{(metrics?.returns_today ?? 0).toLocaleString()} returns today</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigateToHashRoute(marketplaceDashboardStageRoute('pending-processing'))}
                className="dock-primary-action"
              >
                Open pending processing <ArrowRight size={14} />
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

          <div className="dock-hero-pass marketplace-hero-pass">
            <div className="marketplace-hero-pass-header">
              <div className="min-w-0">
                <p className="dock-panel-eyebrow">Row load</p>
                <p className="marketplace-hero-pass-copy" style={{ color: t.textSecondary }}>
                  Active pipeline rows
                </p>
              </div>
              <p className="marketplace-hero-pass-value" style={{ color: t.text }}>
                {totalActiveRows.toLocaleString()}
              </p>
            </div>

            <div className="marketplace-hero-pass-stats">
              <div className="marketplace-hero-pass-stat">
                <span>Updated</span>
                <strong>{payload ? formatGeneratedAt(payload.generated_at) : '—'}</strong>
              </div>
              <div className="marketplace-hero-pass-stat">
                <span>Ready to push</span>
                <strong>{(metrics?.ready_to_push_orders ?? 0).toLocaleString()}</strong>
              </div>
              <div className="marketplace-hero-pass-stat">
                <span>Returns today</span>
                <strong>{(metrics?.returns_today ?? 0).toLocaleString()}</strong>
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

      <section className="dock-control-panel">
        <div className="dock-control-header">
          <div>
            <p className="dock-panel-eyebrow">Live control surface</p>
            <h2 className="dock-control-title" style={{ color: t.text }}>
              Marketplace Dashboard
            </h2>
          </div>
          <span className="dock-updated-pill" style={{ color: t.textSecondary }}>
            {payload ? `Updated ${formatGeneratedAt(payload.generated_at)}` : 'Loading…'}
          </span>
        </div>

        <div className="dock-metric-grid">
          {metricCards.map((card) => (
            <MarketplaceMetricCard
              key={card.label}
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

      <MarketplaceActivityPanel
        rows={attentionRows}
        metrics={payload?.metrics ?? emptyMarketplaceDashboardPayload().metrics}
        t={t}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MarketplaceRowTable
          title="Pending Processing"
          description="Pushed rows waiting for PK and processing"
          rows={payload?.row_queues.pending_processing ?? []}
          stage="pending-processing"
          t={t}
          accent={t.amber}
          onViewAll={() => navigateToHashRoute(marketplaceDashboardStageRoute('pending-processing'))}
        />
        <MarketplaceRowTable
          title="Processed"
          description="Rows processed but not yet listed or sold"
          rows={payload?.row_queues.processed ?? []}
          stage="processed"
          t={t}
          accent={t.chartA}
          onViewAll={() => navigateToHashRoute(marketplaceDashboardStageRoute('processed'))}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MarketplaceRowTable
          title="Listed"
          description="Active marketplace listings"
          rows={payload?.row_queues.listed ?? []}
          stage="listed"
          t={t}
          accent={t.chartC}
          onViewAll={() => navigateToHashRoute(marketplaceDashboardStageRoute('listed'))}
        />
        <MarketplaceRowTable
          title="Sold"
          description="Rows marked sold in marketplace"
          rows={payload?.row_queues.sold ?? []}
          stage="sold"
          t={t}
          accent={t.green}
          onViewAll={() => navigateToHashRoute(marketplaceDashboardStageRoute('sold'))}
        />
        <MarketplaceRowTable
          title="Returns"
          description="Returned marketplace inventory rows"
          rows={payload?.row_queues.returns ?? []}
          stage="returns"
          t={t}
          accent={t.red}
          onViewAll={() => navigateToHashRoute(marketplaceDashboardStageRoute('returns'))}
        />
      </div>
    </div>
  );
}
