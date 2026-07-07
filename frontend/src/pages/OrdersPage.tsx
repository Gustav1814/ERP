import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Check, Copy, Download, LayoutGrid, List, Plus, Search, X, Building2, User, Mail, Phone, MapPin, Package, CheckCircle2, Zap, Trash2, Store } from 'lucide-react';
import { type Company, type ErpOrder } from '../data/companies';
import { Card, KpiTile, PageHeader, PageLoader, PaginationBar, Pill, StatusNotice, TableCellPopover, TableShell, Td, Th, ModalFrame, ThemedSelect } from '../components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmDeleteRecord, confirmUpdateRecord } from '@/src/lib/confirmAction';
import { useClientPagination } from '@/src/lib/pagination';
import {
  sortCompaniesNewestFirst,
  sortOrdersByPickupDate,
  sortOrdersNewestFirst,
} from '@/src/lib/sortByRecency';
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
import { erpOrderStatusTone, formatErpOrderStatus, normalizeErpOrderStatus, orderHasCompletedStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';
import {
  filterCurrentStatusesBySelectedServices,
  flattenErpOrderCurrentStatuses,
  normalizeErpOrderCurrentStatuses,
} from '@/src/lib/erpOrderCurrentStatuses';
import {
  isDockSerializationWorkflowNav,
  queuePageDescription,
  queuePageTitle,
  queueStatusFilterForNav,
  serializationWorkflowKpiVariantFromNav,
} from '@/src/lib/queueNav';
import {
  inhousePageTitle,
  inhouseQueueConfigFromNavId,
  inhouseStageLabel,
  inhouseStatusFor,
  isInhouseQueueNavId,
  stagesForService,
} from '@/src/lib/inhouseNav';
import { orderMatchesInhouseQueue } from '@/src/lib/inhouseOrders';
import {
  canCreateOrder,
  canUpdatePageStatus,
  itadServiceNavIdForService,
  ERP_NAV_PERMISSIONS,
  canEditMarketplace,
  canViewMarketplace,
  readStoredPermissions,
} from '@/src/lib/erpPermissions';
import {
  computeVolumeLbsFromOrderPayload,
} from '@/src/lib/orderInventoryVolume';
import {
  buildDockWorkflowMetricsCards,
  buildSerializationWorkflowQueueMetricsCards,
  startOfDay,
} from '@/src/lib/dockWorkflowMetrics';
import { DockWorkflowAnimatedKpiCards } from '@/src/components/dock/DockWorkflowAnimatedKpiCards';
import { PickupCalendar } from '@/src/components/dock/PickupCalendar';
import type { OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import {
  formatOrderDisplayDate,
  isIsoWithinBounds,
  MAX_DATE_DISPLAY,
  MAX_DATE_ISO,
  minDateDisplay,
  minDateIso,
} from '@/src/lib/erpOrderDates';
import { orderPatchFromApiData } from '@/src/lib/orderPatchFromApi';
import { mergeOrderSavedPatch } from '@/src/lib/orderSavedPatchMerge';
import { maybeSyncSerializationHashRoute } from '@/src/lib/serializationRouteSync';
import { cn } from '@/src/lib/utils';
import { OrdersListFiltersPanel, OrdersListFiltersToggle } from '@/src/components/orders/OrdersListFiltersBar';
import {
  applyOrdersListFilters,
  buildOrdersListFilterOptions,
  countActiveOrdersListFilters,
  ordersListFilterOptionsFromCounts,
  EMPTY_ORDERS_LIST_FILTERS,
  type OrdersListFilters,
} from '@/src/lib/ordersListFilters';
import { fetchOrdersList, type OrdersListMeta } from '@/src/lib/ordersListApi';
import {
  marketplaceInventoryRowsFromOrder,
  marketplaceOrderPushMetrics,
  marketplaceRowIsListed,
  marketplaceRowIsPending,
  marketplaceRowIsPushed,
  orderMarketplacePushedAtOrderLevel,
  marketplaceRowIsProcessed,
  marketplaceRowIsReturned,
  marketplaceRowIsSold,
  marketplaceRowSearchBlob,
  marketplaceRowsForStage,
  type MarketplaceInventoryRow,
  type MarketplaceStageRowFilter,
} from '@/src/lib/marketplaceProcessedRows';
import { MarketplaceProcessedRowsTable } from '@/src/components/marketplace/MarketplaceProcessedRowsTable';
import { fetchMarketplaceReturnsRows, dispatchMarketplaceReturnsTodayCount } from '@/src/lib/marketplaceReturnsRowsApi';
import { fetchMarketplacePendingOrders, type MarketplacePendingOrder } from '@/src/lib/marketplacePendingOrdersApi';
import { fetchAllMarketplaceProcessedRows, fetchMarketplaceProcessedRows } from '@/src/lib/marketplaceProcessedRowsApi';
import {
  marketplaceListedTypeOptions,
  marketplaceListedTypeTabCounts as countMarketplaceListedTypeTabs,
  marketplaceRowMatchesListedTypeTab,
} from '@/src/lib/marketplaceListedType';

type OrderRow = ErpOrder & {
  company_name: string;
  project_manager?: string;
  panelCompany: Company;
  crm_payload_json?: Record<string, unknown> | null;
};

export type MarketplaceStage = 'pending-processing' | 'processed' | 'listed' | 'sold' | 'returns' | 'lost';

function orderIdsMatch(left: unknown, right: unknown): boolean {
  const a = Number(left);
  const b = Number(right);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && a === b;
}

function buildOrderRow(order: any, company: any): OrderRow {
  const panelCompany = toPanelCompany(company);
  const serviceLabels = stripEquipmentOnlyServiceLabel(
    normalizeManualServices(order?.crm_payload_json ?? null),
    String(order?.type_of_equipment ?? ''),
  );
  const currentStatuses = filterCurrentStatusesBySelectedServices(
    normalizeErpOrderCurrentStatuses(order?.current_statuses, order?.statuses ?? order?.status),
    serviceLabels,
    order?.crm_payload_json ?? null,
  );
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
    marketplace_pushed_at:
      order?.marketplace_pushed_at != null ? String(order.marketplace_pushed_at) : null,
    updated_at: order?.updated_at != null ? String(order.updated_at) : undefined,
    services: serviceLabels,
    attachments: order?.attachments_json ?? [],
    lead_images_json: Array.isArray(order?.lead_images_json) ? order.lead_images_json : [],
    detail_rows: order?.detail_rows ?? [],
  };
}

function applyOrderSavedPatch(order: OrderRow, orderId: number, patch: OrderSavedPatch): OrderRow {
  if (!orderIdsMatch(order.id, orderId)) return order;
  return {
    ...order,
    ...(patch.current_statuses !== undefined && {
      current_statuses: normalizeErpOrderCurrentStatuses(patch.current_statuses, patch.statuses ?? patch.status ?? order.status),
    }),
    ...(patch.statuses !== undefined && { statuses: patch.statuses }),
    ...(patch.status !== undefined && { status: patch.status }),
    ...(patch.pickup_address_id !== undefined && { pickup_address_id: patch.pickup_address_id }),
    ...(patch.pickup_date !== undefined && {
      pickup_date: patch.pickup_date != null ? patch.pickup_date : '',
    }),
    ...(patch.pickup_inbound_source !== undefined && { pickup_inbound_source: patch.pickup_inbound_source }),
    ...(patch.pickup_inbound_count !== undefined && { pickup_inbound_count: patch.pickup_inbound_count }),
    ...(patch.pickup_total_weight_lbs !== undefined && { pickup_total_weight_lbs: patch.pickup_total_weight_lbs }),
    ...(patch.pickup_photos_json !== undefined && {
      pickup_photos_json: (patch.pickup_photos_json ?? []) as OrderRow['pickup_photos_json'],
    }),
    ...(patch.lead_images_json !== undefined && {
      lead_images_json: (patch.lead_images_json ?? []) as OrderRow['lead_images_json'],
    }),
    ...(patch.message !== undefined && { message: patch.message ?? '' }),
    ...(patch.crm_payload_json !== undefined && {
      crm_payload_json: patch.crm_payload_json,
      services: stripEquipmentOnlyServiceLabel(
        normalizeManualServices(patch.crm_payload_json),
        String(order.type_of_equipment ?? ''),
      ),
    }),
    ...(patch.marketplace_pushed_at !== undefined && {
      marketplace_pushed_at: patch.marketplace_pushed_at,
    }),
  };
}

function mergeMarketplacePushedIntoCompanies(
  companies: Company[],
  orderId: number,
  pushedAt: string | null,
): Company[] {
  return companies.map((company) => ({
    ...company,
    orders: company.orders.map((order) =>
      orderIdsMatch(order.id, orderId) ? { ...order, marketplace_pushed_at: pushedAt } : order,
    ),
  }));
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
    orders: [],
  };
}

const statusTone = (s: ErpOrder['status']) => {
  if (s.endsWith('_completed')) return 'emerald' as const;
  if (s.endsWith('_in_progress')) return 'sky' as const;
  if (s.endsWith('_pending')) return 'amber' as const;
  if (s === 'scheduled') return 'accent' as const;
  return 'neutral' as const;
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

/** Completed date is stored as `inventory_detail.delivered_date` on `crm_payload_json` (same as order detail "Completed date"). */
function completedDateFromPayload(crm: Record<string, unknown> | null | undefined): string {
  const inv = (crm?.inventory_detail ?? {}) as Record<string, unknown>;
  const raw = inv?.delivered_date;
  if (raw == null || raw === '') return '';
  return String(raw).trim();
}

function marketplacePkStatusesFromOrder(order: OrderRow): string[] {
  const statuses: string[] = [];
  const inventoryDetail = (order.crm_payload_json?.inventory_detail ?? {}) as Record<string, unknown>;
  const pushStatus = (value: unknown) => {
    const status = String(value ?? '').trim();
    if (status) statuses.push(status);
  };

  pushStatus((inventoryDetail.summary as Record<string, unknown> | undefined)?.pk_status);

  const devices = Array.isArray(inventoryDetail.devices) ? inventoryDetail.devices : [];
  for (const device of devices) {
    if (!device || typeof device !== 'object' || Array.isArray(device)) continue;
    pushStatus(((device as Record<string, unknown>).summary as Record<string, unknown> | undefined)?.pk_status);
  }

  const detailRows = Array.isArray(order.detail_rows) ? order.detail_rows : [];
  for (const detail of detailRows) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) continue;
    pushStatus((detail as Record<string, unknown>).pk_status);
  }

  return [...new Set(statuses)];
}

