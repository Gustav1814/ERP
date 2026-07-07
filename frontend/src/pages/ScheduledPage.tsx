import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Building2, ChevronRight, LayoutGrid, List, Search, X } from 'lucide-react';
import { type Company, type ErpOrder } from '@/src/data/companies';
import {
  Card,
  ModalFrame,
  PageHeader,
  PageLoader,
  PaginationBar,
  Pill,
  TableCellPopover,
  TableShell,
  ThemedSelect,
  Td,
  Th,
} from '@/src/components/ui';
import { useClientPagination } from '@/src/lib/pagination';
import { sortCompaniesNewestFirst, sortOrdersNewestFirst } from '@/src/lib/sortByRecency';
import { useCompaniesSync } from '@/src/context/CompaniesSyncContext';
import { useCrmSharedData } from '@/src/context/CrmSharedDataContext';
import { OrderInventoryDetailPanel } from '@/src/components/order/OrderInventoryDetailPanel';
import { OrderSummaryTableCell } from '@/src/components/order/OrderSummaryTableCell';
import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import { mergeOrderIntoCompanies } from '@/src/lib/mergeOrderIntoCompanies';
import { hydrateCompany } from '@/src/lib/hydrateCompany';
import {
  normalizeManualServices,
  sortServiceLabelsByCatalogOrder,
  stripEquipmentOnlyServiceLabel,
} from '@/src/lib/crmManualServices';
import { normalizeSerializationServices } from '@/src/lib/serializationServices';
import { applyAccountManagerToCompany, accountManagerFromOrderPayload } from '@/src/lib/companyAccountManager';
import { erpOrderStatusTone, formatErpOrderStatus, normalizeErpOrderStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';
import { flattenErpOrderCurrentStatuses, normalizeErpOrderCurrentStatuses } from '@/src/lib/erpOrderCurrentStatuses';
import { queuePageDescription, queuePageTitle } from '@/src/lib/queueNav';
import { orderIsInScheduledQueue, SCHEDULED_QUEUE_NAV_ID } from '@/src/lib/scheduledOrders';
import { canUpdatePageStatus, readStoredPermissions } from '@/src/lib/erpPermissions';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmUpdateRecord } from '@/src/lib/confirmAction';
import { computeVolumeLbsFromOrderPayload } from '@/src/lib/orderInventoryVolume';
import {
  buildDockWorkflowMetricsCards,
  startOfDay,
} from '@/src/lib/dockWorkflowMetrics';
import { DockWorkflowAnimatedKpiCards } from '@/src/components/dock/DockWorkflowAnimatedKpiCards';
import { PickupCalendar } from '@/src/components/dock/PickupCalendar';
import { enrichOrderSavedPatch, mergeOrderSavedPatch } from '@/src/lib/orderSavedPatchMerge';

type OrderRow = ErpOrder & {
  company_name: string;
  project_manager?: string;
  panelCompany: Company;
  crm_payload_json?: Record<string, unknown> | null;
};

type ViewMode = 'table' | 'calendar';

const CALENDAR_SERIALIZATION_STATUS_OPTIONS: Array<{
  label: string;
  value: ErpOrderStatus;
}> = [
  { label: 'Pending Processing', value: 'serialization_pending' },
  { label: 'Sorting In Progress', value: 'serialization_in_progress' },
  { label: 'Sorting Complete - Move to Serialization', value: 'serialization_completed' },
];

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
    serialization_pending_at: order?.serialization_pending_at != null ? String(order.serialization_pending_at) : undefined,
    picked_up_at: order?.picked_up_at != null ? String(order.picked_up_at) : undefined,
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

