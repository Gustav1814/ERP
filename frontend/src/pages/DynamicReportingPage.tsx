import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  Filter,
  GripVertical,
  Layers3,
  LineChart as LineChartIcon,
  ListPlus,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sigma,
  Shield,
  Table2,
  Trash2,
  Truck,
  type LucideIcon,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCompaniesSync } from '@/src/context/CompaniesSyncContext';
import { Card, Empty, KpiTile, PageHeader, PageLoader, PaginationBar, TableShell, Td, Th, ThemedSelect } from '@/src/components/ui';
import { useClientPagination } from '@/src/lib/pagination';
import { ERP_NAV_PERMISSIONS, readStoredPermissions } from '@/src/lib/erpPermissions';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmDeleteRecord } from '@/src/lib/confirmAction';
import { cn } from '@/src/lib/utils';
import {
  REPORT_DIMENSIONS,
  REPORT_FILTER_OPERATORS,
  REPORT_MEASURES,
  aggregateReportRecords,
  applyReportFilters,
  BLANK_FILTER_VALUE,
  buildReportRecords,
  dimensionById,
  formatFilterOptionLabel,
  formatMeasureValue,
  measureById,
  normalizeReportFilter,
  reportFilterOptions,
  reportRowsToCsv,
  sanitizeReportFilters,
  sourceRecordsToCsv,
  type ReportDatasetId,
  type ReportFieldKind,
  type ReportFilter,
  type ReportVisualization,
} from '@/src/features/reporting/reportingEngine';

type DragPayload = {
  id: string;
  kind: ReportFieldKind;
};

type SavedReportView = {
  id: string;
  name: string;
  dataset: ReportDatasetId;
  dimensions: string[];
  measures: string[];
  filters: ReportFilter[];
  visualization: ReportVisualization;
};

type WorkflowPresetGroup = 'Inbound Asset Processing' | 'ITAD Processing Center' | 'Marketplace' | 'Detailed Devices';
type ReportingUiDatasetId = 'orders' | 'devices';
type ReportMode = 'preset' | 'custom';
type ItadPresetStage = 'all' | 'pending' | 'in_progress' | 'completed';

type WorkflowPreset = {
  id: string;
  group: WorkflowPresetGroup;
  label: string;
  detail: string;
  dataset: ReportDatasetId;
  dimensions: string[];
  measures: string[];
  visualization: ReportVisualization;
  dateField: { id: string; label: string };
  filters: Array<Omit<ReportFilter, 'id'>>;
  icon: LucideIcon;
};

const SAVED_REPORTS_KEY = 'erp_dynamic_reporting_views';
const FIXED_DIMENSION_ID = 'source_order_id';
const UI_DATASETS = new Set<ReportDatasetId>(['orders', 'devices']);
const ITAD_PRESET_STAGE_OPTIONS: Array<{ id: ItadPresetStage; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
];
const WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'inbound_all',
    group: 'Inbound Asset Processing',
    label: 'Full Inbound Workflow',
    detail: 'All inbound asset processing stages by company, inbound source, status, and date.',
    dataset: 'orders',
    dimensions: ['company_name', 'serialization_status', 'created_date'],
    measures: ['order_count', 'pickup_inbound_count_sum'],
    visualization: 'bar',
    dateField: { id: 'created_date', label: 'Order created date' },
    filters: [],
    icon: Truck,
  },
  {
    id: 'inbound_dock_received',
    group: 'Inbound Asset Processing',
    label: 'Dock Received',
    detail: 'Orders received into the dock before inbound sorting starts.',
    dataset: 'orders',
    dimensions: ['company_name', 'scheduled_status', 'pickup_date'],
    measures: ['order_count', 'pickup_inbound_count_sum'],
    visualization: 'bar',
    dateField: { id: 'pickup_date', label: 'Pickup date' },
    filters: [
      { fieldId: 'scheduled_status', operator: 'equals', value: 'scheduled' },
      { fieldId: 'serialization_status', operator: 'equals', value: BLANK_FILTER_VALUE },
    ],
    icon: Truck,
  },
  {
    id: 'inbound_pending_processing',
    group: 'Inbound Asset Processing',
    label: 'Pending Processing',
    detail: 'Dock-received orders waiting for inbound asset processing.',
    dataset: 'orders',
    dimensions: ['company_name', 'serialization_status', 'created_date'],
    measures: ['order_count', 'pickup_inbound_count_sum'],
    visualization: 'bar',
    dateField: { id: 'created_date', label: 'Order created date' },
    filters: [{ fieldId: 'serialization_status', operator: 'equals', value: 'serialization pending' }],
    icon: Truck,
  },
  {
    id: 'inbound_sorting_in_progress',
    group: 'Inbound Asset Processing',
    label: 'Sorting In Progress',
    detail: 'Orders actively moving through inbound asset processing.',
    dataset: 'orders',
    dimensions: ['company_name', 'serialization_status', 'updated_date'],
    measures: ['order_count', 'pickup_inbound_count_sum'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'serialization_status', operator: 'equals', value: 'serialization in progress' }],
    icon: Truck,
  },
  {
    id: 'inbound_sorting_complete',
    group: 'Inbound Asset Processing',
    label: 'Sorting Complete',
    detail: 'Orders ready to move from inbound processing into ITAD serialization.',
    dataset: 'orders',
    dimensions: ['company_name', 'serialization_status', 'updated_date'],
    measures: ['order_count', 'pickup_inbound_count_sum'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'serialization_status', operator: 'equals', value: 'serialization completed' }],
    icon: Truck,
  },
  {
    id: 'itad_all',
    group: 'ITAD Processing Center',
    label: 'Full ITAD Workflow',
    detail: 'Serialization, data wipe, destruction, and buyback status by order.',
    dataset: 'orders',
    dimensions: ['company_name', 'itad_serialization_status', 'data_wipe_status', 'physical_destruction_status', 'buyback_status'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'serialization_status', operator: 'equals', value: 'serialization completed' }],
    icon: Shield,
  },
  {
    id: 'itad_serialization',
    group: 'ITAD Processing Center',
    label: 'Serialization',
    detail: 'Orders in the ITAD serialization queue.',
    dataset: 'orders',
    dimensions: ['company_name', 'itad_serialization_status', 'updated_date'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'itad_serialization_status', operator: 'not_equals', value: BLANK_FILTER_VALUE }],
    icon: Shield,
  },
  {
    id: 'itad_data_wipe',
    group: 'ITAD Processing Center',
    label: 'Data Wipe',
    detail: 'Orders in the data wipe workflow.',
    dataset: 'orders',
    dimensions: ['company_name', 'data_wipe_status', 'updated_date'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'data_wipe_status', operator: 'not_equals', value: BLANK_FILTER_VALUE }],
    icon: Shield,
  },
  {
    id: 'itad_physical_destruction',
    group: 'ITAD Processing Center',
    label: 'Physical Destruction',
    detail: 'Orders in the physical destruction workflow.',
    dataset: 'orders',
    dimensions: ['company_name', 'physical_destruction_status', 'updated_date'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'physical_destruction_status', operator: 'not_equals', value: BLANK_FILTER_VALUE }],
    icon: Shield,
  },
  {
    id: 'itad_buyback',
    group: 'ITAD Processing Center',
    label: 'Buyback',
    detail: 'Orders in the buyback workflow.',
    dataset: 'orders',
    dimensions: ['company_name', 'buyback_status', 'updated_date'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'updated_date', label: 'Order updated date' },
    filters: [{ fieldId: 'buyback_status', operator: 'not_equals', value: BLANK_FILTER_VALUE }],
    icon: Shield,
  },
  {
    id: 'devices_all',
    group: 'Detailed Devices',
    label: 'All Detailed Devices',
    detail: 'Device-level reporting by category, next step, grade, and company.',
    dataset: 'devices',
    dimensions: ['company_name', 'device_type', 'next_step', 'grade'],
    measures: ['device_count'],
    visualization: 'bar',
    dateField: { id: 'created_date', label: 'Order created date' },
    filters: [],
    icon: Database,
  },
  {
    id: 'devices_uninspected',
    group: 'Detailed Devices',
    label: 'Uninspected Units',
    detail: 'Laptop units where next step is blank.',
    dataset: 'devices',
    dimensions: ['company_name', 'device_type', 'next_step'],
    measures: ['device_count', 'uninspected_units'],
    visualization: 'bar',
    dateField: { id: 'created_date', label: 'Order created date' },
    filters: [
      { fieldId: 'device_type', operator: 'equals', value: 'Laptop' },
      { fieldId: 'next_step', operator: 'equals', value: BLANK_FILTER_VALUE },
    ],
    icon: Database,
  },
  {
    id: 'devices_marketplace',
    group: 'Detailed Devices',
    label: 'Device Marketplace Prep',
    detail: 'Device-level marketplace status, ASIN, and PK prep reporting.',
    dataset: 'devices',
    dimensions: ['company_name', 'device_type', 'marketplace_status', 'pk_date'],
    measures: ['device_count', 'marketplace_device_count'],
    visualization: 'bar',
    dateField: { id: 'pk_date', label: 'Marketplace PK date' },
    filters: [],
    icon: Database,
  },
  {
    id: 'marketplace_all',
    group: 'Marketplace',
    label: 'Full Marketplace Workflow',
    detail: 'Marketplace push state and pushed-order volume by company and date.',
    dataset: 'orders',
    dimensions: ['company_name', 'marketplace_state', 'marketplace_pushed_date'],
    measures: ['order_count', 'marketplace_order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_pushed_date', label: 'Marketplace pushed date' },
    filters: [],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_not_pushed',
    group: 'Marketplace',
    label: 'Not Pushed',
    detail: 'Orders not yet pushed to marketplace.',
    dataset: 'orders',
    dimensions: ['company_name', 'marketplace_state', 'created_date'],
    measures: ['order_count'],
    visualization: 'bar',
    dateField: { id: 'created_date', label: 'Order created date' },
    filters: [{ fieldId: 'marketplace_state', operator: 'equals', value: 'Not pushed' }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_pushed',
    group: 'Marketplace',
    label: 'Pushed',
    detail: 'Orders pushed to marketplace by pushed date.',
    dataset: 'orders',
    dimensions: ['company_name', 'marketplace_state', 'marketplace_pushed_date'],
    measures: ['order_count', 'marketplace_order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_pushed_date', label: 'Marketplace pushed date' },
    filters: [{ fieldId: 'marketplace_state', operator: 'equals', value: 'On marketplace' }],
    icon: FileSpreadsheet,
  },
];
const DEFAULT_WORKFLOW_PRESET = WORKFLOW_PRESETS[0];
const CHART_COLORS = [
  'var(--accent)',
  'var(--sky)',
  'var(--emerald)',
  'var(--amber)',
  'var(--rose)',
  '#7c3aed',
  '#0891b2',
  '#65a30d',
  '#db2777',
  '#9333ea',
];

