import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Td, Th } from '@/src/components/ui';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import { SummaryTableScrollShell } from '@/src/components/order/SummaryTableScrollShell';
import {
  marketplaceListingStatusOptions,
  marketplaceListingStatusLabel,
  normalizeMarketplaceListingStatus,
} from '@/src/lib/marketplaceListingStatus';
import type { MarketplaceInventoryRow } from '@/src/lib/marketplaceProcessedRows';
import { patchMarketplaceSummaryRow } from '@/src/lib/marketplaceSummaryRowApi';
import { resolveMarketplaceSummaryCells } from '@/src/lib/marketplaceSummaryRow';
import type { OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import { formatSummaryWipeDate, normalizeWipeCalendarValue } from '@/src/lib/summaryCsvImport';
import { formatOrderDisplayDate, todayIsoLocal } from '@/src/lib/erpOrderDates';
import {
  nextSummarySortStack,
  sortSummaryRows,
  SUMMARY_TABLE_COLUMNS,
  type SummaryColumnId,
  type SummaryRowSortSource,
  type SummarySortEntry,
} from '@/src/lib/summaryTableColumns';
import { cn } from '@/src/lib/utils';

type MarketplaceProcessedRowsTableProps = {
  rows: MarketplaceInventoryRow[];
  allowedPkStatuses: string[];
  listingStatusOptions?: string[];
  stage?: 'processed' | 'listed' | 'sold';
  editableShipmentAndStatus?: boolean;
  onRowSaved?: (orderId: number, patch: OrderSavedPatch, apiData?: Record<string, unknown>) => void;
};

type SortableProcessedRow = Omit<MarketplaceInventoryRow, 'summary'> &
  SummaryRowSortSource & { rawSummary: Record<string, unknown> };

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function cellText(value?: string | null, opts?: { mono?: boolean; clamp?: boolean }) {
  const raw = String(value ?? '').trim();
  const empty = !raw || raw === '—';
  return (
    <span
      className={cn(
        'erp-summary-cell-text',
        empty && 'erp-summary-cell-text--muted',
        opts?.mono && 'erp-summary-cell-text--mono',
        opts?.clamp && 'erp-summary-cell-text--clamp',
      )}
      title={!empty ? raw : undefined}
    >
      {empty ? '—' : raw}
    </span>
  );
}

function shipmentDateValue(value: unknown): string {
  return normalizeWipeCalendarValue(text(value));
}

function shipmentDateDisplay(value: unknown): string {
  const normalized = shipmentDateValue(value);
  return normalized ? formatOrderDisplayDate(normalized) : '—';
}

function SortableHeader({
  label,
  columnId,
  sortStack,
  onSort,
  className,
}: {
  label: string;
  columnId: SummaryColumnId;
  sortStack: SummarySortEntry[];
  onSort: (columnId: SummaryColumnId, shiftKey: boolean) => void;
  className?: string;
  key?: string;
}) {
  const entry = sortStack.find((item) => item.id === columnId);
  const sortOrder = entry ? sortStack.findIndex((item) => item.id === columnId) + 1 : null;
  return (
    <th
      className={cn(
        'whitespace-nowrap px-3 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-muted',
        className,
      )}
    >
      <button
        type="button"
        className="inline-flex max-w-full items-center gap-1 rounded-md text-left transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
        onClick={(event) => onSort(columnId, event.shiftKey)}
        title="Click to sort. Shift+click to add another sort column."
      >
        <span>{label}</span>
        {entry ? (
          <span className="inline-flex items-center gap-0.5 rounded-md bg-accent/10 px-1 py-0.5 tabular-nums text-accent">
            {entry.direction === 'asc' ? '↑' : '↓'}
            {sortStack.length > 1 && sortOrder != null ? (
              <span className="text-[9px] font-bold opacity-80">{sortOrder}</span>
            ) : null}
          </span>
        ) : null}
      </button>
    </th>
  );
}

function ListingStatusBadge({ value }: { value: string }) {
  const normalized = normalizeMarketplaceListingStatus(value);
  if (!normalized) return cellText('—');
  const sold = normalized.toLowerCase() === 'sold';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        sold
          ? 'bg-emerald/15 text-emerald'
          : 'bg-accent/10 text-accent',
      )}
    >
      {normalized}
    </span>
  );
}

