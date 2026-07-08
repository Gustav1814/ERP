import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Filter, ListPlus, RotateCcw, Trash2 } from 'lucide-react';
import { Card, Empty, PageLoader, PaginationBar, TableShell, Td, Th, ThemedSelect } from '@/src/components/ui';
import { useClientPagination } from '@/src/lib/pagination';
import { fetchReportFilterOptions, fetchReportQueryRecords, type ReportQueryView } from '@/src/lib/reportQueryApi';
import { cn } from '@/src/lib/utils';
import {
  REPORT_DIMENSIONS,
  REPORT_FILTER_OPERATORS,
  BLANK_FILTER_VALUE,
  dimensionById,
  formatFilterOptionLabel,
  normalizeReportFilter,
  sanitizeReportFilters,
  type ReportDatasetId,
  type ReportFilter,
  type ReportRecord,
} from '@/src/features/reporting/reportingEngine';

const DATASET: ReportDatasetId = 'orders';

const EQUIPMENT_TABLE_COLUMNS = [
  { id: 'inventory_type', label: 'Equipment type', align: 'left' as const },
  { id: 'rough_count', label: 'Rough inventory count', align: 'right' as const },
  { id: 'summary_count', label: 'Summary table count', align: 'right' as const },
  { id: 'order_count', label: 'Orders', align: 'right' as const },
];

const ORDER_TABLE_COLUMNS = [
  { id: 'source_order_id', label: 'ERP order ID', align: 'left' as const },
  { id: 'company_name', label: 'Company', align: 'left' as const },
  { id: 'pickup_date', label: 'Pickup date', align: 'left' as const },
  { id: 'serialization_status', label: 'Serialization status', align: 'left' as const },
  { id: 'inbound_asset_processing_status', label: 'Inbound asset processing status', align: 'left' as const },
  { id: 'equipment_types', label: 'Equipment types', align: 'left' as const },
  { id: 'rough_count', label: 'Rough inventory count', align: 'right' as const },
  { id: 'summary_count', label: 'Summary table count', align: 'right' as const },
];

const ORDER_QUICK_FILTER_FIELDS = [
  'company_name',
  'serialization_status',
  'pickup_month',
  'inbound_asset_processing_status',
  'itad_serialization_status',
  'data_wipe_status',
  'physical_destruction_status',
  'buyback_status',
  'services',
] as const;

const EQUIPMENT_QUICK_FILTER_FIELDS = [
  'company_name',
  'serialization_status',
  'pickup_month',
  'inbound_asset_processing_status',
  'itad_serialization_status',
  'data_wipe_status',
  'physical_destruction_status',
  'buyback_status',
  'services',
  'inventory_type',
] as const;

const WORKFLOW_STATUS_FILTER_FIELDS = new Set([
  'serialization_status',
  'inbound_asset_processing_status',
  'itad_serialization_status',
  'data_wipe_status',
  'physical_destruction_status',
  'buyback_status',
]);

function quickFilterFieldsForView(view: ReportQueryView): readonly string[] {
  return view === 'order' ? ORDER_QUICK_FILTER_FIELDS : EQUIPMENT_QUICK_FILTER_FIELDS;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function monthLabel(monthNumber: string): string {
  const index = Number(monthNumber) - 1;
  return MONTH_NAMES[index] ?? monthNumber;
}

function parsePickupMonthOptions(options: string[]): {
  years: string[];
  monthsByYear: Map<string, string[]>;
} {
  const monthsByYear = new Map<string, Set<string>>();

  for (const option of options) {
    const match = option.match(/^(\d{4})-(\d{2})$/);
    if (!match) continue;
    const [, year, month] = match;
    if (!monthsByYear.has(year)) {
      monthsByYear.set(year, new Set());
    }
    monthsByYear.get(year)!.add(month);
  }

  const years = [...monthsByYear.keys()].sort((left, right) => right.localeCompare(left));
  const normalized = new Map<string, string[]>();
  for (const [year, months] of monthsByYear.entries()) {
    normalized.set(
      year,
      [...months].sort((left, right) => left.localeCompare(right)),
    );
  }

  return { years, monthsByYear: normalized };
}

function readPickupMonthSelection(activeFilter: ReportFilter | undefined): { year: string; month: string } {
  if (!activeFilter?.value) {
    return { year: '', month: '' };
  }

  if (activeFilter.operator === 'equals') {
    const match = activeFilter.value.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      return { year: match[1], month: match[2] };
    }
  }

  if (activeFilter.operator === 'one_of') {
    const first = activeFilter.value.split('|').map((part) => part.trim()).find(Boolean);
    const match = first?.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      return { year: match[1], month: '' };
    }
  }

  return { year: '', month: '' };
}

