import type { Company } from '@/src/data/companies';

export type ReportDatasetId = 'orders' | 'devices' | 'rough_inventory' | 'workflow_events';
export type ReportFieldType = 'text' | 'date' | 'number';
export type ReportFieldKind = 'dimension' | 'measure';
export type ReportVisualization = 'table' | 'bar' | 'line' | 'pie' | 'kpi';
export type ReportFilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'one_of'
  | 'before'
  | 'after'
  | 'on_or_before'
  | 'on_or_after'
  | 'greater_than'
  | 'less_than';

export type ReportRecord = Record<string, unknown> & {
  __dataset: ReportDatasetId;
  __company_id: number;
  __order_id: number;
  __device_count: number;
  __rough_quantity: number;
};

export type ReportDimension = {
  id: string;
  label: string;
  category: string;
  type: ReportFieldType;
  datasets: ReportDatasetId[];
};

export type ReportMeasure = {
  id: string;
  label: string;
  category: string;
  datasets: ReportDatasetId[];
  format: 'count' | 'currency' | 'number';
  calculate: (records: ReportRecord[]) => number;
};

export type ReportFilter = {
  id: string;
  fieldId: string;
  operator: ReportFilterOperator;
  value: string;
};

export type AggregatedReportRow = Record<string, string | number> & {
  __key: string;
};

export type ReportSourceColumn = {
  id: string;
  label: string;
  datasets: ReportDatasetId[];
};

const ALL_DATASETS: ReportDatasetId[] = ['orders', 'devices', 'rough_inventory', 'workflow_events'];
const WORKFLOW_DATASETS: ReportDatasetId[] = ['orders', 'workflow_events'];
const WORKFLOW_TRACK_LABELS: Record<string, string> = {
  scheduled: 'Dock workflow',
  serialization: 'Inbound asset processing',
  itad_serialization: 'ITAD serialization',
  data_wipe: 'Data wipe',
  physical_destruction: 'Physical destruction',
  buyback: 'Buyback',
};

const textDimension = (
  id: string,
  label: string,
  category: string,
  datasets: ReportDatasetId[] = ALL_DATASETS,
): ReportDimension => ({ id, label, category, type: 'text', datasets });

const dateDimension = (
  id: string,
  label: string,
  category: string,
  datasets: ReportDatasetId[] = ALL_DATASETS,
): ReportDimension => ({ id, label, category, type: 'date', datasets });

const numberDimension = (
  id: string,
  label: string,
  category: string,
  datasets: ReportDatasetId[] = ALL_DATASETS,
): ReportDimension => ({ id, label, category, type: 'number', datasets });

