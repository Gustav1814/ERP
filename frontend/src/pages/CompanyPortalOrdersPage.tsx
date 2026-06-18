import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  FileText,
  Hash,
  Image as ImageIcon,
  Layers3,
  Package,
  Search,
  ShieldCheck,
  Weight,
  X,
} from 'lucide-react';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageLoader } from '@/src/components/ui';
import { fetchPortalJson } from '@/src/lib/portalApi';
import { cn } from '@/src/lib/utils';

type PortalOrderSummary = {
  id: number;
  source_order_id?: string;
  title?: string;
  status?: string;
  statuses?: string[];
  pickup_date?: string | null;
  updated_at?: string | null;
  summary_row_count?: number;
  document_count?: number;
  needs_attention?: boolean;
};

type PortalOrderDetail = PortalOrderSummary & {
  message?: string;
  pickup_notes?: string;
  pickup_inbound_count?: number | null;
  pickup_total_weight_lbs?: number | null;
  data_destruction_type?: string;
  qualify_status?: string;
  summary_rows?: Array<Record<string, unknown>>;
  rough_weight?: { total_weight_lbs?: number | null; rows?: Array<Record<string, unknown>> };
  attachments?: Array<{ name?: string | null; url?: string | null }>;
  pickup_photos?: Array<{ name?: string | null; url?: string | null }>;
  certificates?: Array<{ name?: string | null; url?: string | null }>;
};

type CompanyPortalOrdersPageProps = {
  selectedOrderId: number | null;
  onSelectOrder: (orderId: number | null) => void;
};