function PickupMonthFilter({
  options,
  activeFilter,
  onChange,
}: {
  options: string[];
  activeFilter?: ReportFilter;
  onChange: (year: string, month: string) => void;
}) {
  const { years, monthsByYear } = useMemo(() => parsePickupMonthOptions(options), [options]);
  const selection = readPickupMonthSelection(activeFilter);
  const availableMonths = selection.year ? monthsByYear.get(selection.year) ?? [] : [];

  return (
    <div className="block min-w-0">
      <span className="label-mono">Pickup month</span>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <ThemedSelect
          wrapperClassName="min-w-0"
          className="h-10 rounded-xl text-[12px]"
          value={selection.year}
          onChange={(event) => onChange(event.target.value, '')}
        >
          <option value="">All years</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </ThemedSelect>
        <ThemedSelect
          wrapperClassName="min-w-0"
          className="h-10 rounded-xl text-[12px]"
          value={selection.month}
          disabled={!selection.year}
          onChange={(event) => onChange(selection.year, event.target.value)}
        >
          <option value="">All months</option>
          {availableMonths.map((month) => (
            <option key={month} value={month}>
              {monthLabel(month)}
            </option>
          ))}
        </ThemedSelect>
      </div>
    </div>
  );
}

function quickFilterOptions(fieldId: string, options: string[]): string[] {
  if (WORKFLOW_STATUS_FILTER_FIELDS.has(fieldId)) {
    return options.filter((option) => option !== BLANK_FILTER_VALUE);
  }

  return options;
}

function quickFilterOperator(fieldId: string): ReportFilter['operator'] {
  return fieldId === 'services' ? 'contains' : 'equals';
}

function formatCell(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'number') return Number.isFinite(value) ? value.toLocaleString() : '—';
  return String(value);
}

function csvCell(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return String(value);
}

