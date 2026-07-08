import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Database, Filter, RefreshCw, ScrollText, X } from 'lucide-react';
import { Card, Empty, PageLoader, PaginationBar, TableShell, Td, Th } from '@/src/components/ui';
import {
  cellText,
  formatActivityTimestamp,
  formatCreatedDate,
  formatPickupDate,
  formatWorkflowDateRangeLabel,
  workflowDateFieldLabels,
  workflowDevicePresetId,
  type WorkflowLanePanelConfig,
  type WorkflowReportingView,
} from '@/src/features/reporting/workflowReporting';
import { fetchPrebuiltReportRecords } from '@/src/lib/prebuiltReporting';
import { useClientPagination } from '@/src/lib/pagination';
import type { ReportRecord } from '@/src/features/reporting/reportingEngine';
import { cn } from '@/src/lib/utils';

type DateRange = {
  from: string;
  to: string;
};

type ItadStage = 'all' | 'pending' | 'in_progress' | 'completed';

const ITAD_STAGE_OPTIONS: Array<{ id: ItadStage; label: string }> = [
  { id: 'all', label: 'All stages' },
  { id: 'pending', label: 'Pending' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
];

const REPORTING_VIEWS: Array<{ id: WorkflowReportingView; label: string; icon: typeof ScrollText }> = [
  { id: 'activity', label: 'Activity logs', icon: ScrollText },
  { id: 'devices', label: 'Device details', icon: Database },
];

function defaultDateRange(): DateRange {
  return { from: '', to: '' };
}

function defaultView(config: WorkflowLanePanelConfig): WorkflowReportingView {
  return config.views === 'devices' ? 'devices' : 'activity';
}

function resolveDevicePresetId(config: WorkflowLanePanelConfig, presetId: string): string {
  switch (config.devicePresetStrategy) {
    case 'workflow_suffix':
      return workflowDevicePresetId(presetId);
    case 'same_preset':
    case 'devices_only':
    default:
      return presetId;
  }
}

function resolveActivityPresetId(config: WorkflowLanePanelConfig, presetId: string): string {
  return presetId;
}

type WorkflowPresetPanelProps = {
  config: WorkflowLanePanelConfig;
};

export function WorkflowPresetPanel({ config }: WorkflowPresetPanelProps) {
  const LaneIcon = config.icon;
  const initialPresetId = config.presets[0]?.id ?? '';
  const showViewSwitcher = config.views === 'both';

  const [presetId, setPresetId] = useState(initialPresetId);
  const [view, setView] = useState<WorkflowReportingView>(() => defaultView(config));
  const [dateRange, setDateRange] = useState<DateRange>(defaultDateRange);
  const [itadStage, setItadStage] = useState<ItadStage>('all');
  const [activityRecords, setActivityRecords] = useState<ReportRecord[]>([]);
  const [deviceRecords, setDeviceRecords] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedPreset = config.presets.find((preset) => preset.id === presetId) ?? config.presets[0];
  const dateLabels = workflowDateFieldLabels(config.dateMode);
  const rangeLabel = useMemo(
    () => formatWorkflowDateRangeLabel(dateRange, config.dateMode),
    [dateRange, config.dateMode],
  );
  const activeRecords = view === 'activity' ? activityRecords : deviceRecords;
  const usesMarketplaceRows = config.id === 'marketplace';
  const usesInventoryDevices = config.id === 'devices';

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pagedItems,
  } = useClientPagination(activeRecords, [presetId, view, dateRange.from, dateRange.to, itadStage, config.id]);

  const loadReportingData = async (
    nextPresetId: string,
    range: DateRange,
    nextItadStage: ItadStage = itadStage,
  ) => {
    setLoading(true);
    setError('');

    try {
      const activityPreset = resolveActivityPresetId(config, nextPresetId);
      const devicePreset = resolveDevicePresetId(config, nextPresetId);
      const requestParams = {
        from: range.from,
        to: range.to,
      };

      if (config.devicePresetStrategy === 'devices_only') {
        const devices = await fetchPrebuiltReportRecords({
          preset: devicePreset,
          ...requestParams,
        });
        setActivityRecords([]);
        setDeviceRecords(devices);
      } else if (config.devicePresetStrategy === 'same_preset') {
        const records = await fetchPrebuiltReportRecords({
          preset: activityPreset,
          ...requestParams,
        });
        setActivityRecords(records);
        setDeviceRecords(records);
      } else {
        const [activity, devices] = await Promise.all([
          fetchPrebuiltReportRecords({
            preset: activityPreset,
            ...requestParams,
            itadStage: config.showItadStage ? nextItadStage : undefined,
          }),
          fetchPrebuiltReportRecords({
            preset: devicePreset,
            ...requestParams,
          }),
        ]);
        setActivityRecords(activity);
        setDeviceRecords(devices);
      }

      setPage(1);
    } catch (loadError) {
      setActivityRecords([]);
      setDeviceRecords([]);
      setError(loadError instanceof Error ? loadError.message : `${config.title} data could not be loaded.`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPresetId(initialPresetId);
    setView(defaultView(config));
    setDateRange(defaultDateRange());
    setItadStage('all');
    void loadReportingData(initialPresetId, defaultDateRange(), 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.id]);

  const applyFilters = () => {
    void loadReportingData(presetId, dateRange, itadStage);
  };

  const resultsTitle =
    view === 'activity'
      ? usesMarketplaceRows
        ? 'Marketplace activity'
        : 'Workflow activity logs'
      : usesMarketplaceRows
        ? 'Marketplace device rows'
        : 'Device details';

  const resultsDescription =
    view === 'activity'
      ? config.dateMode === 'pickup'
        ? 'Status transitions for orders whose pickup date falls in the selected range.'
        : config.dateMode === 'created'
          ? 'Activity rows for orders created in the selected range.'
          : usesMarketplaceRows
            ? 'Marketplace row activity whose activity date falls in the selected range.'
            : 'Workflow activity whose activity date falls in the selected range.'
      : config.dateMode === 'created'
        ? 'Device rows for orders created in the selected range.'
        : config.dateMode === 'pickup'
          ? 'Device rows for orders whose pickup date falls in the selected range.'
          : usesMarketplaceRows
            ? 'Marketplace device rows whose activity date falls in the selected range.'
            : 'Device rows whose pickup date falls in the selected range.';

  const emptyLabel =
    view === 'activity'
      ? `No ${config.title.toLowerCase()} activity matches the current filters.`
      : `No device rows match the current ${config.title.toLowerCase()} filters.`;

  return (
    <Card className="erp-reporting-control-card erp-workflow-preset-shell p-4 md:p-5">
      <div className="relative z-[1] space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="erp-executive-export-window-icon" aria-hidden>
              <LaneIcon size={16} />
            </span>
            <div className="max-w-2xl">
              <p className="text-sm font-semibold tracking-[-0.02em] text-fg">{config.title}</p>
              <p className="mt-0.5 text-[11px] text-muted">{config.description}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="erp-workflow-preset-chip">{config.presets.length} stage filters</span>
                <span className="erp-workflow-preset-chip">{rangeLabel}</span>
              </div>
            </div>
          </div>

          {showViewSwitcher ? (
            <div className="erp-workflow-preset-mode" role="tablist" aria-label={`${config.title} reporting view`}>
              {REPORTING_VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={view === id}
                  data-active={view === id}
                  onClick={() => {
                    setView(id);
                    setPage(1);
                  }}
                  className={cn('inline-flex items-center gap-1.5', view !== id && 'text-muted hover:text-fg')}
                >
                  <Icon size={12} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {config.presets.map((preset) => {
            const active = preset.id === presetId;

            return (
              <button
                key={preset.id}
                type="button"
                data-active={active}
                onClick={() => {
                  setPresetId(preset.id);
                  void loadReportingData(preset.id, dateRange, itadStage);
                }}
                className="erp-workflow-preset-item text-left"
              >
                <span className="erp-workflow-preset-item-icon">
                  <LaneIcon size={14} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-semibold">{preset.label}</span>
                  <span className="block truncate text-[10px] opacity-80">{preset.detail}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="erp-workflow-preset-config">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="erp-workflow-preset-config-icon shrink-0" aria-hidden>
                <CalendarDays size={16} />
              </span>
              <div>
                <p className="erp-workflow-preset-kicker">Selected stage</p>
                <p className="mt-1 text-[0.95rem] font-semibold tracking-[-0.02em] text-fg">{selectedPreset.label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{selectedPreset.detail}</p>
              </div>
            </div>
            <span className="erp-workflow-preset-chip">
              {showViewSwitcher
                ? view === 'activity'
                  ? `${activityRecords.length.toLocaleString()} activity rows`
                  : `${deviceRecords.length.toLocaleString()} device rows`
                : `${deviceRecords.length.toLocaleString()} device rows`}
            </span>
          </div>

          {config.showItadStage ? (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-fg">ITAD stage</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ITAD_STAGE_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-active={itadStage === option.id}
                    className={cn(
                      'erp-workflow-preset-chip cursor-pointer transition',
                      itadStage === option.id ? 'ring-1 ring-accent/40' : 'opacity-80 hover:opacity-100',
                    )}
                    onClick={() => setItadStage(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="erp-workflow-preset-timeline mt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-fg">{dateLabels.section}</p>
              <span className="erp-workflow-preset-chip">{rangeLabel}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label-mono">{dateLabels.from}</span>
                <input
                  type="date"
                  className="input-surface mt-2 h-10 w-full px-3 text-[12px]"
                  value={dateRange.from}
                  max={dateRange.to || undefined}
                  onChange={(event) => setDateRange((current) => ({ ...current, from: event.target.value }))}
                />
              </label>
              <label className="block">
                <span className="label-mono">{dateLabels.to}</span>
                <input
                  type="date"
                  className="input-surface mt-2 h-10 w-full px-3 text-[12px]"
                  value={dateRange.to}
                  min={dateRange.from || undefined}
                  onChange={(event) => setDateRange((current) => ({ ...current, to: event.target.value }))}
                />
              </label>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              className="btn-secondary inline-flex h-10 flex-1 items-center justify-center gap-2 px-3 text-xs"
              onClick={() => setDateRange(defaultDateRange())}
            >
              <X size={13} aria-hidden />
              Clear dates
            </button>
            <button
              type="button"
              className="btn-primary inline-flex h-10 flex-[1.2] items-center justify-center gap-2 px-3 text-xs"
              disabled={loading}
              onClick={applyFilters}
            >
              <Filter size={13} aria-hidden />
              Apply filters
            </button>
            <button
              type="button"
              className="btn-secondary inline-flex h-10 items-center justify-center gap-2 px-3 text-xs"
              disabled={loading}
              onClick={() => void loadReportingData(presetId, dateRange, itadStage)}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden />
              Refresh
            </button>
          </div>
        </div>

        <div className="erp-reporting-results-card">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-fg">{resultsTitle}</p>
              <p className="text-[11px] text-muted">{resultsDescription}</p>
            </div>
            <span className="erp-workflow-preset-chip">
              {loading ? 'Loading…' : `${totalItems.toLocaleString()} records`}
            </span>
          </div>

          {error ? (
            <Card className="border-rose/25 bg-rose/5 p-4">
              <p className="text-[12px] text-rose">{error}</p>
            </Card>
          ) : loading ? (
            <PageLoader label={`Loading ${config.title.toLowerCase()} data…`} />
          ) : totalItems === 0 ? (
            <Card>
              <Empty label={emptyLabel} />
            </Card>
          ) : view === 'activity' && !usesMarketplaceRows ? (
            <WorkflowActivityTable rows={pagedItems} />
          ) : usesMarketplaceRows ? (
            <MarketplaceRowsTable rows={pagedItems} />
          ) : (
            <WorkflowDevicesTable
              rows={pagedItems}
              dateMode={usesInventoryDevices ? 'created' : config.dateMode}
            />
          )}

          {!loading && totalItems > 0 ? (
            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function WorkflowActivityTable({ rows }: { rows: ReportRecord[] }) {
  return (
    <TableShell className="erp-reporting-table-shell">
      <thead>
        <tr>
          <Th>Pickup date</Th>
          <Th>Activity date</Th>
          <Th>Order</Th>
          <Th>Company</Th>
          <Th>Workflow</Th>
          <Th>Status</Th>
          <Th>By</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.__order_id}-${row.workflow_activity_at}-${index}`} className="border-b border-divider/70">
            <Td className="whitespace-nowrap tabular-nums">{formatPickupDate(row.pickup_date)}</Td>
            <Td className="whitespace-nowrap tabular-nums">
              {formatActivityTimestamp(row.workflow_activity_at ?? row.workflow_activity_date)}
            </Td>
            <Td className="max-w-[14rem]">
              <span className="block truncate font-medium text-fg" title={cellText(row.source_order_id)}>
                {cellText(row.source_order_id)}
              </span>
              <span className="block truncate text-[11px] text-muted" title={cellText(row.title)}>
                {cellText(row.title)}
              </span>
            </Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate" title={cellText(row.company_name)}>
                {cellText(row.company_name)}
              </span>
            </Td>
            <Td>{cellText(row.workflow_track_label)}</Td>
            <Td>{cellText(row.workflow_status)}</Td>
            <Td className="max-w-[10rem]">
              <span className="block truncate" title={cellText(row.workflow_actor)}>
                {cellText(row.workflow_actor)}
              </span>
            </Td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}

function WorkflowDevicesTable({
  rows,
  dateMode,
}: {
  rows: ReportRecord[];
  dateMode: WorkflowLanePanelConfig['dateMode'];
}) {
  const primaryDateLabel =
    dateMode === 'created' ? 'Created date' : dateMode === 'pickup' ? 'Pickup date' : 'Activity date';

  return (
    <TableShell className="erp-reporting-table-shell">
      <thead>
        <tr>
          <Th>{primaryDateLabel}</Th>
          <Th>Order</Th>
          <Th>Company</Th>
          <Th>Device</Th>
          <Th>Serial</Th>
          <Th>Model</Th>
          <Th>Next step</Th>
          <Th>Grade</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.__order_id}-${row.device_order_id}-${index}`} className="border-b border-divider/70">
            <Td className="whitespace-nowrap tabular-nums">
              {dateMode === 'created'
                ? formatCreatedDate(row.created_date ?? row.created_at)
                : dateMode === 'pickup'
                  ? formatPickupDate(row.pickup_date)
                  : formatActivityTimestamp(row.workflow_activity_at ?? row.workflow_activity_date)}
            </Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate font-medium text-fg" title={cellText(row.source_order_id)}>
                {cellText(row.source_order_id)}
              </span>
              <span className="block truncate text-[11px] text-muted" title={cellText(row.device_order_id)}>
                {cellText(row.device_order_id)}
              </span>
            </Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate" title={cellText(row.company_name)}>
                {cellText(row.company_name)}
              </span>
            </Td>
            <Td>
              <span className="block truncate font-medium text-fg" title={cellText(row.device_type)}>
                {cellText(row.device_type)}
              </span>
              <span className="block truncate text-[11px] text-muted" title={cellText(row.inventory_type)}>
                {cellText(row.inventory_type)}
              </span>
            </Td>
            <Td className="font-mono text-[12px]">{cellText(row.serial_number)}</Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate" title={cellText(row.model_type)}>
                {cellText(row.model_type)}
              </span>
            </Td>
            <Td>{cellText(row.next_step)}</Td>
            <Td>{cellText(row.grade)}</Td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}

function MarketplaceRowsTable({ rows }: { rows: ReportRecord[] }) {
  return (
    <TableShell className="erp-reporting-table-shell">
      <thead>
        <tr>
          <Th>Activity date</Th>
          <Th>Order</Th>
          <Th>Company</Th>
          <Th>Device</Th>
          <Th>Stage</Th>
          <Th>Listing status</Th>
          <Th>By</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.__order_id}-${row.device_order_id}-${index}`} className="border-b border-divider/70">
            <Td className="whitespace-nowrap tabular-nums">
              {formatActivityTimestamp(row.marketplace_activity_at ?? row.marketplace_activity_date)}
            </Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate font-medium text-fg" title={cellText(row.source_order_id)}>
                {cellText(row.source_order_id)}
              </span>
              <span className="block truncate text-[11px] text-muted" title={cellText(row.device_order_id)}>
                {cellText(row.device_order_id)}
              </span>
            </Td>
            <Td className="max-w-[12rem]">
              <span className="block truncate" title={cellText(row.company_name)}>
                {cellText(row.company_name)}
              </span>
            </Td>
            <Td>
              <span className="block truncate font-medium text-fg" title={cellText(row.device_type)}>
                {cellText(row.device_type)}
              </span>
              <span className="block truncate text-[11px] text-muted" title={cellText(row.serial_number)}>
                {cellText(row.serial_number)}
              </span>
            </Td>
            <Td>{cellText(row.marketplace_workflow_stage)}</Td>
            <Td>{cellText(row.marketplace_listing_status ?? row.marketplace_status)}</Td>
            <Td className="max-w-[10rem]">
              <span className="block truncate" title={cellText(row.marketplace_actor)}>
                {cellText(row.marketplace_actor)}
              </span>
            </Td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}