function formatStatus(status?: string) {
  if (!status) return '—';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatWhen(iso?: string | null) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function OrderStatusBadge({ status, attention = false }: { status?: string; attention?: boolean }) {
  const normalized = String(status ?? '').toLowerCase();
  const tone = attention
    ? 'portal-status-warning'
    : normalized.includes('complete')
      ? 'portal-status-success'
      : normalized.includes('pending') || normalized.includes('progress')
        ? 'portal-status-progress'
        : 'portal-status-neutral';

  return (
    <span className={`portal-status ${tone}`}>
      <span className="portal-status-dot" />
      {formatStatus(status || 'Unavailable')}
    </span>
  );
}

function MediaList({
  title,
  items,
  icon: Icon,
}: {
  title: string;
  items: Array<{ name?: string | null; url?: string | null }>;
  icon: typeof FileText;
}) {
  if (!items.length) return null;
  return (
    <MagicCard disableEffects className="portal-luxe-card portal-card-copper rounded-[1.35rem] p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="portal-luxe-chip flex h-9 w-9 items-center justify-center rounded-2xl">
          <Icon size={16} />
        </span>
        <div>
          <h3 className="font-display font-semibold text-foreground">{title}</h3>
          <p className="text-[10px] text-muted">{items.length} available</p>
        </div>
      </div>
      <div className="space-y-2">
        {items.map((item, index) => (
          <a
            key={`${item.url ?? item.name ?? index}`}
            href={item.url ?? '#'}
            target="_blank"
            rel="noreferrer"
            className="portal-luxe-list-item flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="portal-file-mark"><FileText size={12} /></span>
              <span className="truncate">{item.name || 'View file'}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-accent">Open <ExternalLink size={11} /></span>
          </a>
        ))}
      </div>
    </MagicCard>
  );
}

export default function CompanyPortalOrdersPage({
  selectedOrderId,
  onSelectOrder,
}: CompanyPortalOrdersPageProps) {
  const [orders, setOrders] = useState<PortalOrderSummary[]>([]);
  const [detail, setDetail] = useState<PortalOrderDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingList(true);
      setError('');
      try {
        const json = await fetchPortalJson('/api/v1/company-portal/orders?per_page=100');
        if (!cancelled) {
          setOrders(Array.isArray(json?.data) ? json.data : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load orders.');
          setOrders([]);
        }
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedOrderId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDetail(true);
      setError('');
      try {
        const json = await fetchPortalJson(`/api/v1/company-portal/orders/${selectedOrderId}`);
        if (!cancelled) {
          setDetail((json?.data ?? null) as PortalOrderDetail | null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load order detail.');
          setDetail(null);
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedOrderId]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) => {
      const haystack = [
        order.title,
        order.source_order_id,
        order.status,
        String(order.id),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, search]);

  const attentionCount = useMemo(
    () => orders.filter((order) => order.needs_attention).length,
    [orders],
  );

  const documentsCount = useMemo(
    () => orders.reduce((total, order) => total + Number(order.document_count ?? 0), 0),
    [orders],
  );

  if (selectedOrderId) {
    return (
      <div className="portal-dashboard space-y-7">
        <button type="button" onClick={() => onSelectOrder(null)} className="portal-back-button">
          <ArrowLeft size={14} />
          Back to orders
        </button>

        {loadingDetail && !detail ? <PageLoader label="Loading order detail…" /> : null}

        {detail ? (
          <>
            <MagicCard disableEffects className="portal-luxe-panel rounded-[2rem] p-6 md:p-8">
              <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="portal-luxe-chip mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">
                    <ShieldCheck size={12} />
                    Read-only order dossier
                  </div>
                  <h1 className="portal-luxe-title font-display text-3xl font-extrabold md:text-5xl">
                    {detail.title || detail.source_order_id || `Order #${detail.id}`}
                  </h1>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={detail.status} attention={detail.needs_attention} />
                    {(detail.statuses ?? []).slice(1).map((status) => (
                      <span key={status}>
                        <OrderStatusBadge status={status} />
                      </span>
                    ))}
                  </div>
                </div>
                <div className="portal-order-id-card rounded-2xl px-4 py-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Order ID</p>
                  <p className="mt-1 flex items-center gap-2 font-mono text-sm font-semibold text-foreground">
                    <Hash size={13} className="text-accent" />
                    {detail.source_order_id || detail.id}
                  </p>
                </div>
              </div>
            </MagicCard>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MagicCard disableEffects className="portal-luxe-card portal-detail-stat portal-card-amber rounded-[1.35rem] p-5">
                <Calendar size={15} className="text-accent" />
                <p className="mt-3 text-xs text-muted">Pickup Date</p>
                <p className="portal-luxe-metric mt-2 text-2xl">{detail.pickup_date ?? '—'}</p>
              </MagicCard>
              <MagicCard disableEffects className="portal-luxe-card portal-detail-stat portal-card-sky rounded-[1.35rem] p-5">
                <Layers3 size={15} className="text-accent" />
                <p className="mt-3 text-xs text-muted">Inventory Rows</p>
                <p className="portal-luxe-metric mt-2 text-2xl">{detail.summary_row_count ?? 0}</p>
              </MagicCard>
              <MagicCard disableEffects className="portal-luxe-card portal-detail-stat portal-card-violet rounded-[1.35rem] p-5">
                <FileText size={15} className="text-accent" />
                <p className="mt-3 text-xs text-muted">Documents</p>
                <p className="portal-luxe-metric mt-2 text-2xl">{detail.document_count ?? 0}</p>
              </MagicCard>
              <MagicCard disableEffects className="portal-luxe-card portal-detail-stat portal-card-sage rounded-[1.35rem] p-5">
                <Weight size={15} className="text-accent" />
                <p className="mt-3 text-xs text-muted">Recorded Weight</p>
                <p className="portal-luxe-metric mt-2 text-xl">{detail.pickup_total_weight_lbs ?? detail.rough_weight?.total_weight_lbs ?? '—'} lbs</p>
                <p className="mt-1 text-[10px] text-muted">Updated {formatWhen(detail.updated_at)}</p>
              </MagicCard>
            </div>

            {(detail.message || detail.pickup_notes) && (
              <MagicCard disableEffects className="portal-luxe-card portal-card-copper rounded-[1.5rem] p-6">
                <div className="flex items-center gap-3">
                  <span className="portal-section-icon"><FileText size={15} /></span>
                  <div>
                    <p className="portal-eyebrow">Context</p>
                    <h3 className="font-semibold text-foreground">Order Notes</h3>
                  </div>
                </div>
                {detail.message ? <p className="mt-2 text-sm text-muted">{detail.message}</p> : null}
                {detail.pickup_notes ? (
                  <p className="mt-2 text-sm text-muted whitespace-pre-wrap">{detail.pickup_notes}</p>
                ) : null}
              </MagicCard>
            )}

            <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
              <MagicCard disableEffects className="portal-luxe-card portal-card-sky rounded-[1.5rem] p-6">
                <div className="flex items-center gap-2">
                  <span className="portal-luxe-chip flex h-9 w-9 items-center justify-center rounded-2xl">
                    <Layers3 size={16} />
                  </span>
                  <h3 className="font-display font-semibold text-foreground">Inventory Summary</h3>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="portal-luxe-table min-w-full overflow-hidden rounded-2xl text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-[0.08em] text-muted">
                        <th className="px-2 py-2">Device</th>
                        <th className="px-2 py-2">Serial</th>
                        <th className="px-2 py-2">Next Step</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.summary_rows ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-2 py-6 text-center text-muted">
                            No inventory rows are available for this order yet.
                          </td>
                        </tr>
                      ) : (
                        (detail.summary_rows ?? []).map((row, index) => (
                          <tr key={index} className="border-b border-border/60">
                            <td className="px-4 py-3 font-medium">{String(row.device_type ?? '—')}</td>
                            <td className="px-4 py-3 font-mono text-xs text-muted">{String(row.serial_number ?? '—')}</td>
                            <td className="px-4 py-3"><OrderStatusBadge status={String(row.next_step ?? '')} /></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </MagicCard>

              <div className="space-y-4">
                <MediaList title="Certificates" items={detail.certificates ?? []} icon={FileText} />
                <MediaList title="Pickup Photos" items={detail.pickup_photos ?? []} icon={ImageIcon} />
                <MediaList title="Attachments" items={detail.attachments ?? []} icon={Package} />
              </div>
            </div>
          </>
        ) : null}

        {error ? (
          <div className="portal-error-state"><CircleAlert size={16} /> {error}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="portal-dashboard space-y-7">
      <MagicCard disableEffects className="portal-luxe-panel rounded-[2rem] p-6 md:p-8">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="portal-luxe-chip mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">
              <Package size={12} />
              Order portfolio
            </div>
            <h1 className="portal-luxe-title font-display text-4xl font-extrabold md:text-6xl">Orders</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
              A polished read-only portfolio of current and completed work for your company.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="portal-portfolio-stat">
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Visible</p>
              <p className="portal-luxe-metric mt-1 text-2xl">{filteredOrders.length}</p>
            </div>
            <div className="portal-portfolio-stat">
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Attention</p>
              <p className="portal-luxe-metric mt-1 text-2xl">{attentionCount}</p>
            </div>
            <div className="portal-portfolio-stat">
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Files</p>
              <p className="portal-luxe-metric mt-1 text-2xl">{documentsCount}</p>
            </div>
          </div>
        </div>
      </MagicCard>

      <div className="portal-luxe-input flex items-center gap-3 rounded-[1.35rem] px-4 py-3.5">
        <span className="portal-search-icon"><Search size={15} /></span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by order id, title, or status…"
          className="w-full border-0 bg-transparent text-sm outline-none"
        />
        {search ? (
          <button type="button" onClick={() => setSearch('')} className="portal-clear-search" aria-label="Clear search">
            <X size={13} />
          </button>
        ) : (
          <span className="hidden rounded-lg border border-border/60 bg-background/30 px-2 py-1 text-[9px] font-semibold text-muted sm:inline">⌘ K</span>
        )}
      </div>

      {loadingList ? <PageLoader label="Loading orders…" /> : null}
      {error && !loadingList ? <div className="portal-error-state"><CircleAlert size={16} /> {error}</div> : null}

      <div className="grid gap-3">
        {filteredOrders.map((order) => (
          <button
            key={order.id}
            type="button"
            onClick={() => onSelectOrder(order.id)}
            className={cn(
              'portal-luxe-list-item portal-order-card rounded-[1.5rem] p-5 text-left',
              order.needs_attention && 'border-amber/30',
            )}
          >
            <div className="flex items-center gap-4">
              <div className="portal-order-icon">
                <Package size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-foreground">
                  {order.title || order.source_order_id || `Order #${order.id}`}
                  </p>
                  <OrderStatusBadge status={order.status} attention={order.needs_attention} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5"><Hash size={11} />{order.source_order_id || order.id}</span>
                  <span className="inline-flex items-center gap-1.5"><Layers3 size={11} />{order.summary_row_count ?? 0} inventory rows</span>
                  <span className="inline-flex items-center gap-1.5"><FileText size={11} />{order.document_count ?? 0} files</span>
                </div>
              </div>
              <div className="hidden text-right text-xs text-muted sm:block">
                <div className="inline-flex items-center gap-1">
                  <Calendar size={12} />
                  {order.pickup_date ?? 'No pickup date'}
                </div>
                <p className="mt-1">Updated {formatWhen(order.updated_at)}</p>
              </div>
              <span className="portal-order-chevron"><ChevronRight size={16} /></span>
            </div>
          </button>
        ))}

        {!loadingList && filteredOrders.length === 0 ? (
          <MagicCard disableEffects className="portal-luxe-card rounded-[1.5rem] px-6 py-14 text-center">
            <div className="portal-empty-icon mx-auto"><Search size={20} /></div>
            <p className="mt-4 text-sm font-semibold text-foreground">No matching orders</p>
            <p className="mt-1 text-xs text-muted">Try a different order ID, title, or processing status.</p>
            {search ? <button type="button" onClick={() => setSearch('')} className="btn-secondary mt-5">Clear search</button> : null}
          </MagicCard>
        ) : null}
      </div>
    </div>
  );
}