export const REPORT_DIMENSIONS: ReportDimension[] = [
  numberDimension('company_id', 'Company ID', 'Company'),
  textDimension('company_name', 'Company', 'Company'),
  textDimension('primary_contact_name', 'Primary contact', 'Company'),
  textDimension('primary_email', 'Primary email', 'Company'),
  textDimension('primary_phone', 'Primary phone', 'Company'),
  textDimension('project_manager', 'Project manager', 'Company'),
  textDimension('customer_type', 'Customer type', 'Company'),
  textDimension('lead_channel', 'Lead channel', 'Company'),
  textDimension('hear_about_us', 'How they heard about us', 'Company'),
  dateDimension('company_created_date', 'Company created date', 'Company'),
  textDimension('company_created_month', 'Company created month', 'Company'),

  textDimension('pickup_address', 'Pickup address', 'Pickup'),
  textDimension('pickup_city', 'Pickup city', 'Pickup'),
  textDimension('pickup_state', 'Pickup state', 'Pickup'),
  textDimension('pickup_zip', 'Pickup ZIP', 'Pickup'),
  textDimension('pickup_country', 'Pickup country', 'Pickup'),
  textDimension('pickup_by', 'Pickup by', 'Pickup'),
  textDimension('pickup_inbound_source', 'Inbound source', 'Pickup'),
  numberDimension('pickup_inbound_count', 'Inbound container count', 'Pickup'),
  textDimension('pickup_signature_state', 'Pickup signature', 'Pickup'),

  numberDimension('order_internal_id', 'Internal order ID', 'Order'),
  numberDimension('source_lead_id', 'Source lead ID', 'Order'),
  textDimension('source_order_id', 'ERP order ID', 'Order'),
  textDimension('title', 'Order title', 'Order'),
  textDimension('order_contact_name', 'Order contact', 'Order'),
  textDimension('status', 'Primary current status', 'Order'),
  textDimension('all_statuses', 'All current statuses', 'Order'),
  textDimension('qualify_status', 'Qualification', 'Order'),
  textDimension('source_system', 'Source system', 'Order'),
  textDimension('pickup_cost_status', 'Pickup cost status', 'Order'),
  textDimension('marketplace_state', 'Marketplace state', 'Order'),
  textDimension('account_manager', 'Account manager', 'Order'),
  textDimension('services', 'Selected services', 'Order'),
  textDimension('type_of_equipment', 'Equipment summary', 'Order'),
  textDimension('quantity_text', 'Order quantity', 'Order'),
  textDimension('data_destruction_type', 'Data destruction type', 'Order'),
  textDimension('summary_layout', 'Inventory summary layout', 'Order'),
  textDimension('tracking_number', 'Tracking number', 'Order'),

  textDimension('scheduled_status', 'Scheduled status', 'Workflow'),
  textDimension('serialization_status', 'Serialization status', 'Workflow'),
  textDimension('inbound_asset_processing_status', 'Inbound asset processing status', 'Workflow'),
  textDimension('itad_serialization_status', 'ITAD serialization status', 'Workflow'),
  textDimension('data_wipe_status', 'Data wipe status', 'Workflow'),
  textDimension('physical_destruction_status', 'Physical destruction status', 'Workflow'),
  textDimension('buyback_status', 'Buyback status', 'Workflow'),
  textDimension('workflow_track', 'Workflow track', 'Workflow history', ['workflow_events']),
  textDimension('workflow_track_label', 'Workflow', 'Workflow history', ['workflow_events']),
  textDimension('workflow_status', 'Workflow status', 'Workflow history', ['workflow_events']),
  dateDimension('workflow_activity_date', 'Activity date', 'Workflow history', ['workflow_events']),
  textDimension('workflow_activity_month', 'Activity month', 'Workflow history', ['workflow_events']),
  textDimension('workflow_actor', 'Worked by', 'Workflow history', ['workflow_events']),
  textDimension('workflow_actor_email', 'Worker email', 'Workflow history', ['workflow_events']),

  dateDimension('start_date', 'Start date', 'Dates'),
  dateDimension('pickup_date', 'Pickup date', 'Dates'),
  textDimension('pickup_month', 'Pickup month', 'Dates'),
  dateDimension('created_date', 'Order created date', 'Dates'),
  textDimension('created_month', 'Order created month', 'Dates'),
  dateDimension('updated_date', 'Order updated date', 'Dates'),
  dateDimension('picked_up_date', 'Picked-up date', 'Dates'),
  dateDimension('serialization_pending_date', 'Serialization pending date', 'Dates'),
  dateDimension('delivered_date', 'Completed date', 'Dates'),
  dateDimension('marketplace_pushed_date', 'Marketplace pushed date', 'Dates'),

  textDimension('inventory_type', 'Equipment type', 'Inventory', ['orders', 'devices']),
  numberDimension('rough_count', 'Rough inventory count', 'Inventory', ['orders']),
  numberDimension('summary_count', 'Summary table count', 'Inventory', ['orders']),
  numberDimension('order_count', 'Orders', 'Inventory', ['orders']),

  textDimension('device_type', 'Device category', 'Detailed device', ['devices']),
  textDimension('inventory_number', 'Inventory sequence', 'Detailed device', ['devices']),
  textDimension('device_order_id', 'Device order ID', 'Detailed device', ['devices']),
  textDimension('part_number', 'Part number', 'Detailed device', ['devices']),
  textDimension('serial_number', 'Serial number', 'Detailed device', ['devices']),
  textDimension('model_type', 'Model', 'Detailed device', ['devices']),
  textDimension('processor', 'Processor', 'Detailed device', ['devices']),
  textDimension('gpu', 'GPU', 'Detailed device', ['devices']),
  textDimension('ram', 'RAM', 'Detailed device', ['devices']),
  textDimension('storage', 'Storage', 'Detailed device', ['devices']),
  textDimension('os', 'Operating system', 'Detailed device', ['devices']),
  textDimension('battery_health', 'Battery health', 'Detailed device', ['devices']),
  textDimension('display', 'Display', 'Detailed device', ['devices']),
  textDimension('touch', 'Touch', 'Detailed device', ['devices']),
  textDimension('location', 'Location', 'Detailed device', ['devices']),
  textDimension('grade', 'Condition grade', 'Detailed device', ['devices']),
  textDimension('next_step', 'Next step', 'Detailed device', ['devices']),
  textDimension('wipe_state', 'Data wipe state', 'Detailed device', ['devices']),
  dateDimension('wipe_date', 'Data wipe date', 'Detailed device', ['devices']),
  textDimension('hdd_model', 'HDD model', 'Detailed device', ['devices']),
  textDimension('hdd_serial_number', 'HDD serial number', 'Detailed device', ['devices']),
  textDimension('secondary_hdd_model', 'Secondary HDD model', 'Detailed device', ['devices']),
  textDimension('secondary_hdd_serial_number', 'Secondary HDD serial number', 'Detailed device', ['devices']),
  textDimension('marketplace_status', 'Marketplace PK status', 'Detailed device', ['devices']),
  textDimension('asin', 'ASIN', 'Detailed device', ['devices']),
  dateDimension('pk_date', 'Marketplace PK date', 'Detailed device', ['devices']),
  textDimension('marketplace_workflow_stage', 'Marketplace workflow stage', 'Marketplace', ['devices']),
  dateDimension('marketplace_activity_date', 'Marketplace activity date', 'Marketplace', ['devices']),
  textDimension('marketplace_activity_month', 'Marketplace activity month', 'Marketplace', ['devices']),
  textDimension('marketplace_actor', 'Marketplace worker', 'Marketplace', ['devices']),
  textDimension('marketplace_listing_status', 'Marketplace listing status', 'Marketplace', ['devices']),
  textDimension('marketplace_listed_type', 'Marketplace listed type', 'Marketplace', ['devices']),
  dateDimension('marketplace_processed_date', 'Marketplace processed date', 'Marketplace', ['devices']),
  dateDimension('marketplace_listed_date', 'Marketplace listed date', 'Marketplace', ['devices']),
  dateDimension('returned_date', 'Returned date', 'Marketplace', ['devices']),

  textDimension('rough_device_type', 'Rough inventory type', 'Rough inventory', ['rough_inventory']),
  textDimension('rough_count_text', 'Rough count entry', 'Rough inventory', ['rough_inventory']),
  numberDimension('rough_quantity', 'Rough numeric quantity', 'Rough inventory', ['rough_inventory']),
  textDimension('rough_weight_mode', 'Rough weight mode', 'Rough inventory', ['rough_inventory']),
  numberDimension('rough_manual_weight_lbs', 'Rough manual weight (lbs)', 'Rough inventory', ['rough_inventory']),
];

function distinctCount(records: ReportRecord[], key: '__company_id' | '__order_id'): number {
  return new Set(records.map((record) => record[key]).filter((value) => Number(value) > 0)).size;
}

function uniqueOrders(records: ReportRecord[]): ReportRecord[] {
  const values = new Map<number, ReportRecord>();
  for (const record of records) {
    if (!values.has(record.__order_id)) values.set(record.__order_id, record);
  }
  return [...values.values()];
}

function sumDistinctOrders(records: ReportRecord[], field: string): number {
  return uniqueOrders(records).reduce((total, record) => total + finiteNumber(record[field]), 0);
}

function averageDistinctOrders(records: ReportRecord[], field: string): number {
  const orders = uniqueOrders(records);
  return orders.length > 0 ? orders.reduce((total, record) => total + finiteNumber(record[field]), 0) / orders.length : 0;
}

function countDistinctOrdersWhere(records: ReportRecord[], predicate: (record: ReportRecord) => boolean): number {
  return new Set(
    records.filter(predicate).map((record) => record.__order_id).filter((value) => Number(value) > 0),
  ).size;
}

function isUninspectedLaptopUnit(record: ReportRecord): boolean {
  const category = cleanText(record.device_type) || cleanText(record.inventory_type);
  return category.toLowerCase() === 'laptop' && cleanText(record.next_step) === '';
}

