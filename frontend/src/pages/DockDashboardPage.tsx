import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Layers3,
  RefreshCw,
  Shield,
  Truck,
} from 'lucide-react';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageLoader } from '@/src/components/ui';
import { fetchDockDashboard, type DockDashboardData, type DockDashboardOrderRow } from '@/src/lib/dockDashboard';
import { serializationHashPrefixForStage } from '@/src/lib/queueNav';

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
  bgCard?: string;
};

type DockDashboardPageProps = {
  t: ThemeTokens;
  darkMode: boolean;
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

function DockOrderIdTable({
  title,
  description,
  rows,
  routePrefix,
  routeForRow,
  t,
  onViewAll,
}: {
  title: string;
  description: string;
  rows: DockDashboardOrderRow[];
  routePrefix: string;
  routeForRow?: (row: DockDashboardOrderRow) => string;
  t: ThemeTokens;
  onViewAll: () => void;
}) {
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
                  onClick={() => navigateToHashRoute(`${routeForRow?.(row) ?? routePrefix}/${row.id}`)}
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
                    onClick={() => navigateToHashRoute(`${routePrefix}/${row.id}`)}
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
              onClick={() => navigateToHashRoute(`${routeForStage(row.stage)}/${row.id}`)}
            >
              <span className="dock-attention-order">{row.sourceOrderId}</span>
              <span className={`dock-queue-stage is-${row.stage}`}>{row.stageLabel}</span>
              <span className="dock-attention-detail">
                {((row.businessHours ?? 0) / 24).toLocaleString(undefined, { maximumFractionDigits: 1 })} business days idle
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
              onClick={() => navigateToHashRoute(`${row.stage === 'pending_processing' ? pendingRoute : inProgressRoute}/${row.id}`)}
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

function DockDashboardView({ t, darkMode, dockData, loadError, loadDashboard, refreshing, generatedAt }: {
  t: ThemeTokens;
  darkMode: boolean;
  dockData: DockDashboardData;
  loadError: string;
  loadDashboard: () => void | Promise<void>;
  refreshing?: boolean;
  generatedAt: string;
}) {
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
              <button type="button" onClick={() => navigateToHashRoute(scheduledRoute)} className="dock-primary-action">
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
            {refreshing ? 'Refreshing…' : `Updated ${formatGeneratedAt(generatedAt)}`}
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
              gradientTo={`${t.bgCard ?? t.chartB}76`}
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
            onClick={() => navigateToHashRoute(scheduledRoute)}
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
                      onClick={() => navigateToHashRoute(`${scheduledRoute}/${order.id}`)}
                      className="dock-order-chip"
                      title={order.companyName}
                    >
                      <span>{order.sourceOrderId}</span>
                    </button>
                  ))
                )}
                {day.orders.length > 4 ? (
                  <button type="button" onClick={() => navigateToHashRoute(scheduledRoute)} className="dock-day-more">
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
          onViewAll={() => navigateToHashRoute(pendingRoute)}
        />
        <DockOrderIdTable
          title="Sorting In Progress"
          description="Orders actively being sorted on the dock"
          rows={dockData.inProgressRows}
          routePrefix={inProgressRoute}
          t={t}
          onViewAll={() => navigateToHashRoute(inProgressRoute)}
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

export default function DockDashboardPage({ t, darkMode }: DockDashboardPageProps) {
  const [dockData, setDockData] = useState<DockDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await fetchDockDashboard();
      setDockData(data);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load Dock dashboard.');
      setDockData(null);
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (loading && !dockData) {
    return <PageLoader label="Loading Dock dashboard…" layout="screen" />;
  }

  if (!dockData) {
    return (
      <div className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: `${t.red}30`, color: t.red }}>
        {loadError || 'Unable to load Dock dashboard.'}{' '}
        <button type="button" className="underline" onClick={() => void loadDashboard(false)}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <DockDashboardView
      t={t}
      darkMode={darkMode}
      dockData={dockData}
      loadError={loadError}
      loadDashboard={() => loadDashboard(true)}
      refreshing={refreshing}
      generatedAt={dockData.generatedAt}
    />
  );
}
