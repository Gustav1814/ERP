import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Monitor, RefreshCw, Search, X } from 'lucide-react';
import { Dot, Empty, PageHeader, PaginationBar, Pill, Td, Th, PageLoader, ThemedSelect } from '../components/ui';
import { SummaryTableScrollShell } from '../components/order/SummaryTableScrollShell';
import { fetchJson } from '../lib/api';

type DeviceRow = {
  id: number | string;
  erp_order_id: number;
  company_id: number;
  source_order_id: string | null;
  device_type: string | null;
  data_classification?: 'data_bearing' | 'non_data_bearing' | null;
  serial_number: string | null;
  model_type: string | null;
  part_number: string | null;
  location: string | null;
  processor: string | null;
  gpu: string | null;
  ram: string | null;
  storage: string | null;
  os: string | null;
  battery_health: string | null;
  display: string | null;
  touch: string | null;
  cosmetic_condition_grade: string | null;
  notes: string | null;
  data_wipe_enabled: boolean;
  data_wipe_calendar: string | null;
  hdd_model: string | null;
  hdd_serial_number: string | null;
  secondary_hdd_model: string | null;
  secondary_hdd_serial_number: string | null;
  next_step: string | null;
  created_at: string;
  updated_at?: string | null;
  order?: {
    id: number;
    source_order_id: string | null;
    title: string | null;
    status: string | null;
  };
  company?: {
    id: number;
    name: string;
  } | null;
};

type PaginationMeta = {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
};

type InventoryTypeOption = {
  id: number;
  name: string;
  data_classification?: 'data_bearing' | 'non_data_bearing' | null;
};