export const REPORT_MEASURES: ReportMeasure[] = [
  {
    id: 'record_count',
    label: 'Source rows',
    category: 'Counts',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => records.length,
  },
  {
    id: 'workflow_event_count',
    label: 'Workflow events',
    category: 'Counts',
    datasets: ['workflow_events'],
    format: 'count',
    calculate: (records) => records.length,
  },
  {
    id: 'order_count',
    label: 'Orders',
    category: 'Counts',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => distinctCount(records, '__order_id'),
  },
  {
    id: 'company_count',
    label: 'Companies',
    category: 'Counts',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => distinctCount(records, '__company_id'),
  },
  {
    id: 'device_count',
    label: 'Detailed devices',
    category: 'Counts',
    datasets: ['orders', 'devices'],
    format: 'count',
    calculate: (records) =>
      records[0]?.__dataset === 'devices'
        ? records.length
        : records.reduce((total, record) => total + record.__device_count, 0),
  },
  {
    id: 'rough_line_count',
    label: 'Rough inventory lines',
    category: 'Counts',
    datasets: ['rough_inventory'],
    format: 'count',
    calculate: (records) => records.length,
  },
  {
    id: 'rough_quantity_sum',
    label: 'Rough inventory quantity',
    category: 'Counts',
    datasets: ['rough_inventory'],
    format: 'count',
    calculate: (records) => records.reduce((total, record) => total + record.__rough_quantity, 0),
  },
  {
    id: 'uninspected_units',
    label: 'Uninspected Units',
    category: 'Device quality',
    datasets: ['devices'],
    format: 'count',
    calculate: (records) => records.filter(isUninspectedLaptopUnit).length,
  },
  {
    id: 'serialized_device_count',
    label: 'Devices with serial number',
    category: 'Device quality',
    datasets: ['devices'],
    format: 'count',
    calculate: (records) => records.filter((record) => cleanText(record.serial_number) !== '').length,
  },
  {
    id: 'wiped_device_count',
    label: 'Data-wiped devices',
    category: 'Device quality',
    datasets: ['devices'],
    format: 'count',
    calculate: (records) => records.filter((record) => record.wipe_state === 'Data wiped').length,
  },
  {
    id: 'marketplace_device_count',
    label: 'Marketplace-prepared devices',
    category: 'Device quality',
    datasets: ['devices'],
    format: 'count',
    calculate: (records) =>
      records.filter((record) => cleanText(record.marketplace_status) !== '' || cleanText(record.asin) !== '').length,
  },
  {
    id: 'estimate_value_sum',
    label: 'Estimated value',
    category: 'Financial',
    datasets: WORKFLOW_DATASETS,
    format: 'currency',
    calculate: (records) => sumDistinctOrders(records, 'estimate_value'),
  },
  {
    id: 'estimate_value_average',
    label: 'Average estimated value',
    category: 'Financial',
    datasets: WORKFLOW_DATASETS,
    format: 'currency',
    calculate: (records) => averageDistinctOrders(records, 'estimate_value'),
  },
  {
    id: 'pickup_cost_sum',
    label: 'Pickup cost',
    category: 'Financial',
    datasets: WORKFLOW_DATASETS,
    format: 'currency',
    calculate: (records) => sumDistinctOrders(records, 'pickup_cost'),
  },
  {
    id: 'net_estimate_sum',
    label: 'Estimated value after pickup cost',
    category: 'Financial',
    datasets: ALL_DATASETS,
    format: 'currency',
    calculate: (records) => sumDistinctOrders(records, 'net_estimate_value'),
  },
  {
    id: 'pickup_weight_sum',
    label: 'Pickup weight (lbs)',
    category: 'Operations',
    datasets: ALL_DATASETS,
    format: 'number',
    calculate: (records) => sumDistinctOrders(records, 'pickup_total_weight_lbs'),
  },
  {
    id: 'pickup_inbound_count_sum',
    label: 'Inbound containers',
    category: 'Operations',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => sumDistinctOrders(records, 'pickup_inbound_count'),
  },
  {
    id: 'order_quantity_sum',
    label: 'Numeric order quantity',
    category: 'Operations',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => sumDistinctOrders(records, 'quantity_number'),
  },
  {
    id: 'pickup_photo_count',
    label: 'Pickup photos',
    category: 'Operations',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => sumDistinctOrders(records, 'pickup_photo_count'),
  },
  {
    id: 'picked_up_order_count',
    label: 'Picked-up orders',
    category: 'Workflow',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => countDistinctOrdersWhere(records, (record) => cleanText(record.picked_up_at) !== ''),
  },
  {
    id: 'completed_order_count',
    label: 'Completed orders',
    category: 'Workflow',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => countDistinctOrdersWhere(records, (record) => cleanText(record.delivered_date) !== ''),
  },
  {
    id: 'marketplace_order_count',
    label: 'Marketplace-pushed orders',
    category: 'Workflow',
    datasets: ALL_DATASETS,
    format: 'count',
    calculate: (records) => countDistinctOrdersWhere(records, (record) => cleanText(record.marketplace_pushed_at) !== ''),
  },
];

export const BLANK_FILTER_VALUE = '__blank__';

export const REPORT_FILTER_OPERATORS: Record<ReportFieldType, Array<{ id: ReportFilterOperator; label: string }>> = {
  text: [
    { id: 'equals', label: 'is' },
    { id: 'not_equals', label: 'is not' },
    { id: 'one_of', label: 'is any of' },
    { id: 'contains', label: 'contains' },
  ],
  date: [
    { id: 'equals', label: 'is' },
    { id: 'on_or_after', label: 'on/after' },
    { id: 'on_or_before', label: 'on/before' },
    { id: 'before', label: 'before' },
    { id: 'after', label: 'after' },
  ],
  number: [
    { id: 'equals', label: '=' },
    { id: 'not_equals', label: 'not =' },
    { id: 'greater_than', label: '>' },
    { id: 'less_than', label: '<' },
  ],
};

export function dimensionById(id: string): ReportDimension | undefined {
  return REPORT_DIMENSIONS.find((field) => field.id === id);
}

