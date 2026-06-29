import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Layers3,
  PackageSearch,
  RefreshCw,
  Shield,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageLoader } from '@/src/components/ui';
import type { InhouseService } from '@/src/lib/inhouseNav';
import {
  fetchItadDashboard,
  itadDashboardOrderRoute,
  itadDashboardQueueRoute,
  itadDashboardStageLabel,
  type ItadDashboardAttentionRow,
  type ItadDashboardOrderSummary,
  type ItadDashboardPayload,
  type ItadDashboardServiceQueue,
} from '@/src/lib/itadDashboard';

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

type ItadDashboardPageProps = {
  t: ThemeTokens;
  darkMode: boolean;
};

type ItadQueueRow = {
  id: number;
  sourceOrderId: string;
  companyName: string;
  serviceLabel: string;
  service: InhouseService;
  status?: string;
};

type MarketplaceQueueRow = {
  id: number;
  sourceOrderId: string;
  companyName: string;
  statusLabel: string;
  updatedAt?: string | null;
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

function queueStageLabel(stage: 'pending' | 'in_progress' | 'completed'): string {
  if (stage === 'pending') return 'Pending';
  if (stage === 'in_progress') return 'In Progress';
  return 'Completed';
}

function flattenQueueRows(
  queues: ItadDashboardServiceQueue[],
  stage: 'pending' | 'in_progress',
): ItadQueueRow[] {
  return queues.flatMap((queue) =>
    queue.rows[stage].map((order) => ({
      id: order.order_id,
      sourceOrderId: order.source_order_id,
      companyName: order.company_name,
      serviceLabel: queue.label,
      service: queue.service,
      status: order.status,
    })),
  );
}

function flattenMarketplaceRows(payload: ItadDashboardPayload | null): MarketplaceQueueRow[] {
  if (!payload) return [];
  const mapRows = (rows: ItadDashboardOrderSummary[], statusLabel: string) =>
    rows.map((order) => ({
      id: order.order_id,
      sourceOrderId: order.source_order_id,
      companyName: order.company_name,
      statusLabel,
      updatedAt: order.updated_at,
    }));

  return [
    ...mapRows(payload.marketplace_queues.ready_to_push, 'Ready to Push'),
    ...mapRows(payload.marketplace_queues.already_pushed, 'Pushed'),
    ...mapRows(payload.marketplace_queues.pending, 'Pending'),
  ];
}

function ItadMetricCard({
  label,
  value,
  detail,
  icon: Icon,
  color,
  t,
  darkMode,
}: {
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  color: string;
  t: ThemeTokens;
  darkMode: boolean;
  key?: string;
}) {
  return (
    <MagicCard
      className="dock-metric-card"
      glowFrom={color}
      glowTo={t.chartB}
      gradientFrom={`${color}18`}
      gradientTo={`${t.chartB}76`}
      glowOpacity={darkMode ? 0.3 : 0.14}
      isDark={darkMode}
    >
      <div className="dock-metric-content">
        <div className="dock-metric-copy">
          <p className="dock-metric-label">{label}</p>
          <p className="dock-metric-value" style={{ color: t.text }}>
            {value.toLocaleString()}
          </p>
          <p className="dock-metric-detail" style={{ color: t.textSecondary }}>
            {detail}
          </p>
        </div>
        <span className="dock-metric-icon" style={{ color, backgroundColor: `${color}12` }}>
          <Icon size={17} />
        </span>
      </div>
    </MagicCard>
  );
}

function ItadQueueMatrix({ queues }: { queues: ItadDashboardServiceQueue[] }) {
  if (queues.length === 0) {
    return (
      <div className="dock-empty-state">
        <CheckCircle2 size={18} />
        <div>
          <p className="font-semibold">No ITAD permissions</p>
          <p className="mt-1 text-xs">This account does not have any ITAD queue visibility.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="itad-queue-matrix">
      <div className="itad-queue-matrix-head">
        <span>Service</span>
        <span>Pending</span>
        <span>In Progress</span>
        <span>Completed</span>
      </div>
      {queues.map((queue) => (
        <div key={queue.service} className="itad-queue-matrix-row">
          <button
            type="button"
            className="itad-queue-service"
            onClick={() => navigateToHashRoute(itadDashboardQueueRoute(queue.service, 'pending'))}
          >
            {queue.label}
          </button>
          {(['pending', 'in_progress', 'completed'] as const).map((stage) => (
            <button
              key={`${queue.service}-${stage}`}
              type="button"
              className="itad-queue-count"
              onClick={() => navigateToHashRoute(itadDashboardQueueRoute(queue.service, stage))}
              aria-label={`${queue.label} ${queueStageLabel(stage)}`}
            >
              {queue.counts[stage].toLocaleString()}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function ItadQueueTable({
  title,
  description,
  rows,
  stage,
  t,
  onViewAll,
}: {
  title: string;
  description: string;
  rows: ItadQueueRow[];
  stage: 'pending' | 'in_progress';
  t: ThemeTokens;
  onViewAll: () => void;
}) {
  return (
    <section className="dock-control-panel dock-queue-panel flex h-full min-h-[22rem] flex-col">
      <div className="dock-panel-glow" aria-hidden />
      <div className="dock-queue-header">
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Queue control</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            {title}
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            {description}
          </p>
        </div>
        <button type="button" onClick={onViewAll} className="dock-ghost-action">
          Open queue <ArrowRight size={13} />
        </button>
      </div>

      <div className="dock-queue-summary">
        <div className="dock-queue-summary-copy">
          <p className="dock-queue-count">{rows.length.toLocaleString()}</p>
          <p className="dock-queue-count-label" style={{ color: t.textSecondary }}>
            active orders
          </p>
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
              <p className="font-semibold" style={{ color: t.text }}>
                Queue is clear
              </p>
              <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                No order IDs are waiting in {stage === 'pending' ? 'pending' : 'in progress'} right now.
              </p>
            </div>
          </div>
        ) : (
          <div className="dock-queue-table" role="table" aria-label={`${title} orders`}>
            <div className="dock-queue-table-head" role="row">
              <span role="columnheader">Rank</span>
              <span role="columnheader">Order ID</span>
              <span role="columnheader">Service</span>
              <span role="columnheader">Company</span>
              <span role="columnheader">Action</span>
            </div>
            <div className="dock-queue-table-body">
              {rows.slice(0, 12).map((row, index) => (
                <button
                  key={`${row.service}-${row.id}`}
                  type="button"
                  onClick={() => navigateToHashRoute(itadDashboardOrderRoute(row.id))}
                  className="dock-queue-row group"
                  role="row"
                >
                  <span className="dock-queue-index" role="cell">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="dock-queue-order" role="cell">
                    {row.sourceOrderId}
                  </span>
                  <span className="dock-queue-stage" role="cell">
                    {row.serviceLabel}
                  </span>
                  <span className="dock-queue-company" role="cell">
                    {row.companyName || 'Unassigned company'}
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
    </section>
  );
}

function ItadMarketplaceTable({
  rows,
  t,
}: {
  rows: MarketplaceQueueRow[];
  t: ThemeTokens;
}) {
  return (
    <section className="dock-control-panel dock-queue-panel flex min-h-[22rem] flex-col">
      <div className="dock-panel-glow" aria-hidden />
      <div className="dock-queue-header">
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">
            <ShoppingBag size={12} className="inline" /> Marketplace workflow
          </p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            Ready · Pushed · Pending
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            Orders waiting for marketplace push, already pushed, or still pending ITAD completion.
          </p>
        </div>
        <button type="button" onClick={() => navigateToHashRoute('marketplace')} className="dock-ghost-action">
          Open marketplace <ArrowRight size={13} />
        </button>
      </div>

      <div className="dock-queue-summary">
        <div className="dock-queue-summary-copy">
          <p className="dock-queue-count">{rows.length.toLocaleString()}</p>
          <p className="dock-queue-count-label" style={{ color: t.textSecondary }}>
            marketplace orders
          </p>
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
              <p className="font-semibold" style={{ color: t.text }}>
                Marketplace queue is clear
              </p>
              <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
                No ready, pushed, or pending marketplace orders are available right now.
              </p>
            </div>
          </div>
        ) : (
          <div className="dock-queue-table" role="table" aria-label="Marketplace workflow orders">
            <div className="dock-queue-table-head" role="row">
              <span role="columnheader">Rank</span>
              <span role="columnheader">Order ID</span>
              <span role="columnheader">Marketplace</span>
              <span role="columnheader">Company</span>
              <span role="columnheader">Action</span>
            </div>
            <div className="dock-queue-table-body">
              {rows.slice(0, 18).map((row, index) => (
                <button
                  key={`${row.statusLabel}-${row.id}`}
                  type="button"
                  onClick={() => navigateToHashRoute(itadDashboardOrderRoute(row.id))}
                  className="dock-queue-row group"
                  role="row"
                >
                  <span className="dock-queue-index" role="cell">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="dock-queue-order" role="cell">
                    {row.sourceOrderId}
                  </span>
                  <span className="dock-queue-stage" role="cell">
                    {row.statusLabel}
                  </span>
                  <span className="dock-queue-company" role="cell">
                    {row.companyName || 'Unassigned company'}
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
    </section>
  );
}

function ItadSlaAttentionPanel({
  rows,
  t,
}: {
  rows: ItadDashboardAttentionRow[];
  t: ThemeTokens;
}) {
  return (
    <section className="dock-control-panel dock-attention-panel">
      <div className="dock-attention-header">
        <span className="dock-attention-icon is-warning">
          <AlertTriangle size={17} />
        </span>
        <div className="min-w-0">
          <p className="dock-panel-eyebrow">Workflow watch</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight" style={{ color: t.text }}>
            SLA attention
          </h3>
          <p className="dock-queue-description" style={{ color: t.textSecondary }}>
            Orders pending or in progress beyond the 5 business-day ITAD SLA.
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
            <p className="font-semibold" style={{ color: t.text }}>
              No SLA breaches
            </p>
            <p className="mt-1 text-xs" style={{ color: t.textSecondary }}>
              Active ITAD work remains inside the business-day threshold.
            </p>
          </div>
        </div>
      ) : (
        <div className="dock-attention-list">
          {rows.map((row) => (
            <button
              key={`${row.order_id}-${row.track}`}
              type="button"
              className="dock-attention-row"
              onClick={() => navigateToHashRoute(itadDashboardOrderRoute(row.order_id))}
            >
              <span className="dock-attention-order">{row.source_order_id}</span>
              <span className="dock-attention-issues">
                {row.track_label} · {itadDashboardStageLabel(row.status)} · {row.business_days} business days
              </span>
              <span className="dock-attention-detail">{row.company_name}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ItadDashboardPage({ t, darkMode }: ItadDashboardPageProps) {
  const [payload, setPayload] = useState<ItadDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await fetchItadDashboard();
      setPayload(data);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load ITAD dashboard.');
      setPayload(null);
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const metrics = payload?.metrics;
  const totalActive = (metrics?.pending_queues ?? 0) + (metrics?.in_progress ?? 0);
  const queues = payload?.service_queues ?? [];
  const pendingRows = useMemo(() => flattenQueueRows(queues, 'pending'), [queues]);
  const inProgressRows = useMemo(() => flattenQueueRows(queues, 'in_progress'), [queues]);
  const marketplaceRows = useMemo(() => flattenMarketplaceRows(payload), [payload]);
  const defaultService = (payload?.visible_services?.[0] ?? 'itad_serialization') as InhouseService;

  if (loading && !payload) {
    return <PageLoader label="Loading ITAD dashboard…" layout="screen" />;
  }

  const metricCards = [
    {
      label: 'Pending queues',
      value: metrics?.pending_queues ?? 0,
      icon: Clock,
      color: t.amber,
      detail: 'Scheduled and pending ITAD service tracks',
    },
    {
      label: 'In progress',
      value: metrics?.in_progress ?? 0,
      icon: Database,
      color: t.chartC,
      detail: 'Live ITAD floor work across visible services',
    },
    {
      label: 'SLA attention',
      value: payload?.attention.length ?? 0,
      icon: AlertTriangle,
      color: t.red,
      detail: 'Orders past the 5 business-day threshold',
    },
    {
      label: 'Uninspected Units',
      value: metrics?.uninspected_units ?? 0,
      icon: PackageSearch,
      color: t.chartA,
      detail: 'Laptop units with no next step assigned',
    },
    {
      label: 'Ready to push',
      value: metrics?.marketplace_ready ?? 0,
      icon: ShoppingBag,
      color: t.chartD,
      detail: 'Orders cleared for marketplace push',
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
              ITAD Command
            </div>
            <h1 className="mt-5 font-display text-4xl font-black tracking-tight md:text-6xl" style={{ color: t.text }}>
              Today’s ITAD floor, at a glance.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 md:text-base" style={{ color: t.textSecondary }}>
              Service queues, pending work, in-progress orders, and SLA attention for the ITAD floor.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigateToHashRoute(itadDashboardQueueRoute(defaultService, 'pending'))}
                className="dock-primary-action"
              >
                Open ITAD queues <ArrowRight size={14} />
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
            <p className="dock-panel-eyebrow">Floor load</p>
            <p className="dock-hero-total">{totalActive.toLocaleString()}</p>
            <p className="text-xs leading-5" style={{ color: t.textSecondary }}>
              pending and in-progress ITAD commitments across your visible services
            </p>
            <div className="dock-hero-divider" />
            <div className="space-y-3">
              <div className="dock-hero-stat">
                <span>Updated</span>
                <strong>{payload ? formatGeneratedAt(payload.generated_at) : '—'}</strong>
              </div>
              <div className="dock-hero-stat">
                <span>Active ITAD work</span>
                <strong>{metrics?.active_orders ?? 0}</strong>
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
              ITAD Dashboard
            </h2>
          </div>
          <span className="dock-updated-pill" style={{ color: t.textSecondary }}>
            {payload ? `Updated ${formatGeneratedAt(payload.generated_at)}` : 'Loading…'}
          </span>
        </div>

        <div className="dock-metric-grid">
          {metricCards.map((card) => (
            <ItadMetricCard key={card.label} {...card} t={t} darkMode={darkMode} />
          ))}
        </div>
      </section>

      <section className="dock-control-panel">
        <div className="dock-control-header">
          <div>
            <p className="dock-panel-eyebrow">
              <Layers3 size={12} className="inline" /> Service queues
            </p>
            <h2 className="dock-control-title" style={{ color: t.text }}>
              Pending · In Progress · Completed
            </h2>
          </div>
        </div>
        <ItadQueueMatrix queues={queues} />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ItadQueueTable
          title="ITAD Pending"
          description="Orders waiting in pending or scheduled ITAD service tracks"
          rows={pendingRows}
          stage="pending"
          t={t}
          onViewAll={() => navigateToHashRoute(itadDashboardQueueRoute(defaultService, 'pending'))}
        />
        <ItadQueueTable
          title="ITAD In Progress"
          description="Orders actively moving through ITAD service work"
          rows={inProgressRows}
          stage="in_progress"
          t={t}
          onViewAll={() => navigateToHashRoute(itadDashboardQueueRoute(defaultService, 'in_progress'))}
        />
      </div>

      <ItadMarketplaceTable rows={marketplaceRows} t={t} />

      <ItadSlaAttentionPanel rows={payload?.attention ?? []} t={t} />
    </div>
  );
}
