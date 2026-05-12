import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
} from 'recharts';
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  Truck,
} from 'lucide-react';
import { type Company, type ErpOrder } from '@/src/data/companies';
import {
  Card,
  PageHeader,
  PageLoader,
  PaginationBar,
  Pill,
  TableCellPopover,
  TableShell,
  Td,
  Th,
} from '@/src/components/ui';
import { useClientPagination } from '@/src/lib/pagination';
import { useCompaniesSync } from '@/src/context/CompaniesSyncContext';
import { useCrmSharedData } from '@/src/context/CrmSharedDataContext';
import { OrderInventoryDetailPanel } from '@/src/components/order/OrderInventoryDetailPanel';
import { fetchJson } from '@/src/lib/api';
import {
  normalizeManualServices,
  sortServiceLabelsByCatalogOrder,
  stripEquipmentOnlyServiceLabel,
} from '@/src/lib/crmManualServices';
import { normalizeSerializationServices } from '@/src/lib/serializationServices';
import { applyAccountManagerToCompany, accountManagerFromOrderPayload } from '@/src/lib/companyAccountManager';
import { erpOrderStatusTone, formatErpOrderStatus, normalizeErpOrderStatus } from '@/src/lib/erpOrderStatus';
import { flattenErpOrderCurrentStatuses, normalizeErpOrderCurrentStatuses } from '@/src/lib/erpOrderCurrentStatuses';
import { queuePageDescription, queuePageTitle } from '@/src/lib/queueNav';
import { orderIsInScheduledQueue, SCHEDULED_QUEUE_NAV_ID } from '@/src/lib/scheduledOrders';
import { computeVolumeLbsFromOrderPayload } from '@/src/lib/orderInventoryVolume';

type OrderRow = ErpOrder & {
  company_name: string;
  project_manager?: string;
  panelCompany: Company;
  crm_payload_json?: Record<string, unknown> | null;
};

type ViewMode = 'table' | 'calendar';

type KpiCardConfig = {
  label: string;
  value: number;
  tone: 'accent' | 'emerald' | 'amber' | 'sky';
  icon: typeof Truck;
  points: Array<{ y: number }>;
};

function orderIdsMatch(left: unknown, right: unknown): boolean {
  const a = Number(left);
  const b = Number(right);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && a === b;
}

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
    orders: Array.isArray(raw?.orders) ? raw.orders : [],
  };
}

function buildOrderRow(order: any, company: any): OrderRow {
  const panelCompany = toPanelCompany(company);
  const currentStatuses = normalizeErpOrderCurrentStatuses(order?.current_statuses, order?.statuses ?? order?.status);
  const statuses = flattenErpOrderCurrentStatuses(currentStatuses);
  return {
    ...order,
    panelCompany,
    crm_payload_json: order?.crm_payload_json ?? null,
    company_name: String(company?.name ?? ''),
    project_manager: company?.project_manager ?? 'Unassigned',
    title: String(order?.title ?? ''),
    source_order_id: String(order?.source_order_id ?? ''),
    type_of_equipment: String(order?.type_of_equipment ?? ''),
    quantity: String(order?.quantity ?? ''),
    estimate_value: Number(order?.estimate_value ?? 0),
    pickup_cost: Number(order?.pickup_cost ?? 0),
    pickup_cost_status: String(order?.pickup_cost_status ?? 'pending'),
    current_statuses: currentStatuses,
    statuses,
    status: normalizeErpOrderStatus(statuses),
    qualify_status: String(order?.qualify_status ?? 'pending'),
    start_date: String(order?.start_date ?? ''),
    pickup_date: String(order?.pickup_date ?? ''),
    services: stripEquipmentOnlyServiceLabel(
      normalizeManualServices(order?.crm_payload_json ?? null),
      String(order?.type_of_equipment ?? ''),
    ),
    attachments: order?.attachments_json ?? [],
    detail_rows: order?.detail_rows ?? [],
  };
}