export function measureById(id: string): ReportMeasure | undefined {
  return REPORT_MEASURES.find((field) => field.id === id);
}

function finiteNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function optionalNumber(value: unknown): number | '' {
  if (value == null || cleanText(value) === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? number : '';
}

function leadingNumber(value: unknown): number | '' {
  const match = /^-?\d+(?:\.\d+)?/.exec(cleanText(value));
  return match ? finiteNumber(match[0]) : '';
}

function cleanText(value: unknown): string {
  return String(value ?? '').trim();
}

function displayText(value: unknown, fallback = 'Unassigned'): string {
  return cleanText(value) || fallback;
}

function statusLabel(value: unknown): string {
  return cleanText(value).replaceAll('_', ' ');
}

function datePrefix(value: unknown): string {
  const normalized = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}/.test(normalized) ? normalized.slice(0, 10) : '';
}

function monthPrefix(value: unknown): string {
  const normalized = datePrefix(value);
  return normalized ? normalized.slice(0, 7) : '';
}

function marketplaceListingStatus(value: unknown): string {
  const normalized = cleanText(value).toLowerCase();
  if (normalized === 'sold') return 'Sold';
  if (normalized === 'active listing' || normalized === 'listing active') return 'Active Listing';
  if (normalized === 'pending listing') return 'Pending Listing';
  return cleanText(value);
}

function marketplacePkStatusIsListed(value: unknown): boolean {
  return ['fba listing created', 'fbm listing created', 'other markets - listed'].includes(cleanText(value).toLowerCase());
}

function truthyFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function marketplaceStage(summary: Record<string, unknown>): string {
  const listingStatus = marketplaceListingStatus(summary.marketplace_listing_status);
  if (truthyFlag(summary.returned)) return 'Returns';
  if (listingStatus === 'Sold') return 'Sold';
  if (cleanText(summary.marketplace_processed_at) && listingStatus === 'Active Listing') return 'Listed';
  if (cleanText(summary.marketplace_processed_at)) return 'Processed';
  if (cleanText(summary.marketplace_pushed_at) && !marketplacePkStatusIsListed(summary.pk_status)) return 'Pending Processing';
  return '';
}

function marketplaceActivity(summary: Record<string, unknown>, stage: string): { at: string; actor: string } {
  if (stage === 'Returns') return { at: cleanText(summary.returned_date), actor: '' };
  if (stage === 'Sold') return { at: cleanText(summary.marketplace_listed_at), actor: cleanText(summary.marketplace_processed_by) };
  if (stage === 'Listed') return { at: cleanText(summary.marketplace_listed_at), actor: cleanText(summary.marketplace_processed_by) };
  if (stage === 'Processed') return { at: cleanText(summary.marketplace_processed_at), actor: cleanText(summary.marketplace_processed_by) };
  if (stage === 'Pending Processing') return { at: cleanText(summary.marketplace_pushed_at), actor: cleanText(summary.marketplace_pushed_by) };
  return { at: '', actor: '' };
}

function arrayText(value: unknown): string {
  if (!Array.isArray(value)) return cleanText(value);
  return value.map(cleanText).filter(Boolean).join(' | ');
}

function valueCount(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return cleanText(value) ? 1 : 0;
}

function pickupAddress(company: Company, order: Record<string, unknown>) {
  const pickupId = Number(order.pickup_address_id ?? 0);
  return (
    company.addresses.find((item) => item.id === pickupId) ??
    company.addresses.find((item) => item.kind === 'pickup') ??
    company.addresses.find((item) => item.kind === 'billing') ??
    null
  );
}

function orderContact(company: Company, order: Record<string, unknown>): { name: string; email: string; phone: string } {
  const userId = Number(order.company_user_id ?? 0);
  const user = company.users?.find((item) => item.id === userId);
  return {
    name: cleanText(user?.name ?? company.primary_contact_name),
    email: cleanText(user?.email ?? company.primary_email),
    phone: cleanText(user?.phone ?? company.primary_phone),
  };
}