function readSavedViews(): SavedReportView[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SAVED_REPORTS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedViews(views: SavedReportView[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SAVED_REPORTS_KEY, JSON.stringify(views));
}

function withFixedDimension(ids: string[]): string[] {
  return [FIXED_DIMENSION_ID, ...ids.filter((id) => id !== FIXED_DIMENSION_ID)];
}

function defaultWorkflowDateRange(): { from: string; to: string } {
  return { from: '', to: '' };
}

function itadPresetStatusField(presetId: string): { fieldId: string; statusPrefix: string } | null {
  switch (presetId) {
    case 'itad_serialization':
      return { fieldId: 'itad_serialization_status', statusPrefix: 'itad serialization' };
    case 'itad_data_wipe':
      return { fieldId: 'data_wipe_status', statusPrefix: 'data wipe' };
    case 'itad_physical_destruction':
      return { fieldId: 'physical_destruction_status', statusPrefix: 'physical destruction' };
    case 'itad_buyback':
      return { fieldId: 'buyback_status', statusPrefix: 'buyback' };
    default:
      return null;
  }
}

function itadPresetStageFilter(preset: WorkflowPreset, stage: ItadPresetStage): Omit<ReportFilter, 'id'> | null {
  if (stage === 'all') return null;
  const status = itadPresetStatusField(preset.id);
  if (!status) return null;

  if (stage === 'pending') {
    return {
      fieldId: status.fieldId,
      operator: 'one_of',
      value: `${status.statusPrefix} scheduled|${status.statusPrefix} pending`,
    };
  }

  return {
    fieldId: status.fieldId,
    operator: 'equals',
    value: `${status.statusPrefix} ${stage === 'in_progress' ? 'in progress' : 'completed'}`,
  };
}

function setDragPayload(event: DragEvent, payload: DragPayload): void {
  event.dataTransfer.effectAllowed = 'copyMove';
  event.dataTransfer.setData('application/x-erp-report-field', JSON.stringify(payload));
}

function readDragPayload(event: DragEvent): DragPayload | null {
  try {
    const parsed = JSON.parse(event.dataTransfer.getData('application/x-erp-report-field'));
    if (!parsed || typeof parsed.id !== 'string' || (parsed.kind !== 'dimension' && parsed.kind !== 'measure')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function FieldCard({
  id,
  label,
  kind,
  selected,
  onAdd,
}: {
  key?: string;
  id: string;
  label: string;
  kind: ReportFieldKind;
  selected: boolean;
  onAdd: () => void;
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => setDragPayload(event, { id, kind })}
      onClick={onAdd}
      className={cn(
        'group flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[12px] transition-all',
        selected
          ? 'border-accent/35 bg-accent/10 text-accent'
          : 'border-divider bg-subtle/35 text-fg hover:border-accent/25 hover:bg-subtle',
      )}
      title={`Drag or click to add ${label}`}
    >
      <GripVertical size={13} className="shrink-0 text-muted opacity-60 group-hover:text-accent" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      <Plus size={12} className="shrink-0 opacity-45 group-hover:opacity-100" aria-hidden />
    </button>
  );
}

function FieldCatalogGroup({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  key?: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-divider bg-subtle/20">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-subtle/60"
        aria-expanded={open}
      >
        <ChevronDown
          size={14}
          className={cn('shrink-0 text-muted transition-transform', open ? 'rotate-0' : '-rotate-90')}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase text-muted">{title}</span>
        <span className="erp-ledger-label px-2 py-0.5 text-[10px] font-semibold text-muted">
          {count}
        </span>
      </button>
      {open ? <div className="space-y-1 border-t border-divider bg-bg/45 p-2">{children}</div> : null}
    </div>
  );
}

function FieldPill({
  id,
  label,
  kind,
  fixed = false,
  onRemove,
}: {
  key?: string;
  id: string;
  label: string;
  kind: ReportFieldKind;
  fixed?: boolean;
  onRemove: () => void;
}) {
  return (
    <div
      draggable
      onDragStart={(event) => setDragPayload(event, { id, kind })}
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-accent/25 bg-accent/10 py-1.5 pl-2 pr-1 text-[12px] font-medium text-accent"
    >
      <GripVertical size={12} className="shrink-0 opacity-60" aria-hidden />
      <span className="truncate">{label}</span>
      {fixed ? null : (
        <button
          type="button"
          onClick={onRemove}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md hover:bg-accent/15"
          aria-label={`Remove ${label}`}
        >
          <X size={11} aria-hidden />
        </button>
      )}
    </div>
  );
}

function DropZone({
  title,
  description,
  icon,
  children,
  onDropPayload,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
  onDropPayload: (payload: DragPayload) => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        const payload = readDragPayload(event);
        if (payload) onDropPayload(payload);
      }}
      className={cn(
        'rounded-xl border border-dashed p-3 transition-all',
        dragOver ? 'border-accent bg-accent/10 shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_12%,transparent)]' : 'border-divider bg-subtle/25',
      )}
    >
      <div className="mb-2 flex items-start gap-2">
        <div className="mt-0.5 text-accent">{icon}</div>
        <div>
          <p className="text-[12px] font-semibold text-fg">{title}</p>
          <p className="text-[10px] leading-relaxed text-muted">{description}</p>
        </div>
      </div>
      <div className="flex min-h-8 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterRow({
  filter,
  dataset,
  allFilters,
  records,
  onChange,
  onRemove,
}: {
  key?: string;
  filter: ReportFilter;
  dataset: ReportDatasetId;
  allFilters: ReportFilter[];
  records: ReturnType<typeof buildReportRecords>;
  onChange: (next: ReportFilter) => void;
  onRemove: () => void;
}) {
  const fields = REPORT_DIMENSIONS.filter((field) => field.datasets.includes(dataset));
  const field = dimensionById(filter.fieldId) ?? fields[0];
  const otherFilters = allFilters.filter((item) => item.id !== filter.id);
  const optionRecords = applyReportFilters(records, otherFilters);
  const options = field ? reportFilterOptions(optionRecords, field.id, 200) : [];
  const listId = `report-filter-${filter.id}`;
  const useSelectValue =
    field &&
    options.length > 0 &&
    (filter.operator === 'equals' ||
      (field.type === 'text' && filter.operator === 'not_equals') ||
      (field.type === 'number' && filter.operator === 'not_equals'));

  return (
    <div className="rounded-xl border border-divider bg-subtle/30 p-2.5">
      <div className="grid gap-2 lg:grid-cols-[1fr_7rem_1fr_auto]">
        <ThemedSelect
          wrapperClassName="w-full"
          className="h-9 text-[12px]"
          value={filter.fieldId}
          onChange={(event) => {
            const nextField = dimensionById(event.target.value);
            onChange({
              ...filter,
              fieldId: event.target.value,
              operator: REPORT_FILTER_OPERATORS[nextField?.type ?? 'text'][0].id,
              value: '',
            });
          }}
        >
          {fields.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </ThemedSelect>
        <ThemedSelect
          wrapperClassName="w-full"
          className="h-9 text-[12px]"
          value={filter.operator}
          onChange={(event) => {
            const operator = event.target.value as ReportFilter['operator'];
            onChange({
              ...filter,
              operator,
              value: operator === filter.operator ? filter.value : '',
            });
          }}
        >
          {REPORT_FILTER_OPERATORS[field?.type ?? 'text'].map((operator) => (
            <option key={operator.id} value={operator.id}>
              {operator.label}
            </option>
          ))}
        </ThemedSelect>
        <div className="min-w-0">
          {useSelectValue ? (
            <ThemedSelect
              wrapperClassName="w-full"
              className="h-9 text-[12px]"
              value={filter.value}
              onChange={(event) => onChange({ ...filter, value: event.target.value })}
            >
              <option value="">Select a value</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {formatFilterOptionLabel(option)}
                </option>
              ))}
            </ThemedSelect>
          ) : (
            <input
              type={field?.type === 'date' ? 'date' : field?.type === 'number' ? 'number' : 'text'}
              list={field?.type === 'text' && options.length > 0 ? listId : undefined}
              className="input-surface h-9 w-full px-2 text-[12px]"
              value={filter.value}
              placeholder={field?.type === 'date' ? 'YYYY-MM-DD' : field?.type === 'number' ? 'Enter a number' : 'Select or type a value'}
              onChange={(event) => onChange({ ...filter, value: event.target.value })}
            />
          )}
          {field?.type === 'text' && !useSelectValue && options.length > 0 ? (
            <datalist id={listId}>
              {options
                .filter((option) => option !== BLANK_FILTER_VALUE)
                .map((option) => (
                  <option key={option} value={option} />
                ))}
            </datalist>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-divider text-muted transition-colors hover:border-rose/30 hover:bg-rose/10 hover:text-rose"
          aria-label="Remove filter"
        >
          <Trash2 size={14} aria-hidden />
        </button>
      </div>
      {options.length > 0 ? (
        <p className="mt-1.5 text-[10px] text-muted">
          Dynamic values: {options.length.toLocaleString()} available for the current filter context.
        </p>
      ) : null}
    </div>
  );
}

function ReportChart({
  visualization,
  rows,
  dimensionIds,
  measureIds,
}: {
  visualization: ReportVisualization;
  rows: ReturnType<typeof aggregateReportRecords>;
  dimensionIds: string[];
  measureIds: string[];
}) {
  const chartRows = rows.slice(0, 20);
  const dimensionId = dimensionIds[0];
  const measureId = measureIds[0];
  const label = (row: (typeof rows)[number]) => String(dimensionId ? row[dimensionId] ?? '' : 'All records');
  const measureLabel = measureById(measureId ?? '')?.label ?? measureId;

  if (!measureId) {
    return <Empty label="Add a measure to draw a visualization." />;
  }

  if (visualization === 'kpi') {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {measureIds.map((id, index) => (
          <KpiTile
            key={id}
            label={measureById(id)?.label ?? id}
            value={formatMeasureValue(id, rows[0]?.[id] ?? 0)}
            tone={(['accent', 'sky', 'emerald', 'amber', 'rose'] as const)[index % 5]}
            icon={<Sigma size={18} />}
          />
        ))}
      </div>
    );
  }

  if (!dimensionId) {
    return <Empty label="Add a dimension to draw this chart." />;
  }

  if (visualization === 'pie') {
    const pieData = chartRows.map((row) => ({ name: label(row), value: Number(row[measureId] ?? 0) }));
    const pieTotal = pieData.reduce((total, item) => total + item.value, 0);
    const shownLegend = pieData.slice(0, 10);
    const remainingCount = Math.max(0, pieData.length - shownLegend.length);
    return (
      <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="relative h-[360px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={76} outerRadius={126} paddingAngle={2}>
                {pieData.map((entry, index) => (
                  <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => formatMeasureValue(measureId, value)} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase text-muted">{measureLabel}</p>
              <p className="mt-1 text-2xl font-black text-fg">{formatMeasureValue(measureId, pieTotal)}</p>
            </div>
          </div>
        </div>
        <div className="min-w-0">
          <p className="label-mono mb-2">Legend</p>
          <div className="space-y-1.5">
            {shownLegend.map((item, index) => {
              const percent = pieTotal > 0 ? Math.round((item.value / pieTotal) * 100) : 0;
              return (
                <div key={`${item.name}-${index}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-[12px]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                  <span className="truncate font-medium text-fg" title={item.name}>{item.name}</span>
                  <span className="font-semibold tabular-nums text-muted">
                    {formatMeasureValue(measureId, item.value)} · {percent}%
                  </span>
                </div>
              );
            })}
            {remainingCount > 0 ? (
              <p className="pt-1 text-[11px] font-medium text-muted">+ {remainingCount} more groups in chart</p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const data = chartRows.map((row) => ({ ...row, __label: label(row) }));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3">
        {measureIds.map((id, index) => (
          <div key={id} className="inline-flex items-center gap-2 text-[12px] font-semibold text-muted">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
            <span>{measureById(id)?.label ?? id}</span>
          </div>
        ))}
      </div>
      <div className="h-[360px]">
        <ResponsiveContainer width="100%" height="100%">
          {visualization === 'line' ? (
            <LineChart data={data}>
              <CartesianGrid vertical={false} stroke="var(--divider)" strokeDasharray="3 3" opacity={0.5} />
              <XAxis dataKey="__label" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value, name) => formatMeasureValue(String(name), value)} />
              {measureIds.map((id, index) => (
                <Line key={id} dataKey={id} type="monotone" stroke={CHART_COLORS[index % CHART_COLORS.length]} strokeWidth={2.5} dot={false} />
              ))}
            </LineChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid vertical={false} stroke="var(--divider)" strokeDasharray="3 3" opacity={0.5} />
              <XAxis dataKey="__label" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value, name) => formatMeasureValue(String(name), value)} />
              {measureIds.map((id, index) => (
                <Bar key={id} dataKey={id} fill={CHART_COLORS[index % CHART_COLORS.length]} radius={[5, 5, 0, 0]} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function quickFilterId(fieldId: string): string {
  return `quick-${fieldId}`;
}

function isQuickFilterId(id: string): boolean {
  return id.startsWith('quick-');
}

function isQuickFilterCandidate(fieldId: string): boolean {
  return fieldId !== FIXED_DIMENSION_ID;
}

export default function DynamicReportingPage() {
  const confirmAction = useConfirmAction();
  const { companies, companiesLoaded, refreshCompanies } = useCompaniesSync();
  const canEditReports = readStoredPermissions().includes(ERP_NAV_PERMISSIONS.reportingEdit);
  const [dataset, setDataset] = useState<ReportDatasetId>(DEFAULT_WORKFLOW_PRESET.dataset);
  const [dimensions, setDimensions] = useState<string[]>(() => withFixedDimension(DEFAULT_WORKFLOW_PRESET.dimensions));
  const [measures, setMeasures] = useState<string[]>(DEFAULT_WORKFLOW_PRESET.measures);
  const [filters, setFilters] = useState<ReportFilter[]>([]);
  const [visualization, setVisualization] = useState<ReportVisualization>(DEFAULT_WORKFLOW_PRESET.visualization);
  const [fieldSearch, setFieldSearch] = useState('');
  const [openCatalogGroups, setOpenCatalogGroups] = useState<Set<string>>(() => new Set());
  const [savedViews, setSavedViews] = useState<SavedReportView[]>(readSavedViews);
  const [savedViewId, setSavedViewId] = useState('');
  const [reportMode, setReportMode] = useState<ReportMode>('preset');
  const [selectedWorkflowPresetId, setSelectedWorkflowPresetId] = useState(WORKFLOW_PRESETS[0].id);
  const [workflowDateRange, setWorkflowDateRange] = useState(defaultWorkflowDateRange);
  const [selectedItadStage, setSelectedItadStage] = useState<ItadPresetStage>('all');
  const [refreshing, setRefreshing] = useState(false);

  const records = useMemo(() => buildReportRecords(companies, dataset), [companies, dataset]);
  const filteredRecords = useMemo(() => applyReportFilters(records, filters), [records, filters]);
  const rows = useMemo(
    () => aggregateReportRecords(filteredRecords, dimensions, measures),
    [filteredRecords, dimensions, measures],
  );
  const totals = useMemo(
    () => aggregateReportRecords(filteredRecords, [], measures)[0] ?? { __key: 'totals' },
    [filteredRecords, measures],
  );
  const filteredStats = useMemo(
    () => aggregateReportRecords(filteredRecords, [], ['order_count'])[0] ?? { __key: 'stats', order_count: 0 },
    [filteredRecords],
  );
  const presetKpiMeasures = useMemo(
    () => measures.filter((id) => id !== 'order_count').slice(0, 2),
    [measures],
  );
  const presetPrimaryMetric = dataset === 'devices' ? 'Devices in report' : 'Orders in report';
  const presetFilteredMetric = dataset === 'devices' ? 'Matching devices' : 'Matching orders';
  const presetGroupMetric = dataset === 'devices' ? 'Device result groups' : 'Workflow result groups';
  const quickFilterFields = useMemo(
    () =>
      dimensions
        .filter(isQuickFilterCandidate)
        .map((id) => dimensionById(id))
        .filter((field): field is NonNullable<typeof field> => Boolean(field)),
    [dimensions],
  );
  const manualFilters = useMemo(() => filters.filter((filter) => !isQuickFilterId(filter.id)), [filters]);
  const quickFilterFieldIds = useMemo(() => new Set(quickFilterFields.map((field) => field.id)), [quickFilterFields]);

  useEffect(() => {
    setFilters((current) =>
      current.filter((filter) => !isQuickFilterId(filter.id) || quickFilterFieldIds.has(filter.fieldId)),
    );
  }, [quickFilterFieldIds]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pagedItems,
  } = useClientPagination(rows, [dataset, dimensions.join('|'), measures.join('|'), JSON.stringify(filters)]);

  const availableDimensions = useMemo(
    () =>
      REPORT_DIMENSIONS.filter(
        (field) =>
          field.datasets.includes(dataset) &&
          (!fieldSearch.trim() || `${field.label} ${field.category}`.toLowerCase().includes(fieldSearch.trim().toLowerCase())),
      ),
    [dataset, fieldSearch],
  );
  const availableMeasures = useMemo(
    () =>
      REPORT_MEASURES.filter(
        (field) =>
          field.datasets.includes(dataset) &&
          (!fieldSearch.trim() || `${field.label} ${field.category}`.toLowerCase().includes(fieldSearch.trim().toLowerCase())),
      ),
    [dataset, fieldSearch],
  );
  const workflowPresetGroups = useMemo(() => {
    const groups = new Map<WorkflowPresetGroup, WorkflowPreset[]>();
    for (const preset of WORKFLOW_PRESETS) {
      groups.set(preset.group, [...(groups.get(preset.group) ?? []), preset]);
    }
    return [...groups.entries()];
  }, []);

  const groupedDimensions = useMemo(() => {
    const groups = new Map<string, typeof availableDimensions>();
    for (const field of availableDimensions) {
      groups.set(field.category, [...(groups.get(field.category) ?? []), field]);
    }
    return [...groups.entries()];
  }, [availableDimensions]);
  const groupedMeasures = useMemo(() => {
    const groups = new Map<string, typeof availableMeasures>();
    for (const field of availableMeasures) {
      groups.set(field.category, [...(groups.get(field.category) ?? []), field]);
    }
    return [...groups.entries()];
  }, [availableMeasures]);
  const catalogGroups = useMemo(
    () => [
      ...groupedDimensions.map(([category, fields]) => ({
        id: `dimension:${category}`,
        title: category,
        kind: 'dimension' as const,
        fields,
      })),
      ...groupedMeasures.map(([category, fields]) => ({
        id: `measure:${category}`,
        title: category,
        kind: 'measure' as const,
        fields,
      })),
    ],
    [groupedDimensions, groupedMeasures],
  );

  useEffect(() => {
    setOpenCatalogGroups((current) => {
      const availableIds = catalogGroups.map((group) => group.id);
      if (fieldSearch.trim()) {
        return new Set(availableIds);
      }

      const next = new Set([...current].filter((id) => availableIds.includes(id)));
      if (next.size === 0 && availableIds[0]) {
        next.add(availableIds[0]);
      }
      return next;
    });
  }, [catalogGroups, fieldSearch]);

  const toggleCatalogGroup = (id: string) => {
    setOpenCatalogGroups((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const addDimension = (id: string) => {
    if (!dimensionById(id)?.datasets.includes(dataset)) return;
    setReportMode('custom');
    setDimensions((current) => (current.includes(id) ? withFixedDimension(current) : withFixedDimension([...current, id])));
  };
  const addMeasure = (id: string) => {
    if (!measureById(id)?.datasets.includes(dataset)) return;
    setReportMode('custom');
    setMeasures((current) => (current.includes(id) ? current : [...current, id]));
  };
  const addFilter = (fieldId?: string) => {
    const fallback = REPORT_DIMENSIONS.find((field) => field.datasets.includes(dataset));
    const field = dimensionById(fieldId ?? '')?.datasets.includes(dataset) ? dimensionById(fieldId ?? '') : fallback;
    if (!field) return;
    setReportMode('custom');
    setFilters((current) => [
      ...current,
      normalizeReportFilter({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        fieldId: field.id,
        operator: REPORT_FILTER_OPERATORS[field.type][0].id,
        value: '',
      })!,
    ]);
  };
  const setQuickFilter = (fieldId: string, value: string) => {
    const field = dimensionById(fieldId);
    if (!field) return;
    setReportMode('custom');
    const id = quickFilterId(fieldId);
    setFilters((current) => {
      const withoutExisting = current.filter((filter) => filter.id !== id);
      if (value.trim() === '') return withoutExisting;
      const nextFilter = normalizeReportFilter({
        id,
        fieldId,
        operator: 'equals',
        value,
      });
      if (!nextFilter) return withoutExisting;
      return [...withoutExisting, nextFilter];
    });
  };

  const changeDataset = (nextDataset: ReportingUiDatasetId) => {
    setReportMode('custom');
    setDataset(nextDataset);
    setDimensions((current) => {
      const allowed = withFixedDimension(current.filter((id) => dimensionById(id)?.datasets.includes(nextDataset)));
      if (allowed.length > 0) return allowed;
      return [FIXED_DIMENSION_ID];
    });
    setMeasures((current) => {
      const allowed = current.filter((id) => measureById(id)?.datasets.includes(nextDataset));
      if (allowed.length > 0) return allowed;
      if (nextDataset === 'devices') return ['device_count'];
      return ['order_count'];
    });
    setFilters((current) => sanitizeReportFilters(current, nextDataset));
    setSavedViewId('');
  };

  const resetReport = () => {
    setReportMode('custom');
    setDataset('orders');
    setDimensions([FIXED_DIMENSION_ID]);
    setMeasures(['order_count']);
    setFilters([]);
    setVisualization('bar');
    setSavedViewId('');
  };

  const saveView = () => {
    if (!canEditReports) return;
    const name = window.prompt('Name this report view:');
    if (!name?.trim()) return;
    const view: SavedReportView = {
      id: `${Date.now()}`,
      name: name.trim(),
      dataset,
      dimensions,
      measures,
      filters,
      visualization,
    };
    const next = [...savedViews, view];
    setSavedViews(next);
    persistSavedViews(next);
    setSavedViewId(view.id);
  };

  const loadView = (id: string) => {
    setReportMode('custom');
    setSavedViewId(id);
    const view = savedViews.find((item) => item.id === id);
    if (!view) return;
    const nextDataset = UI_DATASETS.has(view.dataset) ? view.dataset : 'orders';
    const nextDimensions = view.dimensions.filter((dimension) => dimensionById(dimension)?.datasets.includes(nextDataset));
    const nextMeasures = view.measures.filter((measure) => measureById(measure)?.datasets.includes(nextDataset));
    setDataset(nextDataset);
    setDimensions(withFixedDimension(nextDimensions));
    setMeasures(nextMeasures.length > 0 ? nextMeasures : nextDataset === 'devices' ? ['device_count'] : ['order_count']);
    setFilters(sanitizeReportFilters(view.filters, nextDataset));
    setVisualization(view.visualization);
  };

  const deleteSavedView = async () => {
    if (!canEditReports || !savedViewId) return;
    const view = savedViews.find((item) => item.id === savedViewId);
    if (!(await confirmAction(confirmDeleteRecord(`saved view "${view?.name ?? 'this view'}"`)))) return;
    const next = savedViews.filter((view) => view.id !== savedViewId);
    setSavedViews(next);
    persistSavedViews(next);
    setSavedViewId('');
  };

  const selectedWorkflowPreset =
    WORKFLOW_PRESETS.find((preset) => preset.id === selectedWorkflowPresetId) ?? WORKFLOW_PRESETS[0];

  const applyWorkflowPresetConfig = (
    preset: WorkflowPreset,
    range = workflowDateRange,
    itadStage: ItadPresetStage = selectedItadStage,
  ) => {
    const presetFilters: ReportFilter[] = preset.filters.map((filter, index) => ({
      id: `preset-${preset.id}-${index}`,
      ...filter,
    }));
    const stageFilter = itadPresetStageFilter(preset, itadStage);

    if (stageFilter) {
      presetFilters.push({
        id: `preset-${preset.id}-itad-stage`,
        ...stageFilter,
      });
    }

    if (range.from.trim()) {
      presetFilters.push({
        id: `preset-${preset.id}-date-from`,
        fieldId: preset.dateField.id,
        operator: 'on_or_after',
        value: range.from,
      });
    }

    if (range.to.trim()) {
      presetFilters.push({
        id: `preset-${preset.id}-date-to`,
        fieldId: preset.dateField.id,
        operator: 'on_or_before',
        value: range.to,
      });
    }

    setSelectedWorkflowPresetId(preset.id);
    setDataset(preset.dataset);
    setDimensions(withFixedDimension(preset.dimensions));
    setMeasures(preset.measures);
    setFilters(sanitizeReportFilters(presetFilters, preset.dataset));
    setVisualization(preset.visualization);
    setReportMode('preset');
    setSavedViewId('');
    setFieldSearch('');
  };

  const selectWorkflowPreset = (presetId: string) => {
    const preset = WORKFLOW_PRESETS.find((item) => item.id === presetId) ?? WORKFLOW_PRESETS[0];
    applyWorkflowPresetConfig(preset);
  };

  const applyWorkflowPreset = () => {
    applyWorkflowPresetConfig(selectedWorkflowPreset);
  };

  const changeItadStage = (stage: ItadPresetStage) => {
    setSelectedItadStage(stage);
    if (itadPresetStatusField(selectedWorkflowPreset.id)) {
      applyWorkflowPresetConfig(selectedWorkflowPreset, workflowDateRange, stage);
    }
  };

  const downloadCsv = (csv: string, suffix: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `erp-${dataset}-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const exportReportCsv = () => {
    downloadCsv(reportRowsToCsv(rows, dimensions, measures, totals), 'grouped-report');
  };

  const exportSourceCsv = () => {
    downloadCsv(sourceRecordsToCsv(filteredRecords, dataset), 'filtered-source-data');
  };

  if (!companiesLoaded) {
    return <PageLoader label="Loading reporting data…" layout="screen" />;
  }

  const SelectedWorkflowPresetIcon = selectedWorkflowPreset.icon;
  const selectedItadStatusField = itadPresetStatusField(selectedWorkflowPreset.id);

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        eyebrow="Business intelligence"
        title="Dynamic Reporting"
        description="Drag dimensions and measures into the report, add dynamic filters, and switch between table and chart views."
        actions={
          <>
            <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={resetReport}>
              <RotateCcw size={14} aria-hidden />
              Reset
            </button>
            {canEditReports ? (
              <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={saveView}>
                <Save size={14} aria-hidden />
                Save view
              </button>
            ) : null}
            <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={exportReportCsv}>
              <Download size={14} aria-hidden />
              Export report
            </button>
            <button type="button" className="btn-primary inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={exportSourceCsv}>
              <FileSpreadsheet size={14} aria-hidden />
              Export all data
            </button>
          </>
        }
      />

      {reportMode === 'custom' ? (
        <Card className="erp-reporting-control-card p-4 md:p-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
            <label className="block">
              <span className="label-mono">Dataset</span>
              <ThemedSelect
                wrapperClassName="mt-2 w-full"
                className="h-10 text-sm"
                value={dataset}
                onChange={(event) => changeDataset(event.target.value as ReportingUiDatasetId)}
              >
                <option value="orders">Orders</option>
                <option value="devices">Detailed devices</option>
              </ThemedSelect>
            </label>
            <label className="block">
              <span className="label-mono">Saved views</span>
              <div className="mt-2 flex gap-2">
                <ThemedSelect
                  wrapperClassName="min-w-0 flex-1"
                  className="h-10 text-sm"
                  value={savedViewId}
                  onChange={(event) => loadView(event.target.value)}
                >
                  <option value="">Unsaved report</option>
                  {savedViews.map((view) => (
                    <option key={view.id} value={view.id}>
                      {view.name}
                    </option>
                  ))}
                </ThemedSelect>
                <button
                  type="button"
                  disabled={!canEditReports || !savedViewId}
                  onClick={() => void deleteSavedView()}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-divider text-muted transition-colors hover:border-rose/30 hover:text-rose disabled:opacity-40"
                  aria-label={canEditReports ? 'Delete saved view' : 'Reporting edit permission required'}
                  title={canEditReports ? 'Delete saved view' : 'Reporting edit permission required'}
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </label>
            <button
              type="button"
              className="btn-secondary inline-flex h-10 items-center justify-center gap-2 px-3 text-xs"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                void refreshCompanies({ silent: true }).finally(() => setRefreshing(false));
              }}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden />
              Refresh data
            </button>
          </div>
        </Card>
      ) : null}

      <Card className="erp-reporting-control-card p-4 md:p-5">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarDays size={16} className="text-accent" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-fg">Workflow presets</p>
                  <p className="text-[10px] text-muted">Prebuilt filters for the operational workflow queues.</p>
                </div>
              </div>
              <div className="inline-flex rounded-xl border border-divider bg-subtle/40 p-1">
                {([
                  ['preset', 'Prebuilt presets'],
                  ['custom', 'Custom builder'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setReportMode(mode)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors',
                      reportMode === mode ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-subtle hover:text-fg',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 lg:grid-cols-3">
              {workflowPresetGroups.map(([group, presets]) => (
                <div key={group} className="rounded-xl border border-divider bg-subtle/20 p-2.5">
                  <p className="label-mono mb-2 px-1">{group}</p>
                  <div className="space-y-1.5">
                    {presets.map((preset) => {
                      const Icon = preset.icon;
                      const active = selectedWorkflowPreset.id === preset.id;

                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => selectWorkflowPreset(preset.id)}
                          className={cn(
                            'grid min-h-12 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all',
                            active
                              ? 'border-accent/45 bg-accent/10 text-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_9%,transparent)]'
                              : 'border-transparent text-muted hover:border-accent/20 hover:bg-bg/60 hover:text-fg',
                          )}
                        >
                          <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', active ? 'bg-accent/15' : 'bg-bg/70')}>
                            <Icon size={14} aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-bold">{preset.label}</span>
                            <span className="block truncate text-[10px] opacity-75">{preset.detail}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-divider bg-subtle/25 p-3">
            <div className="mb-3 flex items-start gap-2">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <SelectedWorkflowPresetIcon size={16} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-fg">{selectedWorkflowPreset.label}</p>
                <p className="mt-0.5 text-[11px] leading-4 text-muted">{selectedWorkflowPreset.detail}</p>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {selectedWorkflowPreset.filters.length > 0 ? (
                selectedWorkflowPreset.filters.map((filter) => (
                  <span key={`${filter.fieldId}-${filter.operator}-${filter.value}`} className="rounded-lg border border-divider bg-bg/70 px-2 py-1 text-[10px] font-semibold text-muted">
                    {dimensionById(filter.fieldId)?.label ?? filter.fieldId}: {formatFilterOptionLabel(filter.value)}
                  </span>
                ))
              ) : (
                <span className="rounded-lg border border-divider bg-bg/70 px-2 py-1 text-[10px] font-semibold text-muted">
                  All workflow states
                </span>
              )}
            </div>

            {selectedItadStatusField ? (
              <label className="mb-3 block">
                <span className="label-mono">ITAD status</span>
                <ThemedSelect
                  wrapperClassName="mt-1 w-full"
                  className="h-10 text-[12px]"
                  value={selectedItadStage}
                  onChange={(event) => changeItadStage(event.target.value as ItadPresetStage)}
                >
                  {ITAD_PRESET_STAGE_OPTIONS.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.label}
                    </option>
                  ))}
                </ThemedSelect>
              </label>
            ) : null}

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="label-mono">Timeline</span>
                <div className="mt-1 flex h-10 items-center rounded-xl border border-divider bg-bg/70 px-3 text-[12px] font-semibold text-fg">
                  {selectedWorkflowPreset.dateField.label}
                </div>
              </div>
              <label className="block">
                <span className="label-mono">From</span>
                <input
                  type="date"
                  className="input-surface mt-1 h-10 w-full px-3 text-[12px]"
                  value={workflowDateRange.from}
                  onChange={(event) => setWorkflowDateRange((current) => ({ ...current, from: event.target.value }))}
                />
              </label>
              <label className="block">
                <span className="label-mono">To</span>
                <input
                  type="date"
                  className="input-surface mt-1 h-10 w-full px-3 text-[12px]"
                  value={workflowDateRange.to}
                  onChange={(event) => setWorkflowDateRange((current) => ({ ...current, to: event.target.value }))}
                />
              </label>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="btn-secondary inline-flex h-10 flex-1 items-center justify-center gap-2 px-3 text-xs"
                onClick={() => setWorkflowDateRange({ from: '', to: '' })}
              >
                <X size={13} aria-hidden />
                Clear dates
              </button>
              <button
                type="button"
                className="btn-primary inline-flex h-10 flex-1 items-center justify-center gap-2 px-3 text-xs"
                onClick={applyWorkflowPreset}
              >
                <Filter size={13} aria-hidden />
                Apply preset
              </button>
            </div>
          </div>
        </div>
      </Card>

      {reportMode === 'custom' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Source rows" value={records.length.toLocaleString()} tone="accent" icon={<Database size={18} />} />
          <KpiTile label="Filtered rows" value={filteredRecords.length.toLocaleString()} tone="sky" icon={<Filter size={18} />} />
          <KpiTile label="Filtered orders" value={formatMeasureValue('order_count', filteredStats.order_count ?? 0)} tone="amber" icon={<Table2 size={18} />} />
          <KpiTile label="Result groups" value={rows.length.toLocaleString()} tone="emerald" icon={<Layers3 size={18} />} />
        </div>
      ) : null}

      <div className={cn('grid gap-5', reportMode === 'custom' ? 'xl:grid-cols-[minmax(0,1fr)_19rem]' : '')}>
        <main className="min-w-0 space-y-5">
          {reportMode === 'custom' ? (
          <Card className="erp-reporting-builder-card p-4 md:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-fg">Report builder</p>
                <p className="text-[11px] text-muted">
                  {filteredRecords.length.toLocaleString()} of {records.length.toLocaleString()} source rows included
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-divider bg-subtle/40 p-1">
                {([
                  ['table', Table2, 'Table'],
                  ['bar', BarChart3, 'Bar'],
                  ['line', LineChartIcon, 'Line'],
                  ['pie', PieChartIcon, 'Pie'],
                  ['kpi', Sigma, 'KPI'],
                ] as const).map(([id, Icon, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setVisualization(id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                      visualization === id ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-subtle hover:text-fg',
                    )}
                    title={label}
                  >
                    <Icon size={13} aria-hidden />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <DropZone
                title="Dimensions"
                description="Fields used to group and label report rows."
                icon={<Layers3 size={15} />}
                onDropPayload={(payload) => payload.kind === 'dimension' && addDimension(payload.id)}
              >
                {dimensions.length > 0 ? (
                  dimensions.map((id) => (
                    <FieldPill
                      key={id}
                      id={id}
                      label={dimensionById(id)?.label ?? id}
                      kind="dimension"
                      fixed={id === FIXED_DIMENSION_ID}
                      onRemove={() => setDimensions((current) => withFixedDimension(current.filter((item) => item !== id)))}
                    />
                  ))
                ) : (
                  <span className="text-[11px] text-muted">Drop dimensions here</span>
                )}
              </DropZone>
              <DropZone
                title="Measures"
                description="Values calculated for each dimension group."
                icon={<Sigma size={15} />}
                onDropPayload={(payload) => payload.kind === 'measure' && addMeasure(payload.id)}
              >
                {measures.length > 0 ? (
                  measures.map((id) => (
                    <FieldPill
                      key={id}
                      id={id}
                      label={measureById(id)?.label ?? id}
                      kind="measure"
                      onRemove={() => setMeasures((current) => current.filter((item) => item !== id))}
                    />
                  ))
                ) : (
                  <span className="text-[11px] text-muted">Drop measures here</span>
                )}
              </DropZone>
            </div>

            <div
              className="mt-3 rounded-xl border border-dashed border-divider bg-subtle/25 p-3"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const payload = readDragPayload(event);
                if (payload?.kind === 'dimension') addFilter(payload.id);
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Filter size={14} className="text-accent" aria-hidden />
                  <div>
                    <p className="text-[12px] font-semibold text-fg">Dynamic filters</p>
                    <p className="text-[10px] text-muted">Drop a dimension here or add a filter. Values respond to other filters.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {filters.length > 0 ? (
                    <button
                      type="button"
                      className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px]"
                      onClick={() => setFilters([])}
                    >
                      <X size={13} aria-hidden />
                      Clear filters
                    </button>
                  ) : null}
                  <button type="button" className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px]" onClick={() => addFilter()}>
                    <ListPlus size={13} aria-hidden />
                    Add filter
                  </button>
                </div>
              </div>
              {quickFilterFields.length > 0 ? (
                <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {quickFilterFields.map((field) => {
                    const filterId = quickFilterId(field.id);
                    const activeFilter = filters.find((filter) => filter.id === filterId);
                    const optionRecords = applyReportFilters(records, filters.filter((filter) => filter.fieldId !== field.id));
                    const options = reportFilterOptions(optionRecords, field.id, 200);

                    return (
                      <label key={field.id} className="block min-w-0">
                        <span className="label-mono">{field.label}</span>
                        <ThemedSelect
                          wrapperClassName="mt-1 w-full"
                          className="h-10 rounded-xl text-[12px]"
                          value={activeFilter?.value ?? ''}
                          onChange={(event) => setQuickFilter(field.id, event.target.value)}
                        >
                          <option value="">All {field.label}</option>
                          {options.map((option) => (
                            <option key={option} value={option}>
                              {formatFilterOptionLabel(option)}
                            </option>
                          ))}
                        </ThemedSelect>
                      </label>
                    );
                  })}
                </div>
              ) : null}
              {manualFilters.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {manualFilters.map((filter) => (
                    <FilterRow
                      key={filter.id}
                      filter={filter}
                      dataset={dataset}
                      allFilters={filters}
                      records={records}
                      onChange={(next) => setFilters((current) => current.map((item) => (item.id === filter.id ? next : item)))}
                      onRemove={() => setFilters((current) => current.filter((item) => item.id !== filter.id))}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </Card>
          ) : null}

          {reportMode === 'preset' ? (
            <Card className="erp-reporting-output-card p-4 md:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-fg">{selectedWorkflowPreset.label} KPIs</p>
                  <p className="text-[11px] text-muted">
                    Reporting totals for the selected preset and timeline.
                  </p>
                </div>
                <span className="rounded-lg border border-divider bg-subtle px-2 py-1 text-[10px] font-semibold text-muted">
                  {selectedWorkflowPreset.dateField.label}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                <KpiTile label={presetPrimaryMetric} value={records.length.toLocaleString()} tone="accent" icon={<Database size={18} />} />
                <KpiTile label={presetFilteredMetric} value={filteredRecords.length.toLocaleString()} tone="sky" icon={<Filter size={18} />} />
                <KpiTile label="Orders represented" value={formatMeasureValue('order_count', filteredStats.order_count ?? 0)} tone="amber" icon={<Table2 size={18} />} />
                <KpiTile label={presetGroupMetric} value={rows.length.toLocaleString()} tone="emerald" icon={<Layers3 size={18} />} />
                {presetKpiMeasures.map((id, index) => (
                  <KpiTile
                    key={id}
                    label={measureById(id)?.label ?? id}
                    value={formatMeasureValue(id, totals[id] ?? 0)}
                    tone={(['rose', 'accent'] as const)[index % 2]}
                    icon={<Sigma size={18} />}
                  />
                ))}
              </div>
            </Card>
          ) : null}

          {visualization !== 'table' ? (
            <Card className="erp-reporting-output-card">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-fg">
                    {reportMode === 'preset' ? 'Preset visualization' : 'Visualization'}
                  </p>
                  <p className="text-[11px] text-muted">Charts display the first 20 grouped results.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {measures.map((id) => (
                    <span key={id} className="rounded-lg border border-divider bg-subtle px-2 py-1 text-[10px] font-semibold text-muted">
                      {measureById(id)?.label ?? id}: {formatMeasureValue(id, totals[id] ?? 0)}
                    </span>
                  ))}
                </div>
              </div>
              <ReportChart visualization={visualization} rows={visualization === 'kpi' ? [totals] : rows} dimensionIds={dimensions} measureIds={measures} />
            </Card>
          ) : null}

          <div className="erp-reporting-results-card">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-fg">
                  {reportMode === 'preset' ? 'Preset report results' : 'Report results'}
                </p>
                <p className="text-[11px] text-muted">Sorted by the first measure, highest value first.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs" onClick={exportReportCsv}>
                  <Download size={13} aria-hidden />
                  Export grouped report
                </button>
                <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs" onClick={exportSourceCsv}>
                  <FileSpreadsheet size={13} aria-hidden />
                  Export filtered source
                </button>
              </div>
            </div>
            {rows.length > 0 && (dimensions.length > 0 || measures.length > 0) ? (
              <TableShell className="erp-reporting-table-shell">
                <thead>
                  <tr>
                    {dimensions.map((id) => (
                      <Th key={id}>{dimensionById(id)?.label ?? id}</Th>
                    ))}
                    {measures.map((id) => (
                      <Th key={id} align="right">
                        {measureById(id)?.label ?? id}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pagedItems.map((row) => (
                    <tr key={row.__key} className="border-b border-divider/70 transition-colors hover:bg-subtle/40">
                      {dimensions.map((id) => (
                        <Td key={id} className="max-w-[18rem]">
                          <span className="block truncate" title={String(row[id] ?? '')}>
                            {String(row[id] ?? '')}
                          </span>
                        </Td>
                      ))}
                      {measures.map((id) => (
                        <Td key={id} align="right" className="font-semibold tabular-nums">
                          {formatMeasureValue(id, row[id])}
                        </Td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {dimensions.length > 0 && measures.length > 0 ? (
                  <tfoot>
                    <tr className="border-t-2 border-divider bg-subtle/45">
                      {dimensions.map((id, index) => (
                        <Td key={id} className="font-semibold">
                          {index === 0 ? 'Total' : ''}
                        </Td>
                      ))}
                      {measures.map((id) => (
                        <Td key={id} align="right" className="font-bold tabular-nums">
                          {formatMeasureValue(id, totals[id] ?? 0)}
                        </Td>
                      ))}
                    </tr>
                  </tfoot>
                ) : null}
              </TableShell>
            ) : (
              <Card>
                <Empty label="Add dimensions or measures to create the report." />
              </Card>
            )}
            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </main>

        {reportMode === 'custom' ? (
        <aside className="order-first space-y-4 xl:order-none xl:sticky xl:top-4 xl:self-start">
          <Card className="erp-reporting-catalog-card p-4">
            <div className="flex items-center gap-2">
              <Database size={16} className="text-accent" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-fg">Field catalog</p>
                <p className="text-[10px] text-muted">Search dimensions and measures.</p>
              </div>
            </div>
            <div className="mt-3 flex h-10 items-center gap-2 rounded-xl border border-divider bg-subtle px-3 transition-all focus-within:border-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_15%,transparent)]">
              <Search size={14} className="shrink-0 text-muted" aria-hidden />
              <input
                value={fieldSearch}
                onChange={(event) => setFieldSearch(event.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent text-[12px] leading-5 text-fg placeholder:text-muted/75 focus:outline-none"
                placeholder="Search fields"
              />
            </div>
            <div className="mt-4 max-h-[58vh] space-y-2 overflow-y-auto pr-1">
              {catalogGroups.map((group) => (
                <FieldCatalogGroup
                  key={group.id}
                  title={group.title}
                  count={group.fields.length}
                  open={openCatalogGroups.has(group.id)}
                  onToggle={() => toggleCatalogGroup(group.id)}
                >
                  {group.fields.map((field) => (
                    <FieldCard
                      key={field.id}
                      id={field.id}
                      label={field.label}
                      kind={group.kind}
                      selected={group.kind === 'dimension' ? dimensions.includes(field.id) : measures.includes(field.id)}
                      onAdd={() => (group.kind === 'dimension' ? addDimension(field.id) : addMeasure(field.id))}
                    />
                  ))}
                </FieldCatalogGroup>
              ))}
            </div>
          </Card>
        </aside>
        ) : null}
      </div>
    </div>
  );
}
