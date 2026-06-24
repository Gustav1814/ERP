import { useEffect, useMemo, type CSSProperties } from 'react';
import {
  Activity,
  ArrowUpRight,
  ArrowRight,
  Box,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Database,
  FileCheck,
  Files,
  FolderOpen,
  Layers3,
  Monitor,
  Package,
  RefreshCw,
  Scale,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageHeader, PageLoader } from '@/src/components/ui';
import { useCompanyPortal } from '@/src/context/CompanyPortalContext';
import { cn } from '@/src/lib/utils';

type Theme = ReturnType<typeof import('@/src/theme').getTheme>;

type CompanyPortalDashboardPageProps = {
  t: Theme;
  onNavigateOrders: () => void;
  onOpenOrder: (orderId: number) => void;
};

function toneClasses(tone: string) {
  if (tone === 'amber') return 'text-amber bg-amber/10 border-amber/20';
  if (tone === 'emerald') return 'text-emerald bg-emerald/10 border-emerald/20';
  if (tone === 'accent') return 'text-accent bg-accent/10 border-accent/20';
  return 'text-muted bg-surface-2 border-border';
}

function formatStatus(status: string) {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatWhen(iso?: string | null) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const DEVICE_MIX_TONES = [
  'color-mix(in srgb, var(--accent) 92%, white)',
  'color-mix(in srgb, var(--accent) 74%, white)',
  'color-mix(in srgb, var(--accent) 58%, white)',
  'color-mix(in srgb, var(--accent) 44%, white)',
  'color-mix(in srgb, var(--accent) 32%, white)',
  'color-mix(in srgb, var(--accent) 22%, white)',
];

type DeviceMixRow = {
  name: string;
  count: number;
  percent: number;
};

function DeviceMixPanel({
  chartData,
  totalDevices,
}: {
  chartData: DeviceMixRow[];
  totalDevices: number;
}) {
  const leader = chartData[0];
  const peakCount = leader?.count ?? 1;

  return (
    <div className="portal-device-console">
      <div className="portal-device-summary">
        <div className="portal-device-summary__metric">
          <p className="portal-eyebrow">Captured devices</p>
          <p className="portal-device-summary__total">{totalDevices.toLocaleString()}</p>
          <p className="portal-device-summary__meta">
            {chartData.length} {chartData.length === 1 ? 'category' : 'categories'} in your inventory
          </p>
        </div>
        {leader ? (
          <div className="portal-device-leader">
            <p className="portal-eyebrow">Leading type</p>
            <p className="portal-device-leader__name">{leader.name}</p>
            <p className="portal-device-leader__meta">
              {leader.count.toLocaleString()} units · {leader.percent}% of mix
            </p>
          </div>
        ) : null}
      </div>

      <div className="portal-device-stack" aria-label="Device mix composition">
        {chartData.map((row, index) => (
          <span
            key={row.name}
            className="portal-device-stack__segment"
            style={{
              flexGrow: row.count,
              background: DEVICE_MIX_TONES[index % DEVICE_MIX_TONES.length],
            }}
            title={`${row.name}: ${row.count.toLocaleString()} (${row.percent}%)`}
          />
        ))}
      </div>

      <ol className="portal-device-rank">
        {chartData.map((row, index) => (
          <li key={row.name} className="portal-device-rank__item">
            <span className="portal-device-rank__index">{String(index + 1).padStart(2, '0')}</span>
            <div className="portal-device-rank__body">
              <div className="portal-device-rank__head">
                <p className="portal-device-rank__name">{row.name}</p>
                <div className="portal-device-rank__stat">
                  <strong>{row.count.toLocaleString()}</strong>
                  <span>{row.percent}%</span>
                </div>
              </div>
              <div className="portal-device-rank__track">
                <span
                  className="portal-device-rank__fill"
                  style={{
                    width: `${Math.max(6, Math.round((row.count / peakCount) * 100))}%`,
                    background: DEVICE_MIX_TONES[index % DEVICE_MIX_TONES.length],
                  }}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StatusBadge({ status }: { status?: string }) {
  if (!String(status ?? '').trim()) {
    return <span className="text-muted">—</span>;
  }

  const normalized = String(status ?? '').toLowerCase();
  const tone = normalized.includes('complete')
    ? 'portal-status-success'
    : normalized.includes('pending') || normalized.includes('progress')
      ? 'portal-status-progress'
      : normalized.includes('attention') || normalized.includes('overdue')
        ? 'portal-status-warning'
        : 'portal-status-neutral';

  return (
    <span className={`portal-dashboard-state ${tone}`}>
      <span className="portal-dashboard-state__mark" />
      {formatStatus(status)}
    </span>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Package;
  title: string;
  description: string;
}) {
  return (
    <div className="portal-empty-state">
      <div className="portal-empty-icon">
        <Icon size={20} />
      </div>
      <p className="mt-4 text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-muted">{description}</p>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  icon: Icon,
  className = '',
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: typeof Package;
  className?: string;
}) {
  return (
    <div className={`mb-5 flex items-start justify-between gap-4 ${className}`.trim()}>
      <div>
        <p className="portal-eyebrow">{eyebrow}</p>
        <h2 className="mt-1 font-display text-xl font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div className="portal-section-icon">
        <Icon size={17} />
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'copper',
  detail,
  className = '',
}: {
  label: string;
  value: number | string;
  icon: typeof Package;
  hint?: string;
  tone?: 'copper' | 'sage' | 'sky' | 'violet' | 'rose' | 'amber';
  detail?: string;
  className?: string;
}) {
  return (
    <MagicCard disableEffects className={`portal-luxe-card portal-kpi-card portal-metric-tile portal-card-${tone} ${className}`}>
      <div className="relative z-10 flex h-full min-h-[132px] flex-col">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{label}</p>
          <div className="portal-kpi-icon">
            <Icon size={17} />
          </div>
        </div>
        <p className="portal-luxe-metric mt-4 text-[2.65rem] leading-none">{value}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <p className="text-[11px] leading-4 text-muted">{hint || detail || 'Live account total'}</p>
          <span className="portal-kpi-spark" aria-hidden="true"><i /><i /><i /><i /></span>
        </div>
      </div>
    </MagicCard>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-36 rounded-3xl bg-surface-2" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl bg-surface-2" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="h-96 rounded-2xl bg-surface-2" />
        <div className="h-96 rounded-2xl bg-surface-2" />
      </div>
    </div>
  );
}

export default function CompanyPortalDashboardPage({
  t,
  onNavigateOrders,
  onOpenOrder,
}: CompanyPortalDashboardPageProps) {
  const { user, dashboard, dashboardLoading, dashboardError, refreshDashboard } = useCompanyPortal();

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  const chartData = useMemo<DeviceMixRow[]>(() => {
    const rows = (dashboard?.device_breakdown ?? [])
      .map((row) => ({
        name: String(row.device_type ?? 'Unknown').trim() || 'Unknown',
        count: Number(row.count ?? 0),
      }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count);

    const total = rows.reduce((sum, row) => sum + row.count, 0);
    return rows.map((row) => ({
      ...row,
      percent: total > 0 ? Math.round((row.count / total) * 100) : 0,
    }));
  }, [dashboard?.device_breakdown]);

  if (dashboardLoading && !dashboard) {
    return (
      <div className="space-y-6">
        <PageHeader title="Company Dashboard" description="Loading your workspace…" />
        <DashboardSkeleton />
      </div>
    );
  }

  if (dashboardError && !dashboard) {
    return (
      <div className="space-y-6">
        <PageHeader title="Company Dashboard" description="We could not load your dashboard." />
        <MagicCard disableEffects className="rounded-2xl border border-rose/20 bg-rose/5 p-6">
          <p className="text-sm text-rose">{dashboardError}</p>
          <button type="button" onClick={() => void refreshDashboard()} className="btn-primary mt-4 inline-flex items-center gap-2">
            <RefreshCw size={14} />
            Retry
          </button>
        </MagicCard>
      </div>
    );
  }

  const data = dashboard;
  const companyName = data?.company?.name ?? user?.company?.name ?? '—';
  const metrics = data?.metrics;
  const totalOrders = metrics?.total_orders ?? 0;
  const activeOrders = metrics?.active_orders ?? 0;
  const completedOrders = metrics?.completed_orders ?? 0;
  const completionRate = totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;
  const nextPickup = data?.upcoming_pickups?.[0];
  const documentCount = data?.documents?.ready_count ?? 0;
  const totalWeight = data?.inventory?.total_weight_lbs ?? 0;
  const serializedRows = data?.inventory?.serialized_rows ?? 0;
  const pendingRows = data?.inventory?.pending_serialization_rows ?? 0;
  const inventoryRows = serializedRows + pendingRows;
  const serializationRate = inventoryRows > 0 ? Math.round((serializedRows / inventoryRows) * 100) : 0;
  const companyInitials = companyName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="portal-dashboard space-y-7">
      <MagicCard disableEffects className="portal-luxe-panel portal-luxe-hero portal-command-hero">
        <div className="portal-command-hero-grid">
          <div className="portal-command-copy">
            <div className="portal-command-meta">
              <p className="portal-eyebrow">Client dashboard</p>
              <span className={cn('portal-command-health', toneClasses(data?.overall_status?.tone ?? 'neutral'))}>
                <CheckCircle2 size={12} />
                {data?.overall_status?.label ?? 'Status unavailable'}
              </span>
            </div>

            <p className="portal-command-kicker">Welcome back, {data?.user?.name ?? user?.name ?? 'there'}.</p>
            <h1 className="portal-command-title">{companyName} overview</h1>
            <p className="portal-command-description">
              Track orders, scheduled pickups, inventory records, and available documents from ERP.
            </p>

            <div className="portal-command-actions">
              <button type="button" onClick={onNavigateOrders} className="btn-primary portal-command-primary">
                Open order portfolio <ArrowRight size={15} />
              </button>
              <button type="button" onClick={() => void refreshDashboard()} className="btn-secondary portal-command-secondary">
                <RefreshCw size={14} className={dashboardLoading ? 'animate-spin' : ''} />
                Sync workspace
              </button>
              <span className="portal-command-updated"><Clock3 size={12} /> {formatWhen(data?.generated_at)}</span>
            </div>
          </div>

          <aside className="portal-client-pass">
            <div className="portal-client-pass-top">
              <div className="portal-client-monogram">{companyInitials || 'CP'}</div>
              <div className="min-w-0">
                <p className="portal-eyebrow">Client account</p>
                <p className="mt-1 truncate text-base font-semibold text-foreground">{companyName}</p>
              </div>
              <span className="portal-live-indicator"><span /> Live</span>
            </div>

            <div className="portal-client-progress">
              <div className="portal-client-progress-ring" style={{ '--completion': `${completionRate * 3.6}deg` } as CSSProperties}>
                <span>{completionRate}%</span>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Portfolio completion</p>
                <p className="mt-1 text-[10px] leading-4 text-muted">{completedOrders} of {totalOrders} engagements closed</p>
              </div>
            </div>

            <div className="portal-client-pass-stats">
              <div>
                <span className="portal-client-fact-icon"><Building2 size={14} /></span>
                <span>Account lead</span>
                <strong>{data?.company?.project_manager || '—'}</strong>
              </div>
              <div>
                <span className="portal-client-fact-icon"><Activity size={14} /></span>
                <span>Active orders</span>
                <strong>{activeOrders}</strong>
              </div>
              <div>
                <span className="portal-client-fact-icon"><Monitor size={14} /></span>
                <span>Captured devices</span>
                <strong>{metrics?.total_devices ?? 0}</strong>
              </div>
            </div>

            <div className="portal-client-security">
              <ShieldCheck size={13} />
              Company-scoped, read-only workspace
            </div>
          </aside>
        </div>

        <div className="portal-command-dock">
          <div className="portal-command-dock-item">
            <span><CalendarDays size={15} /></span>
            <div><small>Next collection</small><strong>{nextPickup?.pickup_date ?? 'Not scheduled'}</strong></div>
          </div>
          <div className="portal-command-dock-item">
            <span><FileCheck size={15} /></span>
            <div><small>Evidence ready</small><strong>{documentCount} documents</strong></div>
          </div>
          <div className="portal-command-dock-item">
            <span><Scale size={15} /></span>
            <div><small>Recorded weight</small><strong>{totalWeight} lbs</strong></div>
          </div>
          <div className="portal-command-dock-item">
            <span><Building2 size={15} /></span>
            <div><small>Workspace</small><strong>Secure & live</strong></div>
          </div>
        </div>
      </MagicCard>

      <section className="portal-metric-bento">
        <MagicCard disableEffects className="portal-luxe-card portal-portfolio-feature portal-card-copper">
          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="portal-eyebrow">Portfolio command</p>
                <h2 className="mt-2 font-display text-xl font-semibold text-foreground">Orders under management</h2>
              </div>
              <div className="portal-kpi-icon"><Box size={18} /></div>
            </div>
            <div className="mt-7 flex items-end gap-4">
              <p className="portal-portfolio-number">{totalOrders}</p>
              <p className="mb-2 max-w-32 text-xs leading-5 text-muted">Total engagements across your company account</p>
            </div>
            <div className="mt-auto grid grid-cols-2 gap-3 pt-7">
              <div className="portal-feature-stat">
                <span className="portal-feature-dot portal-feature-dot-active" />
                <div>
                  <p className="text-[9px] uppercase tracking-[0.13em] text-muted">Active</p>
                  <p className="mt-1 text-lg font-bold text-foreground">{activeOrders}</p>
                </div>
              </div>
              <div className="portal-feature-stat">
                <span className="portal-feature-dot portal-feature-dot-complete" />
                <div>
                  <p className="text-[9px] uppercase tracking-[0.13em] text-muted">Completed</p>
                  <p className="mt-1 text-lg font-bold text-foreground">{completedOrders}</p>
                </div>
              </div>
            </div>
            <button type="button" onClick={onNavigateOrders} className="portal-feature-link">
              Explore portfolio <ArrowUpRight size={14} />
            </button>
          </div>
        </MagicCard>

        <MagicCard disableEffects className="portal-luxe-card portal-strategy-card portal-card-sky portal-metric-active">
          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-start justify-between">
              <div>
                <p className="portal-eyebrow">Live pipeline</p>
                <p className="portal-strategy-number">{activeOrders}</p>
              </div>
              <div className="portal-kpi-icon"><Activity size={18} /></div>
            </div>
            <div className="mt-auto">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">Active orders</span>
                <span className="text-muted">{totalOrders ? Math.round((activeOrders / totalOrders) * 100) : 0}% of portfolio</span>
              </div>
              <div className="portal-progress-track mt-3">
                <span style={{ width: `${totalOrders ? Math.max(8, (activeOrders / totalOrders) * 100) : 0}%` }} />
              </div>
            </div>
          </div>
        </MagicCard>

        <MagicCard disableEffects className="portal-luxe-card portal-strategy-card portal-card-sage portal-metric-completed">
          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-start justify-between">
              <div>
                <p className="portal-eyebrow">Completion</p>
                <p className="portal-strategy-number">{completionRate}<span className="text-xl">%</span></p>
              </div>
              <div className="portal-kpi-icon"><CheckCircle2 size={18} /></div>
            </div>
            <div className="mt-auto flex items-end justify-between">
              <div>
                <p className="text-xs font-semibold text-foreground">{completedOrders} successfully closed</p>
                <p className="mt-1 text-[10px] text-muted">Portfolio completion ratio</p>
              </div>
              <span className="portal-completion-ring" style={{ '--completion': `${completionRate * 3.6}deg` } as CSSProperties} />
            </div>
          </div>
        </MagicCard>

        <KpiCard className="portal-metric-pickups" label="Scheduled Pickups" value={metrics?.scheduled_pickups ?? 0} icon={Truck} detail="Collection windows" tone="amber" />
        <KpiCard className="portal-metric-progress" label="In Progress" value={metrics?.in_progress ?? 0} icon={Layers3} detail="Operational workflow" tone="violet" />
        <KpiCard className="portal-metric-documents" label="Documents Ready" value={metrics?.documents_ready ?? 0} icon={FileCheck} detail="Available ERP files" tone="rose" />
      </section>

      <div className="portal-section-intro">
        <div>
          <p className="portal-eyebrow">Operations layer</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Live account movement</h2>
        </div>
      </div>

      <div className="portal-operations-grid">
        <MagicCard disableEffects className="portal-luxe-card portal-card-sky portal-activity-panel rounded-[1.5rem] p-6">
          <div className="portal-timeline-sticky-heading">
            <SectionHeading eyebrow="Live feed" title="Movement timeline" description="The latest operational events across your account" icon={Activity} />
          </div>
          <div className="portal-timeline-scroll">
            <div className="portal-timeline">
              {(data?.recent_activity ?? []).length === 0 ? (
                <EmptyState icon={Activity} title="Your timeline is ready" description="Order events will appear here as soon as work begins moving through the operation." />
              ) : (
                data?.recent_activity.map((item, index) => (
                  <button
                    key={`${item.order_id}-${item.updated_at}`}
                    type="button"
                    onClick={() => onOpenOrder(Number(item.order_id))}
                    className="portal-timeline-event"
                  >
                    <span className="portal-timeline-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="portal-timeline-rail"><i /></span>
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">
                          {String(item.title || item.source_order_id || `Order #${item.order_id}`)}
                        </p>
                        <div className="mt-1"><StatusBadge status={String(item.status ?? '')} /></div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-right text-[11px] text-muted">
                        {formatWhen(String(item.updated_at ?? ''))}
                        <ArrowUpRight size={13} />
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </MagicCard>

        <MagicCard disableEffects className="portal-luxe-card portal-card-amber portal-pickup-panel rounded-[1.5rem] p-6">
          <SectionHeading eyebrow="Logistics" title="Collection agenda" description="Committed pickup dates and collection windows" icon={CalendarClock} />
          <div className="portal-agenda">
            {(data?.upcoming_pickups ?? []).length === 0 ? (
              <EmptyState icon={CalendarClock} title="No collections scheduled" description="New pickup dates and collection windows will surface here automatically." />
            ) : (
              data?.upcoming_pickups.map((pickup) => (
                <button
                  key={pickup.order_id}
                  type="button"
                  onClick={() => onOpenOrder(pickup.order_id)}
                  className="portal-agenda-item"
                >
                  <div className="portal-agenda-date">
                    <span>{pickup.pickup_date ? new Date(`${pickup.pickup_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short' }) : 'TBD'}</span>
                    <strong>{pickup.pickup_date ? new Date(`${pickup.pickup_date}T00:00:00`).getDate() : '—'}</strong>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{pickup.title || pickup.source_order_id}</p>
                    <div className="mt-1"><StatusBadge status={pickup.status} /></div>
                  </div>
                  <span className={cn('portal-agenda-state', pickup.is_overdue && 'is-overdue')}>
                    {pickup.is_overdue ? 'Overdue' : 'Scheduled'}
                  </span>
                  <ArrowUpRight size={14} className="shrink-0 text-muted" />
                </button>
              ))
            )}
          </div>
        </MagicCard>
      </div>

      <div className="portal-section-intro">
        <div>
          <p className="portal-eyebrow">Intelligence layer</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Assets, evidence and composition</h2>
        </div>
      </div>

      <div className="portal-insights-grid">
        <MagicCard disableEffects className="portal-luxe-card portal-card-sage portal-inventory-panel portal-insight-panel rounded-[1.5rem]">
          <div className="portal-insight-sticky-heading">
            <SectionHeading
              eyebrow="Assets"
              title="Inventory Insights"
              description="Operational inventory at a glance"
              icon={Database}
              className="!mb-0"
            />
          </div>
          <div className="portal-insight-scroll">
            <div className="portal-inventory-console">
              <div className="portal-inventory-primary">
                <div>
                  <p className="portal-eyebrow">Serialization coverage</p>
                  <p className="portal-inventory-rate">{serializationRate}<span>%</span></p>
                </div>
                <div className="portal-inventory-gauge" style={{ '--completion': `${serializationRate * 3.6}deg` } as CSSProperties}>
                  <Monitor size={18} />
                </div>
              </div>
              <div className="portal-inventory-progress"><span style={{ width: `${serializationRate}%` }} /></div>
              <div className="portal-inventory-facts">
                <div><span>Serialized</span><strong>{serializedRows}</strong></div>
                <div><span>Pending</span><strong>{pendingRows}</strong></div>
                <div><span>Data wipe complete</span><strong>{data?.inventory?.data_wipe_completed_orders ?? 0}</strong></div>
                <div><span>Total weight</span><strong>{totalWeight} lbs</strong></div>
              </div>
            </div>
          </div>
        </MagicCard>

        <MagicCard disableEffects className="portal-luxe-card portal-card-violet portal-documents-panel portal-insight-panel rounded-[1.5rem]">
          <div className="portal-insight-sticky-heading">
            <SectionHeading
              eyebrow="Compliance"
              title="Documents Ready"
              description="Files available for your review"
              icon={FileCheck}
              className="!mb-0"
            />
          </div>
          <div className="portal-insight-scroll">
            <div className="portal-vault-summary">
              <span className="portal-vault-icon"><FolderOpen size={18} /></span>
              <div>
                <strong>{data?.documents?.ready_count ?? 0}</strong>
                <p>orders with released evidence</p>
              </div>
            </div>
            <div className="portal-vault-list">
              {(data?.documents?.orders ?? []).length === 0 ? (
                <EmptyState icon={Files} title="No files released yet" description="Certificates, photos, and attachments will be organized here when ready." />
              ) : (data?.documents?.orders ?? []).map((doc) => (
                <button
                  key={String(doc.order_id)}
                  type="button"
                  onClick={() => onOpenOrder(Number(doc.order_id))}
                  className="portal-vault-file"
                >
                  <span className="portal-vault-file-icon"><FileCheck size={13} /></span>
                  <span className="min-w-0 flex-1 truncate">{String(doc.title || doc.source_order_id)}</span>
                  <span className="portal-count-pill">{String(doc.document_count)} files</span>
                  <ArrowUpRight size={12} className="text-muted" />
                </button>
              ))}
            </div>
          </div>
        </MagicCard>

        <MagicCard disableEffects className="portal-luxe-card portal-card-copper portal-device-panel portal-insight-panel rounded-[1.5rem]">
          <div className="portal-insight-sticky-heading">
            <SectionHeading
              eyebrow="Composition"
              title="Device Mix"
              description="Captured inventory by category"
              icon={Monitor}
              className="!mb-0"
            />
          </div>
          <div className="portal-insight-scroll">
            {chartData.length === 0 ? (
              <EmptyState icon={Monitor} title="Inventory awaiting capture" description="The device composition chart will populate as inventory is serialized." />
            ) : (
              <DeviceMixPanel
                chartData={chartData}
                totalDevices={metrics?.total_devices ?? chartData.reduce((sum, row) => sum + row.count, 0)}
              />
            )}
          </div>
        </MagicCard>
      </div>

      <MagicCard disableEffects className="portal-luxe-card portal-card-sky portal-ledger-card rounded-[1.5rem] p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="portal-eyebrow">Account ledger</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-foreground">Recent Orders</h2>
            <p className="mt-1 text-sm text-muted">A concise record of your latest engagements</p>
          </div>
          <button type="button" onClick={onNavigateOrders} className="btn-secondary inline-flex items-center gap-2 text-sm">
            See all <ArrowRight size={13} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="portal-luxe-table portal-ledger-table min-w-full overflow-hidden rounded-2xl text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-[0.08em] text-muted">
                <th className="px-4 py-3">Engagement</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Collection</th>
                <th className="px-4 py-3">Last movement</th>
                <th className="w-12 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {(data?.recent_orders ?? []).map((order) => (
                <tr
                  key={String(order.id)}
                  onClick={() => onOpenOrder(Number(order.id))}
                  className="cursor-pointer border-b border-border/60 transition hover:bg-accent/[0.03]"
                >
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <span className="portal-ledger-mark"><Package size={14} /></span>
                      <div>
                        <p className="font-semibold text-foreground">{String(order.title || order.source_order_id || order.id)}</p>
                        <p className="mt-1 font-mono text-[10px] text-muted">#{String(order.source_order_id || order.id)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4"><StatusBadge status={String(order.status ?? '')} /></td>
                  <td className="px-4 py-4 text-muted">{String(order.pickup_date ?? '—')}</td>
                  <td className="px-4 py-4 text-muted">{formatWhen(String(order.updated_at ?? ''))}</td>
                  <td className="px-4 py-4"><ArrowUpRight size={14} className="text-muted" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </MagicCard>

      {dashboardLoading ? <PageLoader label="Refreshing dashboard…" /> : null}
    </div>
  );
}