function baseOrderRecord(company: Company, order: Record<string, unknown>, dataset: ReportDatasetId): ReportRecord {
  const payload = (order.crm_payload_json && typeof order.crm_payload_json === 'object'
    ? order.crm_payload_json
    : {}) as Record<string, unknown>;
  const inventory = (payload.inventory_detail && typeof payload.inventory_detail === 'object'
    ? payload.inventory_detail
    : {}) as Record<string, unknown>;
  const manual = (payload.manual && typeof payload.manual === 'object' ? payload.manual : {}) as Record<string, unknown>;
  const currentStatuses = (order.current_statuses && typeof order.current_statuses === 'object'
    ? order.current_statuses
    : {}) as Record<string, unknown>;
  const services = Array.isArray(manual.services)
    ? manual.services.map(cleanText).filter(Boolean)
    : Array.isArray(order.services)
      ? order.services.map(cleanText).filter(Boolean)
      : [];
  const statuses = Array.isArray(order.statuses) ? order.statuses.map(statusLabel).filter(Boolean) : [];
  const devices = Array.isArray(inventory.devices) ? inventory.devices : [];
  const address = pickupAddress(company, order);
  const contact = orderContact(company, order);
  const createdDate = datePrefix(order.created_at);
  const estimateValue = finiteNumber(order.estimate_value);
  const pickupCost = finiteNumber(order.pickup_cost);

  return {
    __dataset: dataset,
    __company_id: Number(company.id ?? 0),
    __order_id: Number(order.id ?? 0),
    __device_count: devices.length,
    __rough_quantity: 0,

    company_id: Number(company.id ?? 0),
    company_name: cleanText(company.name),
    primary_contact_name: cleanText(company.primary_contact_name),
    primary_email: cleanText(company.primary_email),
    primary_phone: cleanText(company.primary_phone),
    project_manager: cleanText(company.project_manager),
    customer_type: cleanText(company.customer_type),
    lead_channel: cleanText(company.lead_channel),
    hear_about_us: cleanText(company.hear_about_us),
    company_created_at: cleanText(company.created_at),
    company_created_date: datePrefix(company.created_at),
    company_created_month: monthPrefix(company.created_at),

    pickup_address: [address?.line1, address?.line2].map(cleanText).filter(Boolean).join(', '),
    pickup_city: cleanText(address?.city),
    pickup_state: cleanText(address?.state),
    pickup_zip: cleanText(address?.zip),
    pickup_country: cleanText(address?.country),
    pickup_by: cleanText(inventory.pickup_by),
    pickup_inbound_source: cleanText(order.pickup_inbound_source),
    pickup_inbound_count: optionalNumber(order.pickup_inbound_count),
    pickup_total_weight_lbs: optionalNumber(order.pickup_total_weight_lbs),
    pickup_notes: cleanText(order.pickup_notes),
    pickup_photo_count: valueCount(order.pickup_photos_json),
    pickup_signature_state: cleanText(order.pickup_signature) ? 'Captured' : '',

    order_internal_id: Number(order.id ?? 0),
    source_lead_id: Number(order.source_lead_id ?? 0),
    source_order_id: cleanText(order.source_order_id),
    title: cleanText(order.title),
    order_contact_name: contact.name,
    order_contact_email: contact.email,
    order_contact_phone: contact.phone,
    status: statusLabel(order.status),
    all_statuses: statuses.length > 0 ? statuses.join(' | ') : statusLabel(order.status),
    qualify_status: cleanText(order.qualify_status),
    source_system: cleanText(order.source_system),
    pickup_cost_status: cleanText(order.pickup_cost_status),
    marketplace_state: order.marketplace_pushed_at ? 'On marketplace' : 'Not pushed',
    account_manager: cleanText(inventory.account_manager ?? company.project_manager),
    services: services.join(' | '),
    type_of_equipment: cleanText(order.type_of_equipment),
    quantity_text: cleanText(order.quantity),
    quantity_number: leadingNumber(order.quantity),
    data_destruction_type: cleanText(order.data_destruction_type),
    order_message: cleanText(order.message),
    attachment_count: valueCount(order.attachments),
    attachment_names: arrayText(order.attachments),
    summary_layout: cleanText(inventory.summary_layout),
    tracking_number: cleanText(inventory.tracking_number),
    bol_count: valueCount(inventory.bol),
    certificate_count: valueCount(inventory.certificates),

    scheduled_status: statusLabel(currentStatuses.scheduled),
    serialization_status: statusLabel(currentStatuses.serialization),
    itad_serialization_status: statusLabel(currentStatuses.itad_serialization),
    data_wipe_status: statusLabel(currentStatuses.data_wipe),
    physical_destruction_status: statusLabel(currentStatuses.physical_destruction),
    buyback_status: statusLabel(currentStatuses.buyback),

    start_date: datePrefix(order.start_date),
    pickup_date: datePrefix(order.pickup_date),
    pickup_month: monthPrefix(order.pickup_date),
    created_at: cleanText(order.created_at),
    created_date: createdDate,
    created_month: createdDate ? createdDate.slice(0, 7) : '',
    updated_at: cleanText(order.updated_at),
    updated_date: datePrefix(order.updated_at),
    picked_up_at: cleanText(order.picked_up_at),
    picked_up_date: datePrefix(order.picked_up_at),
    serialization_pending_at: cleanText(order.serialization_pending_at),
    serialization_pending_date: datePrefix(order.serialization_pending_at),
    delivered_date: datePrefix(inventory.delivered_date),
    marketplace_pushed_at: cleanText(order.marketplace_pushed_at),
    marketplace_pushed_date: datePrefix(order.marketplace_pushed_at),

    estimate_value: estimateValue,
    pickup_cost: pickupCost,
    net_estimate_value: estimateValue - pickupCost,
  };
}

function workflowActivityRecord(activity: Record<string, unknown>, track: string): Record<string, unknown> {
  const updatedBy = (activity.updated_by && typeof activity.updated_by === 'object'
    ? activity.updated_by
    : {}) as Record<string, unknown>;
  const activityAt = cleanText(activity.updated_at);

  return {
    workflow_track: track,
    workflow_track_label: WORKFLOW_TRACK_LABELS[track] ?? statusLabel(track),
    workflow_status: statusLabel(activity.status),
    workflow_activity_at: activityAt,
    workflow_activity_date: datePrefix(activityAt),
    workflow_activity_month: monthPrefix(activityAt),
    workflow_actor: cleanText(updatedBy.name ?? updatedBy.email),
    workflow_actor_email: cleanText(updatedBy.email),
  };
}