function marketplaceStageForOrder(order: OrderRow): MarketplaceStage | null {
  // Stage is driven purely by row-level marketplace stamps; order-level
  // marketplace_pushed_at alone never puts rows on Marketplace.
  const inventoryRows = marketplaceInventoryRowsFromOrder(order);
  const onMarketplace = inventoryRows.some(
    (row) =>
      marketplaceRowIsPushed(row.summary) ||
      marketplaceRowIsProcessed(row.summary) ||
      marketplaceRowIsListed(row.summary) ||
      marketplaceRowIsSold(row.summary),
  );
  if (!onMarketplace) return null;

  // Order stays in Pending Processing while any pushed row is still unprocessed.
  if (inventoryRows.some((row) => marketplaceRowIsPending(row.summary))) {
    return 'pending-processing';
  }

  const hasActiveProcessed = inventoryRows.some(
    (row) =>
      marketplaceRowIsProcessed(row.summary) &&
      !marketplaceRowIsListed(row.summary) &&
      !marketplaceRowIsSold(row.summary),
  );
  if (hasActiveProcessed) return 'processed';

  if (inventoryRows.some((row) => marketplaceRowIsListed(row.summary))) return 'listed';

  if (inventoryRows.some((row) => marketplaceRowIsSold(row.summary))) return 'sold';

  return 'processed';
}

function marketplaceStageLabel(stage: MarketplaceStage | undefined): string {
  if (stage === 'returns') return 'Returns';
  if (stage === 'lost') return 'Lost';
  if (stage === 'sold') return 'Sold';
  if (stage === 'listed') return 'Listed';
  if (stage === 'processed') return 'Processed';
  return 'Pending Processing';
}

function orderInventoryTableDeviceCount(order: OrderRow): number {
  const inventoryDetail = (order.crm_payload_json?.inventory_detail ?? {}) as Record<string, unknown>;
  const simpleRows = Array.isArray(inventoryDetail.simple_summary) ? inventoryDetail.simple_summary : [];
  if (simpleRows.length > 0) {
    return simpleRows.reduce((total, row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return total;
      const count = Number.parseInt(String((row as Record<string, unknown>).count ?? ''), 10);
      return total + (Number.isFinite(count) && count > 0 ? count : 0);
    }, 0);
  }

  const devices = Array.isArray(inventoryDetail.devices) ? inventoryDetail.devices : [];
  if (devices.length > 0) {
    return devices.reduce((total, row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return total;
      const device = row as Record<string, unknown>;
      const summaries = Array.isArray(device.summaries) ? device.summaries : [];
      if (summaries.length > 0) {
        return total + summaries.filter((summary) => summary && typeof summary === 'object' && !Array.isArray(summary)).length;
      }
      const summary = device.summary && typeof device.summary === 'object' && !Array.isArray(device.summary)
        ? (device.summary as Record<string, unknown>)
        : {};
      const hasTableSignal = String(device.inventory_type ?? summary.device_type ?? summary.order_id ?? summary.serial_number ?? '').trim() !== '';
      if (!hasTableSignal) return total;
      const legacyCount = Number.parseInt(String(device.inventory_number ?? ''), 10);
      return total + (devices.length === 1 && Number.isFinite(legacyCount) && legacyCount > 1 ? legacyCount : 1);
    }, 0);
  }

  const summary = inventoryDetail.summary && typeof inventoryDetail.summary === 'object' && !Array.isArray(inventoryDetail.summary)
    ? (inventoryDetail.summary as Record<string, unknown>)
    : {};
  return String(summary.device_type ?? summary.order_id ?? summary.serial_number ?? '').trim() !== '' ? 1 : 0;
}

const CALENDAR_SERIALIZATION_STATUS_OPTIONS: Array<{
  label: string;
  value: ErpOrderStatus;
}> = [
  { label: 'Pending Processing', value: 'serialization_pending' },
  { label: 'Sorting In Progress', value: 'serialization_in_progress' },
  { label: 'Sorting Complete - Move to Serialization', value: 'serialization_completed' },
];

type SerializationViewMode = 'table' | 'calendar';

/** Pending / in-progress / completed serialization queues use table only (no calendar). */
function isSerializationTableOnlyQueue(navId: string | undefined): boolean {
  return navId === 'dock-serialization-pending' || navId === 'dock-serialization-in-progress' || navId === 'dock-serialization-completed';
}

function isTableOnlyQueue(navId: string | undefined): boolean {
  return isSerializationTableOnlyQueue(navId) || isInhouseQueueNavId(navId);
}

function isQueueWorkflowNav(navId: string | undefined): boolean {
  return !!navId && (isDockSerializationWorkflowNav(navId) || isInhouseQueueNavId(navId));
}

