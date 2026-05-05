import { useEffect, useMemo, useState } from 'react';
import { Download, Filter, Search } from 'lucide-react';
import { type Company, type ErpOrder } from '../data/companies';
import { Card, KpiTile, PageHeader, Pill, TableCellPopover, TableShell, Td, Th } from '../components/ui';
import { fetchJson } from '../lib/api';
import { OrderInventoryDetailPanel } from '@/src/components/order/OrderInventoryDetailPanel';
import {
  normalizeManualServices,
  sortServiceLabelsByCatalogOrder,
  stripEquipmentOnlyServiceLabel,
} from '@/src/lib/crmManualServices';
import {
  computeVolumeLbsFromOrderPayload,
  inventoryTypeWeightsFromApiResponse,
} from '@/src/lib/orderInventoryVolume';

type OrderRow = ErpOrder & {
  company_name: string;
  project_manager?: string;
  panelCompany: Company;
  crm_payload_json?: Record<string, unknown> | null;
};

function toPanelCompany(raw: any): Company {
  const addresses = Array.isArray(raw?.addresses) ? raw.addresses : [];
  return {
    id: Number(raw?.id ?? 0),
    name: String(raw?.name ?? ''),
    primary_contact_name: String(raw?.primary_contact_name ?? ''),
    primary_contact_user_id: raw?.primary_contact_user_id ?? null,
    project_manager: String(raw?.project_manager ?? ''),
    primary_email: String(raw?.primary_email ?? ''),
    primary_phone: String(raw?.primary_phone ?? ''),
    customer_type: raw?.customer_type ?? 'commercial',
    lead_channel: raw?.lead_channel ?? 'web',
    hear_about_us: String(raw?.hear_about_us ?? ''),
    created_at: String(raw?.created_at ?? new Date().toISOString()),
    addresses,
    users: Array.isArray(raw?.users) ? raw.users : [],
    orders: [],
  };
}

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
  return date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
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
  const [inventoryWeightByType, setInventoryWeightByType] = useState(() => new Map<string, number>());
  const [serviceCatalogOrder, setServiceCatalogOrder] = useState<string[]>([]);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/settings/inventory-types');
        setInventoryWeightByType(inventoryTypeWeightsFromApiResponse(json));
      } catch {
        setInventoryWeightByType(new Map());
      }
    };
    void run();
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/settings/services');
        const rows = Array.isArray(json?.data) ? json.data : [];
        setServiceCatalogOrder(
          rows.map((item: { name?: string }) => String(item?.name ?? '').trim()).filter(Boolean),
        );
      } catch {
        setServiceCatalogOrder([]);
      }
    };
    void run();
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/companies?per_page=100');
        const companies = Array.isArray(json?.data) ? json.data : [];
        const hydrated: OrderRow[] = companies.flatMap((company: any) => {
          const panelCompany = toPanelCompany(company);
          return (company.orders ?? []).map((order: any) => ({
            ...order,
            panelCompany,
            crm_payload_json: order?.crm_payload_json ?? null,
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
            services: stripEquipmentOnlyServiceLabel(
              normalizeManualServices(order?.crm_payload_json ?? null),
              String(order?.type_of_equipment ?? ''),
            ),
            attachments: order?.attachments_json ?? [],
            detail_rows: order?.detail_rows ?? [],
          }));
        });
        setRows(hydrated);
      } catch {
        setRows([]);
      }
    };
    void run();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false;
      if (!q) return true;
      const title = String(r.title ?? '').toLowerCase();
      const companyName = String(r.company_name ?? '').toLowerCase();
      const sourceOrderId = String(r.source_order_id ?? '').toLowerCase();
      const equipment = String(r.type_of_equipment ?? '').toLowerCase();
      const services = normalizeManualServices(r.crm_payload_json).join(' ').toLowerCase();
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
    return (
      <OrderInventoryDetailPanel
        company={selectedOrder.panelCompany}
        order={selectedOrder}
        onBack={() => setSelectedOrderId(null)}
        crossLinks={
          <a
            href={`#/companies/${selectedOrder.company_id}/order/${selectedOrder.id}`}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Company record
          </a>
        }
        onInventoryDetailSaved={(orderId, crmPayloadJson) => {
          setRows((prev) =>
            prev.map((row) =>
              row.id === orderId
                ? {
                    ...row,
                    crm_payload_json: crmPayloadJson,
                    services: stripEquipmentOnlyServiceLabel(
                      normalizeManualServices(crmPayloadJson),
                      String(row.type_of_equipment ?? ''),
                    ),
                  }
                : row,
            ),
          );
        }}
      />
    );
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
        eyebrow="Order Management"
        title="Orders"
        description="Track every order across your pipeline — from intake through completion. Filter, search, and drill into details."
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

        <TableShell tableClassName="text-[13px] table-fixed">
          <thead>
            <tr>
              <Th className="w-[160px]">Order</Th>
              <Th className="w-[240px]">Company</Th>
              <Th className="w-[320px]">Services</Th>
              <Th className="w-[90px]" align="right">Volume</Th>
              <Th className="w-[190px]">Dates</Th>
              <Th className="w-[90px]" align="right">Open</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const serviceLabels = stripEquipmentOnlyServiceLabel(
                sortServiceLabelsByCatalogOrder(
                  normalizeManualServices(r.crm_payload_json),
                  serviceCatalogOrder,
                ),
                r.type_of_equipment,
              );
              const serviceText = serviceLabels.join(' · ');
              const fromInv = computeVolumeLbsFromOrderPayload(
                r.crm_payload_json ?? null,
                inventoryWeightByType,
              );
              const q = Number(r.quantity);
              const volumeDisplay =
                fromInv > 0 ? String(Math.round(fromInv)) : Number.isFinite(q) && q > 0 ? String(Math.round(q)) : '—';
              return (
              <tr
                key={r.id}
                className="align-middle transition-colors hover:bg-subtle/60"
              >
                <Td className="w-[160px] align-middle">
                  <div className="truncate font-mono text-[13px] font-bold tracking-tight text-fg">
                    {r.source_order_id || '—'}
                  </div>
                  <div className="mt-1 text-[11px] font-semibold capitalize text-muted">
                    {r.status.replace('_', ' ')} · {r.qualify_status}
                  </div>
                </Td>
                <Td className="w-[240px] align-middle">
                  <TableCellPopover
                    value={r.company_name || ''}
                    emptyLabel="—"
                    popoverTitle="Company"
                    textClassName="font-display font-bold"
                    minCharsForPopover={0}
                  />
                  <div className="mt-1 truncate text-[11px] font-medium text-muted">
                    PM {r.project_manager || 'Unassigned'}
                  </div>
                </Td>
                <Td className="w-[320px] align-middle">
                  <TableCellPopover
                    value={serviceText}
                    emptyLabel="none"
                    popoverTitle="Services"
                    minCharsForPopover={0}
                    className="w-full"
                    textClassName="text-[13px]"
                  />
                </Td>
                <Td align="right" className="w-[90px] tabular-nums text-[13px] font-bold text-fg">
                  {volumeDisplay}
                </Td>
                <Td className="w-[190px] text-[12px]">
                  <div className="text-muted">
                    <span className="font-semibold">Start:</span> {fmtDate(r.start_date)}
                  </div>
                  <div className="text-muted">
                    <span className="font-semibold">Pickup:</span> {fmtDate(r.pickup_date)}
                  </div>
                </Td>
                <Td align="right">
                  <button
                    type="button"
                    className="text-[12px] font-bold text-accent hover:underline"
                    onClick={() => setSelectedOrderId(r.id)}
                  >
                    View details
                  </button>
                </Td>
              </tr>
            );
            })}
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

