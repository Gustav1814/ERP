import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CircleAlert,
  Database,
  ExternalLink,
  FileText,
  FolderOpen,
  Hash,
  Image as ImageIcon,
  Layers3,
  Package,
  Search,
  ShieldCheck,
  Wrench,
  Weight,
  X,
} from 'lucide-react';
import { MagicCard } from '@/src/components/ui/magic-card';
import { PageLoader } from '@/src/components/ui';
import { fetchPortalJson } from '@/src/lib/portalApi';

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
};

type PortalOrderDetail = PortalOrderSummary & {
  message?: string;
  pickup_notes?: string;
  pickup_inbound_count?: number | null;
  pickup_total_weight_lbs?: number | null;
  recorded_weight_lbs?: number | null;
  data_destruction_type?: string;
  qualify_status?: string;
  selected_services?: string[];
  selected_serialization_services?: string[];
  summary_rows?: Array<Record<string, unknown>>;
  rough_weight?: { total_weight_lbs?: number | null; rows?: Array<Record<string, unknown>> };
  attachments?: Array<{ name?: string | null; url?: string | null }>;
  pickup_photos?: Array<{ name?: string | null; url?: string | null }>;
  certificates?: Array<{ index: number; name?: string | null; url?: string | null }>;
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

function formatDateOnly(value?: string | null) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function OrderStatusBadge({ status, compact = false }: { status?: string; compact?: boolean }) {
  if (!String(status ?? '').trim()) {
    return <span className="text-muted">—</span>;
  }

  const normalized = String(status ?? '').toLowerCase();
  const tone = normalized.includes('complete')
    ? 'order-state-success'
    : normalized.includes('pending') || normalized.includes('progress')
      ? 'order-state-progress'
      : 'order-state-neutral';

  return (
    <span className={`portal-order-state ${tone} ${compact ? 'is-compact' : ''}`}>
      <span className="portal-order-state-mark" />
      {formatStatus(status)}
    </span>
  );
}

function MediaList({
  title,
  items,
  icon: Icon,
  onOpen,
}: {
  title: string;
  items: Array<{ index?: number; name?: string | null; url?: string | null }>;
  icon: typeof FileText;
  onOpen?: (item: { index?: number; name?: string | null; url?: string | null }) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="portal-evidence-card">
      <div className="portal-evidence-heading">
        <span className="portal-evidence-icon">
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p>{title}</p>
          <span>{items.length} available</span>
        </div>
        <FolderOpen size={16} className="text-muted" />
      </div>
      <div className="portal-evidence-list">
        {items.map((item, index) => {
          const content = (
            <>
              <span className="portal-evidence-file-mark"><FileText size={13} /></span>
              <span className="min-w-0 flex-1 truncate">{item.name || item.url || 'File'}</span>
              <ExternalLink size={13} />
            </>
          );

          return onOpen ? (
            <button
              key={`${item.index ?? item.url ?? item.name ?? index}`}
              type="button"
              onClick={() => onOpen(item)}
              className="portal-evidence-file"
            >
              {content}
            </button>
          ) : (
            <a
              key={`${item.url ?? item.name ?? index}`}
              href={item.url ?? '#'}
              target="_blank"
              rel="noreferrer"
              className="portal-evidence-file"
            >
              {content}
            </a>
          );
        })}
      </div>
    </section>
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

  const inventoryCount = useMemo(
    () => orders.reduce((total, order) => total + Number(order.summary_row_count ?? 0), 0),
    [orders],
  );

  const documentsCount = useMemo(
    () => orders.reduce((total, order) => total + Number(order.document_count ?? 0), 0),
    [orders],
  );

  const openCertificate = async (certificate: { index?: number; url?: string | null }) => {
    if (certificate.url) {
      window.open(certificate.url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (certificate.index == null || !selectedOrderId) return;

    setError('');
    try {
      const json = await fetchPortalJson(
        `/api/v1/company-portal/orders/${selectedOrderId}/certificates/${certificate.index}/link`,
      );
      const url = String(json?.data?.url ?? '').trim();
      if (!url) throw new Error('No certificate link was returned.');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open certificate.');
    }
  };

  if (selectedOrderId) {
    return (
      <div className="portal-dashboard portal-order-detail-page space-y-7">
        <button type="button" onClick={() => onSelectOrder(null)} className="portal-back-button">
          <ArrowLeft size={14} />
          Order portfolio
        </button>

        {loadingDetail && !detail ? <PageLoader label="Loading order detail…" /> : null}

        {detail ? (
          <>
            <section className="portal-order-detail-hero">
              <div className="portal-order-detail-glow" />
              <div className="portal-order-detail-hero-grid">
                <div className="portal-order-detail-copy">
                  <div className="portal-order-detail-kicker">
                    <ShieldCheck size={14} />
                    Order details
                  </div>
                  <h1>
                    {detail.title || detail.source_order_id || `Order #${detail.id}`}
                  </h1>
                  <p className="portal-order-detail-description">
                    A secure, read-only view of the information recorded for this order in ERP.
                  </p>
                  <div className="portal-order-status-block">
                    <span className="portal-order-status-label">Current status</span>
                    <div className="portal-order-status-line">
                      <OrderStatusBadge status={detail.status} compact />
                      {(detail.statuses ?? []).slice(1).map((status) => (
                        <span key={status}>
                          <OrderStatusBadge status={status} compact />
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="portal-order-reference">
                  <div className="portal-order-reference-top">
                    <span>Order reference</span>
                    <Hash size={14} />
                  </div>
                  <strong>{detail.source_order_id || detail.id}</strong>
                  <div className="portal-order-reference-foot">
                    <span>Updated {formatWhen(detail.updated_at)}</span>
                    <span><ShieldCheck size={12} /> Secure view</span>
                  </div>
                </div>
              </div>
            </section>

            <div className="portal-order-facts">
              {[
                { label: 'Pickup date', value: formatDateOnly(detail.pickup_date), icon: Calendar },
                { label: 'Inventory records', value: detail.summary_row_count ?? 0, icon: Database },
                { label: 'Available evidence', value: detail.document_count ?? 0, icon: FileText },
                {
                  label: 'Recorded weight',
                  value: detail.recorded_weight_lbs == null ? '—' : `${detail.recorded_weight_lbs} lbs`,
                  icon: Weight,
                },
              ].map(({ label, value, icon: Icon }, index) => (
                <div key={label} className="portal-order-fact">
                  <span className="portal-order-fact-number">{String(index + 1).padStart(2, '0')}</span>
                  <div className="portal-order-fact-icon"><Icon size={17} /></div>
                  <div className="portal-order-fact-copy">
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                </div>
              ))}
            </div>

            {(detail.message || detail.pickup_notes) && (
              <section className="portal-order-notes">
                <div className="portal-order-notes-heading">
                  <div className="portal-order-section-heading">
                    <span><FileText size={16} /></span>
                    <div>
                      <p>Engagement context</p>
                      <h3>Order notes</h3>
                    </div>
                  </div>
                  <div className="portal-order-notes-source">
                    <ShieldCheck size={13} />
                    ERP record
                  </div>
                </div>
                <div className="portal-order-notes-body">
                  {detail.message ? (
                    <article className="portal-order-note">
                      <span>Order message</span>
                      <p>{detail.message}</p>
                    </article>
                  ) : null}
                  {detail.pickup_notes ? (
                    <article className="portal-order-note">
                      <span>Pickup notes</span>
                      <p className="whitespace-pre-wrap">{detail.pickup_notes}</p>
                    </article>
                  ) : null}
                </div>
              </section>
            )}

            <MagicCard disableEffects className="portal-service-portfolio">
              <div className="portal-service-header">
                <div className="flex items-center gap-4">
                  <span className="portal-service-emblem"><Wrench size={19} /></span>
                  <div>
                    <p className="portal-eyebrow">Engagement scope</p>
                    <h3 className="portal-service-title">Service Portfolio</h3>
                    <p className="portal-service-subtitle">Services selected for this order in ERP</p>
                  </div>
                </div>
                <div className="portal-service-verification">
                  <span className="portal-service-count">
                    {(detail.selected_services?.length ?? 0) + (detail.selected_serialization_services?.length ?? 0)}
                  </span>
                  <div>
                    <strong>Services selected</strong>
                    <span><ShieldCheck size={11} /> ERP verified</span>
                  </div>
                </div>
              </div>
              {(detail.selected_services ?? []).length === 0
                && (detail.selected_serialization_services ?? []).length === 0 ? (
                  <div className="portal-service-empty">No services are selected for this order in ERP.</div>
                ) : (
                  <div className="portal-service-grid">
                    <section className="portal-service-group portal-service-group-primary">
                      <div className="portal-service-group-heading">
                        <span><Package size={15} /></span>
                        <div>
                          <p>Core services</p>
                          <small>Order-level service scope</small>
                        </div>
                        <strong>{detail.selected_services?.length ?? 0}</strong>
                      </div>
                      <div className="portal-service-list">
                        {(detail.selected_services ?? []).length > 0 ? (
                          detail.selected_services?.map((service, index) => (
                            <div key={service} className="portal-service-item">
                              <span className="portal-service-index">{String(index + 1).padStart(2, '0')}</span>
                              <span className="min-w-0 flex-1">{service}</span>
                              <CheckCircle2 size={16} />
                            </div>
                          ))
                        ) : <div className="portal-service-none">None selected</div>}
                      </div>
                    </section>
                    <section className="portal-service-group portal-service-group-inbound">
                      <div className="portal-service-group-heading">
                        <span><Layers3 size={15} /></span>
                        <div>
                          <p>Inbound asset processing</p>
                          <small>Selected inventory deliverables</small>
                        </div>
                        <strong>{detail.selected_serialization_services?.length ?? 0}</strong>
                      </div>
                      <div className="portal-service-list">
                        {(detail.selected_serialization_services ?? []).length > 0 ? (
                          detail.selected_serialization_services?.map((service, index) => (
                            <div key={service} className="portal-service-item">
                              <span className="portal-service-index">{String(index + 1).padStart(2, '0')}</span>
                              <span className="min-w-0 flex-1">{service}</span>
                              <CheckCircle2 size={16} />
                            </div>
                          ))
                        ) : <div className="portal-service-none">None selected</div>}
                      </div>
                    </section>
                  </div>
                )}
            </MagicCard>

            <div className="portal-evidence-grid">
              <MediaList title="Certificates" items={detail.certificates ?? []} icon={FileText} onOpen={openCertificate} />
              <MediaList title="Pickup Photos" items={detail.pickup_photos ?? []} icon={ImageIcon} />
              <MediaList title="Attachments" items={detail.attachments ?? []} icon={Package} />
            </div>

            <section className="portal-inventory-ledger">
                <div className="portal-inventory-ledger-heading">
                  <div className="portal-order-section-heading">
                    <span><Database size={17} /></span>
                    <div>
                      <p>Asset intelligence</p>
                      <h3>Inventory Summary</h3>
                    </div>
                  </div>
                  <div className="portal-inventory-ledger-count">
                    <strong>{detail.summary_row_count ?? 0}</strong>
                    <span>ERP records</span>
                  </div>
                </div>
                <div className="portal-inventory-table-wrap">
                  <table className="portal-inventory-table text-sm">
                    <thead>
                      <tr className="text-left uppercase text-muted">
                        <th className="px-3 py-2">Device</th>
                        <th className="px-3 py-2">Serial Number</th>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2">Processor / GPU</th>
                        <th className="px-3 py-2">RAM</th>
                        <th className="px-3 py-2">Storage</th>
                        <th className="px-3 py-2">OS</th>
                        <th className="px-3 py-2">Other Specs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.summary_rows ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-2 py-8 text-center text-muted">
                            No inventory rows are available for this order yet.
                          </td>
                        </tr>
                      ) : (
                        (detail.summary_rows ?? []).map((row, index) => (
                          <tr key={index} className="border-b border-border/60">
                            <td className="min-w-36 px-3 py-3 font-medium">
                              {String(row.device_type ?? row.inventory_type ?? '—')}
                              {row.inventory_number ? <span className="mt-1 block font-mono text-[10px] text-muted">{String(row.inventory_number)}</span> : null}
                            </td>
                            <td className="min-w-36 px-3 py-3 font-mono text-xs text-muted">{String(row.serial_number ?? '—')}</td>
                            <td className="min-w-40 px-3 py-3 text-muted">{String(row.model_type ?? row.part_number ?? '—')}</td>
                            <td className="min-w-48 px-3 py-3 text-muted">
                              <span className="block">{String(row.processor ?? '—')}</span>
                              {row.gpu ? <span className="mt-1 block text-[10px]">{String(row.gpu)}</span> : null}
                            </td>
                            <td className="min-w-24 px-3 py-3 text-muted">{String(row.ram ?? '—')}</td>
                            <td className="min-w-32 px-3 py-3 text-muted">{String(row.storage ?? row.hdd_model ?? '—')}</td>
                            <td className="min-w-28 px-3 py-3 text-muted">{String(row.os ?? '—')}</td>
                            <td className="min-w-44 px-3 py-3 text-muted">
                              {[row.display, row.touch, row.battery_health]
                                .filter((value) => String(value ?? '').trim())
                                .map(String)
                                .join(' · ') || '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
            </section>
          </>
        ) : null}

        {error ? (
          <div className="portal-error-state"><CircleAlert size={16} /> {error}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="portal-dashboard portal-orders-page space-y-7">
      <section className="portal-orders-hero">
        <div className="portal-orders-hero-copy">
          <div className="portal-orders-kicker"><Package size={14} /> Order portfolio</div>
          <h1>Orders</h1>
          <p>
            A clear, read-only view of current and completed work for your company.
          </p>
        </div>
        <div className="portal-orders-summary">
          <div>
            <span>Orders</span>
            <strong>{filteredOrders.length}</strong>
          </div>
          <div>
            <span>Inventory</span>
            <strong>{inventoryCount}</strong>
          </div>
          <div>
            <span>Evidence</span>
            <strong>{documentsCount}</strong>
          </div>
        </div>
      </section>

      <div className="portal-orders-toolbar">
        <div className="portal-orders-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search orders by reference, title, or status"
          />
          {search ? (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear search">
              <X size={14} />
            </button>
          ) : null}
        </div>
        <div className="portal-orders-toolbar-note">
          <ShieldCheck size={14} />
          Company-scoped ERP records
        </div>
      </div>

      {loadingList ? <PageLoader label="Loading orders…" /> : null}
      {error && !loadingList ? <div className="portal-error-state"><CircleAlert size={16} /> {error}</div> : null}

      <div className="portal-orders-list">
        {filteredOrders.map((order, index) => (
          <button
            key={order.id}
            type="button"
            onClick={() => onSelectOrder(order.id)}
            className="portal-order-entry"
          >
            <span className="portal-order-entry-index">{String(index + 1).padStart(2, '0')}</span>
            <div className="portal-order-entry-main">
              <div className="portal-order-entry-icon">
                <Package size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="portal-order-entry-title">{order.title || order.source_order_id || `Order #${order.id}`}</p>
                <p className="portal-order-entry-reference"><Hash size={11} /> {order.source_order_id || order.id}</p>
              </div>
            </div>
            <div className="portal-order-entry-status">
              <OrderStatusBadge status={order.status} compact />
            </div>
            <div className="portal-order-entry-facts">
              <div><Layers3 size={13} /><span>{order.summary_row_count ?? 0}</span><small>Inventory</small></div>
              <div><FileText size={13} /><span>{order.document_count ?? 0}</span><small>Files</small></div>
              <div><Calendar size={13} /><span>{order.pickup_date ?? '—'}</span><small>Pickup</small></div>
            </div>
            <div className="portal-order-entry-action">
              <span>{formatWhen(order.updated_at)}</span>
              <ArrowUpRight size={17} />
            </div>
          </button>
        ))}

        {!loadingList && filteredOrders.length === 0 ? (
          <section className="portal-orders-empty">
            <div className="portal-empty-icon mx-auto"><Search size={20} /></div>
            <p className="mt-4 text-sm font-semibold text-foreground">No matching orders</p>
            <p className="mt-1 text-xs text-muted">Try a different order ID, title, or processing status.</p>
            {search ? <button type="button" onClick={() => setSearch('')} className="btn-secondary mt-5">Clear search</button> : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