function parseOrdersDetailIdFromHash(listRoute: string): number | null {
  if (typeof window === 'undefined') return null;
  const normalized = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const detailMatch = new RegExp(`^${listRoute}/(\\d+)$`).exec(normalized);
  if (!detailMatch) return null;
  const id = Number.parseInt(detailMatch[1], 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function navigateOrdersHash(orderId: number | null, listRoute: string) {
  if (typeof window === 'undefined') return;
  const next = orderId != null ? `#/${listRoute}/${orderId}` : `#/${listRoute}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function fmtDate(d: string) {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
}

function pickupDateKey(value: string): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (isoPrefix) return isoPrefix[1];
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return dateKeyLocal(date);
}

function dateKeyLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function isSameDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

function buildSparkline(values: number[]): Array<{ y: number }> {
  if (values.length === 0) {
    return [{ y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }];
  }
  return values.map((value) => ({ y: value }));
}

function isSameMonth(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
}

function isPickupInMonth(pickupDate: string, month: Date): boolean {
  const key = pickupDateKey(pickupDate);
  if (!key) return false;
  const [year, monthValue] = key.split('-').map(Number);
  return year === month.getFullYear() && monthValue === month.getMonth() + 1;
}

function startOfWeek(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function endOfWeekExclusive(date: Date): Date {
  const end = startOfWeek(date);
  end.setDate(end.getDate() + 7);
  return end;
}

function buildScheduledMetricsCards(
  sourceRows: OrderRow[],
  options: { monthFocus?: Date } = {},
): KpiCardConfig[] {
  const monthFocus = options.monthFocus;
  const today = startOfDay(new Date());
  const viewingCurrentMonth = monthFocus != null && isSameMonth(today, monthFocus);
  const weekStart = startOfWeek(today);
  const weekEnd = endOfWeekExclusive(today);

  const rowsInMonth =
    monthFocus == null
      ? sourceRows
      : sourceRows.filter((row) => isPickupInMonth(row.pickup_date, monthFocus));

  const last7Days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (6 - index));
    return dateKeyLocal(date);
  });

  const pickupsByDay = new Map<string, number>(last7Days.map((key) => [key, 0]));
  let pickupsToday = 0;
  let pickupsThisWeek = 0;

  sourceRows.forEach((row) => {
    const key = pickupDateKey(row.pickup_date);
    if (!key) return;

    const pickupDate = startOfDay(new Date(key));
    if (monthFocus == null) {
      if (isSameDay(pickupDate, today)) pickupsToday += 1;
      const rollingWeekEnd = new Date(today);
      rollingWeekEnd.setDate(rollingWeekEnd.getDate() + 7);
      if (pickupDate >= today && pickupDate < rollingWeekEnd) pickupsThisWeek += 1;
      if (pickupsByDay.has(key)) {
        pickupsByDay.set(key, (pickupsByDay.get(key) ?? 0) + 1);
      }
      return;
    }

    if (!isPickupInMonth(row.pickup_date, monthFocus)) return;

    if (viewingCurrentMonth && isSameDay(pickupDate, today)) pickupsToday += 1;
    if (viewingCurrentMonth && pickupDate >= weekStart && pickupDate < weekEnd) pickupsThisWeek += 1;
  });

  let pickupSeries: number[];
  let totalSeries: number[];

  if (monthFocus == null) {
    pickupSeries = last7Days.map((key) => pickupsByDay.get(key) ?? 0);
    totalSeries = last7Days.map((_, index) =>
      Math.max(1, Math.round(sourceRows.length * (0.72 + index * 0.04))),
    );
  } else {
    const daysInMonth = new Date(monthFocus.getFullYear(), monthFocus.getMonth() + 1, 0).getDate();
    const monthCounts = Array.from({ length: daysInMonth }, (_, index) => {
      const key = dateKeyLocal(new Date(monthFocus.getFullYear(), monthFocus.getMonth(), index + 1));
      return rowsInMonth.filter((row) => pickupDateKey(row.pickup_date) === key).length;
    });
    pickupSeries = monthCounts.slice(-7);
    totalSeries = monthCounts.length > 7
      ? monthCounts.slice(0, 7)
      : monthCounts.length > 0
        ? monthCounts
        : [0];
  }

  const scheduledCount = monthFocus == null ? sourceRows.length : rowsInMonth.length;

  return [
    {
      label: 'Scheduled orders',
      value: scheduledCount,
      tone: 'accent',
      icon: Truck,
      points: buildSparkline(totalSeries),
    },
    {
      label: 'Pickups this week',
      value: pickupsThisWeek,
      tone: 'sky',
      icon: CalendarRange,
      points: buildSparkline(pickupSeries),
    },
    {
      label: 'Pickups today',
      value: pickupsToday,
      tone: 'emerald',
      icon: CalendarDays,
      points: buildSparkline(pickupSeries.slice(-4)),
    },
  ];
}

function AnimatedKpiCard({ card, index }: { card: KpiCardConfig; index: number }) {
  const Icon = card.icon;
  const gradientId = `scheduled-kpi-${index}`;
  const toneColor: Record<KpiCardConfig['tone'], string> = {
    accent: 'var(--accent)',
    emerald: 'var(--emerald)',
    amber: 'var(--amber)',
    sky: 'var(--sky)',
  };

  return (
    <div
      className="glass-card kpi-float-animated group relative overflow-hidden rounded-2xl p-5 scheduled-kpi-enter"
      style={{
        animation: `float-gentle ${6 + index * 0.7}s ease-in-out infinite, scheduled-fade-up 0.55s ease-out forwards`,
        animationDelay: `${index * 90}ms, ${index * 90}ms`,
      }}
    >
      <motionEnterCardGlow tone={toneColor[card.tone]} />
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-subtle text-accent">
            <Icon size={16} />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{card.label}</span>
        </div>
        <motionEnterCardValue>{card.value.toLocaleString()}</motionEnterCardValue>
        <div className="mt-3 h-10">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={card.points}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={toneColor[card.tone]} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={toneColor[card.tone]} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <Area dataKey="y" type="monotone" stroke={toneColor[card.tone]} strokeWidth={1.5} fill={`url(#${gradientId})`} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function motionEnterCardGlow({ tone }: { tone: string }) {
  return (
    <div
      className="absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-[0.08] blur-2xl transition-opacity duration-500 group-hover:opacity-[0.16]"
      style={{ backgroundColor: tone }}
    />
  );
}

function motionEnterCardValue({ children }: { children: ReactNode }) {
  return <div className="mt-3 font-display text-3xl font-bold leading-none text-fg">{children}</div>;
}

const CALENDAR_VISIBLE_ORDERS = 4;

function PickupCalendar({
  month,
  onMonthChange,
  orders,
  onSelectOrder,
}: {
  month: Date;
  onMonthChange: (next: Date) => void;
  orders: OrderRow[];
  onSelectOrder: (orderId: number) => void;
}) {
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const startOffset = monthStart.getDay();
  const daysInMonth = monthEnd.getDate();
  const today = startOfDay(new Date());

  const ordersByDay = useMemo(() => {
    const map = new Map<string, OrderRow[]>();
    orders.forEach((order) => {
      const key = pickupDateKey(order.pickup_date);
      if (!key) return;
      const bucket = map.get(key) ?? [];
      bucket.push(order);
      map.set(key, bucket);
    });
    return map;
  }, [orders]);

  const cells: Array<{ key: string; day: number | null; date: Date | null }> = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ key: `pad-${i}`, day: null, date: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    cells.push({ key: dateKeyLocal(date), day, date });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-divider bg-subtle/70 px-4 py-3 shadow-[inset_0_1px_0_var(--card-shine)]">
        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
          aria-label="Previous month"
        >
          <ChevronLeft size={18} strokeWidth={2.25} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="font-display text-lg font-semibold text-fg">
            {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <div className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted">Pickup schedule</div>
        </div>
        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
          aria-label="Next month"
        >
          <ChevronRight size={18} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
        <div className="grid grid-cols-7 border-b border-divider bg-subtle/80">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
            <div key={label} className="px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-divider/70 p-px">
          {cells.map((cell) => {
            if (!cell.date || cell.day == null) {
              return <div key={cell.key} className="min-h-[8.5rem] bg-subtle/35" />;
            }

            const key = dateKeyLocal(cell.date);
            const dayOrders = ordersByDay.get(key) ?? [];
            const isToday = isSameDay(cell.date, today);
                        return (
              <div
                key={cell.key}
                className={`flex min-h-[8.5rem] flex-col bg-card p-2 transition-colors ${
                  isToday ? 'bg-accent/5 ring-1 ring-inset ring-accent/25' : ''
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-1">
                  <div
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                      isToday ? 'bg-accent text-white shadow-sm shadow-accent/30' : 'text-muted'
                    }`}
                  >
                    {cell.day}
                  </div>
                  {dayOrders.length > 0 ? (
                    <span className="rounded-full border border-divider bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                      {dayOrders.length}
                    </span>
                  ) : null}
                </div>
                <CalendarDayOrders dayOrders={dayOrders} onSelectOrder={onSelectOrder} />
                {dayOrders.length > CALENDAR_VISIBLE_ORDERS ? (
                  <div className="mt-1 px-1 text-[10px] font-semibold text-accent">
                    Scroll for more orders
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CalendarDayOrders({
  dayOrders,
  onSelectOrder,
}: {
  dayOrders: OrderRow[];
  onSelectOrder: (orderId: number) => void;
}) {
  return (
    <div
      className={`min-h-0 flex-1 space-y-1 ${
        dayOrders.length > CALENDAR_VISIBLE_ORDERS ? 'scheduled-calendar-scroll max-h-28 overflow-y-auto pr-0.5' : ''
      }`}
    >
      {dayOrders.map((order) => (
        <button
          key={order.id}
          type="button"
          onClick={() => onSelectOrder(order.id)}
          className="block w-full truncate rounded-lg border border-divider bg-subtle/80 px-2 py-1 text-left text-[11px] font-medium text-fg transition-colors hover:border-accent/35 hover:bg-accent/10"
          title={`${order.source_order_id} · ${order.company_name}`}
        >
          {order.source_order_id || `ERP-${order.id}`}
        </button>
      ))}
    </div>
  );
}


export default function ScheduledPage() {
  const listRoute = SCHEDULED_QUEUE_NAV_ID;
  const { companies, setCompanies, companiesLoaded } = useCompaniesSync();
  const { inventoryWeightByType, serviceNames: serviceCatalogOrder } = useCrmSharedData();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [calendarMonth, setCalendarMonth] = useState(() => startOfDay(new Date()));
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(() => parseOrdersDetailIdFromHash(listRoute));
  const [fetchedOrder, setFetchedOrder] = useState<OrderRow | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState('');

  const rows = useMemo(
    () =>
      companies.flatMap((company: any) =>
        (company.orders ?? []).map((order: any) => buildOrderRow(order, company)),
      ),
    [companies],
  );

  const scheduledRows = useMemo(
    () =>
      rows.filter((row) =>
        orderIsInScheduledQueue(row.statuses, row.current_statuses?.scheduled),
      ),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scheduledRows.filter((row) => {
      if (!q) return true;
      const companyName = String(row.company_name ?? '').toLowerCase();
      const sourceOrderId = String(row.source_order_id ?? '').toLowerCase();
      return companyName.includes(q) || sourceOrderId.includes(q);
    });
  }, [scheduledRows, search]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pagedItems,
  } = useClientPagination(filtered, [search]);

  const selectedOrder = useMemo(
    () =>
      selectedOrderId == null
        ? null
        : rows.find((row) => orderIdsMatch(row.id, selectedOrderId)) ?? null,
    [rows, selectedOrderId],
  );
  const activeOrder = selectedOrder ?? fetchedOrder;

  useEffect(() => {
    const syncFromHash = () => setSelectedOrderId(parseOrdersDetailIdFromHash(listRoute));
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [listRoute]);

  useEffect(() => {
    if (selectedOrder != null) {
      setFetchedOrder(null);
      setOrderDetailError('');
      setLoadingOrderDetail(false);
      return;
    }
    if (selectedOrderId == null || !companiesLoaded) {
      setFetchedOrder(null);
      setOrderDetailError('');
      setLoadingOrderDetail(false);
      return;
    }

    let cancelled = false;
    setLoadingOrderDetail(true);
    setOrderDetailError('');
    void (async () => {
      try {
        const json = await fetchJson(`/api/v1/crm/orders/${selectedOrderId}`);
        const data = json?.data;
        if (!data || typeof data !== 'object') {
          throw new Error('Order not found.');
        }
        const companyData = (data as { company?: unknown }).company ?? {};
        const row = buildOrderRow(data, companyData);
        if (cancelled) return;
        setFetchedOrder(row);
      } catch (error) {
        if (cancelled) return;
        setFetchedOrder(null);
        setOrderDetailError(error instanceof Error ? error.message : 'Unable to load order detail.');
      } finally {
        if (!cancelled) setLoadingOrderDetail(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [companiesLoaded, selectedOrder, selectedOrderId]);

  const metrics = useMemo(() => {
    if (viewMode === 'calendar') {
      return buildScheduledMetricsCards(filtered, { monthFocus: calendarMonth });
    }
    return buildScheduledMetricsCards(scheduledRows);
  }, [calendarMonth, filtered, scheduledRows, viewMode]);

  if (!companiesLoaded) {
    return <PageLoader label="Loading scheduled orders…" layout="screen" />;
  }

  if (activeOrder) {
    return (
      <OrderInventoryDetailPanel
        company={activeOrder.panelCompany}
        order={activeOrder}
        onBack={() => {
          setSelectedOrderId(null);
          setFetchedOrder(null);
          setOrderDetailError('');
          navigateOrdersHash(null, listRoute);
        }}
        crossLinks={
          <a href={`#/companies/${activeOrder.company_id}`} className="btn-secondary px-3 py-1.5 text-xs">
            Company record
          </a>
        }
        onInventoryDetailSaved={(orderId, patch) => {
          const manager = accountManagerFromOrderPayload(patch.crm_payload_json ?? null);
          setFetchedOrder((prev) => {
            if (!prev || !orderIdsMatch(prev.id, orderId)) return prev;
            return {
              ...prev,
              ...(patch.pickup_address_id !== undefined && { pickup_address_id: patch.pickup_address_id }),
              ...(patch.pickup_date !== undefined && {
                pickup_date: patch.pickup_date != null ? patch.pickup_date : '',
              }),
              ...(patch.crm_payload_json !== undefined && {
                crm_payload_json: patch.crm_payload_json,
                services: stripEquipmentOnlyServiceLabel(
                  normalizeManualServices(patch.crm_payload_json),
                  String(prev.type_of_equipment ?? ''),
                ),
              }),
            };
          });
          setCompanies((prev) =>
            prev.map((company) => {
              if (!company.orders.some((order) => order.id === orderId)) return company;
              const withSavedOrder = {
                ...company,
                orders: company.orders.map((order) =>
                  order.id === orderId
                    ? {
                        ...order,
                        ...(patch.pickup_address_id !== undefined && { pickup_address_id: patch.pickup_address_id }),
                        ...(patch.pickup_date !== undefined && {
                          pickup_date: patch.pickup_date != null ? patch.pickup_date : '',
                        }),
                        ...(patch.crm_payload_json !== undefined && {
                          crm_payload_json: patch.crm_payload_json,
                          services: stripEquipmentOnlyServiceLabel(
                            normalizeManualServices(patch.crm_payload_json),
                            String(order.type_of_equipment ?? ''),
                          ),
                        }),
                      }
                    : order,
                ),
              };
              return manager ? applyAccountManagerToCompany(withSavedOrder, manager) : withSavedOrder;
            }),
          );
        }}
        onCompanyUpdated={(updated) => {
          const manager = String(updated.project_manager ?? '').trim();
          const nextCompany = manager ? applyAccountManagerToCompany(updated, manager) : updated;
          setCompanies((prev) => prev.map((company) => (company.id === nextCompany.id ? nextCompany : company)));
        }}
      />
    );
  }

  if (selectedOrderId != null) {
    if (loadingOrderDetail) {
      return <PageLoader label="Loading order…" layout="screen" />;
    }
    return (
      <Card className="space-y-3">
        <p className="text-sm text-muted">{orderDetailError || 'Unable to load order detail.'}</p>
        <button
          type="button"
          onClick={() => {
            setSelectedOrderId(null);
            setFetchedOrder(null);
            setOrderDetailError('');
            navigateOrdersHash(null, listRoute);
          }}
          className="btn-secondary text-sm"
        >
          Back to scheduled
        </button>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={queuePageTitle(listRoute)}
        description={queuePageDescription()}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {metrics.map((card, index) => (
          <AnimatedKpiCard key={card.label} card={card} index={index} />
        ))}
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-divider p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-divider bg-subtle px-3">
            <Search size={14} className="text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by order ID or company…"
              className="w-full bg-transparent py-2.5 text-sm text-fg outline-none placeholder:text-muted"
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-divider bg-subtle p-1">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'calendar' ? 'bg-accent text-white shadow-lg shadow-accent/30' : 'text-muted hover:text-fg'
                }`}
              >
                <LayoutGrid size={14} />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'table' ? 'bg-accent text-white shadow-lg shadow-accent/30' : 'text-muted hover:text-fg'
                }`}
              >
                <List size={14} />
                Table
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <div className="p-5">
            <PickupCalendar
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              orders={filtered}
              onSelectOrder={(orderId) => {
                setSelectedOrderId(orderId);
                navigateOrdersHash(orderId, listRoute);
              }}
            />
          </div>
        ) : (
          <>
            <TableShell tableClassName="text-[13px] table-fixed font-medium">
              <thead>
                <tr>
                  <Th className="w-[160px]">Order</Th>
                  <Th className="w-[240px]">Company</Th>
                  <Th className="w-[260px]">Services</Th>
                  <Th className="w-[220px]">Status</Th>
                  <Th className="w-[90px]" align="right">Volume</Th>
                  <Th className="w-[140px]">Pickup</Th>
                  <Th className="w-10" align="right">{' '}</Th>
                </tr>
              </thead>
              <tbody>
                {pagedItems.map((row) => {
                  const serializationLabels = normalizeSerializationServices(row.crm_payload_json ?? null);
                  const serviceLabels = [
                    ...stripEquipmentOnlyServiceLabel(
                      sortServiceLabelsByCatalogOrder(normalizeManualServices(row.crm_payload_json), serviceCatalogOrder),
                      row.type_of_equipment,
                    ),
                    ...serializationLabels,
                  ];
                  const serviceText = serviceLabels.join(' · ');
                  const servicePreview =
                    serviceLabels.length > 2
                      ? `${serviceLabels.slice(0, 2).join(' · ')} + ${serviceLabels.length - 2} more`
                      : serviceText;
                  const statusLabels = row.statuses?.length ? row.statuses : [row.status];
                  const fromInv = computeVolumeLbsFromOrderPayload(row.crm_payload_json ?? null, inventoryWeightByType);
                  const quantity = Number(row.quantity);
                  const volumeDisplay =
                    fromInv > 0 ? String(Math.round(fromInv)) : Number.isFinite(quantity) && quantity > 0 ? String(Math.round(quantity)) : '—';

                  return (
                    <tr
                      key={row.id}
                      className="cursor-pointer align-middle transition-colors hover:bg-subtle/60"
                      onClick={() => {
                        setSelectedOrderId(row.id);
                        navigateOrdersHash(row.id, listRoute);
                      }}
                    >
                      <Td className="w-[160px] align-middle">
                        <div className="truncate text-[13px] font-medium text-fg">
                          {row.source_order_id || '—'}
                        </div>
                      </Td>
                      <Td className="w-[240px] align-middle">
                        <TableCellPopover
                          value={row.company_name || ''}
                          emptyLabel="—"
                          popoverTitle="Company"
                          textClassName="font-display font-semibold"
                          minCharsForPopover={0}
                        />
                      </Td>
                      <Td className="w-[260px] align-middle">
                        <TableCellPopover
                          value={serviceText}
                          previewValue={servicePreview}
                          emptyLabel="none"
                          popoverTitle="Services"
                          hoverClassName=""
                          className="w-full hover:bg-transparent"
                          textClassName="text-[13px]"
                          minCharsForPopover={serviceLabels.length > 2 ? 0 : 44}
                        />
                      </Td>
                      <Td className="w-[220px] align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {statusLabels.slice(0, 2).map((status) => (
                            <Pill key={status} tone={erpOrderStatusTone(status)} nowrap>
                              {formatErpOrderStatus(status)}
                            </Pill>
                          ))}
                          {statusLabels.length > 2 ? (
                            <Pill tone="neutral" nowrap>
                              + {statusLabels.length - 2} more
                            </Pill>
                          ) : null}
                        </div>
                      </Td>
                      <Td align="right" className="w-[90px] tabular-nums text-[13px] font-medium text-fg">
                        {volumeDisplay}
                      </Td>
                      <Td className="w-[140px] align-middle text-[12px] font-medium text-fg">
                        {fmtDate(row.pickup_date)}
                      </Td>
                      <Td align="right" className="pr-5">
                        <ChevronRight size={16} className="text-muted/60 transition-colors group-hover:text-accent" />
                      </Td>
                    </tr>
                  );
                })}
                {!filtered.length ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-muted">
                      No scheduled orders match your current filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </TableShell>
            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </Card>
    </div>
  );
}