export function buildReportRecords(companies: Company[], dataset: ReportDatasetId): ReportRecord[] {
  const records: ReportRecord[] = [];

  for (const company of companies) {
    for (const rawOrder of company.orders ?? []) {
      const order = rawOrder as unknown as Record<string, unknown>;
      const base = baseOrderRecord(company, order, dataset);
      if (dataset === 'orders') {
        records.push(base);
        continue;
      }

      const payload = (order.crm_payload_json && typeof order.crm_payload_json === 'object'
        ? order.crm_payload_json
        : {}) as Record<string, unknown>;
      const inventory = (payload.inventory_detail && typeof payload.inventory_detail === 'object'
        ? payload.inventory_detail
        : {}) as Record<string, unknown>;

      if (dataset === 'workflow_events') {
        const activity = (payload.current_status_activity && typeof payload.current_status_activity === 'object'
          ? payload.current_status_activity
          : {}) as Record<string, unknown>;
        for (const [track, rawActivity] of Object.entries(activity)) {
          if (!rawActivity || typeof rawActivity !== 'object') continue;
          const event = workflowActivityRecord(rawActivity as Record<string, unknown>, track);
          if (!cleanText(event.workflow_status) && !cleanText(event.workflow_activity_at)) continue;
          records.push({
            ...base,
            ...event,
            __device_count: 0,
            __rough_quantity: 0,
          });
        }
        continue;
      }

      if (dataset === 'rough_inventory') {
        const rough = (inventory.rough_summary && typeof inventory.rough_summary === 'object'
          ? inventory.rough_summary
          : {}) as Record<string, unknown>;
        const lines = Array.isArray(rough.lines) ? rough.lines : [];
        for (const rawLine of lines) {
          if (!rawLine || typeof rawLine !== 'object') continue;
          const line = rawLine as Record<string, unknown>;
          const quantity = finiteNumber(leadingNumber(line.count));
          records.push({
            ...base,
            __device_count: 0,
            __rough_quantity: quantity,
            rough_device_type: cleanText(line.device_type),
            rough_count_text: cleanText(line.count),
            rough_quantity: quantity,
            rough_weight_mode: cleanText(line.weight_mode),
            rough_manual_weight_lbs: optionalNumber(line.weight_lbs),
          });
        }
        continue;
      }

      const devices = Array.isArray(inventory.devices) ? inventory.devices : [];
      for (const rawDevice of devices) {
        if (!rawDevice || typeof rawDevice !== 'object') continue;
        const device = rawDevice as Record<string, unknown>;
        const summary = (device.summary && typeof device.summary === 'object' ? device.summary : {}) as Record<string, unknown>;
        const stage = marketplaceStage(summary);
        const marketplace = marketplaceActivity(summary, stage);
        records.push({
          ...base,
          __device_count: 1,
          inventory_type: cleanText(device.inventory_type ?? summary.device_type),
          device_type: cleanText(summary.device_type),
          inventory_number: cleanText(device.inventory_number),
          device_order_id: cleanText(summary.order_id),
          part_number: cleanText(summary.part_number),
          serial_number: cleanText(summary.serial_number),
          model_type: cleanText(summary.model_type),
          processor: cleanText(summary.processor),
          gpu: cleanText(summary.gpu),
          ram: cleanText(summary.ram),
          storage: cleanText(summary.storage),
          os: cleanText(summary.os),
          battery_health: cleanText(summary.battery_health),
          display: cleanText(summary.display),
          touch: cleanText(summary.touch),
          location: cleanText(summary.location),
          grade: cleanText(summary.cosmetic_condition_grade),
          device_notes: cleanText(summary.notes),
          next_step: cleanText(summary.next_step),
          wipe_state: summary.data_wipe_enabled ? 'Data wiped' : 'Not wiped',
          wipe_date: datePrefix(summary.data_wipe_calendar),
          hdd_model: cleanText(summary.hdd_model),
          hdd_serial_number: cleanText(summary.hdd_serial_number),
          secondary_hdd_model: cleanText(summary.secondary_hdd_model),
          secondary_hdd_serial_number: cleanText(summary.secondary_hdd_serial_number),
          marketplace_status: cleanText(summary.pk_status),
          pk_date: datePrefix(summary.pk_date),
          asin: cleanText(summary.asin),
          pk_team_notes: cleanText(summary.pk_team_notes),
          marketplace_workflow_stage: stage,
          marketplace_activity_at: marketplace.at,
          marketplace_activity_date: datePrefix(marketplace.at),
          marketplace_activity_month: monthPrefix(marketplace.at),
          marketplace_actor: marketplace.actor,
          marketplace_listing_status: marketplaceListingStatus(summary.marketplace_listing_status),
          marketplace_listed_type: cleanText(summary.marketplace_listed_type),
          marketplace_processed_at: cleanText(summary.marketplace_processed_at),
          marketplace_processed_by: cleanText(summary.marketplace_processed_by),
          marketplace_processed_date: datePrefix(summary.marketplace_processed_at),
          marketplace_listed_at: cleanText(summary.marketplace_listed_at),
          marketplace_listed_date: datePrefix(summary.marketplace_listed_at),
          returned_date: datePrefix(summary.returned_date),
        });
      }
    }
  }

  return records;
}

export function canonicalFieldValue(record: ReportRecord, fieldId: string): string {
  const field = dimensionById(fieldId);
  const raw = record[fieldId];
  if (field?.type === 'number') {
    const text = cleanText(raw);
    return text === '' ? '' : String(finiteNumber(raw));
  }
  if (field?.type === 'date') {
    return datePrefix(raw);
  }
  return cleanText(raw);
}

export function formatFilterOptionLabel(value: string): string {
  return value === BLANK_FILTER_VALUE ? 'Unassigned' : value;
}

export function normalizeReportFilter(filter: ReportFilter): ReportFilter | null {
  const field = dimensionById(filter.fieldId);
  if (!field) return null;
  const allowedOperators = REPORT_FILTER_OPERATORS[field.type];
  const operator = allowedOperators.some((item) => item.id === filter.operator)
    ? filter.operator
    : allowedOperators[0].id;
  return { ...filter, operator };
}

export function sanitizeReportFilters(filters: ReportFilter[], dataset?: ReportDatasetId): ReportFilter[] {
  return filters
    .map(normalizeReportFilter)
    .filter((filter): filter is ReportFilter => Boolean(filter))
    .filter((filter) => !dataset || dimensionById(filter.fieldId)?.datasets.includes(dataset));
}

function comparableFieldValue(record: ReportRecord, fieldId: string): string {
  return canonicalFieldValue(record, fieldId).toLowerCase();
}

function comparableFilterValue(filter: ReportFilter, field: ReportDimension): string {
  if (filter.value === BLANK_FILTER_VALUE) return '';
  if (field.type === 'date') return datePrefix(filter.value);
  return cleanText(filter.value).toLowerCase();
}

function matchesBlankFilter(record: ReportRecord, filter: ReportFilter): boolean {
  const isBlank = canonicalFieldValue(record, filter.fieldId) === '';
  if (filter.operator === 'not_equals') return !isBlank;
  return isBlank;
}

export function applyReportFilters(records: ReportRecord[], filters: ReportFilter[]): ReportRecord[] {
  const active = sanitizeReportFilters(filters).filter((filter) => filter.value.trim() !== '');
  if (active.length === 0) return records;

  return records.filter((record) =>
    active.every((filter) => {
      const field = dimensionById(filter.fieldId);
      if (!field) return true;
      if (filter.value === BLANK_FILTER_VALUE) return matchesBlankFilter(record, filter);

      if (field.type === 'number') {
        const actualText = canonicalFieldValue(record, filter.fieldId);
        if (actualText === '') return filter.operator === 'not_equals';
        const actual = finiteNumber(actualText);
        const expected = finiteNumber(filter.value);
        if (filter.operator === 'not_equals') return actual !== expected;
        if (filter.operator === 'greater_than') return actual > expected;
        if (filter.operator === 'less_than') return actual < expected;
        return actual === expected;
      }

      const actual = comparableFieldValue(record, filter.fieldId);
      const expected = comparableFilterValue(filter, field);
      switch (filter.operator) {
        case 'one_of':
          return filter.value
            .split('|')
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean)
            .includes(actual);
        case 'not_equals':
          return actual !== expected;
        case 'contains':
          return actual.includes(expected);
        case 'before':
          return actual !== '' && actual < expected;
        case 'after':
          return actual !== '' && actual > expected;
        case 'on_or_before':
          return actual !== '' && actual <= expected;
        case 'on_or_after':
          return actual !== '' && actual >= expected;
        case 'equals':
        default:
          return actual === expected;
      }
    }),
  );
}