/** `#/orders/123` or `#/dock-scheduled/123` → detail id; list routes → null. */
function parseOrdersDetailIdFromHash(listRoute = 'orders'): number | null {
  if (typeof window === 'undefined') return null;
  const normalized = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const pathOnly = normalized.split('?')[0]?.split('#')[0] ?? normalized;
  const detailMatch = new RegExp(`^${listRoute}/(\\d+)$`).exec(pathOnly);
  if (detailMatch) {
    const id = Number.parseInt(detailMatch[1], 10);
    return Number.isFinite(id) && id > 0 ? id : null;
  }
  if (listRoute !== 'orders') return null;
  const ordersMatch = /^orders\/(\d+)$/.exec(pathOnly);
  if (!ordersMatch) return null;
  const id = Number.parseInt(ordersMatch[1], 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function navigateOrdersHash(orderId: number | null, listRoute = 'orders') {
  if (typeof window === 'undefined') return;
  const next = orderId != null ? `#/${listRoute}/${orderId}` : `#/${listRoute}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

type OrdersPageProps = {
  queueNavId?: string;
  showDeleteColumn?: boolean;
  /** When true, omit page title row (used inside Serialization hub). */
  embedded?: boolean;
  /** Hash prefix for order detail routes (e.g. `serialization/pending`). Defaults to `queueNavId` or `orders`. */
  hashListRoute?: string;
  /** Rendered directly under KPI / metrics cards (e.g. serialization stage pills). */
  afterDockMetrics?: ReactNode;
  /** Marketplace hub: only pushed orders, read-only inventory summary detail. */
  marketplaceMode?: boolean;
  /** Marketplace sub-page. Pending = pushed rows awaiting processing; processed = rows with marketplace_processed_at; listed = orders whose pushed rows are all listing PK statuses. */
  marketplaceStage?: MarketplaceStage;
};

export default function OrdersPage({
  queueNavId,
  showDeleteColumn = false,
  embedded = false,
  hashListRoute: hashListRouteProp,
  afterDockMetrics,
  marketplaceMode = false,
  marketplaceStage = 'pending-processing',
}: OrdersPageProps = {}) {
  const confirmAction = useConfirmAction();
  const listRoute = marketplaceMode ? (hashListRouteProp ?? `marketplace/${marketplaceStage}`) : (hashListRouteProp ?? queueNavId ?? 'orders');
  const inhouseQueue = inhouseQueueConfigFromNavId(queueNavId);
  const isCompletedInhouseQueue = inhouseQueue?.stage === 'completed';
  const isSerializationInhouseQueue = inhouseQueue?.service === 'itad_serialization';
  const skipStatusDialog = isCompletedInhouseQueue || isSerializationInhouseQueue;
  const statusUpdateNavId = inhouseQueue
    ? itadServiceNavIdForService(inhouseQueue.service)
    : (queueNavId ?? null);
  const canUpdateActiveStatus = statusUpdateNavId
    ? canUpdatePageStatus(readStoredPermissions(), statusUpdateNavId)
    : true;
  const canCreateNewOrder = canCreateOrder(readStoredPermissions());
  // When the user lacks update-status permission for this queue, fall back to view-only (open full order).
  const effectiveSkipStatusDialog = skipStatusDialog || !canUpdateActiveStatus;
  const queueStatusFilter = inhouseQueue ? null : queueNavId ? queueStatusFilterForNav(queueNavId) : null;
  const isMainOrdersList = !queueNavId && !marketplaceMode;
  const queueDisplayTitle = marketplaceMode
    ? marketplaceStageLabel(marketplaceStage)
    : inhouseQueue
      ? inhousePageTitle(inhouseQueue.service, inhouseQueue.stage)
      : queueNavId
        ? queuePageTitle(queueNavId)
        : 'Orders';
  const { companies, setCompanies, refreshCompanies, companiesLoaded } = useCompaniesSync();
  const {
    inventoryWeightByType,
    serviceNames: serviceCatalogOrder,
    marketplacePkStatusNames,
    marketplaceListingStatusNames,
    marketplaceListedTypeNames,
  } = useCrmSharedData();
  const rows = useMemo(() => {
    return sortOrdersByPickupDate(
      companies.flatMap((company: any) => {
        return (company.orders ?? []).map((order: any) => buildOrderRow(order, company));
      }),
    );
  }, [companies]);

  const [search, setSearch] = useState('');
  const [ordersListFilters, setOrdersListFilters] = useState<OrdersListFilters>(EMPTY_ORDERS_LIST_FILTERS);
  const [ordersFiltersExpanded, setOrdersFiltersExpanded] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(() => parseOrdersDetailIdFromHash(listRoute));
  const [fetchedOrder, setFetchedOrder] = useState<OrderRow | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [companyMode, setCompanyMode] = useState<'existing' | 'new'>('existing');
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | ''>('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newCompany, setNewCompany] = useState({
    name: '',
    primary_contact_name: '',
    primary_email: '',
    primary_phone: '',
  });
  const [orderForm, setOrderForm] = useState({
    title: '',
    type_of_equipment: '',
    quantity: '',
    pickup_date: '',
    source_order_id: '',
  });
  const [serializationViewMode, setSerializationViewMode] = useState<SerializationViewMode>(() =>
    isTableOnlyQueue(queueNavId) ? 'table' : 'calendar',
  );
  const [serializationCalendarMonth, setSerializationCalendarMonth] = useState(() => startOfDay(new Date()));
  const serializationStatusSelectId = useId();
  const [statusDialogOrder, setStatusDialogOrder] = useState<OrderRow | null>(null);
  const [statusSelectValue, setStatusSelectValue] = useState<ErpOrderStatus | ''>('');
  const [statusPatchSaving, setStatusPatchSaving] = useState(false);
  const [statusPatchError, setStatusPatchError] = useState('');
  const [deletingOrderId, setDeletingOrderId] = useState<number | null>(null);
  const [pushingMarketplaceOrderId, setPushingMarketplaceOrderId] = useState<number | null>(null);
  const [marketplacePushError, setMarketplacePushError] = useState('');
  const [marketplaceListedTypeTab, setMarketplaceListedTypeTab] = useState<string>('all');
  const [returnsRows, setReturnsRows] = useState<MarketplaceInventoryRow[]>([]);
  const [returnsRowsLoading, setReturnsRowsLoading] = useState(false);
  const [returnsRowsHydrated, setReturnsRowsHydrated] = useState(false);
  const [returnsRowsPage, setReturnsRowsPage] = useState(1);
  const [returnsRowsPageSize, setReturnsRowsPageSize] = useState(25);
  const [returnsRowsTotal, setReturnsRowsTotal] = useState(0);
  const [returnsReturnedToday, setReturnsReturnedToday] = useState(0);
  const [returnsUniqueOrders, setReturnsUniqueOrders] = useState(0);
  const [pendingOrders, setPendingOrders] = useState<MarketplacePendingOrder[]>([]);
  const [pendingOrdersHydrated, setPendingOrdersHydrated] = useState(false);
  const [pendingOrdersPage, setPendingOrdersPage] = useState(1);
  const [pendingOrdersPageSize, setPendingOrdersPageSize] = useState(50);
  const [pendingOrdersTotal, setPendingOrdersTotal] = useState(0);
  const [mainOrdersRows, setMainOrdersRows] = useState<OrderRow[]>([]);
  const [mainOrdersHydrated, setMainOrdersHydrated] = useState(false);
  const [mainOrdersLoading, setMainOrdersLoading] = useState(false);
  const [mainOrdersPage, setMainOrdersPage] = useState(1);
  const [mainOrdersPageSize, setMainOrdersPageSize] = useState(50);
  const [mainOrdersTotal, setMainOrdersTotal] = useState(0);
  const [mainOrdersMeta, setMainOrdersMeta] = useState<OrdersListMeta['totals']>({
    total: 0,
    completed: 0,
    new_24h: 0,
  });
  const [mainOrdersFilterCounts, setMainOrdersFilterCounts] = useState<
    OrdersListMeta['filter_option_counts']
  >({ statuses: {}, companies: {}, services: {} });
  const [mainOrdersReloadTick, setMainOrdersReloadTick] = useState(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [companyOptionsLoaded, setCompanyOptionsLoaded] = useState(false);
  const [serverProcessedRows, setServerProcessedRows] = useState<MarketplaceInventoryRow[]>([]);
  const [serverProcessedLoading, setServerProcessedLoading] = useState(false);
  const [serverProcessedHydrated, setServerProcessedHydrated] = useState(false);
  const [serverProcessedPage, setServerProcessedPage] = useState(1);
  const [serverProcessedPageSize, setServerProcessedPageSize] = useState(50);
  const [serverProcessedTotal, setServerProcessedTotal] = useState(0);
  const [serverProcessedRefreshTick, setServerProcessedRefreshTick] = useState(0);
  const [serverProcessedStageTotal, setServerProcessedStageTotal] = useState(0);
  const [serverProcessedUniqueOrders, setServerProcessedUniqueOrders] = useState(0);
  const [serverProcessedTabCounts, setServerProcessedTabCounts] = useState<{
    all: number;
    byType: Record<string, number>;
  }>({ all: 0, byType: {} });
  const showMarketplaceRowTable =
    marketplaceMode &&
    (marketplaceStage === 'processed' ||
      marketplaceStage === 'listed' ||
      marketplaceStage === 'sold' ||
      marketplaceStage === 'returns' ||
      marketplaceStage === 'lost') &&
    selectedOrderId == null;
  const storedPermissions = readStoredPermissions();
  const canViewMarketplacePages = canViewMarketplace(storedPermissions);
  const canEditMarketplaceProcessedFields = canEditMarketplace(storedPermissions);

  const softDeleteOrder = async (orderId: number) => {
    const row = rows.find((r) => r.id === orderId);
    if (
      !(await confirmAction(
        confirmDeleteRecord(
          `order ${row?.source_order_id || `#${orderId}`}`,
          'This can be restored from the database.',
        ),
      ))
    ) {
      return;
    }
    setDeletingOrderId(orderId);
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${orderId}`, {
        method: 'DELETE',
        headers: { 'Accept': 'application/json' },
      });
      if (res.ok) {
        if (useMainOrdersApi) {
          setMainOrdersReloadTick((tick) => tick + 1);
        } else {
          refreshCompanies();
        }
      }
    } finally {
      setDeletingOrderId(null);
    }
  };

  useEffect(() => {
    if (isTableOnlyQueue(queueNavId)) {
      setSerializationViewMode('table');
    }
  }, [queueNavId]);

  useEffect(() => {
    const syncFromHash = () => setSelectedOrderId(parseOrdersDetailIdFromHash(listRoute));
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [listRoute]);

  const queueRows = useMemo(() => {
    if (marketplaceMode) {
      if (marketplaceStage === 'returns') {
        return rows.filter((r) =>
          marketplaceInventoryRowsFromOrder(r).some((row) => marketplaceRowIsReturned(row.summary)),
        );
      }
      return rows.filter((r) => marketplaceStageForOrder(r) === marketplaceStage);
    }
    if (inhouseQueue) {
      return rows.filter((r) => orderMatchesInhouseQueue(r, inhouseQueue.service, inhouseQueue.stage));
    }
    if (!queueStatusFilter) return rows;
    return rows.filter((r) => {
      const statusLabels = r.statuses?.length ? r.statuses : [r.status];
      return statusLabels.includes(queueStatusFilter);
    });
  }, [rows, queueStatusFilter, inhouseQueue, marketplaceMode, marketplaceStage]);

  const pushOrderToMarketplace = async (orderId: number) => {
    setPushingMarketplaceOrderId(orderId);
    setMarketplacePushError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${orderId}/push-marketplace`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((json as { message?: string }).message || `Push failed (${res.status})`);
      }
      const patch = orderPatchFromApiData((json as { data?: unknown }).data);
      const pushedAt = patch.marketplace_pushed_at ?? new Date().toISOString();
      setFetchedOrder((prev) =>
        prev && orderIdsMatch(prev.id, orderId)
          ? applyOrderSavedPatch(prev, orderId, { marketplace_pushed_at: pushedAt })
          : prev,
      );
      setCompanies((prev) => mergeMarketplacePushedIntoCompanies(prev, orderId, pushedAt));
    } catch (err: unknown) {
      setMarketplacePushError(err instanceof Error ? err.message : 'Unable to push to Marketplace.');
    } finally {
      setPushingMarketplaceOrderId(null);
    }
  };

  const ordersListFilterOptions = useMemo(
    () =>
      isMainOrdersList
        ? ordersListFilterOptionsFromCounts(mainOrdersFilterCounts)
        : null,
    [isMainOrdersList, mainOrdersFilterCounts],
  );

  useEffect(() => {
    setMarketplaceListedTypeTab('all');
    setReturnsRowsPage(1);
  }, [marketplaceStage, search]);

  useEffect(() => {
    if (marketplaceStage !== 'returns' || !showMarketplaceRowTable) {
      setReturnsRowsHydrated(false);
      return;
    }

    let cancelled = false;
    setReturnsRowsLoading(true);

    void fetchMarketplaceReturnsRows({
      page: returnsRowsPage,
      perPage: returnsRowsPageSize,
      search,
    })
      .then(({ rows: nextRows, meta }) => {
        if (cancelled) return;
        setReturnsRows(nextRows);
        setReturnsRowsTotal(meta?.total ?? nextRows.length);
        setReturnsReturnedToday(meta?.returned_today ?? 0);
        setReturnsUniqueOrders(meta?.unique_orders ?? 0);
        dispatchMarketplaceReturnsTodayCount(meta?.returned_today ?? 0);
      })
      .catch(() => {
        if (!cancelled) {
          setReturnsRows([]);
          setReturnsRowsTotal(0);
          setReturnsReturnedToday(0);
          setReturnsUniqueOrders(0);
          dispatchMarketplaceReturnsTodayCount(0);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setReturnsRowsLoading(false);
          setReturnsRowsHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [marketplaceStage, showMarketplaceRowTable, returnsRowsPage, returnsRowsPageSize, search]);

  const useMainOrdersApi = isMainOrdersList && selectedOrderId == null;

  useEffect(() => {
    setMainOrdersPage(1);
  }, [search, ordersListFilters]);

  useEffect(() => {
    if (!useMainOrdersApi) {
      return;
    }
    let cancelled = false;
    setMainOrdersLoading(true);
    void fetchOrdersList({
      page: mainOrdersPage,
      perPage: mainOrdersPageSize,
      search,
      filters: ordersListFilters,
    })
      .then(({ orders, meta }) => {
        if (cancelled) return;
        setMainOrdersRows(
          orders.map((order: any) => buildOrderRow(order, order?.company ?? {})),
        );
        setMainOrdersTotal(meta.total);
        setMainOrdersMeta(meta.totals);
        setMainOrdersFilterCounts(meta.filter_option_counts);
      })
      .catch(() => {
        if (cancelled) return;
        setMainOrdersRows([]);
        setMainOrdersTotal(0);
      })
      .finally(() => {
        if (cancelled) return;
        setMainOrdersLoading(false);
        setMainOrdersHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [
    useMainOrdersApi,
    mainOrdersPage,
    mainOrdersPageSize,
    search,
    ordersListFilters,
    mainOrdersReloadTick,
  ]);

  useEffect(() => {
    if (!isCreateModalOpen || !useMainOrdersApi || companyOptionsLoaded) {
      return;
    }
    let cancelled = false;
    void fetchJson('/api/v1/crm/companies/options')
      .then((json) => {
        if (cancelled) return;
        const data = Array.isArray(json?.data) ? json.data : [];
        setCompanyOptions(
          data.map((row: any) => ({ id: Number(row?.id), name: String(row?.name ?? '') })),
        );
        setCompanyOptionsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setCompanyOptionsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isCreateModalOpen, useMainOrdersApi, companyOptionsLoaded]);

  const createCompanyOptions = useMainOrdersApi
    ? companyOptions
    : companies.map((c) => ({ id: c.id, name: c.name }));

  const usePendingOrdersApi = marketplaceMode && marketplaceStage === 'pending-processing' && selectedOrderId == null;

  useEffect(() => {
    if (!usePendingOrdersApi) {
      setPendingOrdersHydrated(false);
      return;
    }
    let cancelled = false;
    void fetchMarketplacePendingOrders({
      page: pendingOrdersPage,
      perPage: pendingOrdersPageSize,
      search,
    })
      .then(({ orders: nextOrders, meta }) => {
        if (cancelled) return;
        setPendingOrders(nextOrders);
        setPendingOrdersTotal(meta.total);
      })
      .catch(() => {
        if (!cancelled) {
          setPendingOrders([]);
          setPendingOrdersTotal(0);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPendingOrdersHydrated(true);
        }
      });
    return () => { cancelled = true; };
  }, [usePendingOrdersApi, pendingOrdersPage, pendingOrdersPageSize, search]);

  const useServerProcessedApi =
    showMarketplaceRowTable &&
    (marketplaceStage === 'processed' ||
      marketplaceStage === 'listed' ||
      marketplaceStage === 'sold' ||
      marketplaceStage === 'lost');

  useEffect(() => {
    if (!useServerProcessedApi) {
      setServerProcessedHydrated(false);
      return;
    }
    let cancelled = false;
    setServerProcessedLoading(true);
    void fetchMarketplaceProcessedRows({
      stage: marketplaceStage as 'processed' | 'listed' | 'sold' | 'lost',
      page: serverProcessedPage,
      perPage: serverProcessedPageSize,
      search,
      listedType: marketplaceListedTypeTab !== 'all' ? marketplaceListedTypeTab : undefined,
    })
      .then(({ rows: nextRows, meta }) => {
        if (cancelled) return;
        setServerProcessedRows(nextRows);
        setServerProcessedTotal(meta.total);
        setServerProcessedStageTotal(meta.stage_total ?? meta.total);
        setServerProcessedUniqueOrders(meta.unique_orders ?? 0);
        const byType = meta.tab_counts?.by_type ?? {};
        setServerProcessedTabCounts({
          all: meta.tab_counts?.all ?? meta.stage_total ?? meta.total,
          byType,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setServerProcessedRows([]);
          setServerProcessedTotal(0);
          setServerProcessedStageTotal(0);
          setServerProcessedUniqueOrders(0);
          setServerProcessedTabCounts({ all: 0, byType: {} });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setServerProcessedLoading(false);
          setServerProcessedHydrated(true);
        }
      });
    return () => { cancelled = true; };
  }, [
    useServerProcessedApi,
    marketplaceStage,
    serverProcessedPage,
    serverProcessedPageSize,
    search,
    marketplaceListedTypeTab,
    serverProcessedRefreshTick,
  ]);

  useEffect(() => {
    setPendingOrdersPage(1);
  }, [search, usePendingOrdersApi]);

  useEffect(() => {
    setServerProcessedPage(1);
  }, [marketplaceStage, search, marketplaceListedTypeTab]);

  const marketplaceStageRows = useMemo(() => {
    if (!showMarketplaceRowTable || marketplaceStage === 'returns' || marketplaceStage === 'lost') return [];
    if (useServerProcessedApi) return [];
    return marketplaceRowsForStage(rows, marketplaceStage as MarketplaceStageRowFilter);
  }, [rows, showMarketplaceRowTable, marketplaceStage, useServerProcessedApi]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const scopeRows =
      isMainOrdersList
        ? applyOrdersListFilters(queueRows, ordersListFilters, serviceCatalogOrder)
        : queueRows;
    return scopeRows.filter((r) => {
      if (!q) return true;
      const companyName = String(r.company_name ?? '').toLowerCase();
      const sourceOrderId = String(r.source_order_id ?? '').toLowerCase();
      return companyName.includes(q) || sourceOrderId.includes(q);
    });
  }, [search, queueRows, isMainOrdersList, ordersListFilters, serviceCatalogOrder]);

  const searchedMarketplaceStageRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return marketplaceStageRows;
    return marketplaceStageRows.filter((row) => marketplaceRowSearchBlob(row).includes(q));
  }, [marketplaceStageRows, search]);

  const marketplaceListedTypeTabCounts = useMemo(() => {
    if (marketplaceStage !== 'listed' && marketplaceStage !== 'sold') {
      return { all: 0, byType: {} as Record<string, number> };
    }
    if (useServerProcessedApi) {
      const byType: Record<string, number> = {};
      for (const option of marketplaceListedTypeOptions(marketplaceListedTypeNames)) {
        byType[option] = serverProcessedTabCounts.byType[option] ?? 0;
      }
      return { all: serverProcessedTabCounts.all, byType };
    }
    return countMarketplaceListedTypeTabs(searchedMarketplaceStageRows, marketplaceListedTypeNames);
  }, [
    marketplaceStage,
    marketplaceListedTypeNames,
    searchedMarketplaceStageRows,
    useServerProcessedApi,
    serverProcessedTabCounts,
  ]);

  const filteredMarketplaceStageRows = useMemo(() => {
    if (marketplaceStage !== 'listed' && marketplaceStage !== 'sold') {
      return searchedMarketplaceStageRows;
    }
    if (marketplaceListedTypeTab === 'all') {
      return searchedMarketplaceStageRows;
    }
    return searchedMarketplaceStageRows.filter((row) =>
      marketplaceRowMatchesListedTypeTab(row.summary, marketplaceListedTypeTab, marketplaceListedTypeNames),
    );
  }, [
    marketplaceListedTypeNames,
    marketplaceListedTypeTab,
    marketplaceStage,
    searchedMarketplaceStageRows,
  ]);

  const resolveProcessedExportRows = useCallback(async (): Promise<MarketplaceInventoryRow[]> => {
    if (useServerProcessedApi) {
      return fetchAllMarketplaceProcessedRows({
        stage: marketplaceStage === 'listed' ? 'listed' : 'processed',
        search: search.trim() || undefined,
        listedType:
          marketplaceStage === 'listed' && marketplaceListedTypeTab !== 'all'
            ? marketplaceListedTypeTab
            : undefined,
      });
    }
    return filteredMarketplaceStageRows;
  }, [
    filteredMarketplaceStageRows,
    marketplaceListedTypeTab,
    marketplaceStage,
    search,
    useServerProcessedApi,
  ]);

  const dockMetricsCards = useMemo(() => {
    if (!queueNavId) return null;
    const wfVariant = serializationWorkflowKpiVariantFromNav(queueNavId);
    if (wfVariant) {
      return buildSerializationWorkflowQueueMetricsCards(queueRows, {
        monthFocus: serializationViewMode === 'calendar' ? serializationCalendarMonth : undefined,
        totalLabel: queueDisplayTitle,
        variant: wfVariant,
      });
    }
    return buildDockWorkflowMetricsCards(queueRows, { totalLabel: queueDisplayTitle });
  }, [queueNavId, queueRows, serializationViewMode, serializationCalendarMonth, queueDisplayTitle]);

  const totalsScopeRows = marketplaceMode || queueStatusFilter ? queueRows : rows;

  const {
    page: ordersPageLocal,
    setPage: setOrdersPageLocal,
    pageSize: ordersPageSizeLocal,
    setPageSize: setOrdersPageSizeLocal,
    totalItems: ordersTotalLocal,
    pagedItems: pagedOrdersLocal,
  } = useClientPagination(filtered, [search, queueStatusFilter, ordersListFilters]);

  const pendingOrderRows = useMemo(() => {
    if (!usePendingOrdersApi) return [];
    return pendingOrders.map((po) => ({
      id: po.id,
      source_order_id: po.source_order_id,
      company_id: po.company_id,
      company_name: po.company_name,
      marketplace_pushed_at: po.order_pushed_at,
      created_at: po.created_at,
      crm_payload_json: null,
      statuses: [],
      status: '',
      quantity: po.total_rows,
      type_of_equipment: '',
      summary_rows: [],
      _pendingApiMetrics: {
        totalRows: po.total_rows,
        pushedRows: po.pushed_rows,
        pendingRows: po.pending_rows,
        pushedTodayRows: po.today_pushed_rows,
        unlistedRows: po.unlisted_rows ?? 0,
      },
    })) as any[];
  }, [usePendingOrdersApi, pendingOrders]);

  const pagedOrders = useMainOrdersApi
    ? mainOrdersRows
    : usePendingOrdersApi
      ? pendingOrderRows
      : pagedOrdersLocal;
  const ordersPage = useMainOrdersApi
    ? mainOrdersPage
    : usePendingOrdersApi
      ? pendingOrdersPage
      : ordersPageLocal;
  const setOrdersPage = useMainOrdersApi
    ? setMainOrdersPage
    : usePendingOrdersApi
      ? setPendingOrdersPage
      : setOrdersPageLocal;
  const ordersPageSize = useMainOrdersApi
    ? mainOrdersPageSize
    : usePendingOrdersApi
      ? pendingOrdersPageSize
      : ordersPageSizeLocal;
  const setOrdersPageSize = useMainOrdersApi
    ? setMainOrdersPageSize
    : usePendingOrdersApi
      ? setPendingOrdersPageSize
      : setOrdersPageSizeLocal;
  const ordersTotal = useMainOrdersApi
    ? mainOrdersTotal
    : usePendingOrdersApi
      ? pendingOrdersTotal
      : ordersTotalLocal;

  const {
    page: processedRowsPage,
    setPage: setProcessedRowsPage,
    pageSize: processedRowsPageSize,
    setPageSize: setProcessedRowsPageSize,
    totalItems: processedRowsTotal,
    pagedItems: pagedMarketplaceStageRows,
  } = useClientPagination(filteredMarketplaceStageRows, [
    search,
    marketplaceStageRows.length,
    marketplaceListedTypeTab,
  ]);

  const handleMarketplaceRowSaved = (
    orderId: number,
    patch: OrderSavedPatch,
    apiData?: Record<string, unknown>,
  ) => {
    if (marketplaceStage === 'returns' && apiData?.returns_return_to_processed) {
      const rowKey = typeof apiData.returns_row_key === 'string' ? apiData.returns_row_key : '';
      setReturnsRows((prev) =>
        prev.filter((row) => (rowKey ? row.key !== rowKey : true)),
      );
      setReturnsRowsTotal((prev) => Math.max(0, prev - 1));
      setServerProcessedRefreshTick((prev) => prev + 1);
      return;
    }
    if (marketplaceStage === 'returns' && apiData?.returns_summary && typeof apiData.returns_summary === 'object') {
      const rowKey = typeof apiData.returns_row_key === 'string' ? apiData.returns_row_key : '';
      const summaryPatch = apiData.returns_summary as Record<string, unknown>;
      setReturnsRows((prev) =>
        prev.map((row) => {
          if (rowKey && row.key !== rowKey) return row;
          if (!rowKey && !orderIdsMatch(row.order.id, orderId)) return row;
          return {
            ...row,
            inventoryType: String(summaryPatch.device_type ?? row.inventoryType),
            summary: { ...row.summary, ...summaryPatch },
          };
        }),
      );
    }
    if (useServerProcessedApi) {
      // Server-backed rows are not derived from companies cache; refresh after row updates.
      setServerProcessedRefreshTick((prev) => prev + 1);
    }
    setFetchedOrder((prev) => (prev ? applyOrderSavedPatch(prev, orderId, patch) : prev));
    setCompanies((prev) => {
      const company = prev.find((c) => c.orders.some((order) => orderIdsMatch(order.id, orderId)));
      const companyPayload = (
        (apiData?.company && typeof apiData.company === 'object' ? apiData.company : company) ?? {}
      ) as Record<string, unknown>;
      if (apiData && typeof apiData === 'object') {
        return mergeOrderIntoCompanies(prev, apiData, companyPayload);
      }
      if (!company) return prev;
      return sortCompaniesNewestFirst(
        prev.map((c) => {
          if (!c.orders.some((order) => orderIdsMatch(order.id, orderId))) return c;
          return {
            ...c,
            orders: sortOrdersNewestFirst(
              c.orders.map((o) =>
                orderIdsMatch(o.id, orderId)
                  ? { ...mergeOrderSavedPatch(o, patch), list_summary_only: false }
                  : o,
              ),
            ),
          };
        }),
      );
    });
  };

  const activeMarketplaceStageRows =
    marketplaceStage === 'returns' ? returnsRows
    : useServerProcessedApi ? serverProcessedRows
    : filteredMarketplaceStageRows;
  const activeMarketplaceRowsTotal =
    marketplaceStage === 'returns' ? returnsRowsTotal
    : useServerProcessedApi ? serverProcessedTotal
    : processedRowsTotal;
  const activeMarketplaceRowsPage =
    marketplaceStage === 'returns' ? returnsRowsPage
    : useServerProcessedApi ? serverProcessedPage
    : processedRowsPage;
  const setActiveMarketplaceRowsPage =
    marketplaceStage === 'returns' ? setReturnsRowsPage
    : useServerProcessedApi ? setServerProcessedPage
    : setProcessedRowsPage;
  const activeMarketplaceRowsPageSize =
    marketplaceStage === 'returns' ? returnsRowsPageSize
    : useServerProcessedApi ? serverProcessedPageSize
    : processedRowsPageSize;
  const setActiveMarketplaceRowsPageSize =
    marketplaceStage === 'returns' ? setReturnsRowsPageSize
    : useServerProcessedApi ? setServerProcessedPageSize
    : setProcessedRowsPageSize;
  const pagedActiveMarketplaceStageRows =
    marketplaceStage === 'returns' ? returnsRows
    : useServerProcessedApi ? serverProcessedRows
    : pagedMarketplaceStageRows;

  // Removed: silent refreshCompanies on marketplace row table mount was causing double-fetch

  const selectedOrder = useMemo(
    () =>
      selectedOrderId == null
        ? null
        : rows.find((row) => orderIdsMatch(row.id, selectedOrderId)) ??
          mainOrdersRows.find((row) => orderIdsMatch(row.id, selectedOrderId)) ??
          null,
    [selectedOrderId, rows, mainOrdersRows],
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
    if (selectedOrderId == null) {
      setFetchedOrder(null);
      setOrderDetailError('');
      setLoadingOrderDetail(false);
      return;
    }
    if (!selectedOrderNeedsDetail) {
      // Keep fetched detail when the list row is missing (e.g. stale panel company snapshot).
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

  const inhouseStatusOptions = useMemo(() => {
    if (!inhouseQueue) return [];
    return stagesForService(inhouseQueue.service).map((stage) => ({
      label: inhouseStageLabel(stage),
      value: inhouseStatusFor(inhouseQueue.service, stage),
    }));
  }, [inhouseQueue]);

  useEffect(() => {
    if (!statusDialogOrder) return;
    if (inhouseQueue) {
      const allowed = inhouseStatusOptions.map((o) => o.value);
      const cur = statusDialogOrder.current_statuses?.[inhouseQueue.service];
      if (cur && allowed.includes(cur)) {
        setStatusSelectValue(cur);
      } else {
        setStatusSelectValue('');
      }
      return;
    }
    const allowed = CALENDAR_SERIALIZATION_STATUS_OPTIONS.map((o) => o.value);
    const cur = statusDialogOrder.current_statuses?.serialization;
    if (cur && allowed.includes(cur)) {
      setStatusSelectValue(cur);
    } else {
      setStatusSelectValue('');
    }
  }, [statusDialogOrder, inhouseQueue, inhouseStatusOptions]);

  const applyInhouseStatus = async (nextStatus: ErpOrderStatus) => {
    if (!statusDialogOrder || !inhouseQueue) return;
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
            [inhouseQueue.service]: nextStatus,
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
      if (useMainOrdersApi) {
        setMainOrdersReloadTick((tick) => tick + 1);
      }
      setStatusDialogOrder(null);
    } catch (e) {
      setStatusPatchError(e instanceof Error ? e.message : 'Unable to update status.');
    } finally {
      setStatusPatchSaving(false);
    }
  };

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
      if (useMainOrdersApi) {
        setMainOrdersReloadTick((tick) => tick + 1);
      }
      setStatusDialogOrder(null);
    } catch (e) {
      setStatusPatchError(e instanceof Error ? e.message : 'Unable to update status.');
    } finally {
      setStatusPatchSaving(false);
    }
  };

  const totals = useMemo(() => {
    if (useMainOrdersApi) {
      return {
        total: mainOrdersMeta.total,
        completed: mainOrdersMeta.completed,
        newFromCrm24h: mainOrdersMeta.new_24h,
      };
    }
    const now = Date.now();
    const total = totalsScopeRows.length;
    const completed = totalsScopeRows.filter((r) =>
      orderHasCompletedStatus(r.statuses?.length ? r.statuses : [r.status]),
    ).length;
    const newFromCrm24h = totalsScopeRows.filter((r) => {
      const source = String((r as any)?.source_system ?? '').toLowerCase();
      const isCrm = source.includes('crm');
      if (!isCrm) return false;
      const createdMs = new Date(String((r as any)?.created_at ?? '')).getTime();
      if (!Number.isFinite(createdMs)) return false;
      return now - createdMs <= 24 * 60 * 60 * 1000;
    }).length;
    return { total, completed, newFromCrm24h };
  }, [totalsScopeRows, useMainOrdersApi, mainOrdersMeta]);

  const resetCreateForm = () => {
    setCompanyMode('existing');
    setSelectedCompanyId('');
    setNewCompany({ name: '', primary_contact_name: '', primary_email: '', primary_phone: '' });
    setOrderForm({ title: '', type_of_equipment: '', quantity: '', pickup_date: '', source_order_id: '' });
    setCreateError('');
  };

  const handleCreateOrder = async () => {
    if (!canCreateNewOrder) return;
    setCreateError('');

    if (!orderForm.source_order_id.trim()) {
      setCreateError('Order ID is required');
      return;
    }
    const normalizedOrderId = orderForm.source_order_id.trim().toLowerCase();
    const duplicateOrder = [...rows, ...mainOrdersRows].find(
      (row) => String(row.source_order_id ?? '').trim().toLowerCase() === normalizedOrderId,
    );
    if (duplicateOrder) {
      setCreateError('Order ID already exists');
      return;
    }
    if (companyMode === 'existing' && !selectedCompanyId) {
      setCreateError('Please select an existing company');
      return;
    }
    if (companyMode === 'new' && !newCompany.name.trim()) {
      setCreateError('Company name is required');
      return;
    }
    const pickupDate = orderForm.pickup_date.trim();
    if (!pickupDate) {
      setCreateError('Pickup date is required');
      return;
    }
    if (!isIsoWithinBounds(pickupDate, minDateIso(), MAX_DATE_ISO)) {
      setCreateError(`Pickup date must be between ${minDateDisplay()} and ${MAX_DATE_DISPLAY}.`);
      return;
    }

    setIsCreating(true);

    try {
      const payload: Record<string, unknown> = {
        source: {
          system: 'erp',
          lead_id: Date.now(),
          order_id: orderForm.source_order_id.trim(),
        },
        company_binding: {
          mode: companyMode,
          existing_company_id: companyMode === 'existing' ? Number(selectedCompanyId) : null,
        },
        schedule: {
          pickup_date: pickupDate,
        },
        order: {
          title: orderForm.title?.trim() || null,
          type_of_equipment: orderForm.type_of_equipment?.trim() || null,
          quantity: orderForm.quantity?.trim() || null,
          pickup_date: pickupDate,
        },
      };
      if (companyMode === 'new') {
        payload.company = {
          name: newCompany.name.trim(),
          primary_contact_name: newCompany.primary_contact_name?.trim() || null,
          primary_email: newCompany.primary_email?.trim() || null,
          primary_phone: newCompany.primary_phone?.trim() || null,
        };
      }

      const res = await fetchWithFallback('/api/v1/crm/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const responseText = await res.text();
      let responseJson: Record<string, unknown> = {};
      if (responseText.trim()) {
        try {
          responseJson = JSON.parse(responseText) as Record<string, unknown>;
        } catch {
          throw new Error(
            res.ok
              ? 'Server returned an invalid response. Check API routing or sign in again.'
              : `Failed to create order (${res.status}). Server did not return JSON.`,
          );
        }
      }

      if (!res.ok) {
        const errors = responseJson.errors as Record<string, string[] | undefined> | undefined;
        const firstFieldError =
          errors && typeof errors === 'object'
            ? Object.values(errors).flat().find((msg) => typeof msg === 'string' && msg.trim())
            : undefined;
        throw new Error(
          (typeof responseJson.message === 'string' && responseJson.message) ||
            firstFieldError ||
            `Failed to create order (${res.status})`,
        );
      }

      const result = responseJson;

      if (useMainOrdersApi) {
        setMainOrdersReloadTick((tick) => tick + 1);
      } else {
        await refreshCompanies({ silent: true });
      }

      setIsCreateModalOpen(false);
      resetCreateForm();

      const resultData = result as { erp_order_id?: unknown; data?: { order?: { id?: unknown } } };
      const newOrderId = resultData?.erp_order_id ?? resultData?.data?.order?.id;
      const parsedOrderId = Number(newOrderId);
      if (Number.isFinite(parsedOrderId) && parsedOrderId > 0) {
        setSelectedOrderId(parsedOrderId);
        navigateOrdersHash(parsedOrderId, listRoute);
      }
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create order');
    } finally {
      setIsCreating(false);
    }
  };

  if (usePendingOrdersApi && !pendingOrdersHydrated) {
    return <PageLoader label="Loading marketplace…" layout="screen" />;
  }
  if (useMainOrdersApi && !mainOrdersHydrated) {
    return <PageLoader label="Loading orders…" layout="screen" />;
  }

  if (!usePendingOrdersApi && !useMainOrdersApi && !companiesLoaded && selectedOrderId == null) {
    return <PageLoader label={marketplaceMode ? 'Loading marketplace…' : 'Loading orders…'} layout="screen" />;
  }

  if (marketplaceMode && !canViewMarketplacePages) {
    return (
      <div className="px-5 py-12 text-center text-sm text-muted">
        You do not have permission to view Marketplace.
      </div>
    );
  }

  if (activeOrder) {
    const marketplacePushed = orderMarketplacePushedAtOrderLevel(activeOrder);
    return (
      <div className="space-y-4">
      <OrderInventoryDetailPanel
        company={activeOrder.panelCompany}
        order={activeOrder}
        viewMode={marketplaceMode ? 'marketplace' : 'full'}
        marketplaceStage={marketplaceMode ? marketplaceStage : undefined}
        stickyHeader
        headerAlert={
          marketplacePushError ? (
            <StatusNotice tone="error" compact title="Marketplace push failed">
              {marketplacePushError}
            </StatusNotice>
          ) : null
        }
        onBack={() => {
          setSelectedOrderId(null);
          setFetchedOrder(null);
          setOrderDetailError('');
          navigateOrdersHash(null, listRoute);
        }}
        onPushToMarketplace={
          !marketplaceMode && !marketplacePushed && canEditMarketplaceProcessedFields
            ? () => void pushOrderToMarketplace(activeOrder.id)
            : undefined
        }
        pushToMarketplaceLoading={pushingMarketplaceOrderId === activeOrder.id}
        crossLinks={
          <>
            {!marketplaceMode ? (
              <a
                href={`#/companies/${activeOrder.company_id}`}
                className="btn-secondary inline-flex !h-11 items-center gap-2 !px-4 !py-0 text-xs"
              >
                <Building2 size={15} aria-hidden />
                Company record
              </a>
            ) : null}
          </>
        }
        onInventoryDetailSaved={(orderId, patch, apiData) => {
          const manager = accountManagerFromOrderPayload(patch.crm_payload_json ?? null);
          const orderBefore =
            rows.find((row) => orderIdsMatch(row.id, orderId)) ??
            (fetchedOrder && orderIdsMatch(fetchedOrder.id, orderId) ? fetchedOrder : null);
          const enrichedPatch = maybeSyncSerializationHashRoute(
            orderId,
            patch,
            orderBefore,
            listRoute,
            navigateOrdersHash,
          );
          setFetchedOrder((prev) => (prev ? applyOrderSavedPatch(prev, orderId, enrichedPatch) : prev));
          setCompanies((prev) => {
            const company = prev.find((c) => c.orders.some((order) => orderIdsMatch(order.id, orderId)));
            const companyPayload = (
              (apiData?.company && typeof apiData.company === 'object' ? apiData.company : company) ??
              {}
            ) as Record<string, unknown>;
            const nextCompanies =
              apiData && typeof apiData === 'object'
                ? mergeOrderIntoCompanies(prev, apiData, companyPayload)
                : company
                  ? mergeOrderIntoCompanies(
                      prev,
                      {
                        ...mergeOrderSavedPatch(
                          company.orders.find((order) => orderIdsMatch(order.id, orderId)) ?? {},
                          enrichedPatch,
                        ),
                        id: orderId,
                        company_id: company.id,
                      } as Record<string, unknown>,
                      company as unknown as Record<string, unknown>,
                    )
                  : sortCompaniesNewestFirst(
                      prev.map((c) => {
                        if (!c.orders.some((order) => orderIdsMatch(order.id, orderId))) return c;
                        return {
                          ...c,
                          orders: sortOrdersNewestFirst(
                            c.orders.map((o) =>
                              orderIdsMatch(o.id, orderId)
                                ? { ...mergeOrderSavedPatch(o, enrichedPatch), list_summary_only: false }
                                : o,
                            ),
                          ),
                        };
                      }),
                    );
            if (!manager) return nextCompanies;
            const companyId = Number(apiData?.company_id ?? company?.id ?? 0);
            return sortCompaniesNewestFirst(
              nextCompanies.map((c) =>
                c.id === companyId ? applyAccountManagerToCompany(c, manager) : c,
              ),
            );
          });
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
      </div>
    );
  }
  if (selectedOrderId != null) {
    if (loadingOrderDetail) {
      return <PageLoader label="Loading order…" layout="screen" />;
    }
    return (
      <Card className="space-y-3">
        <p className="text-sm text-muted whitespace-pre-wrap break-words">
          {orderDetailError || 'Unable to load order detail.'}
        </p>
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
          Back to {marketplaceMode ? 'marketplace' : 'orders'}
        </button>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      {!embedded ? (
        <PageHeader
          title={queueDisplayTitle}
          description={
            marketplaceMode
              ? showMarketplaceRowTable
                ? marketplaceStage === 'sold'
                  ? 'Sold inventory rows from every order.'
                  : marketplaceStage === 'listed'
                    ? 'Active listing inventory rows from every order.'
                    : marketplaceStage === 'returns'
                      ? 'Serialization rows marked returned from hb_im Returns tracking.'
                    : marketplaceStage === 'lost'
                      ? 'Processed inventory rows marked as lost.'
                    : 'All inventory rows on Processed across every order.'
                : `${marketplaceStageLabel(marketplaceStage)} marketplace orders with full inventory summary.`
              : queueNavId
                ? queuePageDescription()
                : 'View, search, and manage orders.'
          }
        />
      ) : null}

      {dockMetricsCards ? (
        <DockWorkflowAnimatedKpiCards cards={dockMetricsCards} />
      ) : marketplaceMode && marketplaceStage === 'returns' && showMarketplaceRowTable ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <KpiTile
            label="Total returned rows"
            value={String(returnsRowsTotal)}
            tone="accent"
            icon={<Package size={18} />}
          />
          <KpiTile
            label="Returned today"
            value={String(returnsReturnedToday)}
            tone={returnsReturnedToday > 0 ? 'rose' : 'amber'}
            icon={<Zap size={18} />}
          />
          <KpiTile
            label="Orders with returns"
            value={String(returnsUniqueOrders)}
            tone="amber"
            icon={<Zap size={18} />}
          />
        </div>
      ) : marketplaceMode && marketplaceStage === 'lost' && showMarketplaceRowTable ? null : useServerProcessedApi && showMarketplaceRowTable ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <KpiTile
            label="Total rows"
            value={String(serverProcessedStageTotal)}
            tone="accent"
            icon={<Package size={18} />}
          />
          <KpiTile
            label="Orders"
            value={String(serverProcessedUniqueOrders)}
            tone="emerald"
            icon={<CheckCircle2 size={18} />}
          />
          <KpiTile
            label={marketplaceListedTypeTab === 'all' ? 'Showing' : marketplaceListedTypeTab}
            value={String(serverProcessedTotal)}
            tone="amber"
            icon={<Zap size={18} />}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <KpiTile label="Total orders" value={String(totals.total)} tone="accent" icon={<Package size={18} />} />
          <KpiTile label="Completed" value={String(totals.completed)} tone="emerald" icon={<CheckCircle2 size={18} />} />
          <KpiTile label="New (24h)" value={String(totals.newFromCrm24h)} tone="amber" icon={<Zap size={18} />} />
        </div>
      )}

      {afterDockMetrics ? <div className="space-y-4">{afterDockMetrics}</div> : null}

      {showMarketplaceRowTable &&
      (marketplaceStage === 'listed' || marketplaceStage === 'sold') ? (
        <div className="flex items-center gap-0 border-b border-divider">
          {[
            { id: 'all', label: `All (${marketplaceListedTypeTabCounts.all})` },
            ...marketplaceListedTypeOptions(marketplaceListedTypeNames).map((listedType) => ({
              id: listedType,
              label: `${listedType} (${marketplaceListedTypeTabCounts.byType[listedType] ?? 0})`,
            })),
          ].map((tab) => {
            const active = marketplaceListedTypeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMarketplaceListedTypeTab(tab.id)}
                className={`relative px-5 py-2.5 text-[13px] font-semibold transition-colors ${
                  active ? 'text-accent' : 'text-muted hover:text-fg'
                }`}
              >
                {tab.label}
                {active ? (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-accent" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Create Order Modal */}
      {isCreateModalOpen && canCreateNewOrder && (
        <ModalFrame
          onBackdropClick={() => { setIsCreateModalOpen(false); resetCreateForm(); }}
          panelClassName="max-w-3xl"
        >
          <div className="modal-panel p-6">
            {/* Header */}
            <div className="mb-6 flex items-center justify-between border-b border-divider pb-4">
              <h2 className="font-display text-xl font-semibold text-fg">Create New Order</h2>
              <button
                type="button"
                onClick={() => { setIsCreateModalOpen(false); resetCreateForm(); }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-fg"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-6">
            {/* Company Selection */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-divider pb-2">
                <Building2 size={18} className="text-accent" />
                <span className="font-semibold text-fg">Company</span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCompanyMode('existing')}
                  className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    companyMode === 'existing'
                      ? 'bg-accent text-white'
                      : 'bg-subtle text-muted hover:text-fg'
                  }`}
                >
                  Existing Company
                </button>
                <button
                  type="button"
                  onClick={() => setCompanyMode('new')}
                  className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    companyMode === 'new'
                      ? 'bg-accent text-white'
                      : 'bg-subtle text-muted hover:text-fg'
                  }`}
                >
                  New Company
                </button>
              </div>

              {companyMode === 'existing' ? (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">
                    Select Company <span className="text-rose">*</span>
                  </label>
                  <ThemedSelect
                    wrapperClassName="w-full"
                    className="h-10 text-sm"
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value ? Number(e.target.value) : '')}
                  >
                    <option value="">— Choose a company —</option>
                    {createCompanyOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </ThemedSelect>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-fg">
                      Company Name <span className="text-rose">*</span>
                    </label>
                    <input
                      type="text"
                      value={newCompany.name}
                      onChange={(e) => setNewCompany({ ...newCompany, name: e.target.value })}
                      placeholder="Enter company name"
                      className="input-surface w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-fg">Contact Name</label>
                    <input
                      type="text"
                      value={newCompany.primary_contact_name}
                      onChange={(e) => setNewCompany({ ...newCompany, primary_contact_name: e.target.value })}
                      placeholder="Primary contact"
                      className="input-surface w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-fg">Email</label>
                    <input
                      type="email"
                      value={newCompany.primary_email}
                      onChange={(e) => setNewCompany({ ...newCompany, primary_email: e.target.value })}
                      placeholder="email@company.com"
                      className="input-surface w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-fg">Phone</label>
                    <input
                      type="tel"
                      value={newCompany.primary_phone}
                      onChange={(e) => setNewCompany({ ...newCompany, primary_phone: e.target.value })}
                      placeholder="(555) 123-4567"
                      className="input-surface w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Order Details */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-divider pb-2">
                <MapPin size={18} className="text-accent" />
                <span className="font-semibold text-fg">Order Details</span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">
                    Order ID <span className="text-rose">*</span>
                  </label>
                  <input
                    type="text"
                    value={orderForm.source_order_id}
                    onChange={(e) => setOrderForm({ ...orderForm, source_order_id: e.target.value })}
                    placeholder="Enter order ID"
                    className="input-surface w-full"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">Title</label>
                  <input
                    type="text"
                    value={orderForm.title}
                    onChange={(e) => setOrderForm({ ...orderForm, title: e.target.value })}
                    placeholder="Order title"
                    className="input-surface w-full"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">Equipment Type</label>
                  <input
                    type="text"
                    value={orderForm.type_of_equipment}
                    onChange={(e) => setOrderForm({ ...orderForm, type_of_equipment: e.target.value })}
                    placeholder="e.g. Laptops, Servers"
                    className="input-surface w-full"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">Quantity</label>
                  <input
                    type="text"
                    value={orderForm.quantity}
                    onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
                    placeholder="e.g. 10 units"
                    className="input-surface w-full"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-fg">
                    Pickup Date <span className="text-rose">*</span>
                  </label>
                  <MdyDatePicker
                    value={orderForm.pickup_date}
                    onChange={(iso) => setOrderForm({ ...orderForm, pickup_date: iso })}
                    minIso={minDateIso()}
                    maxIso={MAX_DATE_ISO}
                    allowClear={false}
                    placeholder="MM/DD/YYYY"
                    aria-label="Pickup date"
                  />
                </div>
              </div>
            </div>

            {createError && (
              <div className="rounded-lg bg-rose/10 px-4 py-3 text-sm text-rose">
                {createError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setIsCreateModalOpen(false); resetCreateForm(); }}
                className="btn-secondary px-4 py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateOrder}
                disabled={isCreating}
                className="btn-primary px-4 py-2"
              >
                {isCreating ? 'Creating...' : 'Create Order'}
              </button>
            </div>
          </div>
          </div>
        </ModalFrame>
      )}

      {isMainOrdersList && ordersListFilterOptions ? (
        <div className="space-y-3">
          <div className="glass-card overflow-visible rounded-[20px] p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-divider bg-subtle px-3">
                <Search size={14} className="text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by order ID or company…"
                  className="w-full bg-transparent py-2.5 text-sm text-fg outline-none placeholder:text-muted"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <OrdersListFiltersToggle
                  activeCount={countActiveOrdersListFilters(ordersListFilters)}
                  expanded={ordersFiltersExpanded}
                  onToggle={() => setOrdersFiltersExpanded((value) => !value)}
                  onClear={() => {
                    setOrdersListFilters(EMPTY_ORDERS_LIST_FILTERS);
                    setOrdersFiltersExpanded(false);
                  }}
                />
                {canCreateNewOrder ? (
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-accent/30 transition-colors hover:bg-accent/90"
                  >
                    <Plus size={14} />
                    New Order
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          {(ordersFiltersExpanded || countActiveOrdersListFilters(ordersListFilters) > 0) ? (
            <OrdersListFiltersPanel
              filters={ordersListFilters}
              options={ordersListFilterOptions}
              onChange={setOrdersListFilters}
            />
          ) : null}
        </div>
      ) : null}

      <div className="glass-card rounded-[20px]">
        {!isMainOrdersList ? (
          <div
            className={`flex flex-col gap-3 border-b border-divider p-5 ${
              isQueueWorkflowNav(queueNavId)
                ? 'lg:flex-row lg:items-center lg:justify-between'
                : 'md:flex-row md:items-center md:justify-between'
            }`}
          >
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-divider bg-subtle px-3">
              <Search size={14} className="text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  showMarketplaceRowTable
                    ? marketplaceStage === 'sold'
                      ? 'Search sold rows…'
                      : marketplaceStage === 'listed'
                      ? 'Search listed rows…'
                      : marketplaceStage === 'returns'
                        ? 'Search returns rows…'
                      : marketplaceStage === 'lost'
                        ? 'Search lost rows…'
                      : 'Search processed rows…'
                    : 'Search by order ID or company…'
                }
                className="w-full bg-transparent py-2.5 text-sm text-fg outline-none placeholder:text-muted"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {queueNavId &&
              isDockSerializationWorkflowNav(queueNavId) &&
              !isSerializationTableOnlyQueue(queueNavId) ? (
                <div className="flex rounded-xl border border-divider bg-subtle p-1">
                  <button
                    type="button"
                    onClick={() => setSerializationViewMode('calendar')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      serializationViewMode === 'calendar'
                        ? 'bg-accent text-white shadow-lg shadow-accent/30'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    <LayoutGrid size={14} />
                    Calendar
                  </button>
                  <button
                    type="button"
                    onClick={() => setSerializationViewMode('table')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      serializationViewMode === 'table'
                        ? 'bg-accent text-white shadow-lg shadow-accent/30'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    <List size={14} />
                    Table
                  </button>
                </div>
              ) : null}
              {!isQueueWorkflowNav(queueNavId) && !marketplaceMode && canCreateNewOrder ? (
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-accent/30 transition-colors hover:bg-accent/90"
                >
                  <Plus size={14} />
                  New Order
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {queueNavId &&
        isDockSerializationWorkflowNav(queueNavId) &&
        serializationViewMode === 'calendar' &&
        !isSerializationTableOnlyQueue(queueNavId) ? (
          <div className="p-5">
            <PickupCalendar
              month={serializationCalendarMonth}
              onMonthChange={setSerializationCalendarMonth}
              orders={filtered}
              onOrderChipClick={(order) => {
                setStatusPatchError('');
                setStatusDialogOrder(order as OrderRow);
              }}
            />
          </div>
        ) : showMarketplaceRowTable ? (
          <>
            {(returnsRowsLoading && marketplaceStage === 'returns' && !returnsRowsHydrated) ||
             (serverProcessedLoading && useServerProcessedApi && !serverProcessedHydrated) ? (
              <PageLoader label={marketplaceStage === 'returns' ? 'Loading returns…' : `Loading ${marketplaceStage}…`} />
            ) : activeMarketplaceStageRows.length ? (
              <MarketplaceProcessedRowsTable
                rows={pagedActiveMarketplaceStageRows}
                allowedPkStatuses={marketplacePkStatusNames}
                listingStatusOptions={marketplaceListingStatusNames}
                listedTypeOptions={marketplaceListedTypeNames}
                stage={
                  marketplaceStage === 'sold'
                    ? 'sold'
                    : marketplaceStage === 'listed'
                      ? 'listed'
                      : marketplaceStage === 'returns'
                        ? 'returns'
                        : marketplaceStage === 'lost'
                          ? 'lost'
                        : 'processed'
                }
                editableShipmentAndStatus={canEditMarketplaceProcessedFields}
                editableListingStatus={
                  marketplaceStage === 'listed' && canEditMarketplaceProcessedFields
                }
                onRowSaved={handleMarketplaceRowSaved}
                resolveExportRows={
                  marketplaceStage === 'processed' ||
                  (marketplaceStage === 'listed' && marketplaceListedTypeTab === 'all')
                    ? resolveProcessedExportRows
                    : undefined
                }
                exportRowTotal={
                  marketplaceStage === 'processed' ||
                  (marketplaceStage === 'listed' && marketplaceListedTypeTab === 'all')
                    ? activeMarketplaceRowsTotal
                    : undefined
                }
              />
            ) : (
              <div className="px-5 py-12 text-center text-sm text-muted">
                {marketplaceStage === 'returns'
                  ? search.trim()
                    ? 'No returns rows match your search.'
                    : 'No returns yet.'
                  : marketplaceStage === 'lost'
                    ? search.trim()
                      ? 'No lost rows match your search.'
                      : 'No lost rows yet.'
                  : searchedMarketplaceStageRows.length
                  ? marketplaceStage === 'sold'
                    ? marketplaceListedTypeTab === 'all'
                      ? 'No sold rows match your search.'
                      : `No sold ${marketplaceListedTypeTab} rows match your filters.`
                    : marketplaceStage === 'listed'
                    ? marketplaceListedTypeTab === 'all'
                      ? 'No listed rows match your search.'
                      : `No listed ${marketplaceListedTypeTab} rows match your filters.`
                    : 'No processed rows match your search.'
                  : marketplaceStage === 'sold'
                    ? 'No sold rows yet.'
                    : marketplaceStage === 'listed'
                      ? 'No listed rows yet. Set a processed row to Active Listing to see it here.'
                    : 'No rows in Processed yet. Move rows from Pending Processing to see them here.'}
              </div>
            )}
            {activeMarketplaceStageRows.length ? (
              <PaginationBar
                page={activeMarketplaceRowsPage}
                pageSize={activeMarketplaceRowsPageSize}
                totalItems={activeMarketplaceRowsTotal}
                onPageChange={setActiveMarketplaceRowsPage}
                onPageSizeChange={setActiveMarketplaceRowsPageSize}
              />
            ) : null}
          </>
        ) : (
          <>
        <TableShell
          fitContent
          className={marketplaceMode ? 'erp-marketplace-orders-shell' : ''}
          tableClassName={cn(
            'erp-orders-list-table text-[13px] font-medium',
            marketplaceMode && 'erp-marketplace-orders-table',
          )}
        >
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Company</Th>
              {marketplaceMode ? (
                <Th className="hidden md:table-cell">Marketplace pushed</Th>
              ) : (
                <>
                  <Th className="hidden xl:table-cell">Services</Th>
                  <Th>Status</Th>
                  <Th className="erp-orders-list-table__summary hidden lg:table-cell min-w-0">Summary</Th>
                </>
              )}
              {marketplaceMode && marketplaceStage === 'pending-processing' ? (
                <Th className="hidden md:table-cell" align="right">
                  Pushed Today
                </Th>
              ) : null}
              <Th className="hidden md:table-cell" align="right">
                {marketplaceMode && marketplaceStage === 'pending-processing' ? 'Count' : 'Volume'}
              </Th>
              {!marketplaceMode ? <Th className="erp-orders-list-table__dates min-w-0">Dates</Th> : null}
              <Th align="right" className="erp-orders-list-table__action hidden md:table-cell">{' '}</Th>
              {showDeleteColumn && (
                <Th align="right" className="erp-orders-list-table__delete hidden md:table-cell">{' '}</Th>
              )}
            </tr>
          </thead>
          <tbody>
            {pagedOrders.map((r) => {
              const serviceLabels = stripEquipmentOnlyServiceLabel(
                sortServiceLabelsByCatalogOrder(normalizeManualServices(r.crm_payload_json), serviceCatalogOrder),
                r.type_of_equipment,
              );
              const serviceText = serviceLabels.join(' · ');
              const servicePreview =
                serviceLabels.length > 2
                  ? `${serviceLabels.slice(0, 2).join(' · ')} + ${serviceLabels.length - 2} more`
                  : serviceText;
              const statusLabels = r.statuses?.length ? r.statuses : [r.status];
              const hasRecycleService = serviceLabels.some(
                (service) => String(service ?? '').trim().toLowerCase() === 'recycle',
              );
              const hasSummaryOnlySerialization = normalizeSerializationServices(r.crm_payload_json).some(
                (service) => String(service ?? '').trim().toLowerCase() === 'summary only',
              );
              const formatStatusLabel = (status: ErpOrderStatus) =>
                status === 'serialization_completed' && hasRecycleService && hasSummaryOnlySerialization
                  ? 'Order Completed'
                  : formatErpOrderStatus(status);

              const fromInv = computeVolumeLbsFromOrderPayload(r.crm_payload_json ?? null, inventoryWeightByType);
              const q = Number(r.quantity);
              const volumeDisplay =
                fromInv > 0 ? String(Math.round(fromInv)) : Number.isFinite(q) && q > 0 ? String(Math.round(q)) : '—';
              const tableDeviceCount = orderInventoryTableDeviceCount(r);
              const marketplacePushMetrics =
                marketplaceMode && marketplaceStage === 'pending-processing'
                  ? ((r as any)._pendingApiMetrics ?? marketplaceOrderPushMetrics(r))
                  : null;
              const marketplaceTotalItems =
                marketplacePushMetrics && marketplacePushMetrics.totalRows > 0
                  ? marketplacePushMetrics.totalRows
                  : tableDeviceCount;
              const marketplaceMetricDisplay =
                marketplacePushMetrics
                  ? marketplaceTotalItems > 0
                    ? `${marketplacePushMetrics.pushedRows} / ${marketplaceTotalItems}`
                    : '—'
                  : tableDeviceCount > 0
                    ? String(tableDeviceCount)
                    : '—';
              const marketplacePushedTodayDisplay =
                marketplacePushMetrics && marketplacePushMetrics.pushedTodayRows > 0
                  ? String(marketplacePushMetrics.pushedTodayRows)
                  : '—';
              const hasMarketplacePushToday = (marketplacePushMetrics?.pushedTodayRows ?? 0) > 0;
              const hasMarketplaceUnlisted = (marketplacePushMetrics?.unlistedRows ?? 0) > 0;
              const quantityMetricDisplay =
                marketplaceMode && marketplaceStage === 'pending-processing'
                  ? marketplaceMetricDisplay
                  : volumeDisplay;
              return (
              <tr
                key={r.id}
                className={cn(
                  'group align-middle cursor-pointer transition-colors hover:bg-subtle/60',
                  hasMarketplacePushToday && 'erp-marketplace-row--pushed-today',
                  hasMarketplaceUnlisted && 'erp-marketplace-row--unlisted',
                )}
                onClick={() => {
                  if (isQueueWorkflowNav(queueNavId)) {
                    if (isSerializationInhouseQueue) {
                      setSelectedOrderId(r.id);
                      navigateOrdersHash(r.id, listRoute);
                      return;
                    }
                    if (effectiveSkipStatusDialog) {
                      window.location.hash = `#/orders/${r.id}`;
                      return;
                    }
                    setStatusPatchError('');
                    setStatusDialogOrder(r);
                    return;
                  }
                  setSelectedOrderId(r.id);
                  navigateOrdersHash(r.id, listRoute);
                }}
              >
                <Td className="align-middle">
                  <a
                    href={
                      marketplaceMode
                        ? `#/${listRoute}/${r.id}`
                        : isSerializationInhouseQueue
                          ? `#/${listRoute}/${r.id}`
                          : `#/orders/${r.id}`
                    }
                    onClick={(event) => event.stopPropagation()}
                    className="block truncate text-[13px] font-semibold text-accent hover:underline"
                    title="Open inventory detail"
                  >
                    {r.source_order_id || '—'}
                  </a>
                  {hasMarketplaceUnlisted ? (
                    <span className="erp-marketplace-unlisted-badge mt-1 inline-flex">Unlisted</span>
                  ) : null}
                </Td>
                <Td className="align-middle min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <TableCellPopover
                        value={r.company_name || ''}
                        emptyLabel="—"
                        popoverTitle="Company"
                        textClassName="font-display font-semibold"
                        minCharsForPopover={0}
                        popoverDisabled={isQueueWorkflowNav(queueNavId)}
                      />
                      {!marketplaceMode && servicePreview ? (
                        <p className="mt-0.5 truncate text-[11px] text-muted xl:hidden" title={serviceText}>
                          {servicePreview}
                        </p>
                      ) : null}
                    </div>
                    {marketplaceMode ? (
                      <span className="shrink-0 text-muted/60 md:hidden" aria-hidden>
                        <ChevronRight size={16} className="transition-colors group-hover:text-accent" />
                      </span>
                    ) : null}
                  </div>
                </Td>
                {marketplaceMode ? (
                  <Td className="hidden md:table-cell align-middle text-[13px] font-medium text-fg">
                    {formatOrderDisplayDate(String(r.marketplace_pushed_at ?? ''))}
                  </Td>
                ) : (
                  <>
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
                        popoverDisabled={isQueueWorkflowNav(queueNavId)}
                      />
                    </Td>
                    <Td className="align-middle min-w-0">
                      <OrderStatusCell
                        statuses={statusLabels}
                        formatStatusLabel={formatStatusLabel}
                        onClick={
                          inhouseQueue
                            ? () => {
                                if (effectiveSkipStatusDialog) {
                                  setSelectedOrderId(r.id);
                                  navigateOrdersHash(r.id, listRoute);
                                  return;
                                }
                                setStatusPatchError('');
                                setStatusDialogOrder(r);
                              }
                            : undefined
                        }
                        actionLabel={effectiveSkipStatusDialog ? 'Open full order' : 'Update status'}
                      />
                    </Td>
                    <Td className="erp-orders-list-table__summary hidden lg:table-cell align-middle min-w-0">
                      <OrderSummaryTableCell crmPayload={r.crm_payload_json} />
                    </Td>
                  </>
                )}
                {marketplaceMode && marketplaceStage === 'pending-processing' ? (
                  <Td
                    align="right"
                    className={cn(
                      'hidden md:table-cell tabular-nums text-[13px] font-semibold',
                      hasMarketplacePushToday
                        ? 'erp-marketplace-pushed-today-count text-accent'
                        : 'font-medium text-fg',
                    )}
                  >
                    <span className="inline-flex items-center justify-end gap-1.5">
                      {hasMarketplacePushToday ? (
                        <span className="erp-marketplace-pushed-today-dot" aria-label="New push today" />
                      ) : null}
                      <span>{marketplacePushedTodayDisplay}</span>
                    </span>
                  </Td>
                ) : null}
                <Td align="right" className="hidden md:table-cell tabular-nums text-[13px] font-medium text-fg">
                  {marketplaceMode && marketplaceStage === 'pending-processing' && marketplaceMetricDisplay !== '—' ? (
                    <span className="erp-marketplace-count-pill">{quantityMetricDisplay}</span>
                  ) : (
                    quantityMetricDisplay
                  )}
                </Td>
                {!marketplaceMode ? (
                  <Td className="erp-orders-list-table__dates align-middle min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1 text-[11px] leading-snug sm:text-[12px]">
                        <p className="truncate tabular-nums text-fg">
                          <span className="text-muted">Pickup </span>
                          {formatOrderDisplayDate(r.pickup_date)}
                        </p>
                        <p className="mt-0.5 truncate tabular-nums text-fg">
                          <span className="text-muted">Done </span>
                          {formatOrderDisplayDate(completedDateFromPayload(r.crm_payload_json))}
                        </p>
                        {serializationWorkflowKpiVariantFromNav(queueNavId ?? '') === 'serialization_pending' &&
                        r.picked_up_at ? (
                          <p className="mt-0.5 truncate tabular-nums text-fg">
                            <span className="text-muted">Picked </span>
                            {formatOrderDisplayDate(String(r.picked_up_at))}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-muted/60 md:hidden" aria-hidden>
                        <ChevronRight size={16} className="transition-colors group-hover:text-accent" />
                      </span>
                    </div>
                  </Td>
                ) : null}
                <Td align="right" className="erp-orders-list-table__action hidden md:table-cell">
                  {skipStatusDialog ? (
                    <a
                      href={
                        isSerializationInhouseQueue
                          ? `#/${listRoute}/${r.id}`
                          : `#/orders/${r.id}`
                      }
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted/60 transition-colors hover:bg-subtle hover:text-accent"
                      title="Open inventory detail"
                    >
                      <ChevronRight size={16} />
                    </a>
                  ) : (
                    <ChevronRight size={16} className="text-muted/60 transition-colors group-hover:text-accent" />
                  )}
                </Td>
                {showDeleteColumn && (
                  <Td align="right" className="erp-orders-list-table__delete hidden md:table-cell">
                    <button
                      type="button"
                      disabled={deletingOrderId === r.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void softDeleteOrder(r.id);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-muted/40 opacity-0 transition-all hover:bg-rose/10 hover:text-rose group-hover:opacity-100 group-hover:text-muted disabled:cursor-not-allowed"
                      title="Soft delete"
                    >
                      {deletingOrderId === r.id
                        ? <span className="h-3 w-3 animate-spin rounded-full border border-rose border-t-transparent" />
                        : <Trash2 size={13} />}
                    </button>
                  </Td>
                )}
              </tr>
            );
            })}
            {!pagedOrders.length ? (
              <tr>
                <td colSpan={showDeleteColumn ? 9 : 8} className="px-4 py-12 text-center text-sm text-muted">
                  No orders match your current filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </TableShell>
        <PaginationBar
          page={ordersPage}
          pageSize={ordersPageSize}
          totalItems={ordersTotal}
          onPageChange={setOrdersPage}
          onPageSizeChange={setOrdersPageSize}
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
                    {statusDialogOrder.source_order_id || `ERP-${statusDialogOrder.id}`} ·{' '}
                    {statusDialogOrder.company_name}
                  </p>
                  {inhouseQueue ? (
                    statusDialogOrder.current_statuses?.[inhouseQueue.service] ? (
                      <p className="mt-2 text-xs text-muted">
                        {inhousePageTitle(inhouseQueue.service, inhouseQueue.stage).split(' · ')[0]}:{' '}
                        <span className="font-semibold text-fg">
                          {formatErpOrderStatus(statusDialogOrder.current_statuses[inhouseQueue.service]!)}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-muted">ITAD Processing Center status: not set yet</p>
                    )
                  ) : statusDialogOrder.current_statuses?.serialization ? (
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
                <label htmlFor={serializationStatusSelectId} className="mb-2 block text-sm font-medium text-fg">
                  New status
                </label>
                <ThemedSelect
                  id={serializationStatusSelectId}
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
                  {(inhouseQueue ? inhouseStatusOptions : CALENDAR_SERIALIZATION_STATUS_OPTIONS).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </ThemedSelect>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  {inhouseQueue
                    ? 'Updates this inhouse service stage. When inbound asset processing was completed, orders were routed here based on selected services (Data wipe, Physical destruction, Buyback).'
                    : 'Updates the inbound asset processing stage for this order. The change is saved on the order record and appears in the activity log.'}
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
                  if (inhouseQueue) {
                    void applyInhouseStatus(statusSelectValue);
                  } else {
                    void applySerializationStatus(statusSelectValue);
                  }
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

function OrderStatusCell({
  statuses,
  formatStatusLabel = formatErpOrderStatus,
  onClick,
  actionLabel = 'Update status',
}: {
  statuses: ErpOrderStatus[];
  formatStatusLabel?: (status: ErpOrderStatus) => string;
  onClick?: () => void;
  actionLabel?: string;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const labels = statuses.map((status) => formatStatusLabel(status));
  const visibleStatuses = statuses.slice(0, 2);
  const hiddenCount = Math.max(0, statuses.length - visibleStatuses.length);
  const copyText = labels.join(' · ');
  const canExpand = statuses.length > 2;
  const canOpenStatusModal = typeof onClick === 'function';

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const chips = (
    <div className="flex max-w-full flex-wrap items-center gap-1">
      {visibleStatuses.map((status, index) => (
        <span key={status} className={cn('min-w-0 max-w-full', index > 0 && 'hidden sm:inline-flex')}>
          <Pill tone={erpOrderStatusTone(status)} className="max-w-full whitespace-normal break-words leading-snug">
            {formatStatusLabel(status)}
          </Pill>
        </span>
      ))}
      {hiddenCount > 0 ? (
        <Pill tone="neutral" nowrap>
          + {hiddenCount} more
        </Pill>
      ) : null}
    </div>
  );

  const copyFull = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      {canOpenStatusModal ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onClick();
          }}
          title={copyText}
          aria-label={actionLabel}
          className="w-full max-w-full rounded-md text-left outline-none transition-colors hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {chips}
        </button>
      ) : canExpand ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          aria-label="View full status"
          className="w-full max-w-full rounded-md text-left outline-none transition-colors hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {chips}
        </button>
      ) : (
        <div className="w-full max-w-full">{chips}</div>
      )}
      {open && canExpand && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[10000] isolate flex items-center justify-center p-4">
              <div
                className="modal-backdrop absolute inset-0"
                aria-hidden
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                }}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="modal-panel animate-modal-in relative z-10 flex max-h-[min(85vh,40rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl text-fg"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-divider px-5 py-4">
                  <p id={titleId} className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Status
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      onClick={() => void copyFull()}
                    >
                      {copied ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>
                      Close
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                  <div className="flex flex-wrap gap-2">
                    {statuses.map((status) => (
                      <span key={status}>
                        <Pill tone={erpOrderStatusTone(status)}>
                          {formatStatusLabel(status)}
                        </Pill>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