function ListingStatusDropdown({
  value,
  options,
  onChange,
  disabled,
}: {
  value: string;
  options: string[];
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const normalized = normalizeMarketplaceListingStatus(value, options);
  const menuOptions = ['', ...options.filter(Boolean)];
  const estimatedHeight = Math.min(320, Math.max(130, menuOptions.length * 40 + 12));

  const close = () => {
    setOpen(false);
    setAnchor(null);
  };

  return (
    <div className="relative w-full">
      <button
        type="button"
        className="erp-marketplace-pk-status-trigger erp-marketplace-pk-status-trigger--compact inhouse-status-trigger w-full min-w-0"
        data-open={open ? 'true' : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Listing status"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          if (open) {
            close();
            return;
          }
          setAnchor(event.currentTarget);
          setOpen(true);
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <span className={cn('min-w-0 truncate text-left', !normalized && 'text-muted')}>
          {normalized || '— Select status —'}
        </span>
        <ChevronDown
          className={cn(
            'inhouse-status-trigger__chevron',
            open && 'inhouse-status-trigger__chevron--open',
          )}
          aria-hidden
        />
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={open ? anchor : null}
        onClose={close}
        minWidth={Math.max(220, anchor?.getBoundingClientRect().width ?? 220)}
        estimatedHeight={estimatedHeight}
        aria-label="Listing status"
        className="erp-marketplace-pk-status-menu"
      >
        {menuOptions.map((option) => {
          const optionValue = normalizeMarketplaceListingStatus(option, options);
          const isSelected = optionValue === normalized;
          return (
            <button
              key={option || '__empty__'}
              type="button"
              role="option"
              aria-selected={isSelected}
              data-selected={isSelected ? 'true' : undefined}
              className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors"
              onClick={(event) => {
                event.stopPropagation();
                onChange(optionValue);
                close();
              }}
            >
              <span className={cn(!optionValue && 'text-muted')}>
                {optionValue || '— Select status —'}
              </span>
              {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
            </button>
          );
        })}
      </FloatingPortalMenu>
    </div>
  );
}

function summaryCellDisplay(row: SortableProcessedRow, columnId: SummaryColumnId) {
  const s = row.summary;
  switch (columnId) {
    case 'type':
      return cellText(row.inventoryType || s.device_type);
    case 'order_id':
      return cellText(s.order_id, { mono: true });
    case 'serial_number':
      return cellText(s.serial_number, { mono: true });
    case 'hdd_serial_number':
      return cellText(s.hdd_serial_number, { mono: true });
    case 'secondary_hdd_serial_number':
      return cellText(s.secondary_hdd_serial_number, { mono: true });
    case 'location':
    case 'model_type':
    case 'notes':
    case 'next_step':
      return cellText(s[columnId], { clamp: true });
    case 'data_wipe_enabled':
      return cellText(s.data_wipe_enabled ? 'Yes' : 'No');
    case 'data_wipe_calendar':
      return cellText(formatSummaryWipeDate(s.data_wipe_calendar));
    default:
      return cellText(s[columnId]);
  }
}

export function MarketplaceProcessedRowsTable({
  rows,
  allowedPkStatuses,
  listingStatusOptions,
  stage = 'processed',
  editableShipmentAndStatus = false,
  onRowSaved,
}: MarketplaceProcessedRowsTableProps) {
  const [sortStack, setSortStack] = useState<SummarySortEntry[]>([]);
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [draftShipmentId, setDraftShipmentId] = useState('');
  const [draftShipmentDate, setDraftShipmentDate] = useState('');
  const [draftListingStatus, setDraftListingStatus] = useState('');
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const saveInFlightRef = useRef(false);
  const canEditProcessedShipment = stage === 'processed' && editableShipmentAndStatus;
  const canEditListingStatus =
    (stage === 'processed' || stage === 'listed') && editableShipmentAndStatus;
  const resolvedListingStatusOptions = useMemo(
    () => marketplaceListingStatusOptions(listingStatusOptions),
    [listingStatusOptions],
  );

  const displayedRows = useMemo(() => {
    const sortable: SortableProcessedRow[] = rows.map((row) => ({
      ...row,
      rawSummary: row.summary,
      summary: {
        order_id: text(row.summary.order_id),
        location: text(row.summary.location),
        part_number: text(row.summary.part_number),
        device_type: text(row.summary.device_type),
        serial_number: text(row.summary.serial_number),
        model_type: text(row.summary.model_type),
        processor: text(row.summary.processor),
        gpu: text(row.summary.gpu),
        ram: text(row.summary.ram),
        storage: text(row.summary.storage),
        os: text(row.summary.os),
        battery_health: text(row.summary.battery_health),
        display: text(row.summary.display),
        touch: text(row.summary.touch),
        cosmetic_condition_grade: text(row.summary.cosmetic_condition_grade),
        notes: text(row.summary.notes),
        data_wipe_enabled: Boolean(row.summary.data_wipe_enabled),
        data_wipe_calendar: text(row.summary.data_wipe_calendar),
        hdd_model: text(row.summary.hdd_model),
        hdd_serial_number: text(row.summary.hdd_serial_number),
        secondary_hdd_model: text(row.summary.secondary_hdd_model),
        secondary_hdd_serial_number: text(row.summary.secondary_hdd_serial_number),
        next_step: text(row.summary.next_step),
      },
    }));
    return sortSummaryRows(sortable, sortStack);
  }, [rows, sortStack]);

  const handleSort = (columnId: SummaryColumnId, shiftKey: boolean) => {
    setSortStack((prev) => nextSummarySortStack(prev, columnId, shiftKey));
  };

  const editingRow = useMemo(
    () => (editingRowKey ? displayedRows.find((row) => row.key === editingRowKey) ?? null : null),
    [displayedRows, editingRowKey],
  );

  const hasPendingChanges = useMemo(() => {
    if (!editingRow) return false;
    const currentShipment = text(editingRow.rawSummary.marketplace_shipment_id);
    const currentShipmentDate = shipmentDateValue(editingRow.rawSummary.marketplace_shipment_date);
    const currentStatus = normalizeMarketplaceListingStatus(
      text(editingRow.rawSummary.marketplace_listing_status),
      resolvedListingStatusOptions,
    );
    const nextShipment = draftShipmentId.trim();
    const nextShipmentDate = shipmentDateValue(draftShipmentDate);
    const nextStatus = normalizeMarketplaceListingStatus(draftListingStatus, resolvedListingStatusOptions);
    if (stage === 'processed') {
      return nextShipment !== currentShipment || nextShipmentDate !== currentShipmentDate || nextStatus !== currentStatus;
    }
    if (stage === 'listed') {
      return nextStatus !== currentStatus;
    }
    return false;
  }, [draftListingStatus, draftShipmentDate, draftShipmentId, editingRow, resolvedListingStatusOptions, stage]);

  const beginEdit = useCallback(
    (row: SortableProcessedRow) => {
      if (!canEditProcessedShipment && !canEditListingStatus) return;
      setSaveError('');
      setEditingRowKey(row.key);
      setDraftShipmentId(text(row.rawSummary.marketplace_shipment_id));
      setDraftShipmentDate(shipmentDateValue(row.rawSummary.marketplace_shipment_date) || todayIsoLocal());
      setDraftListingStatus(
        normalizeMarketplaceListingStatus(text(row.rawSummary.marketplace_listing_status), resolvedListingStatusOptions),
      );
    },
    [canEditListingStatus, canEditProcessedShipment, resolvedListingStatusOptions],
  );

  const cancelEdit = useCallback(() => {
    setEditingRowKey(null);
    setDraftShipmentId('');
    setDraftShipmentDate('');
    setDraftListingStatus('');
  }, []);

  const commitEdit = useCallback(async () => {
    if (!editingRow || saveInFlightRef.current) return;
    if (!canEditProcessedShipment && !canEditListingStatus) return;
    const currentShipment = text(editingRow.rawSummary.marketplace_shipment_id);
    const currentShipmentDate = shipmentDateValue(editingRow.rawSummary.marketplace_shipment_date);
    const currentStatus = normalizeMarketplaceListingStatus(
      text(editingRow.rawSummary.marketplace_listing_status),
      resolvedListingStatusOptions,
    );
    const nextShipment = draftShipmentId.trim();
    const nextShipmentDate = shipmentDateValue(draftShipmentDate) || todayIsoLocal();
    const nextStatus = normalizeMarketplaceListingStatus(draftListingStatus, resolvedListingStatusOptions);

    const shipmentUnchanged = nextShipment === currentShipment && nextShipmentDate === currentShipmentDate;
    const statusUnchanged = nextStatus === currentStatus;
    if (stage === 'processed' && shipmentUnchanged && statusUnchanged) {
      cancelEdit();
      return;
    }
    if (stage === 'listed' && statusUnchanged) {
      cancelEdit();
      return;
    }

    saveInFlightRef.current = true;
    setSavingRowKey(editingRow.key);
    setSaveError('');
    try {
      const result = await patchMarketplaceSummaryRow(Number(editingRow.order.id), {
        serial_number: text(editingRow.rawSummary.serial_number),
        order_id: text(editingRow.rawSummary.order_id),
        ...(stage === 'processed'
          ? {
              ...(!shipmentUnchanged
                ? {
                    marketplace_shipment_id: nextShipment,
                    marketplace_shipment_date: nextShipmentDate,
                  }
                : {}),
              ...(!statusUnchanged ? { marketplace_listing_status: nextStatus } : {}),
            }
          : {
              marketplace_listing_status: nextStatus,
            }),
      });
      cancelEdit();
      onRowSaved?.(Number(editingRow.order.id), result.patch, result.data);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save row.');
    } finally {
      saveInFlightRef.current = false;
      setSavingRowKey(null);
    }
  }, [canEditListingStatus, canEditProcessedShipment, cancelEdit, draftListingStatus, draftShipmentDate, draftShipmentId, editingRow, onRowSaved, resolvedListingStatusOptions, stage]);

  const handleEditKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void commitEdit();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEdit();
    }
  };

  return (
    <div className="erp-marketplace-processed-page">
      <div className="erp-marketplace-processed-toolbar">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {stage === 'sold'
              ? 'Sold inventory'
              : stage === 'listed'
                ? 'Listed inventory'
                : 'Processed inventory'}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {canEditProcessedShipment
              ? 'Double-click Status, Shipment ID, or Shipment Date to edit, then click Save.'
              : canEditListingStatus
                ? 'Double-click Status to edit, then click Save.'
              : stage === 'sold'
                ? 'Sold rows are read-only.'
                : 'Read-only view.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {(canEditProcessedShipment || canEditListingStatus) && editingRow ? (
            <>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={cancelEdit}
                disabled={Boolean(savingRowKey)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void commitEdit()}
                disabled={!hasPendingChanges || Boolean(savingRowKey)}
              >
                <Check size={14} aria-hidden />
                {savingRowKey ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : null}
          <p className="rounded-full border border-divider/70 bg-card px-3 py-1 text-xs font-medium tabular-nums text-muted shadow-sm">
            {displayedRows.length} row{displayedRows.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {saveError ? (
        <p className="erp-marketplace-processed-error">{saveError}</p>
      ) : null}

      <SummaryTableScrollShell
        className="erp-marketplace-processed-scroll erp-summary-table-scroll--dual"
        aria-label={`${stage === 'sold' ? 'Sold' : stage === 'listed' ? 'Listed' : 'Processed'} marketplace rows`}
      >
        <table className="table-sticky-head erp-marketplace-summary-table erp-marketplace-processed-table min-w-[3200px] w-full border-separate border-spacing-0 text-[14px]">
          <thead>
            <tr>
              <Th className="erp-mkt-col-listing-status">Status</Th>
              <Th className="erp-mkt-col-shipment">Shipment ID</Th>
              <Th className="erp-mkt-col-shipment-date">Shipment Date</Th>
              <Th className="erp-mkt-col-pk-status">PK STATUS</Th>
              <Th className="erp-mkt-col-date">Date</Th>
              <Th className="erp-mkt-col-asin">ASIN</Th>
              <Th className="erp-mkt-col-pk-notes">PK Team Notes</Th>
              {SUMMARY_TABLE_COLUMNS.map((column) => (
                <SortableHeader
                  key={column.id}
                  columnId={column.id}
                  label={column.label}
                  sortStack={sortStack}
                  onSort={handleSort}
                  className={`erp-mkt-col-${column.id}`}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {displayedRows.map((row, rowIndex) => {
              const marketplaceCells = resolveMarketplaceSummaryCells(
                [],
                {
                  order_id: text(row.rawSummary.order_id),
                  serial_number: text(row.rawSummary.serial_number),
                  pk_status: text(row.rawSummary.pk_status),
                  pk_date: text(row.rawSummary.pk_date),
                  asin: text(row.rawSummary.asin),
                  pk_team_notes: text(row.rawSummary.pk_team_notes),
                },
                rowIndex,
                allowedPkStatuses,
              );
              const isSaving = savingRowKey === row.key;
              const isEditingRow = editingRowKey === row.key;
              const shipmentValue = text(row.rawSummary.marketplace_shipment_id);
              const shipmentDate = shipmentDateValue(row.rawSummary.marketplace_shipment_date);
              const statusValue = marketplaceListingStatusLabel(
                text(row.rawSummary.marketplace_listing_status),
                resolvedListingStatusOptions,
              );

              return (
                <tr
                  key={row.key}
                  className={cn(
                    'transition-colors',
                    isSaving && 'opacity-70',
                    (canEditProcessedShipment || canEditListingStatus) && 'hover:bg-subtle/50',
                  )}
                >
                  <Td
                    className={cn(
                      'erp-mkt-col-listing-status',
                      canEditListingStatus && 'erp-mkt-editable-cell',
                      canEditListingStatus && isEditingRow && 'erp-mkt-editable-cell--active',
                    )}
                    onDoubleClick={() => beginEdit(row)}
                  >
                    {canEditListingStatus && isEditingRow ? (
                      <ListingStatusDropdown
                        value={draftListingStatus}
                        options={resolvedListingStatusOptions}
                        onChange={setDraftListingStatus}
                        disabled={isSaving}
                      />
                    ) : statusValue === '—' ? (
                      cellText('—')
                    ) : (
                      <ListingStatusBadge value={statusValue} />
                    )}
                  </Td>
                  <Td
                    className={cn(
                      'erp-mkt-col-shipment',
                      canEditProcessedShipment && 'erp-mkt-editable-cell',
                      canEditProcessedShipment && isEditingRow && 'erp-mkt-editable-cell--active',
                    )}
                    onDoubleClick={() => beginEdit(row)}
                  >
                    {canEditProcessedShipment && isEditingRow ? (
                      <input
                        autoFocus
                        type="text"
                        className="erp-marketplace-inline-field erp-marketplace-inline-field--mono"
                        value={draftShipmentId}
                        onChange={(event) => setDraftShipmentId(event.target.value)}
                        onKeyDown={handleEditKeyDown}
                        disabled={isSaving}
                        aria-label="Shipment ID"
                      />
                    ) : (
                      cellText(shipmentValue, { mono: true })
                    )}
                  </Td>
                  <Td
                    className={cn(
                      'erp-mkt-col-shipment-date',
                      canEditProcessedShipment && 'erp-mkt-editable-cell',
                      canEditProcessedShipment && isEditingRow && 'erp-mkt-editable-cell--active',
                    )}
                    onDoubleClick={() => beginEdit(row)}
                  >
                    {canEditProcessedShipment && isEditingRow ? (
                      <MdyDatePicker
                        value={draftShipmentDate}
                        onChange={setDraftShipmentDate}
                        allowClear={false}
                        size="compact"
                        className="erp-marketplace-inline-date"
                        aria-label="Shipment date"
                      />
                    ) : (
                      cellText(shipmentDate ? shipmentDateDisplay(shipmentDate) : '—')
                    )}
                  </Td>
                  <Td className="erp-mkt-col-pk-status">{cellText(marketplaceCells.pkStatus)}</Td>
                  <Td className="erp-mkt-col-date">{cellText(marketplaceCells.date)}</Td>
                  <Td className="erp-mkt-col-asin">{cellText(marketplaceCells.asin, { mono: true })}</Td>
                  <Td className="erp-mkt-col-pk-notes">
                    {cellText(marketplaceCells.pkTeamNotes, { clamp: true })}
                  </Td>
                  {SUMMARY_TABLE_COLUMNS.map((column) => (
                    <Td key={column.id} className={`erp-mkt-col-${column.id}`}>
                      {summaryCellDisplay(row, column.id)}
                    </Td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </SummaryTableScrollShell>
    </div>
  );
}