function navigateToRoute(route: string) {
  if (typeof window === 'undefined') return;
  const next = route.startsWith('#') ? route : `#/${route}`;
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

function conditionTone(grade: string | null | undefined): 'emerald' | 'amber' | 'rose' | 'cyan' {
  if (!grade) return 'cyan';
  const g = grade.trim().toUpperCase();
  if (g === 'A' || g === 'A+') return 'emerald';
  if (g === 'B' || g === 'B+') return 'cyan';
  if (g === 'C' || g === 'C+') return 'amber';
  return 'rose';
}

function groupInventoryTypesByClassification(options: InventoryTypeOption[]) {
  return {
    dataBearing: options.filter((option) => option.data_classification === 'data_bearing'),
    nonDataBearing: options.filter((option) => option.data_classification !== 'data_bearing'),
  };
}

function SummaryText({
  value,
  mono = false,
  muted = true,
  className = '',
}: {
  value: string | number | null | undefined;
  mono?: boolean;
  muted?: boolean;
  className?: string;
}) {
  const text = value === null || value === undefined || String(value).trim() === '' ? '—' : String(value);
  const isEmpty = text === '—';

  return (
    <span
      className={[
        'block max-w-[16rem] truncate text-xs',
        mono ? 'font-mono text-[11px]' : '',
        isEmpty || muted ? 'text-muted' : 'text-fg',
        className,
      ].filter(Boolean).join(' ')}
      title={!isEmpty ? text : undefined}
    >
      {text}
    </span>
  );
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ current_page: 1, per_page: 50, total: 0, last_page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [dataClassificationFilter, setDataClassificationFilter] = useState('');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Inventory type options for filter
  const [deviceTypeOptions, setDeviceTypeOptions] = useState<InventoryTypeOption[]>([]);

  // Load inventory types for the filter dropdown
  useEffect(() => {
    fetchJson('/api/v1/crm/settings/inventory-types')
      .then((res) => {
        const data = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setDeviceTypeOptions(data);
      })
      .catch(() => {
        // Ignore — filter will be empty
      });
  }, []);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('per_page', String(pageSize));
      if (dataClassificationFilter) params.set('data_classification', dataClassificationFilter);
      if (deviceTypeFilter) params.set('device_type', deviceTypeFilter);
      if (searchTerm) params.set('search', searchTerm);

      const res = await fetchJson(`/api/v1/crm/devices?${params.toString()}`);
      setDevices(Array.isArray(res?.data) ? res.data : []);
      if (res?.meta) {
        setMeta(res.meta);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load devices.');
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, dataClassificationFilter, deviceTypeFilter, searchTerm]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [dataClassificationFilter, deviceTypeFilter, searchTerm]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchTerm(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchTerm('');
  };

  const kpi = useMemo(() => {
    return {
      total: meta.total,
      showing: devices.length,
    };
  }, [meta.total, devices.length]);

  const groupedDeviceTypeOptions = useMemo(
    () => groupInventoryTypesByClassification(
      dataClassificationFilter
        ? deviceTypeOptions.filter((option) => option.data_classification === dataClassificationFilter)
        : deviceTypeOptions,
    ),
    [dataClassificationFilter, deviceTypeOptions],
  );

  useEffect(() => {
    if (!dataClassificationFilter || !deviceTypeFilter) return;
    const selected = deviceTypeOptions.find((option) => option.name === deviceTypeFilter);
    if (selected && selected.data_classification !== dataClassificationFilter) {
      setDeviceTypeFilter('');
    }
  }, [dataClassificationFilter, deviceTypeFilter, deviceTypeOptions]);

  if (loading && devices.length === 0) {
    return <PageLoader label="Loading devices…" layout="screen" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory · Overview"
        title="Devices"
        description="One combined view of saved summary-table rows across all orders. Filter by device type or search across order, company, serial, model, specs, drives, notes, and next step."
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <ThemedSelect
          value={dataClassificationFilter}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setDataClassificationFilter(e.target.value)}
          wrapperClassName="w-auto"
          className="h-9 min-w-[12rem] text-xs font-medium"
          aria-label="Filter by data classification"
        >
          <option value="">All Classifications</option>
          <option value="data_bearing">Data Bearing</option>
          <option value="non_data_bearing">Non-Data Bearing</option>
        </ThemedSelect>

        {/* Device Type Filter */}
        <ThemedSelect
          value={deviceTypeFilter}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setDeviceTypeFilter(e.target.value)}
          wrapperClassName="w-auto"
          className="h-9 min-w-[10rem] text-xs font-medium"
          aria-label="Filter by device type"
        >
          <option value="">All Device Types</option>
          {groupedDeviceTypeOptions.dataBearing.length > 0 && (
            <optgroup label="Data Bearing">
              {groupedDeviceTypeOptions.dataBearing.map((opt) => (
                <option key={opt.id} value={opt.name}>
                  {opt.name}
                </option>
              ))}
            </optgroup>
          )}
          {groupedDeviceTypeOptions.nonDataBearing.length > 0 && (
            <optgroup label="Non-Data Bearing">
              {groupedDeviceTypeOptions.nonDataBearing.map((opt) => (
                <option key={opt.id} value={opt.name}>
                  {opt.name}
                </option>
              ))}
            </optgroup>
          )}
        </ThemedSelect>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search order, company, serial, model…"
              className="h-9 w-64 rounded-xl border border-divider bg-subtle pl-8 pr-8 text-xs text-fg placeholder:text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40"
              aria-label="Search devices"
            />
            {searchInput && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </form>

        {/* Stats */}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs font-medium text-muted tabular-nums">
            {kpi.total.toLocaleString()} device{kpi.total !== 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => void loadDevices()}
            className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs"
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--red, #ef4444)30', color: 'var(--red, #ef4444)', backgroundColor: 'var(--red, #ef4444)08' }}
        >
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-divider bg-card">
        <SummaryTableScrollShell
          className="erp-devices-summary-scroll"
          horizontalScrollbarPosition="none"
          aria-label="Devices summary table"
        >
          <table className="table-sticky-head min-w-[2400px] w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Order ID</Th>
              <Th>Company</Th>
              <Th>Location</Th>
              <Th>Part #</Th>
              <Th>Type</Th>
              <Th>Serial</Th>
              <Th>Model</Th>
              <Th>Processor</Th>
              <Th>GPU</Th>
              <Th>RAM</Th>
              <Th>Storage</Th>
              <Th>OS</Th>
              <Th>Battery</Th>
              <Th>Display</Th>
              <Th>Touch</Th>
              <Th>Grade</Th>
              <Th>Wipe</Th>
              <Th>Wipe Date</Th>
              <Th>HDD Model</Th>
              <Th>HDD Serial</Th>
              <Th>2nd HDD Model</Th>
              <Th>2nd HDD Serial</Th>
              <Th>Next Step</Th>
              <Th>Notes</Th>
            </tr>
          </thead>
          <tbody>
            {devices.length === 0 && !loading ? (
              <tr>
                <td colSpan={25}>
                  <Empty
                    label={
                      deviceTypeFilter || searchTerm
                        ? 'No devices match your filters. Try adjusting your search.'
                        : 'No devices found. Devices will appear after orders with inventory data are saved.'
                    }
                  />
                </td>
              </tr>
            ) : (
              devices.map((device, idx) => {
                const rowNum = (meta.current_page - 1) * meta.per_page + idx + 1;
                return (
                  <tr
                    key={device.id}
                    className="cursor-pointer border-t border-divider transition-colors hover:bg-subtle"
                    onClick={() => device.erp_order_id && navigateToRoute(`orders/${device.erp_order_id}`)}
                  >
                    <Td>
                      <span className="text-[11px] tabular-nums text-muted">{rowNum}</span>
                    </Td>
                    <Td>
                      <SummaryText value={device.source_order_id || device.order?.source_order_id} mono muted={false} />
                    </Td>
                    <Td>
                      <SummaryText value={device.company?.name} muted={false} className="max-w-[13rem]" />
                    </Td>
                    <Td>
                      <SummaryText value={device.location} />
                    </Td>
                    <Td>
                      <SummaryText value={device.part_number} mono />
                    </Td>
                    <Td>
                      {device.device_type ? (
                        <Pill tone="cyan">
                          <Monitor size={10} />
                          {device.device_type}
                        </Pill>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </Td>
                    <Td>
                      <SummaryText value={device.serial_number} mono muted={false} />
                    </Td>
                    <Td>
                      <SummaryText value={device.model_type} muted={false} />
                    </Td>
                    <Td>
                      <SummaryText value={device.processor} />
                    </Td>
                    <Td>
                      <SummaryText value={device.gpu} />
                    </Td>
                    <Td>
                      <SummaryText value={device.ram} />
                    </Td>
                    <Td>
                      <SummaryText value={device.storage} />
                    </Td>
                    <Td>
                      <SummaryText value={device.os} />
                    </Td>
                    <Td>
                      <SummaryText value={device.battery_health} />
                    </Td>
                    <Td>
                      <SummaryText value={device.display} />
                    </Td>
                    <Td>
                      <SummaryText value={device.touch} />
                    </Td>
                    <Td>
                      {device.cosmetic_condition_grade ? (
                        <Pill tone={conditionTone(device.cosmetic_condition_grade)}>
                          <Dot tone={conditionTone(device.cosmetic_condition_grade)} />
                          {device.cosmetic_condition_grade}
                        </Pill>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </Td>
                    <Td>
                      {device.data_wipe_enabled ? (
                        <Pill tone="emerald" nowrap>Wiped</Pill>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </Td>
                    <Td>
                      <SummaryText value={device.data_wipe_calendar} mono />
                    </Td>
                    <Td>
                      <SummaryText value={device.hdd_model} />
                    </Td>
                    <Td>
                      <SummaryText value={device.hdd_serial_number} mono />
                    </Td>
                    <Td>
                      <SummaryText value={device.secondary_hdd_model} />
                    </Td>
                    <Td>
                      <SummaryText value={device.secondary_hdd_serial_number} mono />
                    </Td>
                    <Td>
                      <SummaryText value={device.next_step} />
                    </Td>
                    <Td>
                      <SummaryText value={device.notes} className="max-w-[20rem]" />
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
          </table>
        </SummaryTableScrollShell>
        {devices.length > 0 && (
          <PaginationBar
            page={meta.current_page}
            pageSize={meta.per_page}
            totalItems={meta.total}
            onPageChange={setPage}
            onPageSizeChange={(size: number) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