function recordsToCsv(records: ReportRecord[], view: ReportQueryView): string {
  const columns = view === 'order' ? ORDER_TABLE_COLUMNS : EQUIPMENT_TABLE_COLUMNS;
  const headers = columns.map((column) => column.label);
  const rows = records.map((record) =>
    columns.map((column) => {
      const text = csvCell(record[column.id]);
      return `"${text.replace(/"/g, '""')}"`;
    }).join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

function exportFilename(view: ReportQueryView, filtered: boolean): string {
  const base = view === 'order' ? 'orders' : 'equipment-types';
  const suffix = filtered ? 'filtered' : 'all';
  return `erp-${base}-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
}

function FilterRow({
  filter,
  filterOptions,
  view,
  onChange,
  onRemove,
}: {
  filter: ReportFilter;
  filterOptions: Record<string, string[]>;
  view: ReportQueryView;
  onChange: (next: ReportFilter) => void;
  onRemove: () => void;
}) {
  const fields = REPORT_DIMENSIONS.filter(
    (field) => field.datasets.includes(DATASET) && (view === 'equipment_type' || field.id !== 'inventory_type'),
  );
  const field = dimensionById(filter.fieldId) ?? fields[0];
  const options = filterOptions[filter.fieldId] ?? [];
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
          onChange={(event) => onChange({ ...filter, operator: event.target.value, value: '' })}
        >
          {(field ? REPORT_FILTER_OPERATORS[field.type] : REPORT_FILTER_OPERATORS.text).map((operator) => (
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
              placeholder={field?.type === 'date' ? 'YYYY-MM-DD' : field?.type === 'number' ? 'Enter a number' : 'Value'}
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
    </div>
  );
}

export function CustomReportBuilder() {
  const [view, setView] = useState<ReportQueryView>('order');
  const [filters, setFilters] = useState<ReportFilter[]>([]);
  const queryFilters = useMemo(() => sanitizeReportFilters(filters, DATASET), [filters]);
  const [records, setRecords] = useState<ReportRecord[]>([]);
  const [filterOptions, setFilterOptions] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const tableColumns = view === 'order' ? ORDER_TABLE_COLUMNS : EQUIPMENT_TABLE_COLUMNS;
  const quickFilterFields = quickFilterFieldsForView(view);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pagedItems,
  } = useClientPagination(records, [view, JSON.stringify(queryFilters)]);

  const loadRecords = useCallback(async (nextView: ReportQueryView, nextFilters: ReportFilter[]) => {
    setError('');
    setRecords([]);
    try {
      const response = await fetchReportQueryRecords({
        dataset: DATASET,
        view: nextView,
        filters: nextFilters,
      });
      setRecords(response.records as ReportRecord[]);
      setPage(1);
    } catch (loadError) {
      setRecords([]);
      setError(loadError instanceof Error ? loadError.message : 'Report data could not be loaded.');
    }
  }, [setPage]);

  useEffect(() => {
    setLoading(true);
    void loadRecords(view, queryFilters).finally(() => setLoading(false));
  }, [view, queryFilters, loadRecords]);

  useEffect(() => {
    let cancelled = false;
    const fieldIds = [...new Set([...quickFilterFields, ...filters.map((filter) => filter.fieldId)])];

    void (async () => {
      const next: Record<string, string[]> = {};
      await Promise.all(
        fieldIds.map(async (fieldId) => {
          const peerFilters = queryFilters.filter((filter) => filter.fieldId !== fieldId);
          next[fieldId] = await fetchReportFilterOptions({
            dataset: DATASET,
            view,
            fieldId,
            filters: peerFilters,
          });
        }),
      );

      if (!cancelled) {
        setFilterOptions(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [view, filters, queryFilters, quickFilterFields]);

  const switchView = (nextView: ReportQueryView) => {
    setView(nextView);
    if (nextView === 'order') {
      setFilters((current) => current.filter((filter) => filter.fieldId !== 'inventory_type' && filter.fieldId !== 'status'));
    }
  };

  const addFilter = (fieldId?: string) => {
    const fallback = REPORT_DIMENSIONS.find((field) => field.datasets.includes(DATASET));
    const field = dimensionById(fieldId ?? '')?.datasets.includes(DATASET) ? dimensionById(fieldId ?? '') : fallback;
    if (!field) return;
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
    const id = `quick-${fieldId}`;
    setFilters((current) => {
      const withoutExisting = current.filter((filter) => filter.id !== id);
      if (value.trim() === '') return withoutExisting;
      const nextFilter = normalizeReportFilter({
        id,
        fieldId,
        operator: quickFilterOperator(fieldId),
        value,
      });
      if (!nextFilter) return withoutExisting;
      return [...withoutExisting, nextFilter];
    });
  };

  const setPickupMonthFilter = (year: string, month: string) => {
    const id = 'quick-pickup_month';
    const monthOptions = filterOptions.pickup_month ?? [];

    setFilters((current) => {
      const withoutExisting = current.filter((filter) => filter.id !== id);
      if (!year) return withoutExisting;

      if (!month) {
        const yearMonths = monthOptions.filter((option) => option.startsWith(`${year}-`));
        if (yearMonths.length === 0) return withoutExisting;

        const nextFilter = normalizeReportFilter({
          id,
          fieldId: 'pickup_month',
          operator: yearMonths.length === 1 ? 'equals' : 'one_of',
          value: yearMonths.length === 1 ? yearMonths[0] : yearMonths.join('|'),
        });
        if (!nextFilter) return withoutExisting;
        return [...withoutExisting, nextFilter];
      }

      const nextFilter = normalizeReportFilter({
        id,
        fieldId: 'pickup_month',
        operator: 'equals',
        value: `${year}-${month}`,
      });
      if (!nextFilter) return withoutExisting;
      return [...withoutExisting, nextFilter];
    });
  };

  const resetFilters = () => setFilters([]);

  const downloadCsv = async () => {
    setExporting(true);
    setError('');
    try {
      const response = await fetchReportQueryRecords({
        dataset: DATASET,
        view,
        filters: queryFilters,
      });
      const exportRecords = response.records as ReportRecord[];
      if (exportRecords.length === 0) {
        setError('No rows match the current filters to export.');
        return;
      }

      const blob = new Blob([recordsToCsv(exportRecords, view)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = exportFilename(view, queryFilters.length > 0);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Filtered export could not be generated.');
    } finally {
      setExporting(false);
    }
  };

  if (loading && records.length === 0 && !error) {
    return <PageLoader label="Loading report data…" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="erp-workflow-preset-mode inline-flex flex-wrap" role="tablist" aria-label="Report view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'order'}
            data-active={view === 'order'}
            onClick={() => switchView('order')}
            className={cn(view !== 'order' && 'text-muted hover:text-fg')}
          >
            Orders
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'equipment_type'}
            data-active={view === 'equipment_type'}
            onClick={() => switchView('equipment_type')}
            className={cn(view !== 'equipment_type' && 'text-muted hover:text-fg')}
          >
            Equipment types
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs" onClick={resetFilters}>
            <RotateCcw size={14} aria-hidden />
            Clear filters
          </button>
          <button
            type="button"
            className="btn-primary inline-flex items-center gap-2 px-3 py-2 text-xs"
            disabled={exporting || loading}
            onClick={() => void downloadCsv()}
          >
            <Download size={14} aria-hidden />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {error ? <p className="text-[12px] text-rose">{error}</p> : null}

      <Card className="erp-reporting-builder-card p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-accent" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-fg">Filters</p>
              <p className="text-[11px] text-muted">
                {records.length.toLocaleString()} {view === 'order' ? 'orders' : 'equipment types'}
                {view === 'order'
                  ? ' · one row per order with separate rough and summary totals'
                  : ' · rough and summary counts by equipment type, orders counted once per type'}
              </p>
            </div>
          </div>
          <button type="button" className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px]" onClick={() => addFilter()}>
            <ListPlus size={13} aria-hidden />
            Add filter
          </button>
        </div>

        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {quickFilterFields.map((fieldId) => {
            if (fieldId === 'pickup_month') {
              return (
                <PickupMonthFilter
                  key={fieldId}
                  options={filterOptions.pickup_month ?? []}
                  activeFilter={filters.find((filter) => filter.id === 'quick-pickup_month')}
                  onChange={setPickupMonthFilter}
                />
              );
            }

            const field = dimensionById(fieldId);
            if (!field) return null;
            const filterId = `quick-${fieldId}`;
            const activeFilter = filters.find((filter) => filter.id === filterId);
            const options = quickFilterOptions(fieldId, filterOptions[fieldId] ?? []);

            return (
              <label key={fieldId} className="block min-w-0">
                <span className="label-mono">{field.label}</span>
                <ThemedSelect
                  wrapperClassName="mt-1 w-full"
                  className="h-10 rounded-xl text-[12px]"
                  value={activeFilter?.value ?? ''}
                  onChange={(event) => setQuickFilter(fieldId, event.target.value)}
                >
                  <option value="">All</option>
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {fieldId === 'services' ? option : formatFilterOptionLabel(option)}
                    </option>
                  ))}
                </ThemedSelect>
              </label>
            );
          })}
        </div>

        {filters.some((filter) => !filter.id.startsWith('quick-')) ? (
          <div className="mt-3 space-y-2">
            {filters
              .filter((filter) => !filter.id.startsWith('quick-'))
              .map((filter) => (
                <FilterRow
                  key={filter.id}
                  filter={filter}
                  view={view}
                  filterOptions={filterOptions}
                  onChange={(next) => setFilters((current) => current.map((item) => (item.id === filter.id ? next : item)))}
                  onRemove={() => setFilters((current) => current.filter((item) => item.id !== filter.id))}
                />
              ))}
          </div>
        ) : null}
      </Card>

      <div className="erp-reporting-results-card">
        {records.length > 0 ? (
          <>
            <TableShell className="erp-reporting-table-shell">
              <thead>
                <tr>
                  {tableColumns.map((column) => (
                    <Th key={column.id} align={column.align}>
                      {column.label}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedItems.map((row, index) => (
                  <tr
                    key={view === 'order' ? `${row.__order_id ?? row.source_order_id ?? index}` : `${row.inventory_type ?? 'row'}-${index}`}
                    className="border-b border-divider/70 transition-colors hover:bg-subtle/40"
                  >
                    {tableColumns.map((column) => {
                      const cellValue = formatCell(row[column.id]);
                      return (
                        <Td
                          key={column.id}
                          align={column.align}
                          className={column.align === 'left' ? 'max-w-[18rem]' : 'tabular-nums'}
                        >
                          <span className={column.align === 'left' ? 'block truncate' : undefined} title={cellValue}>
                            {cellValue}
                          </span>
                        </Td>
                      );
                    })}
                  </tr>
                ))}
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
        ) : (
          <Empty
            title={view === 'order' ? 'No orders match these filters' : 'No equipment types match these filters'}
            description="Adjust or clear filters to see report data."
          />
        )}
      </div>
    </div>
  );
}
