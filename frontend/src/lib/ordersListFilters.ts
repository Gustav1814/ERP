import {
  normalizeManualServices,
  sortServiceLabelsByCatalogOrder,
  stripEquipmentOnlyServiceLabel,
} from '@/src/lib/crmManualServices';
import { isIsoWithinBounds } from '@/src/lib/erpOrderDates';
import { formatErpOrderStatus, type ErpOrderStatus } from '@/src/lib/erpOrderStatus';

export type OrdersListFilters = {
  statuses: ErpOrderStatus[];
  companies: string[];
  services: string[];
  pickupFrom: string;
  pickupTo: string;
};

export const EMPTY_ORDERS_LIST_FILTERS: OrdersListFilters = {
  statuses: [],
  companies: [],
  services: [],
  pickupFrom: '',
  pickupTo: '',
};

export type OrdersListFilterRow = {
  company_name: string;
  statuses?: ErpOrderStatus[];
  status: ErpOrderStatus;
  services?: string[];
  crm_payload_json?: Record<string, unknown> | null;
  type_of_equipment?: string;
  marketplace_pushed_at?: string | null;
  pickup_date?: string;
  source_order_id?: string;
};

export type OrdersListFilterOption = {
  value: string;
  label: string;
  count: number;
};

export type OrdersListFilterOptions = {
  statuses: OrdersListFilterOption[];
  companies: OrdersListFilterOption[];
  services: OrdersListFilterOption[];
};

function rowStatusLabels(row: OrdersListFilterRow): ErpOrderStatus[] {
  return row.statuses?.length ? row.statuses : [row.status];
}

function rowServiceLabels(row: OrdersListFilterRow, serviceCatalogOrder: string[]): string[] {
  if (row.services?.length) {
    return sortServiceLabelsByCatalogOrder(row.services, serviceCatalogOrder);
  }
  return sortServiceLabelsByCatalogOrder(
    stripEquipmentOnlyServiceLabel(
      normalizeManualServices(row.crm_payload_json ?? null),
      String(row.type_of_equipment ?? ''),
    ),
    serviceCatalogOrder,
  );
}

function countByKey<T>(
  items: T[],
  keyFn: (item: T) => string[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const key of keyFn(item)) {
      const trimmed = key.trim();
      if (!trimmed) continue;
      counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
  }
  return counts;
}

function optionsFromCounts(
  counts: Map<string, number>,
  labelFn?: (value: string) => string,
): OrdersListFilterOption[] {
  return Array.from(counts.entries())
    .map(([value, count]) => ({
      value,
      label: labelFn ? labelFn(value) : value,
      count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
}

export function buildOrdersListFilterOptions(
  rows: OrdersListFilterRow[],
  serviceCatalogOrder: string[],
): OrdersListFilterOptions {
  const statusCounts = countByKey(rows, (row) => rowStatusLabels(row));
  const companyCounts = countByKey(rows, (row) => [String(row.company_name ?? '')]);
  const serviceCounts = countByKey(rows, (row) => rowServiceLabels(row, serviceCatalogOrder));

  return {
    statuses: optionsFromCounts(statusCounts, (value) =>
      formatErpOrderStatus(value as ErpOrderStatus),
    ),
    companies: optionsFromCounts(companyCounts),
    services: optionsFromCounts(serviceCounts),
  };
}

function pickupDateMatches(row: OrdersListFilterRow, from: string, to: string): boolean {
  const pickup = String(row.pickup_date ?? '').trim();
  if (!pickup) return !from && !to;
  if (from && !isIsoWithinBounds(pickup, from, '2100-12-31')) return false;
  if (to && !isIsoWithinBounds(pickup, '2000-01-01', to)) return false;
  return true;
}

export function applyOrdersListFilters(
  rows: OrdersListFilterRow[],
  filters: OrdersListFilters,
  serviceCatalogOrder: string[],
): OrdersListFilterRow[] {
  const statusSet = new Set(filters.statuses);
  const companySet = new Set(filters.companies);
  const serviceSet = new Set(filters.services);

  return rows.filter((row) => {
    if (statusSet.size > 0) {
      const labels = rowStatusLabels(row);
      if (!labels.some((status) => statusSet.has(status))) return false;
    }
    if (companySet.size > 0 && !companySet.has(String(row.company_name ?? '').trim())) {
      return false;
    }
    if (serviceSet.size > 0) {
      const labels = rowServiceLabels(row, serviceCatalogOrder);
      if (!labels.some((service) => serviceSet.has(service))) return false;
    }
    if (!pickupDateMatches(row, filters.pickupFrom, filters.pickupTo)) return false;
    return true;
  });
}

/** Build filter dropdown options from server-provided global counts. */
export function ordersListFilterOptionsFromCounts(counts: {
  statuses: Record<string, number>;
  companies: Record<string, number>;
  services: Record<string, number>;
}): OrdersListFilterOptions {
  const toMap = (record: Record<string, number>): Map<string, number> => {
    const map = new Map<string, number>();
    for (const [value, count] of Object.entries(record ?? {})) {
      const trimmed = value.trim();
      if (!trimmed) continue;
      map.set(trimmed, (map.get(trimmed) ?? 0) + Number(count ?? 0));
    }
    return map;
  };

  return {
    statuses: optionsFromCounts(toMap(counts.statuses), (value) =>
      formatErpOrderStatus(value as ErpOrderStatus),
    ),
    companies: optionsFromCounts(toMap(counts.companies)),
    services: optionsFromCounts(toMap(counts.services)),
  };
}

export function countActiveOrdersListFilters(filters: OrdersListFilters): number {
  let count = 0;
  if (filters.statuses.length > 0) count += 1;
  if (filters.companies.length > 0) count += 1;
  if (filters.services.length > 0) count += 1;
  if (filters.pickupFrom || filters.pickupTo) count += 1;
  return count;
}