export function reportFilterOptions(records: ReportRecord[], fieldId: string, limit = 200): string[] {
  const values = records.map((record) => canonicalFieldValue(record, fieldId));
  const hasBlank = values.some((value) => value === '');
  const distinct = [...new Set(values.filter(Boolean))].sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }),
  );
  const options = hasBlank ? [BLANK_FILTER_VALUE, ...distinct] : distinct;
  return options.slice(0, limit);
}

function groupDisplayValue(record: ReportRecord, dimensionId: string): string {
  return displayText(record[dimensionId]);
}

export function aggregateReportRecords(
  records: ReportRecord[],
  dimensionIds: string[],
  measureIds: string[],
): AggregatedReportRow[] {
  const groups = new Map<string, ReportRecord[]>();
  if (dimensionIds.length === 0) {
    groups.set('All records', records);
  } else {
    for (const record of records) {
      const values = dimensionIds.map((id) => groupDisplayValue(record, id));
      const key = JSON.stringify(values);
      const current = groups.get(key);
      if (current) current.push(record);
      else groups.set(key, [record]);
    }
  }

  return [...groups.entries()]
    .map(([key, groupRecords]) => {
      const row: AggregatedReportRow = { __key: key };
      for (const dimensionId of dimensionIds) {
        row[dimensionId] = groupDisplayValue(groupRecords[0], dimensionId);
      }
      for (const measureId of measureIds) {
        const measure = measureById(measureId);
        row[measureId] = measure ? measure.calculate(groupRecords) : 0;
      }
      return row;
    })
    .sort((left, right) => {
      const firstMeasure = measureIds[0];
      if (firstMeasure) return Number(right[firstMeasure] ?? 0) - Number(left[firstMeasure] ?? 0);
      const firstDimension = dimensionIds[0];
      return String(left[firstDimension] ?? '').localeCompare(String(right[firstDimension] ?? ''));
    });
}

export function formatMeasureValue(measureId: string, value: unknown): string {
  const measure = measureById(measureId);
  const number = finiteNumber(value);
  if (measure?.format === 'currency') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(number);
  }
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: measure?.format === 'count' ? 0 : 2,
  }).format(number);
}

const sourceColumn = (
  id: string,
  label: string,
  datasets: ReportDatasetId[] = ALL_DATASETS,
): ReportSourceColumn => ({ id, label, datasets });

