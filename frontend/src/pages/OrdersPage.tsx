import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Filter, Search } from 'lucide-react';
import { type ErpOrder } from '../data/companies';
import { Card, KpiTile, PageHeader, Pill, TableShell, Td, Th } from '../components/ui';

type OrderRow = ErpOrder & { company_name: string; project_manager?: string };
type OrderRowWithPayload = OrderRow & { crm_payload_json?: { manual?: { services?: string[]; summary?: string; notes?: string } } };
type DeviceFormRow = {
  order_seq: string;
  category: string;
  device_name: string;
  serial_number: string;
  count: number;
  notes: string;
};

const statusTone = (s: ErpOrder['status']) => {
  if (s === 'completed') return 'emerald' as const;
  if (s === 'in_progress') return 'sky' as const;
  if (s === 'new') return 'accent' as const;
  return 'rose' as const;
};

const qualifyTone = (q: ErpOrder['qualify_status']) => {
  if (q === 'qualified') return 'emerald' as const;
  if (q === 'pending') return 'amber' as const;
  return 'rose' as const;
};

const pickupTone = (s: ErpOrder['pickup_cost_status']) => {
  if (s === 'approved') return 'emerald' as const;
  if (s === 'pending') return 'amber' as const;
  return 'rose' as const;
};

function money(n: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtDate(d: string) {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

const STATUS_FILTERS: Array<{ key: 'all' | ErpOrder['status']; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function OrdersPage() {
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]['key']>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const apiBase = import.meta.env.VITE_ERP_API_BASE_URL ?? '';

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch(`${apiBase}/api/v1/crm/companies?per_page=100`);
        if (!res.ok) return;
        const json = await res.json();
        const companies = Array.isArray(json?.data) ? json.data : [];
        const hydrated: OrderRow[] = companies.flatMap((company: any) =>
          (company.orders ?? []).map((order: any) => ({
            ...order,
            company_name: String(company?.name ?? ''),
            project_manager: company.project_manager ?? 'Unassigned',
            title: String(order?.title ?? ''),
            source_order_id: String(order?.source_order_id ?? ''),
            type_of_equipment: String(order?.type_of_equipment ?? ''),
            quantity: String(order?.quantity ?? ''),
            estimate_value: Number(order?.estimate_value ?? 0),
            pickup_cost: Number(order?.pickup_cost ?? 0),
            pickup_cost_status: String(order?.pickup_cost_status ?? 'pending'),
            status: String(order?.status ?? 'new'),
            qualify_status: String(order?.qualify_status ?? 'pending'),
            start_date: String(order?.start_date ?? ''),
            pickup_date: String(order?.pickup_date ?? ''),
            services:
              order?.crm_payload_json?.manual?.services ??
              (order?.type_of_equipment ? [order.type_of_equipment] : []),
            attachments: order?.attachments_json ?? [],
            detail_rows: order?.detail_rows ?? [],
          })),
        );
        setRows(hydrated);
      } catch {
        setRows([]);
      }
    };
    void run();
  }, [apiBase]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false;
      if (!q) return true;
      const title = String(r.title ?? '').toLowerCase();
      const companyName = String(r.company_name ?? '').toLowerCase();
      const sourceOrderId = String(r.source_order_id ?? '').toLowerCase();
      const equipment = String(r.type_of_equipment ?? '').toLowerCase();
      const services = Array.isArray(r.services) ? r.services.join(' ').toLowerCase() : '';
      return (
        title.includes(q) ||
        companyName.includes(q) ||
        sourceOrderId.includes(q) ||
        equipment.includes(q) ||
        services.includes(q)
      );
    });
  }, [search, status, rows]);

  const selectedOrder = useMemo(
    () => (selectedOrderId == null ? null : rows.find((r) => r.id === selectedOrderId) ?? null),
    [selectedOrderId, rows],
  );

  const totals = useMemo(() => {
    const total = rows.length;
    const active = rows.filter((r) => r.status === 'in_progress').length;
    const pending = rows.filter((r) => r.qualify_status === 'pending').length;
    const value = rows.reduce((a, r) => a + r.estimate_value, 0);
    return { total, active, pending, value };
  }, [rows]);

  if (selectedOrder) {
    return <OrderDetail order={selectedOrder} onBack={() => setSelectedOrderId(null)} />;
  }
  if (selectedOrderId != null && !selectedOrder) {
    return (
      <Card className="space-y-3">
        <p className="text-sm text-muted">Unable to load order detail.</p>
        <button type="button" onClick={() => setSelectedOrderId(null)} className="btn-secondary text-sm">
          Back to orders
        </button>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="erp_orders"
        title="Orders"
        description="Every order committed through POST /api/v1/crm/orders, bound to its CRM lead, company, and billing address."
        actions={
          <>
            <button className="btn-secondary flex items-center gap-2 text-sm">
              <Filter size={14} /> Filters
            </button>
            <button className="btn-primary flex items-center gap-2 text-sm">
              <Download size={14} /> Export
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Total orders" value={String(totals.total)} tone="accent" />
        <KpiTile label="In progress" value={String(totals.active)} tone="sky" />
        <KpiTile label="Pending qualify" value={String(totals.pending)} tone="amber" />
        <KpiTile label="Estimate value" value={money(totals.value)} tone="emerald" />
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-divider p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-divider bg-subtle px-3">
            <Search size={14} className="text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order, company, or equipment…"
              className="w-full bg-transparent py-2.5 text-sm text-fg outline-none placeholder:text-muted"
            />
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl border border-divider bg-subtle p-1">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.key}
                onClick={() => setStatus(s.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  status === s.key
                    ? 'bg-accent text-white shadow-lg shadow-accent/30'
                    : 'text-muted hover:text-fg'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <TableShell>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Source / Company</Th>
              <Th>Service</Th>
              <Th>Financials</Th>
              <Th>Pipeline</Th>
              <Th>Dates</Th>
              <Th align="right">Details</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, idx) => (
              <tr
                key={r.id}
                className={`border-t border-divider transition-colors ${
                  idx % 2 === 0 ? 'bg-transparent' : 'bg-subtle/30'
                } hover:bg-subtle`}
              >
                <Td className="min-w-[180px]">
                  <div className="font-mono text-[11px] text-muted">{r.source_order_id}</div>
                  <div className="mt-1 text-sm font-semibold text-fg leading-snug">{r.title}</div>
                </Td>
                <Td className="min-w-[170px]">
                  <div className="text-xs text-muted">lead {r.source_lead_id}</div>
                  <div className="text-sm font-medium text-fg">{r.company_name}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                    company_id {r.company_id}
                  </div>
                </Td>
                <Td className="min-w-[220px]">
                  <div className="text-xs font-medium text-fg">{r.services.join(' · ')}</div>
                  <div className="mt-2 text-xs text-muted">{r.type_of_equipment}</div>
                </Td>
                <Td className="min-w-[170px]">
                  <div className="space-y-1">
                    <div className="text-xs text-muted">
                      Estimate
                    </div>
                    <div className="font-mono text-sm font-semibold text-fg">{money(r.estimate_value)}</div>
                    <div className="pt-1 text-xs text-muted">
                      Pickup
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-fg">{money(r.pickup_cost)}</span>
                      <span className="text-[11px] font-medium capitalize text-muted">
                        {r.pickup_cost_status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                </Td>
                <Td className="min-w-[165px]">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Qualify</div>
                    <div className="text-xs font-semibold capitalize text-fg">{r.qualify_status}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Status</div>
                    <div className="text-xs font-semibold capitalize text-fg">{r.status.replace('_', ' ')}</div>
                  </div>
                </Td>
                <Td className="min-w-[130px]">
                  <div className="space-y-1">
                    <div className="text-xs text-muted">
                      <span className="font-semibold">Start:</span> {fmtDate(r.start_date)}
                    </div>
                    <div className="text-xs text-muted">
                      <span className="font-semibold">Pickup:</span> {fmtDate(r.pickup_date)}
                    </div>
                  </div>
                </Td>
                <Td align="right">
                  <button
                    type="button"
                    className="text-xs font-semibold text-accent hover:underline"
                    onClick={() => setSelectedOrderId(r.id)}
                  >
                    View details
                  </button>
                </Td>
              </tr>
            ))}
            {!filtered.length ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted">
                  No orders match your current filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </TableShell>
      </Card>
    </div>
  );
}

function OrderDetail({ order, onBack }: { order: OrderRow; onBack: () => void }) {
  const orderWithPayload = order as OrderRowWithPayload;
  const visibleOrderId = order.source_order_id?.trim() || `ERP-${order.id}`;
  const apiBase = import.meta.env.VITE_ERP_API_BASE_URL ?? '';
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveOk, setSaveOk] = useState('');
  const [form, setForm] = useState(() => ({
    title: order.title ?? '',
    services: order.services ?? [],
    type_of_equipment: order.type_of_equipment ?? '',
    quantity: order.quantity ?? '',
    estimate_value: String(order.estimate_value ?? 0),
    pickup_cost: String(order.pickup_cost ?? 0),
    status: order.status ?? 'new',
    qualify_status: order.qualify_status ?? 'pending',
    start_date: order.start_date ?? '',
    pickup_date: order.pickup_date ?? '',
    summary: orderWithPayload.crm_payload_json?.manual?.summary ?? '',
    notes: orderWithPayload.crm_payload_json?.manual?.notes ?? '',
  }));
  const [devices, setDevices] = useState<DeviceFormRow[]>(
    (order.detail_rows ?? []).map((item) => ({
      order_seq: item.order_seq ?? '',
      category: item.model_type ?? '',
      device_name: item.make_model ?? '',
      serial_number: item.serial_number ?? '',
      count: parseCount(item.condition),
      notes: item.notes ?? '',
    })),
  );

  const addDevice = () =>
    setDevices((prev) => [
      ...prev,
      { order_seq: '', category: '', device_name: '', serial_number: '', count: 1, notes: '' },
    ]);

  const saveOrder = async () => {
    setIsSaving(true);
    setSaveError('');
    setSaveOk('');
    try {
      const res = await fetch(`${apiBase}/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          estimate_value: Number(form.estimate_value || 0),
          pickup_cost: Number(form.pickup_cost || 0),
          services: form.services,
          devices,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.message || 'Unable to save order details.');
      }
      setSaveOk('Order details saved.');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save order details.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="erp_order_detail"
        title={visibleOrderId}
        description={`${order.company_name} · ${order.title}`}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={onBack} className="btn-secondary flex items-center gap-2 text-sm">
              <ArrowLeft size={14} /> Back to orders
            </button>
            <button type="button" onClick={() => void saveOrder()} className="btn-primary text-sm" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Order'}
            </button>
          </div>
        }
      />
      {saveError ? <p className="text-sm text-rose">{saveError}</p> : null}
      {saveOk ? <p className="text-sm text-emerald">{saveOk}</p> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Estimate value" value={money(order.estimate_value)} tone="emerald" />
        <KpiTile label="Pickup cost" value={money(order.pickup_cost)} tone={pickupTone(order.pickup_cost_status)} />
        <KpiTile label="Status" value={order.status.replace('_', ' ')} tone={statusTone(order.status)} />
        <KpiTile label="Assigned lead" value={order.project_manager ?? 'Unassigned'} tone="accent" />
      </div>

      <Card className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Services</p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <input
              value={form.services.join(', ')}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  services: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                }))
              }
              placeholder="Cost services from CRM (comma separated)"
              className="input-surface w-full"
            />
            <input
              value={form.type_of_equipment}
              onChange={(e) => setForm((prev) => ({ ...prev, type_of_equipment: e.target.value }))}
              placeholder="Devices / categories summary"
              className="input-surface w-full"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <MetaInput label="Quantity" value={form.quantity} onChange={(value) => setForm((prev) => ({ ...prev, quantity: value }))} />
          <MetaInput label="Estimate Value (USD)" value={form.estimate_value} onChange={(value) => setForm((prev) => ({ ...prev, estimate_value: value }))} />
          <MetaInput label="Pickup Cost (USD)" value={form.pickup_cost} onChange={(value) => setForm((prev) => ({ ...prev, pickup_cost: value }))} />
          <MetaInput label="Start Date" value={form.start_date} onChange={(value) => setForm((prev) => ({ ...prev, start_date: value }))} type="date" />
          <MetaInput label="Pickup Date" value={form.pickup_date} onChange={(value) => setForm((prev) => ({ ...prev, pickup_date: value }))} type="date" />
          <MetaInput label="Status" value={form.status} onChange={(value) => setForm((prev) => ({ ...prev, status: value }))} />
          <MetaInput label="Qualify Status" value={form.qualify_status} onChange={(value) => setForm((prev) => ({ ...prev, qualify_status: value }))} />
          <MetaInput label="Order Title" value={form.title} onChange={(value) => setForm((prev) => ({ ...prev, title: value }))} />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="block">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Summary</p>
            <textarea
              value={form.summary}
              onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
              rows={3}
              className="input-surface mt-2 w-full resize-y"
            />
          </label>
          <label className="block">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Notes</p>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              rows={3}
              className="input-surface mt-2 w-full resize-y"
            />
          </label>
        </div>
      </Card>

      <Card padded={false}>
        <div className="border-b border-divider px-5 py-4">
          <h3 className="font-display text-xl font-semibold text-fg">Devices & Categories</h3>
          <p className="mt-1 text-xs text-muted">
            Add each device/category row with serial number, count, summary notes, and tracking info.
          </p>
          <button type="button" className="btn-secondary mt-3 text-xs" onClick={addDevice}>
            Add Device Row
          </button>
        </div>
        <TableShell>
          <thead>
            <tr>
              <Th>Order Seq</Th>
              <Th>Category</Th>
              <Th>Device</Th>
              <Th>Serial Number</Th>
              <Th>Count</Th>
              <Th>Notes</Th>
            </tr>
          </thead>
          <tbody>
            {devices.length ? (
              devices.map((item, idx) => (
                <tr
                  key={`device-${idx}`}
                  className={`border-t border-divider ${idx % 2 === 0 ? 'bg-transparent' : 'bg-subtle/30'}`}
                >
                  <Td>
                    <input
                      value={item.order_seq}
                      onChange={(e) =>
                        setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, order_seq: e.target.value } : d)))
                      }
                      className="input-surface w-full"
                    />
                  </Td>
                  <Td>
                    <input
                      value={item.category}
                      onChange={(e) =>
                        setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, category: e.target.value } : d)))
                      }
                      className="input-surface w-full"
                    />
                  </Td>
                  <Td>
                    <input
                      value={item.device_name}
                      onChange={(e) =>
                        setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, device_name: e.target.value } : d)))
                      }
                      className="input-surface w-full"
                    />
                  </Td>
                  <Td>
                    <input
                      value={item.serial_number}
                      onChange={(e) =>
                        setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, serial_number: e.target.value } : d)))
                      }
                      className="input-surface w-full"
                    />
                  </Td>
                  <Td>
                    <input
                      type="number"
                      min={1}
                      value={item.count}
                      onChange={(e) =>
                        setDevices((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, count: Number(e.target.value || 1) } : d)),
                        )
                      }
                      className="input-surface w-full"
                    />
                  </Td>
                  <Td>
                    <textarea
                      value={item.notes}
                      onChange={(e) =>
                        setDevices((prev) => prev.map((d, i) => (i === idx ? { ...d, notes: e.target.value } : d)))
                      }
                      rows={2}
                      className="input-surface w-full resize-y"
                    />
                  </Td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted">
                  No device rows yet. Click "Add Device Row" to start.
                </td>
              </tr>
            )}
          </tbody>
        </TableShell>
      </Card>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-divider bg-subtle p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-2 text-sm font-medium text-fg">{value}</p>
    </div>
  );
}

function MetaInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="rounded-xl border border-divider bg-subtle p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full bg-transparent text-sm font-medium text-fg outline-none"
      />
    </label>
  );
}

function parseCount(condition?: string) {
  if (!condition) return 1;
  const match = String(condition).match(/\d+/);
  return match ? Number(match[0]) : 1;
}
