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
import { ReportOrderJourneyPicker } from '@/src/components/reporting/ReportOrderJourneyPicker';
import { ExecutiveReportExportCard } from '@/src/components/reporting/ExecutiveReportExportCard';
import { PresetReportVisualization } from '@/src/components/reporting/PresetReportVisualization';
import { fetchPrebuiltReportRecords, fetchReportOrderJourney, fetchReportOrderResolve, type ReportOrderJourney } from '@/src/lib/prebuiltReporting';
import {
  buildJourneyOrderOptions,
  findJourneyOrderOption,
  resolveJourneyOrderFromOptions,
} from '@/src/lib/reportOrderJourneyPicker';
import { cn } from '@/src/lib/utils';
import { formatExecutiveReportRangeLabel } from '@/src/lib/executiveReportExport';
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
  type ReportRecord,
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

type WorkflowPresetSummaryItem = {
  label: string;
  value: string;
};

const SAVED_REPORTS_KEY = 'erp_dynamic_reporting_views';
const FIXED_DIMENSION_ID = 'source_order_id';
const ORDER_JOURNEY_PANEL_ID = 'erp-order-journey-panel';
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
    detail: 'Inbound workflow activity by company, status, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_track_label', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'one_of', value: 'scheduled|serialization' }],
    icon: Truck,
  },
  {
    id: 'inbound_dock_received',
    group: 'Inbound Asset Processing',
    label: 'Dock Received',
    detail: 'Dock received workflow activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'equals', value: 'scheduled' }],
    icon: Truck,
  },
  {
    id: 'inbound_pending_processing',
    group: 'Inbound Asset Processing',
    label: 'Pending Processing',
    detail: 'Pending inbound processing activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [
      { fieldId: 'workflow_track', operator: 'equals', value: 'serialization' },
      { fieldId: 'workflow_status', operator: 'equals', value: 'serialization pending' },
    ],
    icon: Truck,
  },
  {
    id: 'inbound_sorting_in_progress',
    group: 'Inbound Asset Processing',
    label: 'Sorting In Progress',
    detail: 'Inbound sorting progress activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [
      { fieldId: 'workflow_track', operator: 'equals', value: 'serialization' },
      { fieldId: 'workflow_status', operator: 'equals', value: 'serialization in progress' },
    ],
    icon: Truck,
  },
  {
    id: 'inbound_sorting_complete',
    group: 'Inbound Asset Processing',
    label: 'Sorting Complete',
    detail: 'Inbound sorting completion activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [
      { fieldId: 'workflow_track', operator: 'equals', value: 'serialization' },
      { fieldId: 'workflow_status', operator: 'equals', value: 'serialization completed' },
    ],
    icon: Truck,
  },
  {
    id: 'itad_all',
    group: 'ITAD Processing Center',
    label: 'Full ITAD Workflow',
    detail: 'ITAD workflow activity by company, status, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_track_label', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'one_of', value: 'itad_serialization|data_wipe|physical_destruction|buyback' }],
    icon: Shield,
  },
  {
    id: 'itad_serialization',
    group: 'ITAD Processing Center',
    label: 'Serialization',
    detail: 'ITAD serialization activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'equals', value: 'itad_serialization' }],
    icon: Shield,
  },
  {
    id: 'itad_data_wipe',
    group: 'ITAD Processing Center',
    label: 'Data Wipe',
    detail: 'Data wipe activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'equals', value: 'data_wipe' }],
    icon: Shield,
  },
  {
    id: 'itad_physical_destruction',
    group: 'ITAD Processing Center',
    label: 'Physical Destruction',
    detail: 'Physical destruction activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'equals', value: 'physical_destruction' }],
    icon: Shield,
  },
  {
    id: 'itad_buyback',
    group: 'ITAD Processing Center',
    label: 'Buyback',
    detail: 'Buyback activity by company, worker, and date.',
    dataset: 'workflow_events',
    dimensions: ['company_name', 'workflow_status', 'workflow_activity_date', 'workflow_actor'],
    measures: ['workflow_event_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'workflow_activity_date', label: 'Activity date' },
    filters: [{ fieldId: 'workflow_track', operator: 'equals', value: 'buyback' }],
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
    detail: 'Marketplace row activity across pending, processed, listed, sold, and returns.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_workflow_stage', 'marketplace_activity_date', 'marketplace_actor'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_activity_date', label: 'Marketplace activity date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'not_equals', value: BLANK_FILTER_VALUE }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_pending_processing',
    group: 'Marketplace',
    label: 'Pending Processing',
    detail: 'Rows pushed to Marketplace that still need marketplace processing.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_workflow_stage', 'marketplace_activity_date', 'marketplace_actor'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_activity_date', label: 'Marketplace pushed date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Pending Processing' }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_processed',
    group: 'Marketplace',
    label: 'Processed',
    detail: 'Rows processed by Marketplace but not yet listed or sold.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_workflow_stage', 'marketplace_processed_date', 'marketplace_actor'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_processed_date', label: 'Marketplace processed date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Processed' }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_listed',
    group: 'Marketplace',
    label: 'Listed',
    detail: 'Rows with an active marketplace listing.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_listing_status', 'marketplace_listed_type', 'marketplace_listed_date'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_listed_date', label: 'Marketplace listed date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Listed' }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_sold',
    group: 'Marketplace',
    label: 'Sold',
    detail: 'Rows marked sold in marketplace.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_listing_status', 'marketplace_listed_type', 'marketplace_listed_date'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'marketplace_listed_date', label: 'Marketplace sold date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Sold' }],
    icon: FileSpreadsheet,
  },
  {
    id: 'marketplace_returns',
    group: 'Marketplace',
    label: 'Returns',
    detail: 'Rows returned from Marketplace tracking.',
    dataset: 'devices',
    dimensions: ['company_name', 'marketplace_workflow_stage', 'returned_date'],
    measures: ['device_count', 'order_count'],
    visualization: 'bar',
    dateField: { id: 'returned_date', label: 'Returned date' },
    filters: [{ fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Returns' }],
    icon: FileSpreadsheet,
  },
];

function formatPresetDatasetLabel(dataset: ReportDatasetId): string {
  switch (dataset) {
    case 'workflow_events':
      return 'Workflow activity';
    case 'devices':
      return 'Detailed devices';
    case 'rough_inventory':
      return 'Rough inventory';
    case 'orders':
    default:
      return 'Orders';
  }
}

function summarizePresetLabels(labels: string[], max = 2): string {
  if (labels.length <= max) return labels.join(', ');
  return `${labels.slice(0, max).join(', ')} +${labels.length - max}`;
}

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
      return { fieldId: 'workflow_status', statusPrefix: 'itad serialization' };
    case 'itad_data_wipe':
      return { fieldId: 'workflow_status', statusPrefix: 'data wipe' };
    case 'itad_physical_destruction':
      return { fieldId: 'workflow_status', statusPrefix: 'physical destruction' };
    case 'itad_buyback':
      return { fieldId: 'workflow_status', statusPrefix: 'buyback' };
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
  const [presetRecords, setPresetRecords] = useState<ReportRecord[] | null>(null);
  const [presetLoading, setPresetLoading] = useState(false);
  const [presetError, setPresetError] = useState('');
  const [journeyOrderId, setJourneyOrderId] = useState<number | null>(null);
  const [journeyQuery, setJourneyQuery] = useState('');
  const [journeyDeviceLookup, setJourneyDeviceLookup] = useState('');
  const [journeyOutsidePreset, setJourneyOutsidePreset] = useState(false);
  const [orderJourney, setOrderJourney] = useState<ReportOrderJourney | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyError, setJourneyError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const clientRecords = useMemo(() => buildReportRecords(companies, dataset), [companies, dataset]);
  const records = reportMode === 'preset' && presetRecords ? presetRecords : clientRecords;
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
  const journeyOrderOptions = useMemo(() => buildJourneyOrderOptions(filteredRecords), [filteredRecords]);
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
  const workflowRangeLabel = useMemo(
    () => formatExecutiveReportRangeLabel(workflowDateRange),
    [workflowDateRange],
  );
  const selectedPresetSummary = useMemo<WorkflowPresetSummaryItem[]>(
    () => [
      {
        label: 'Dataset',
        value: formatPresetDatasetLabel(selectedWorkflowPreset.dataset),
      },
      {
        label: 'Source rows',
        value: presetLoading ? 'Loading...' : filteredRecords.length.toLocaleString(),
      },
      {
        label: 'Result groups',
        value: presetLoading ? 'Loading...' : rows.length.toLocaleString(),
      },
      {
        label: 'Date field',
        value: selectedWorkflowPreset.dateField.label,
      },
    ],
    [filteredRecords.length, presetLoading, rows.length, selectedWorkflowPreset],
  );
  const selectedPresetOutputProfile = useMemo(
    () => ({
      dimensions: summarizePresetLabels(
        selectedWorkflowPreset.dimensions.map((id) => dimensionById(id)?.label ?? id),
      ),
      measures: summarizePresetLabels(
        selectedWorkflowPreset.measures.map((id) => measureById(id)?.label ?? id),
      ),
    }),
    [selectedWorkflowPreset],
  );

  const applyWorkflowPresetConfig = (
    preset: WorkflowPreset,
    range = workflowDateRange,
    itadStage: ItadPresetStage = selectedItadStage,
  ) => {
    setPresetRecords(null);
    setPresetError('');
    setJourneyOrderId(null);
    setJourneyQuery('');
    setJourneyOutsidePreset(false);
    setOrderJourney(null);
    setJourneyError('');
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
    void loadPrebuiltPresetRecords(preset, range, itadStage);
  };

  const loadPrebuiltPresetRecords = async (
    preset: WorkflowPreset,
    range = workflowDateRange,
    itadStage: ItadPresetStage = selectedItadStage,
  ) => {
    setPresetLoading(true);
    setPresetError('');
    try {
      const nextRecords = await fetchPrebuiltReportRecords({
        preset: preset.id,
        from: range.from,
        to: range.to,
        itadStage,
      });
      setPresetRecords(nextRecords);
    } catch (error) {
      setPresetRecords(null);
      setPresetError(error instanceof Error ? error.message : 'Prebuilt report data could not be loaded.');
    } finally {
      setPresetLoading(false);
    }
  };

  const loadOrderJourney = async (orderId: number, outsidePreset = false, deviceLookup = '') => {
    setJourneyOrderId(orderId);
    setJourneyOutsidePreset(outsidePreset);
    setJourneyDeviceLookup(deviceLookup.trim());
    setJourneyLoading(true);
    setJourneyError('');
    try {
      const journey = await fetchReportOrderJourney(orderId);
      setOrderJourney(journey);
      const selectedLookup = deviceLookup.trim();
      if (selectedLookup) {
        setJourneyQuery(selectedLookup);
      } else {
        const label = journey.order?.source_order_id?.trim();
        if (label) {
          setJourneyQuery(label);
        } else {
          const option = journeyOrderOptions.find((item) => item.id === orderId);
          if (option) setJourneyQuery(option.label);
        }
      }
    } catch (error) {
      setOrderJourney(null);
      setJourneyError(error instanceof Error ? error.message : 'Order journey could not be loaded.');
    } finally {
      setJourneyLoading(false);
    }
  };

  const clearOrderJourney = () => {
    setJourneyOrderId(null);
    setJourneyQuery('');
    setJourneyDeviceLookup('');
    setJourneyOutsidePreset(false);
    setOrderJourney(null);
    setJourneyError('');
  };

  const submitJourneyQuery = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      clearOrderJourney();
      return;
    }

    const localOption = findJourneyOrderOption(trimmed, journeyOrderOptions);
    const localOrderId = localOption?.id ?? resolveJourneyOrderFromOptions(trimmed, journeyOrderOptions);
    if (localOrderId) {
      const normalized = trimmed.replace(/^#/, '').toLowerCase();
      const isParentOrderLookup = normalized === String(localOrderId)
        || normalized === (localOption?.label ?? '').toLowerCase();
      await loadOrderJourney(localOrderId, false, isParentOrderLookup ? '' : trimmed);
      return;
    }

    setJourneyError('');
    try {
      const resolved = await fetchReportOrderResolve(trimmed);
      if (!resolved) {
        setJourneyOrderId(null);
        setOrderJourney(null);
        setJourneyError(`No order found for "${trimmed}".`);
        return;
      }

      const outsidePreset = !journeyOrderOptions.some((option) => option.id === resolved.id);
      const normalized = trimmed.replace(/^#/, '').toLowerCase();
      const isParentOrderLookup = normalized === String(resolved.id)
        || normalized === resolved.source_order_id.trim().toLowerCase();
      await loadOrderJourney(resolved.id, outsidePreset, isParentOrderLookup ? '' : trimmed);
    } catch (error) {
      setJourneyOrderId(null);
      setOrderJourney(null);
      setJourneyError(error instanceof Error ? error.message : 'Order could not be resolved.');
    }
  };

  const visibleJourneyDevices = useMemo(() => {
    const devices = orderJourney?.devices ?? [];
    const lookup = journeyDeviceLookup.trim().toLowerCase();
    if (!lookup) return devices;

    return devices.filter((device) => [device.device_order_id, device.serial_number].some((value) => value.trim().toLowerCase() === lookup));
  }, [journeyDeviceLookup, orderJourney]);

  const isJourneyTableRowActive = (row: Record<string, unknown>) => {
    if (journeyOrderId == null) return false;
    const sourceOrderId = String(row[FIXED_DIMENSION_ID] ?? '').trim();
    if (!sourceOrderId) return false;
    const activeLabel = orderJourney?.order?.source_order_id?.trim() || journeyQuery.trim();
    return activeLabel.toLowerCase() === sourceOrderId.toLowerCase();
  };

  const loadJourneyFromTableOrderId = (sourceOrderId: string) => {
    const trimmed = sourceOrderId.trim();
    if (!trimmed) return;
    setJourneyQuery(trimmed);

    const shouldScopeToSpecificDevice =
      reportMode === 'preset'
      && (selectedWorkflowPreset.group === 'Marketplace' || selectedWorkflowPreset.group === 'Detailed Devices');

    if (!shouldScopeToSpecificDevice) {
      void submitJourneyQuery(trimmed);
      document.getElementById(ORDER_JOURNEY_PANEL_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    void (async () => {
      setJourneyError('');
      try {
        const resolved = await fetchReportOrderResolve(trimmed);
        if (!resolved) {
          setJourneyOrderId(null);
          setOrderJourney(null);
          setJourneyError(`No order found for "${trimmed}".`);
          return;
        }

        const outsidePreset = !journeyOrderOptions.some((option) => option.id === resolved.id);
        const isParentOrderLookup = trimmed.toLowerCase() === resolved.source_order_id.trim().toLowerCase();
        await loadOrderJourney(resolved.id, outsidePreset, isParentOrderLookup ? '' : trimmed);
      } catch (error) {
        setJourneyOrderId(null);
        setOrderJourney(null);
        setJourneyError(error instanceof Error ? error.message : 'Order could not be resolved.');
      }
    })();
    document.getElementById(ORDER_JOURNEY_PANEL_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  useEffect(() => {
    if (reportMode === 'preset') {
      void loadPrebuiltPresetRecords(selectedWorkflowPreset, workflowDateRange, selectedItadStage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

      <ExecutiveReportExportCard />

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

      <Card className="erp-reporting-control-card erp-workflow-preset-shell p-4 md:p-5">
        <div className="relative z-[1] grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="erp-executive-export-window-icon" aria-hidden>
                  <CalendarDays size={16} />
                </span>
                <div className="max-w-2xl">
                  <p className="text-sm font-semibold tracking-[-0.02em] text-fg">Workflow presets</p>
                  <p className="mt-0.5 text-[11px] text-muted">Prebuilt filters for inbound, ITAD, devices, and marketplace queues.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="erp-workflow-preset-chip">{WORKFLOW_PRESETS.length} ready-made presets</span>
                    <span className="erp-workflow-preset-chip">{workflowPresetGroups.length} reporting lanes</span>
                    <span className="erp-workflow-preset-chip">Preset insights + order journey</span>
                  </div>
                </div>
              </div>
              <div className="erp-workflow-preset-mode" role="tablist" aria-label="Report mode">
                {([
                  ['preset', 'Prebuilt presets'],
                  ['custom', 'Custom builder'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={reportMode === mode}
                    data-active={reportMode === mode}
                    onClick={() => setReportMode(mode)}
                    className={cn(reportMode !== mode && 'text-muted hover:text-fg')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {workflowPresetGroups.map(([group, presets]) => (
                <div key={group} className="erp-workflow-preset-group">
                  <div className="erp-workflow-preset-group-header">
                    <p className="erp-workflow-preset-group-title">{group}</p>
                    <span className="erp-workflow-preset-group-count">{presets.length} presets</span>
                  </div>
                  <div className="space-y-1.5">
                    {presets.map((preset) => {
                      const Icon = preset.icon;
                      const active = selectedWorkflowPreset.id === preset.id;

                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-active={active}
                          onClick={() => selectWorkflowPreset(preset.id)}
                          className="erp-workflow-preset-item"
                        >
                          <span className="erp-workflow-preset-item-icon">
                            <Icon size={14} aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-semibold">{preset.label}</span>
                            <span className="block truncate text-[10px] opacity-80">{preset.detail}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="erp-workflow-preset-config xl:sticky xl:top-6 xl:self-start">
            <div className="flex items-start gap-3">
              <span className="erp-workflow-preset-config-icon shrink-0" aria-hidden>
                <SelectedWorkflowPresetIcon size={16} />
              </span>
              <div className="min-w-0">
                <p className="erp-workflow-preset-kicker">Selected preset</p>
                <p className="mt-1 truncate text-[0.95rem] font-semibold tracking-[-0.02em] text-fg">{selectedWorkflowPreset.label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{selectedWorkflowPreset.detail}</p>
              </div>
            </div>

            <div className="erp-workflow-preset-summary-grid">
              {selectedPresetSummary.map((item) => (
                <div key={item.label} className="erp-workflow-preset-summary-item">
                  <span className="erp-workflow-preset-summary-label">{item.label}</span>
                  <span className="erp-workflow-preset-summary-value" title={item.value}>{item.value}</span>
                </div>
              ))}
            </div>

            <div className="erp-workflow-preset-section">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-fg">Filters in this preset</p>
                <span className="erp-workflow-preset-chip">
                  {selectedWorkflowPreset.filters.length > 0 ? `${selectedWorkflowPreset.filters.length} rules` : 'Open scope'}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedWorkflowPreset.filters.length > 0 ? (
                  selectedWorkflowPreset.filters.map((filter) => (
                    <span key={`${filter.fieldId}-${filter.operator}-${filter.value}`} className="erp-workflow-preset-chip">
                      {dimensionById(filter.fieldId)?.label ?? filter.fieldId}: {formatFilterOptionLabel(filter.value)}
                    </span>
                  ))
                ) : (
                  <span className="erp-workflow-preset-chip">All workflow states</span>
                )}
              </div>
            </div>

            <div className="erp-workflow-preset-section">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-fg">Output profile</p>
                <span className="erp-workflow-preset-chip">{selectedWorkflowPreset.visualization.toUpperCase()}</span>
              </div>
              <div className="erp-workflow-preset-meta-list">
                <div className="erp-workflow-preset-meta-row">
                  <span>Grouping</span>
                  <span title={selectedPresetOutputProfile.dimensions}>{selectedPresetOutputProfile.dimensions}</span>
                </div>
                <div className="erp-workflow-preset-meta-row">
                  <span>Measures</span>
                  <span title={selectedPresetOutputProfile.measures}>{selectedPresetOutputProfile.measures}</span>
                </div>
                <div className="erp-workflow-preset-meta-row">
                  <span>Date axis</span>
                  <span>{selectedWorkflowPreset.dateField.label}</span>
                </div>
              </div>

              {selectedItadStatusField ? (
                <label className="mt-3 block">
                  <span className="label-mono">ITAD status</span>
                  <ThemedSelect
                    wrapperClassName="mt-2 w-full"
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
            </div>

            <div className="erp-workflow-preset-timeline">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-fg">Timeline</p>
                  <p className="text-[10px] text-muted">{workflowRangeLabel}</p>
                </div>
                <span className="erp-workflow-preset-chip">{selectedWorkflowPreset.dateField.label}</span>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label-mono">From</span>
                  <input
                    type="date"
                    className="input-surface mt-2 h-10 w-full px-3 text-[12px]"
                    value={workflowDateRange.from}
                    max={workflowDateRange.to || undefined}
                    onChange={(event) => setWorkflowDateRange((current) => ({ ...current, from: event.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="label-mono">To</span>
                  <input
                    type="date"
                    className="input-surface mt-2 h-10 w-full px-3 text-[12px]"
                    value={workflowDateRange.to}
                    min={workflowDateRange.from || undefined}
                    onChange={(event) => setWorkflowDateRange((current) => ({ ...current, to: event.target.value }))}
                  />
                </label>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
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
                className="btn-primary inline-flex h-10 flex-[1.2] items-center justify-center gap-2 px-3 text-xs"
                onClick={applyWorkflowPreset}
              >
                <Filter size={13} aria-hidden />
                Apply preset
              </button>
            </div>
          </aside>
        </div>
      </Card>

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
            <PresetReportVisualization
              records={filteredRecords}
              dataset={dataset}
              presetId={selectedWorkflowPresetId}
              presetLabel={selectedWorkflowPreset.label}
              loading={presetLoading}
            />
          ) : null}

          {reportMode === 'preset' ? (
            <Card className="erp-reporting-output-card scroll-mt-24 p-4 md:p-5">
              <div id={ORDER_JOURNEY_PANEL_ID}>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-fg">Order journey</p>
                  <p className="text-[11px] text-muted">
                    Search by source order ID, device order ID, or serial number. You can also pick from orders in the current preset.
                  </p>
                </div>
                <ReportOrderJourneyPicker
                  options={journeyOrderOptions}
                  value={journeyOrderId}
                  query={journeyQuery}
                  onQueryChange={setJourneyQuery}
                  onSelect={(orderId) => {
                    const option = journeyOrderOptions.find((item) => item.id === orderId);
                    if (option) setJourneyQuery(option.label);
                    void loadOrderJourney(orderId, false);
                  }}
                  onSubmit={(query) => void submitJourneyQuery(query)}
                  onClear={clearOrderJourney}
                  disabled={presetLoading}
                  loading={journeyLoading}
                  presetOrderCount={journeyOrderOptions.length}
                  placeholder="Search order, device ID, or serial"
                />
              </div>
              {journeyOutsidePreset ? (
                <p className="mb-3 text-[11px] text-amber">Outside current preset filters.</p>
              ) : null}
              {journeyLoading ? (
                <p className="text-[12px] text-muted">Loading order journey...</p>
              ) : journeyError ? (
                <p className="text-[12px] text-rose">{journeyError}</p>
              ) : orderJourney?.order ? (
                <div className="space-y-4">
                  <div className="grid gap-3 rounded-xl border border-divider bg-subtle/20 p-3 md:grid-cols-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">Parent order</p>
                      <p className="mt-1 text-[12px] font-semibold text-fg">{orderJourney.order.source_order_id || `#${orderJourney.order.id}`}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">Company</p>
                      <p className="mt-1 text-[12px] text-fg">{orderJourney.order.company_name || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">Title</p>
                      <p className="mt-1 text-[12px] text-fg">{orderJourney.order.title || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted">Devices in journey</p>
                      <p className="mt-1 text-[12px] text-fg">
                        {visibleJourneyDevices.length.toLocaleString()}
                        {journeyDeviceLookup.trim() && visibleJourneyDevices.length !== orderJourney.devices.length
                          ? ` of ${orderJourney.devices.length.toLocaleString()}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {orderJourney.events.length ? (
                    <div className="overflow-hidden rounded-xl border border-divider">
                      <div
                        className={cn(
                          'overflow-x-auto',
                          orderJourney.events.length > 7 && 'max-h-[26rem] overflow-y-auto',
                        )}
                      >
                        <table className={cn('w-full text-left text-[12px]', orderJourney.events.length > 7 && 'table-sticky-head')}>
                          <thead className="bg-subtle text-[10px] uppercase tracking-wide text-muted">
                            <tr>
                              <th className="px-3 py-2">Date</th>
                              <th className="px-3 py-2">Workflow</th>
                              <th className="px-3 py-2">Stage</th>
                              <th className="px-3 py-2">Status / work</th>
                              <th className="px-3 py-2">By</th>
                            </tr>
                          </thead>
                          <tbody>
                            {orderJourney.events.map((event, index) => (
                              <tr key={`${event.workflow}-${event.stage}-${event.occurred_at}-${index}`} className="border-t border-divider/70">
                                <td className="px-3 py-2 font-medium tabular-nums text-fg">{event.occurred_date || '-'}</td>
                                <td className="px-3 py-2 text-muted">{event.workflow}</td>
                                <td className="px-3 py-2 text-fg">{event.stage}</td>
                                <td className="px-3 py-2 text-muted">{event.status || '-'}</td>
                                <td className="px-3 py-2 text-muted">{event.actor || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <Empty label="No order-level journey events found for this order." />
                  )}

                  {visibleJourneyDevices.length ? (
                    <div className="overflow-hidden rounded-xl border border-divider">
                      <div className="flex items-center justify-between gap-3 border-b border-divider bg-subtle px-3 py-2">
                        <div>
                          <p className="text-[11px] font-semibold text-fg">Device details</p>
                          <p className="text-[10px] text-muted">
                            {journeyDeviceLookup.trim()
                              ? `Showing the selected device under parent order ${orderJourney.order.source_order_id || `#${orderJourney.order.id}`}.`
                              : 'Device rows tied to this parent order, including marketplace movement history.'}
                          </p>
                        </div>
                        <span className="erp-workflow-preset-chip shrink-0">
                          {visibleJourneyDevices.length.toLocaleString()}
                          {journeyDeviceLookup.trim() && visibleJourneyDevices.length !== orderJourney.devices.length
                            ? ` of ${orderJourney.devices.length.toLocaleString()}`
                            : ''}
                          {' '}devices
                        </span>
                      </div>
                      <div className="erp-summary-table-scroll-host erp-devices-summary-scroll h-[min(58vh,34rem)] min-h-[18rem] max-h-[min(58vh,34rem)]">
                        <div className="erp-summary-table-scroll-shell rounded-none border-0 shadow-none">
                          <div className="erp-summary-table-scroll-viewport">
                            <div className="erp-summary-table-scroll-table-wrap">
                        <table className="erp-devices-table table-sticky-head min-w-full text-left text-[12px]">
                          <thead className="bg-subtle/60 text-[10px] uppercase tracking-wide text-muted">
                            <tr>
                              <th className="px-3 py-2">Device</th>
                              <th className="px-3 py-2">Device order ID</th>
                              <th className="px-3 py-2">Serial</th>
                              <th className="px-3 py-2">Current stage</th>
                              <th className="px-3 py-2">Last movement</th>
                              <th className="px-3 py-2">Movement history</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleJourneyDevices.map((device) => (
                              <tr key={device.summary_row_id} className="border-t border-divider/70 align-top">
                                <td className="px-3 py-2">
                                  <p className="font-medium text-fg">{device.device_label}</p>
                                  <p className="text-[11px] text-muted">{device.parent_source_order_id || '-'}</p>
                                </td>
                                <td className="px-3 py-2 font-mono text-fg">{device.device_order_id || '-'}</td>
                                <td className="px-3 py-2 font-mono text-muted">{device.serial_number || '-'}</td>
                                <td className="px-3 py-2 text-fg">{device.current_stage || 'Not moved yet'}</td>
                                <td className="px-3 py-2 text-muted">
                                  {device.last_activity_stage ? `${device.last_activity_stage} · ${device.last_activity_date || '-'}` : '-'}
                                  {device.last_activity_actor ? ` · ${device.last_activity_actor}` : ''}
                                </td>
                                <td className="px-3 py-2 text-muted">
                                  {device.movements.length ? (
                                    <div className="space-y-1">
                                      {device.movements.map((movement, index) => (
                                        <p key={`${device.summary_row_id}-${movement.stage}-${movement.occurred_at}-${index}`}>
                                          {movement.occurred_date || '-'}: {movement.stage}
                                          {movement.actor ? ` by ${movement.actor}` : ''}
                                          {movement.status ? ` (${movement.status})` : ''}
                                        </p>
                                      ))}
                                    </div>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : journeyDeviceLookup.trim() ? (
                    <Empty label={`No device details found for "${journeyDeviceLookup}" under this parent order.`} />
                  ) : null}
                </div>
              ) : (
                <Empty label={journeyOrderId ? 'No journey events found for this order.' : 'Select an order to see its workflow journey.'} />
              )}
              </div>
            </Card>
          ) : null}

          {reportMode === 'custom' && visualization !== 'table' ? (
            <Card className="erp-reporting-output-card">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-fg">Visualization</p>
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
                    <tr
                      key={row.__key}
                      className={cn(
                        'border-b border-divider/70 transition-colors hover:bg-subtle/40',
                        reportMode === 'preset' && isJourneyTableRowActive(row) && 'bg-rose/[0.06]',
                      )}
                    >
                      {dimensions.map((id) => {
                        const cellValue = String(row[id] ?? '');
                        if (reportMode === 'preset' && id === FIXED_DIMENSION_ID && cellValue) {
                          const isActive = isJourneyTableRowActive(row);
                          return (
                            <Td key={id} className="max-w-[18rem]">
                              <button
                                type="button"
                                className={cn(
                                  'block max-w-full truncate text-left font-medium text-accent underline-offset-2 transition hover:underline',
                                  isActive && 'underline',
                                )}
                                title={`Load journey for ${cellValue}`}
                                onClick={() => loadJourneyFromTableOrderId(cellValue)}
                              >
                                {cellValue}
                              </button>
                            </Td>
                          );
                        }

                        return (
                          <Td key={id} className="max-w-[18rem]">
                            <span className="block truncate" title={cellValue}>
                              {cellValue}
                            </span>
                          </Td>
                        );
                      })}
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