export const REPORT_SOURCE_COLUMNS: ReportSourceColumn[] = [
  sourceColumn('company_id', 'Company ID'),
  sourceColumn('company_name', 'Company'),
  sourceColumn('primary_contact_name', 'Company primary contact'),
  sourceColumn('primary_email', 'Company primary email'),
  sourceColumn('primary_phone', 'Company primary phone'),
  sourceColumn('project_manager', 'Project manager'),
  sourceColumn('customer_type', 'Customer type'),
  sourceColumn('lead_channel', 'Lead channel'),
  sourceColumn('hear_about_us', 'How they heard about us'),
  sourceColumn('company_created_at', 'Company created timestamp'),
  sourceColumn('pickup_address', 'Pickup address'),
  sourceColumn('pickup_city', 'Pickup city'),
  sourceColumn('pickup_state', 'Pickup state'),
  sourceColumn('pickup_zip', 'Pickup ZIP'),
  sourceColumn('pickup_country', 'Pickup country'),
  sourceColumn('pickup_by', 'Pickup by'),
  sourceColumn('pickup_inbound_source', 'Inbound source'),
  sourceColumn('pickup_inbound_count', 'Inbound container count'),
  sourceColumn('pickup_total_weight_lbs', 'Pickup weight (lbs)'),
  sourceColumn('pickup_notes', 'Pickup notes'),
  sourceColumn('pickup_photo_count', 'Pickup photo count'),
  sourceColumn('pickup_signature_state', 'Pickup signature'),
  sourceColumn('order_internal_id', 'Internal order ID'),
  sourceColumn('source_lead_id', 'Source lead ID'),
  sourceColumn('source_order_id', 'ERP order ID'),
  sourceColumn('title', 'Order title'),
  sourceColumn('order_contact_name', 'Order contact name'),
  sourceColumn('order_contact_email', 'Order contact email'),
  sourceColumn('order_contact_phone', 'Order contact phone'),
  sourceColumn('status', 'Primary current status'),
  sourceColumn('all_statuses', 'All current statuses'),
  sourceColumn('scheduled_status', 'Scheduled status'),
  sourceColumn('serialization_status', 'Serialization status'),
  sourceColumn('inbound_asset_processing_status', 'Inbound asset processing status'),
  sourceColumn('itad_serialization_status', 'ITAD serialization status'),
  sourceColumn('data_wipe_status', 'Data wipe status'),
  sourceColumn('physical_destruction_status', 'Physical destruction status'),
  sourceColumn('buyback_status', 'Buyback status'),
  sourceColumn('workflow_track_label', 'Workflow', ['workflow_events']),
  sourceColumn('workflow_status', 'Workflow status', ['workflow_events']),
  sourceColumn('workflow_activity_at', 'Workflow activity timestamp', ['workflow_events']),
  sourceColumn('workflow_activity_date', 'Workflow activity date', ['workflow_events']),
  sourceColumn('workflow_actor', 'Worked by', ['workflow_events']),
  sourceColumn('workflow_actor_email', 'Worker email', ['workflow_events']),
  sourceColumn('qualify_status', 'Qualification'),
  sourceColumn('source_system', 'Source system'),
  sourceColumn('pickup_cost_status', 'Pickup cost status'),
  sourceColumn('account_manager', 'Account manager'),
  sourceColumn('services', 'Selected services'),
  sourceColumn('type_of_equipment', 'Equipment summary'),
  sourceColumn('quantity_text', 'Order quantity entry'),
  sourceColumn('quantity_number', 'Numeric order quantity'),
  sourceColumn('data_destruction_type', 'Data destruction type'),
  sourceColumn('order_message', 'Order message'),
  sourceColumn('attachment_count', 'Attachment count'),
  sourceColumn('attachment_names', 'Attachment names'),
  sourceColumn('summary_layout', 'Inventory summary layout'),
  sourceColumn('tracking_number', 'Tracking number'),
  sourceColumn('bol_count', 'BOL count'),
  sourceColumn('certificate_count', 'Certificate count'),
  sourceColumn('start_date', 'Start date'),
  sourceColumn('pickup_date', 'Pickup date'),
  sourceColumn('created_at', 'Order created timestamp'),
  sourceColumn('updated_at', 'Order updated timestamp'),
  sourceColumn('picked_up_at', 'Picked-up timestamp'),
  sourceColumn('serialization_pending_at', 'Serialization pending timestamp'),
  sourceColumn('delivered_date', 'Completed date'),
  sourceColumn('marketplace_pushed_at', 'Marketplace pushed timestamp'),
  sourceColumn('estimate_value', 'Estimated value'),
  sourceColumn('pickup_cost', 'Pickup cost'),
  sourceColumn('net_estimate_value', 'Estimated value after pickup cost'),
  sourceColumn('inventory_type', 'Equipment type', ['orders']),
  sourceColumn('rough_count', 'Rough inventory count', ['orders']),
  sourceColumn('summary_count', 'Summary table count', ['orders']),
  sourceColumn('order_count', 'Orders', ['orders']),

  sourceColumn('inventory_type', 'Inventory type', ['devices']),
  sourceColumn('device_type', 'Device category', ['devices']),
  sourceColumn('inventory_number', 'Inventory sequence', ['devices']),
  sourceColumn('device_order_id', 'Device order ID', ['devices']),
  sourceColumn('part_number', 'Part number', ['devices']),
  sourceColumn('serial_number', 'Serial number', ['devices']),
  sourceColumn('model_type', 'Model', ['devices']),
  sourceColumn('processor', 'Processor', ['devices']),
  sourceColumn('gpu', 'GPU', ['devices']),
  sourceColumn('ram', 'RAM', ['devices']),
  sourceColumn('storage', 'Storage', ['devices']),
  sourceColumn('os', 'Operating system', ['devices']),
  sourceColumn('battery_health', 'Battery health', ['devices']),
  sourceColumn('display', 'Display', ['devices']),
  sourceColumn('touch', 'Touch', ['devices']),
  sourceColumn('location', 'Location', ['devices']),
  sourceColumn('grade', 'Condition grade', ['devices']),
  sourceColumn('device_notes', 'Device notes', ['devices']),
  sourceColumn('next_step', 'Next step', ['devices']),
  sourceColumn('wipe_state', 'Data wipe state', ['devices']),
  sourceColumn('wipe_date', 'Data wipe date', ['devices']),
  sourceColumn('hdd_model', 'HDD model', ['devices']),
  sourceColumn('hdd_serial_number', 'HDD serial number', ['devices']),
  sourceColumn('secondary_hdd_model', 'Secondary HDD model', ['devices']),
  sourceColumn('secondary_hdd_serial_number', 'Secondary HDD serial number', ['devices']),
  sourceColumn('marketplace_status', 'Marketplace PK status', ['devices']),
  sourceColumn('pk_date', 'Marketplace PK date', ['devices']),
  sourceColumn('asin', 'ASIN', ['devices']),
  sourceColumn('pk_team_notes', 'Marketplace team notes', ['devices']),
  sourceColumn('marketplace_workflow_stage', 'Marketplace workflow stage', ['devices']),
  sourceColumn('marketplace_activity_at', 'Marketplace activity timestamp', ['devices']),
  sourceColumn('marketplace_activity_date', 'Marketplace activity date', ['devices']),
  sourceColumn('marketplace_actor', 'Marketplace worker', ['devices']),
  sourceColumn('marketplace_listing_status', 'Marketplace listing status', ['devices']),
  sourceColumn('marketplace_listed_type', 'Marketplace listed type', ['devices']),
  sourceColumn('marketplace_processed_at', 'Marketplace processed timestamp', ['devices']),
  sourceColumn('marketplace_processed_by', 'Marketplace processed by', ['devices']),
  sourceColumn('marketplace_listed_at', 'Marketplace listed timestamp', ['devices']),
  sourceColumn('returned_date', 'Returned date', ['devices']),

  sourceColumn('rough_device_type', 'Rough inventory type', ['rough_inventory']),
  sourceColumn('rough_count_text', 'Rough count entry', ['rough_inventory']),
  sourceColumn('rough_quantity', 'Rough numeric quantity', ['rough_inventory']),
  sourceColumn('rough_weight_mode', 'Rough weight mode', ['rough_inventory']),
  sourceColumn('rough_manual_weight_lbs', 'Rough manual weight (lbs)', ['rough_inventory']),
];

function csvCell(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const normalized = cleanText(value);
  const protectedValue = /^[=+\-@]/.test(normalized) ? `'${normalized}` : normalized;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}

function csvDocument(headers: string[], rows: unknown[][]): string {
  return `\uFEFF${[headers.map(csvCell), ...rows.map((row) => row.map(csvCell))]
    .map((row) => row.join(','))
    .join('\r\n')}`;
}

export function reportRowsToCsv(
  rows: AggregatedReportRow[],
  dimensionIds: string[],
  measureIds: string[],
  totals?: AggregatedReportRow,
): string {
  const ids = [...dimensionIds, ...measureIds];
  const labels = ids.map((id) => dimensionById(id)?.label ?? measureById(id)?.label ?? id);
  const values = rows.map((row) => ids.map((id) => row[id]));
  if (totals && dimensionIds.length > 0 && measureIds.length > 0) {
    values.push(ids.map((id, index) => (dimensionIds.includes(id) ? (index === 0 ? 'TOTAL' : '') : totals[id] ?? 0)));
  }
  return csvDocument(labels, values);
}

export function sourceRecordsToCsv(records: ReportRecord[], dataset: ReportDatasetId): string {
  const columns = REPORT_SOURCE_COLUMNS.filter((column) => column.datasets.includes(dataset));
  return csvDocument(
    columns.map((column) => column.label),
    records.map((record) => columns.map((column) => record[column.id])),
  );
}