function navigateOrdersHash(orderId: number | string | null, listRoute: string) {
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

export default function ScheduledPage({
  embedded = false,
  hashListRoute: hashListRouteProp,
  afterDockMetrics,
}: {
  embedded?: boolean;
  hashListRoute?: string;
  /** Rendered directly under KPI cards (e.g. serialization stage pills). */
  afterDockMetrics?: ReactNode;
} = {}) {
  const confirmAction = useConfirmAction();
  const listRoute = hashListRouteProp ?? SCHEDULED_QUEUE_NAV_ID;
  // Dock Received status updates require the inbound.dock_received.update permission.
  const canUpdateActiveStatus = canUpdatePageStatus(readStoredPermissions(), 'dock-serialization-scheduled');
  const { companies, setCompanies, companiesLoaded } = useCompaniesSync();
  const { inventoryWeightByType, serviceNames: serviceCatalogOrder } = useCrmSharedData();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [calendarMonth, setCalendarMonth] = useState(() => startOfDay(new Date()));
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(() => parseOrdersDetailIdFromHash(listRoute));
  const [fetchedOrder, setFetchedOrder] = useState<OrderRow | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState('');
  const [statusDialogOrder, setStatusDialogOrder] = useState<OrderRow | null>(null);
  const [statusPatchSaving, setStatusPatchSaving] = useState(false);
  const [statusPatchError, setStatusPatchError] = useState('');
  const [statusSelectValue, setStatusSelectValue] = useState<ErpOrderStatus | ''>('');

  const rows = useMemo(
    () =>
      sortOrdersNewestFirst(
        companies.flatMap((company: any) =>
          (company.orders ?? []).map((order: any) => buildOrderRow(order, company)),
        ),
      ),
    [companies],
  );

  const scheduledRows = useMemo(
    () =>
      rows.filter((row) =>
        orderIsInScheduledQueue(row.statuses, row.current_statuses?.scheduled, row.current_statuses?.serialization),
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
  const selectedOrderNeedsDetail =
    selectedOrderId != null && (selectedOrder == null || selectedOrder.list_summary_only === true);
  const activeOrder = useMemo(() => {
    if (selectedOrderId == null) return null;
    if (fetchedOrder && orderIdsMatch(fetchedOrder.id, selectedOrderId)) return fetchedOrder;
    if (selectedOrderNeedsDetail) return null;
    return selectedOrder;
  }, [selectedOrderId, fetchedOrder, selectedOrderNeedsDetail, selectedOrder]);

  useEffect(() => {
    const syncFromHash = () => setSelectedOrderId(parseOrdersDetailIdFromHash(listRoute));
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [listRoute]);

  useEffect(() => {
    if (selectedOrderId == null) {
      setFetchedOrder(null);
      setOrderDetailError('');
      setLoadingOrderDetail(false);
      return;
    }
    if (!selectedOrderNeedsDetail) {
      setFetchedOrder((prev) => {
        if (selectedOrder) return null;
        if (prev && orderIdsMatch(prev.id, selectedOrderId)) return prev;
        return null;
      });
      setOrderDetailError('');
      setLoadingOrderDetail(false);
      return;
    }

    let cancelled = false;
    const fetchOrderId = selectedOrderId;
    setLoadingOrderDetail(true);
    setOrderDetailError('');
    void (async () => {
      try {
        const json = await fetchJson(`/api/v1/crm/orders/${fetchOrderId}`);
        const data = json?.data;
        if (!data || typeof data !== 'object') {
          throw new Error('Order not found.');
        }
        const companyData = (data as { company?: unknown }).company ?? {};
        const row = buildOrderRow(data, companyData);
        if (cancelled) return;
        setFetchedOrder(row);
        setCompanies((prev) =>
          mergeOrderIntoCompanies(
            prev,
            data as Record<string, unknown>,
            (companyData ?? {}) as Record<string, unknown>,
          ),
        );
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
  }, [selectedOrderId, selectedOrderNeedsDetail, selectedOrder, setCompanies]);

  useEffect(() => {
    if (!statusDialogOrder) return;
    const allowed = CALENDAR_SERIALIZATION_STATUS_OPTIONS.map((o) => o.value);
    const cur = statusDialogOrder.current_statuses?.serialization;
    if (cur && allowed.includes(cur)) {
      setStatusSelectValue(cur);
    } else {
      setStatusSelectValue('');
    }
  }, [statusDialogOrder]);

  const metrics = useMemo(() => {
    const totalLabel = 'Scheduled orders';
    if (viewMode === 'calendar') {
      return buildDockWorkflowMetricsCards(filtered, { monthFocus: calendarMonth, totalLabel });
    }
    return buildDockWorkflowMetricsCards(scheduledRows, { totalLabel });
  }, [calendarMonth, filtered, scheduledRows, viewMode]);

  const applySerializationStatus = async (nextSerialization: ErpOrderStatus) => {
    if (!statusDialogOrder) return;
    if (!canUpdateActiveStatus) {
      setStatusPatchError('You do not have permission to update this status.');
      return;
    }
    if (!(await confirmAction(confirmUpdateRecord('order status')))) return;
    setStatusPatchSaving(true);
    setStatusPatchError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${statusDialogOrder.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          current_statuses: {
            serialization: nextSerialization,
          },
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof payload?.message === 'string'
            ? payload.message
            : payload?.errors && typeof payload.errors === 'object'
              ? Object.values(payload.errors as Record<string, string[]>).flat().join(' ')
              : 'Unable to update status.';
        throw new Error(msg);
      }
      const data = payload?.data;
      if (data && typeof data === 'object') {
        const companyPayload = ((data as { company?: unknown }).company ?? {}) as Record<string, unknown>;
        setCompanies((prev) => mergeOrderIntoCompanies(prev, data as Record<string, unknown>, companyPayload));
      }
      setStatusDialogOrder(null);
    } catch (e) {
      setStatusPatchError(e instanceof Error ? e.message : 'Unable to update status.');
    } finally {
      setStatusPatchSaving(false);
    }
  };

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
          <a
            href={`#/companies/${activeOrder.company_id}`}
            className="btn-secondary inline-flex !h-11 items-center gap-2 !px-4 !py-0 text-xs"
          >
            <Building2 size={15} aria-hidden />
            Company record
          </a>
        }
        onInventoryDetailSaved={(orderId, patch) => {
          const manager = accountManagerFromOrderPayload(patch.crm_payload_json ?? null);
          const orderBefore =
            rows.find((row) => orderIdsMatch(row.id, orderId)) ??
            (fetchedOrder && orderIdsMatch(fetchedOrder.id, orderId) ? fetchedOrder : null);
          const enrichedPatch = orderBefore ? enrichOrderSavedPatch(orderBefore, patch) : patch;
          setFetchedOrder((prev) => {
            if (!prev || !orderIdsMatch(prev.id, orderId)) return prev;
            return mergeOrderSavedPatch(prev, enrichedPatch);
          });
          setCompanies((prev) =>
            sortCompaniesNewestFirst(
              prev.map((company) => {
                if (!company.orders.some((order) => order.id === orderId)) return company;
                const withSavedOrder = {
                  ...company,
                  orders: sortOrdersNewestFirst(
                    company.orders.map((order) =>
                      order.id === orderId
                        ? { ...mergeOrderSavedPatch(order, enrichedPatch), list_summary_only: false }
                        : order,
                    ),
                  ),
                };
                return manager ? applyAccountManagerToCompany(withSavedOrder, manager) : withSavedOrder;
              }),
            ),
          );
        }}
        onCompanyUpdated={(updated) => {
          const manager = String(updated.project_manager ?? '').trim();
          if (!manager) return;
          setCompanies((prev) =>
            sortCompaniesNewestFirst(
              prev.map((c) => (c.id === updated.id ? applyAccountManagerToCompany(c, manager) : c)),
            ),
          );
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
      {!embedded ? <PageHeader title={queuePageTitle(listRoute)} description={queuePageDescription()} /> : null}

      <DockWorkflowAnimatedKpiCards cards={metrics} />

      {afterDockMetrics ? <div className="space-y-4">{afterDockMetrics}</div> : null}

      <div className="glass-card rounded-[20px]">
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
              onOrderChipClick={(order) => {
                if (!canUpdateActiveStatus) {
                  setSelectedOrderId(order.id);
                  navigateOrdersHash(order.id, listRoute);
                  return;
                }
                setStatusPatchError('');
                setStatusDialogOrder(order);
              }}
            />
          </div>
        ) : (
          <>
            <TableShell fitContent tableClassName="erp-orders-list-table text-[13px] font-medium">
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Company</Th>
                  <Th className="hidden xl:table-cell">Services</Th>
                  <Th>Status</Th>
                  <Th className="erp-orders-list-table__summary hidden lg:table-cell min-w-0">Summary</Th>
                  <Th className="hidden md:table-cell" align="right">Volume</Th>
                  <Th className="erp-orders-list-table__dates min-w-0">Pickup</Th>
                  <Th align="right" className="erp-orders-list-table__action hidden md:table-cell">{' '}</Th>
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
                        if (embedded && canUpdateActiveStatus) {
                          setStatusPatchError('');
                          setStatusDialogOrder(row);
                          return;
                        }
                        setSelectedOrderId(row.id);
                        navigateOrdersHash(row.id, listRoute);
                      }}
                    >
                      <Td className="align-middle">
                        <a
                          href={`#/orders/${row.id}`}
                          onClick={(event) => event.stopPropagation()}
                          className="block truncate text-[13px] font-semibold text-accent hover:underline"
                          title="Open inventory detail"
                        >
                          {row.source_order_id || '—'}
                        </a>
                      </Td>
                      <Td className="align-middle min-w-0">
                        <TableCellPopover
                          value={row.company_name || ''}
                          emptyLabel="—"
                          popoverTitle="Company"
                          textClassName="font-display font-semibold"
                          minCharsForPopover={0}
                          popoverDisabled={embedded}
                        />
                        {servicePreview ? (
                          <p className="mt-0.5 truncate text-[11px] text-muted xl:hidden" title={serviceText}>
                            {servicePreview}
                          </p>
                        ) : null}
                      </Td>
                      <Td className="hidden xl:table-cell align-middle min-w-0">
                        <TableCellPopover
                          value={serviceText}
                          previewValue={servicePreview}
                          emptyLabel="none"
                          popoverTitle="Services"
                          hoverClassName=""
                          className="w-full hover:bg-transparent"
                          textClassName="text-[13px]"
                          minCharsForPopover={serviceLabels.length > 2 ? 0 : 44}
                          popoverDisabled={embedded}
                        />
                      </Td>
                      <Td className="align-middle min-w-0">
                        <div className="flex max-w-full flex-wrap items-center gap-1">
                          {statusLabels.slice(0, 2).map((status, index) => (
                            <span key={status} className={index > 0 ? 'hidden sm:inline-flex' : 'min-w-0'}>
                              <Pill tone={erpOrderStatusTone(status)} nowrap>
                                {formatErpOrderStatus(status)}
                              </Pill>
                            </span>
                          ))}
                          {statusLabels.length > 2 ? (
                            <Pill tone="neutral" nowrap>
                              + {statusLabels.length - 2} more
                            </Pill>
                          ) : null}
                        </div>
                      </Td>
                      <Td className="erp-orders-list-table__summary hidden lg:table-cell align-middle min-w-0">
                        <OrderSummaryTableCell crmPayload={row.crm_payload_json} />
                      </Td>
                      <Td align="right" className="hidden md:table-cell tabular-nums text-[13px] font-medium text-fg">
                        {volumeDisplay}
                      </Td>
                      <Td className="erp-orders-list-table__dates align-middle min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-[11px] font-medium tabular-nums text-fg sm:text-[12px]">
                            {fmtDate(row.pickup_date)}
                          </span>
                          <ChevronRight
                            size={16}
                            className="shrink-0 text-muted/60 transition-colors group-hover:text-accent md:hidden"
                            aria-hidden
                          />
                        </div>
                      </Td>
                      <Td align="right" className="erp-orders-list-table__action hidden md:table-cell">
                        <ChevronRight size={16} className="text-muted/60 transition-colors group-hover:text-accent" />
                      </Td>
                    </tr>
                  );
                })}
                {!filtered.length ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-sm text-muted">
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
      </div>

      {statusDialogOrder ? (
        <ModalFrame
          onBackdropClick={() => {
            if (!statusPatchSaving) setStatusDialogOrder(null);
          }}
          panelClassName="max-w-md"
        >
          <div className="modal-panel rounded-2xl border border-divider bg-card p-0 shadow-[0_8px_24px_var(--card-shadow)]">
            <div className="border-b border-divider bg-subtle/70 px-6 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-fg">Update status</h2>
                  <p className="mt-1 text-sm text-muted">
                    {statusDialogOrder.source_order_id || `ERP-${statusDialogOrder.id}`} · {statusDialogOrder.company_name}
                  </p>
                  {statusDialogOrder.current_statuses?.serialization ? (
                    <p className="mt-2 text-xs text-muted">
                      Inbound Asset Processing:{' '}
                      <span className="font-semibold text-fg">
                        {formatErpOrderStatus(statusDialogOrder.current_statuses.serialization)}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-muted">Inbound Asset Processing: not set yet</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!statusPatchSaving) setStatusDialogOrder(null);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card hover:text-fg"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="space-y-5 px-6 py-5">
              {statusPatchError ? (
                <div className="rounded-lg bg-rose/10 px-3 py-2 text-sm text-rose">{statusPatchError}</div>
              ) : null}

              <div className="rounded-xl border border-divider bg-subtle/60 p-4">
                <label htmlFor="scheduled-status-select" className="mb-2 block text-sm font-medium text-fg">
                  New status
                </label>
                <ThemedSelect
                  id="scheduled-status-select"
                  wrapperClassName="w-full"
                  className="h-10 text-sm font-medium"
                  value={statusSelectValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    setStatusSelectValue(v === '' ? '' : (v as ErpOrderStatus));
                    setStatusPatchError('');
                  }}
                  disabled={statusPatchSaving}
                >
                  <option value="">Select status</option>
                  {CALENDAR_SERIALIZATION_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </ThemedSelect>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  <span className="font-medium text-fg">Pending Processing</span> moves the order to{' '}
                  <span className="font-medium text-fg">inbound asset processing pending</span> so the order moves into the
                  inbound asset processing queue (and leaves the Dock & Inbound Asset Processing → Scheduled list when it is no longer scheduled-only).
                </p>
              </div>

              <button
                type="button"
                disabled={statusPatchSaving || !statusSelectValue}
                onClick={() => {
                  if (!statusSelectValue) {
                    setStatusPatchError('Select a status.');
                    return;
                  }
                  void applySerializationStatus(statusSelectValue);
                }}
                className="btn-primary w-full py-2.5 text-sm font-semibold shadow-lg shadow-accent/25"
              >
                {statusPatchSaving ? 'Saving…' : 'Save status'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider bg-subtle/40 px-6 py-4">
              <button
                type="button"
                disabled={statusPatchSaving}
                onClick={() => {
                  const id = statusDialogOrder.id;
                  setStatusDialogOrder(null);
                  setSelectedOrderId(id);
                  navigateOrdersHash(id, listRoute);
                }}
                className="btn-secondary text-sm"
              >
                Open full order
              </button>
              <button
                type="button"
                disabled={statusPatchSaving}
                onClick={() => setStatusDialogOrder(null)}
                className="text-sm font-medium text-muted hover:text-fg"
              >
                Cancel
              </button>
            </div>
          </div>
        </ModalFrame>
      ) : null}
    </div>
  );
}
