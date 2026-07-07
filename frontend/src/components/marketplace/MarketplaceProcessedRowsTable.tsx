import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Download, PencilLine } from 'lucide-react';
import { Td, Th } from '@/src/components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import { SummaryTableScrollShell } from '@/src/components/order/SummaryTableScrollShell';
import {
  marketplaceListingStatusOptions,
  marketplaceListingStatusLabel,
  marketplaceListingStatusIsUnlist,
  normalizeMarketplaceListingStatus,
} from '@/src/lib/marketplaceListingStatus';
import {
  marketplaceListedTypeLabel,
  marketplaceListedTypeOptions,
  marketplaceListedTypeRequiresShipment,
  normalizeMarketplaceListedType,
} from '@/src/lib/marketplaceListedType';
import type { MarketplaceInventoryRow } from '@/src/lib/marketplaceProcessedRows';
import {
  formatReturnedOrderIdDisplay,
  marketplaceDisplayNextStep,
  marketplaceDisplayNotes,
  marketplaceRowCanMoveToListed,
  marketplaceRowIsListed,
  marketplaceRowIsPulled,
  marketplaceRowIsLost,
} from '@/src/lib/marketplaceProcessedRows';
import { patchMarketplaceSummaryRow, patchReturnsSummaryRow, returnMarketplaceRowToProcessed } from '@/src/lib/marketplaceSummaryRowApi';
import { confirmUpdateRecord } from '@/src/lib/confirmAction';
import { resolveMarketplaceSummaryCells } from '@/src/lib/marketplaceSummaryRow';
import { downloadMarketplaceProcessedCsv } from '@/src/lib/marketplaceProcessedCsvExport';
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
import { canEditMarketplace, readStoredPermissions } from '@/src/lib/erpPermissions';
import { useCrmSharedData } from '@/src/context/CrmSharedDataContext';
import { cn } from '@/src/lib/utils';
import {
  ReturnsSummaryRowModal,
  buildReturnsSummaryDraft,
  type ReturnsSummaryDraft,
} from '@/src/components/marketplace/ReturnsSummaryRowModal';
import { MarketplaceUnlistModal } from '@/src/components/marketplace/MarketplaceUnlistModal';

type MarketplaceProcessedRowsTableProps = {
  rows: MarketplaceInventoryRow[];
  allowedPkStatuses: string[];
  listingStatusOptions?: string[];
  listedTypeOptions?: string[];
  stage?: 'processed' | 'listed' | 'sold' | 'returns' | 'lost';
  editableShipmentAndStatus?: boolean;
  editableListingStatus?: boolean;
  onRowSaved?: (orderId: number, patch: OrderSavedPatch, apiData?: Record<string, unknown>) => void;
  /** When set, Export CSV loads all matching rows (not just the current table page). */
  resolveExportRows?: () => Promise<MarketplaceInventoryRow[]>;
  exportRowTotal?: number;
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

function OptionBadge({ value }: { value: string }) {
  if (!value || value === '—') return cellText('—');
  const sold = value.toLowerCase() === 'sold';
  return (
    <span
      className={cn(
        'erp-ledger-label inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        sold ? 'bg-emerald/15 text-emerald' : 'bg-accent/10 text-accent',
      )}
    >
      {value}
    </span>
  );
}

function OptionDropdown({
  value,
  options,
  onChange,
  disabled,
  ariaLabel,
  placeholder,
  allowEmpty = true,
  variant = 'field',
  isActionOption,
  onActionSelect,
}: {
  value: string;
  options: string[];
  onChange: (next: string) => void;
  disabled?: boolean;
  ariaLabel: string;
  placeholder: string;
  allowEmpty?: boolean;
  variant?: 'field' | 'badge';
  /** When set, matching options trigger onActionSelect instead of onChange (e.g. Unlist). */
  isActionOption?: (option: string) => boolean;
  onActionSelect?: (option: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const normalized = normalizeMarketplaceListingStatus(value, options) || normalizeMarketplaceListedType(value, options);
  const sortedOptions = [...options.filter(Boolean)].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );
  const menuOptions = allowEmpty ? ['', ...sortedOptions] : sortedOptions;
  const estimatedHeight = Math.min(320, Math.max(130, menuOptions.length * 40 + 12));
  const sold = normalized.toLowerCase() === 'sold';

  const close = () => {
    setOpen(false);
    setAnchor(null);
  };

  return (
    <div className={cn('relative', variant === 'badge' ? 'inline-flex max-w-full' : 'w-full')}>
      <button
        type="button"
        className={cn(
          variant === 'badge'
            ? cn(
                'erp-ledger-label inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide transition-colors',
                sold ? 'bg-emerald/15 text-emerald hover:bg-emerald/20' : 'bg-accent/10 text-accent hover:bg-accent/15',
                open && 'ring-2 ring-accent/20',
                disabled && 'cursor-not-allowed opacity-60',
              )
            : 'erp-marketplace-pk-status-trigger erp-marketplace-pk-status-trigger--compact inhouse-status-trigger w-full min-w-0',
        )}
        data-open={open ? 'true' : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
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
          {normalized || placeholder}
        </span>
        <ChevronDown
          className={cn(
            variant === 'badge' ? 'h-3 w-3 shrink-0 opacity-70' : 'inhouse-status-trigger__chevron',
            open && variant !== 'badge' && 'inhouse-status-trigger__chevron--open',
            open && variant === 'badge' && 'rotate-180',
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
        aria-label={ariaLabel}
        className="erp-marketplace-pk-status-menu"
      >
        {menuOptions.map((option) => {
          const optionValue =
            normalizeMarketplaceListingStatus(option, options) || normalizeMarketplaceListedType(option, options);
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
                const rawOption = String(option ?? '').trim();
                if (rawOption && isActionOption?.(rawOption)) {
                  onActionSelect?.(rawOption);
                  close();
                  return;
                }
                onChange(optionValue);
                close();
              }}
            >
              <span className={cn(!optionValue && 'text-muted')}>{optionValue || placeholder}</span>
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
      return cellText(s[columnId], { clamp: true });
    case 'notes':
      return cellText(marketplaceDisplayNotes(s), { clamp: true });
    case 'next_step':
      return cellText(marketplaceDisplayNextStep(s), { clamp: true });
    case 'data_wipe_enabled':
      return cellText(s.data_wipe_enabled ? 'Yes' : 'No');
    case 'data_wipe_calendar':
      return cellText(formatSummaryWipeDate(s.data_wipe_calendar));
    default:
      return cellText(s[columnId]);
  }
}

const RETURNS_EDITABLE_SUMMARY_COLUMN_IDS: SummaryColumnId[] = [
  'type',
  'location',
  'part_number',
  'serial_number',
  'model_type',
  'processor',
  'gpu',
  'ram',
  'storage',
  'os',
  'battery_health',
  'display',
  'touch',
  'cosmetic_condition_grade',
  'data_wipe_enabled',
  'data_wipe_calendar',
  'hdd_model',
  'hdd_serial_number',
  'secondary_hdd_model',
  'secondary_hdd_serial_number',
  'cmos_test_result',
  'speaker_test_result',
  'lcd_test_result',
  'keyboard_test_result',
  'touchpad_test_result',
  'wifi_test_result',
  'battery_test_result',
  'webcam_test_result',
];

const RETURNS_HIDDEN_SUMMARY_COLUMN_IDS: SummaryColumnId[] = ['next_step', 'notes', 'created_at'];

const RETURNS_EXTRA_COLUMNS = [
  { id: 'returns_next_step', label: 'Next Step' },
  { id: 'returns_notes', label: 'Returns Notes' },
] as const;

type ReturnsExtraFieldId = (typeof RETURNS_EXTRA_COLUMNS)[number]['id'];

const RETURNS_EDITABLE_EXTRA_FIELD_IDS: ReturnsExtraFieldId[] = [
  'returns_next_step',
  'returns_notes',
];

function returnsSummaryFieldKey(columnId: SummaryColumnId): string {
  return columnId === 'type' ? 'device_type' : columnId;
}

export function MarketplaceProcessedRowsTable({
  rows,
  allowedPkStatuses,
  listingStatusOptions,
  listedTypeOptions,
  stage = 'processed',
  editableShipmentAndStatus = false,
  editableListingStatus = false,
  onRowSaved,
  resolveExportRows,
  exportRowTotal,
}: MarketplaceProcessedRowsTableProps) {
  const confirmAction = useConfirmAction();
  const { inventoryTypesJson, nextStepNames } = useCrmSharedData();
  const canEditMarketplaceFields = canEditMarketplace(readStoredPermissions());
  const [sortStack, setSortStack] = useState<SummarySortEntry[]>(() =>
    stage === 'returns' ? [{ id: 'returned_date', direction: 'desc' }] : [],
  );
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [draftShipmentId, setDraftShipmentId] = useState('');
  const [draftShipmentDate, setDraftShipmentDate] = useState('');
  const [draftListingStatus, setDraftListingStatus] = useState('');
  const [draftListedType, setDraftListedType] = useState('');
  const [draftPkTeamNotes, setDraftPkTeamNotes] = useState('');
  const [returnsModalRow, setReturnsModalRow] = useState<SortableProcessedRow | null>(null);
  const [returnsModalDraft, setReturnsModalDraft] = useState<ReturnsSummaryDraft>({});
  const [returnsModalBaseline, setReturnsModalBaseline] = useState<ReturnsSummaryDraft>({});
  const [returnsModalSaving, setReturnsModalSaving] = useState(false);
  const [returnsModalError, setReturnsModalError] = useState('');
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [selectedMoveToListedKeys, setSelectedMoveToListedKeys] = useState<Set<string>>(new Set());
  const [movingToListed, setMovingToListed] = useState(false);
  const [exportError, setExportError] = useState('');
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [pullingRowKey, setPullingRowKey] = useState<string | null>(null);
  const [losingRowKey, setLosingRowKey] = useState<string | null>(null);
  const [pushingToProcessedRowKey, setPushingToProcessedRowKey] = useState<string | null>(null);
  const [unlistModalRow, setUnlistModalRow] = useState<SortableProcessedRow | null>(null);
  const [unlistReason, setUnlistReason] = useState('');
  const [unlistSaving, setUnlistSaving] = useState(false);
  const [unlistError, setUnlistError] = useState('');
  const saveInFlightRef = useRef(false);
  const canEditShipmentFields =
    editableShipmentAndStatus && canEditMarketplaceFields && stage !== 'returns' && stage !== 'lost';
  const canEditPkTeamNotes =
    editableShipmentAndStatus && canEditMarketplaceFields && stage !== 'returns' && stage !== 'lost';
  const canEditProcessedShipment = stage === 'processed' && canEditShipmentFields;
  const canEditProcessedListedType = stage === 'processed' && canEditShipmentFields;
  const canMoveToListed = stage === 'processed' && canEditShipmentFields;
  const canEditReturnsSummary =
    stage === 'returns' && editableShipmentAndStatus && canEditMarketplaceFields;
  const showRowActionsColumn = stage === 'processed' && canEditMarketplaceFields;
  const showPushColumn = stage === 'returns' && canEditReturnsSummary;
  const showReturnsEditColumn = stage === 'returns' && canEditReturnsSummary;
  const canEditListingStatus =
    stage === 'listed' && editableListingStatus && canEditMarketplaceFields;
  const resolvedListingStatusOptions = useMemo(
    () => marketplaceListingStatusOptions(listingStatusOptions),
    [listingStatusOptions],
  );
  const resolvedListedTypeOptions = useMemo(
    () => marketplaceListedTypeOptions(listedTypeOptions),
    [listedTypeOptions],
  );
  const shipmentRequired = marketplaceListedTypeRequiresShipment(draftListedType);
  const deviceTypeOptions = useMemo(() => {
    if (!inventoryTypesJson || !Array.isArray((inventoryTypesJson as { data?: unknown }).data)) {
      return [];
    }
    return ((inventoryTypesJson as { data: unknown[] }).data as Record<string, unknown>[])
      .map((item) => String(item?.name ?? '').trim())
      .filter((name) => name !== '');
  }, [inventoryTypesJson]);

  const visibleSummaryColumns = useMemo(() => {
    if (stage !== 'returns') return SUMMARY_TABLE_COLUMNS;
    return SUMMARY_TABLE_COLUMNS.filter(
      (column) => !RETURNS_HIDDEN_SUMMARY_COLUMN_IDS.includes(column.id),
    );
  }, [stage]);

  useEffect(() => {
    if (stage === 'returns') {
      setSortStack([{ id: 'returned_date', direction: 'desc' }]);
    } else {
      setSortStack([]);
    }
  }, [stage]);

  const displayedRows = useMemo(() => {
    const sortable: SortableProcessedRow[] = rows.map((row) => ({
      ...row,
      rawSummary: row.summary,
      summary: {
        created_at: text(row.summary.created_at),
        order_id:
          stage === 'returns'
            ? formatReturnedOrderIdDisplay(row.summary.order_id, row.summary.return_count)
            : text(row.summary.order_id),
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
        erasure_method_1: text(row.summary.erasure_method_1),
        erasure_result_1: text(row.summary.erasure_result_1),
        hdd_model: text(row.summary.hdd_model),
        hdd_serial_number: text(row.summary.hdd_serial_number),
        secondary_hdd_model: text(row.summary.secondary_hdd_model),
        secondary_hdd_serial_number: text(row.summary.secondary_hdd_serial_number),
        cmos_test_result: text(row.summary.cmos_test_result),
        speaker_test_result: text(row.summary.speaker_test_result),
        lcd_test_result: text(row.summary.lcd_test_result),
        keyboard_test_result: text(row.summary.keyboard_test_result),
        touchpad_test_result: text(row.summary.touchpad_test_result),
        wifi_test_result: text(row.summary.wifi_test_result),
        battery_test_result: text(row.summary.battery_test_result),
        webcam_test_result: text(row.summary.webcam_test_result),
        next_step: text(row.summary.next_step),
        returned_date: shipmentDateValue(row.summary.returned_date),
      },
    }));
    return sortSummaryRows(sortable, sortStack);
  }, [rows, sortStack, stage]);

  const moveToListedEligibleRows = useMemo(
    () =>
      canMoveToListed
        ? displayedRows.filter((row) =>
            marketplaceRowCanMoveToListed(row.rawSummary, {
              order: row.order,
              inventoryType: row.inventoryType,
              summary: row.rawSummary,
            }),
          )
        : [],
    [canMoveToListed, displayedRows],
  );

  const selectedMoveToListedCount = useMemo(
    () => moveToListedEligibleRows.filter((row) => selectedMoveToListedKeys.has(row.key)).length,
    [moveToListedEligibleRows, selectedMoveToListedKeys],
  );

  useEffect(() => {
    setSelectedMoveToListedKeys((prev) => {
      const eligible = new Set(moveToListedEligibleRows.map((row) => row.key));
      const next = new Set([...prev].filter((key) => eligible.has(key)));
      return next.size === prev.size ? prev : next;
    });
  }, [moveToListedEligibleRows]);

  const toggleMoveToListedRow = (key: string, checked: boolean) => {
    setSelectedMoveToListedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleAllMoveToListedRows = (checked: boolean) => {
    if (checked) {
      setSelectedMoveToListedKeys(new Set(moveToListedEligibleRows.map((row) => row.key)));
      return;
    }
    setSelectedMoveToListedKeys(new Set());
  };

  const moveSelectedRowsToListed = useCallback(async () => {
    if (!canMoveToListed) return;
    const selected = moveToListedEligibleRows.filter((row) => selectedMoveToListedKeys.has(row.key));
    if (!selected.length) return;
    if (
      !(await confirmAction(
        confirmUpdateRecord(
          selected.length === 1 ? 'this row to Listed' : `${selected.length} rows to Listed`,
        ),
      ))
    ) {
      return;
    }
    setMovingToListed(true);
    setSaveError('');
    try {
      for (let i = 0; i < selected.length; i += 1) {
        const row = selected[i]!;
        const result = await patchMarketplaceSummaryRow(Number(row.order.id), {
          serial_number: text(row.rawSummary.serial_number),
          order_id: text(row.rawSummary.order_id),
          move_to_listed: true,
        });
        if (result.patch && Object.keys(result.patch).length > 0) {
          onRowSaved?.(Number(row.order.id), result.patch, result.data);
        }
      }
      setSelectedMoveToListedKeys(new Set());
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to move rows to Listed.');
    } finally {
      setMovingToListed(false);
    }
  }, [
    canMoveToListed,
    confirmAction,
    moveToListedEligibleRows,
    onRowSaved,
    selectedMoveToListedKeys,
  ]);

  const pullRow = useCallback(
    async (row: SortableProcessedRow) => {
      if (!showRowActionsColumn || marketplaceRowIsPulled(row.rawSummary)) return;
      setPullingRowKey(row.key);
      setSaveError('');
      try {
        const result = await patchMarketplaceSummaryRow(Number(row.order.id), {
          serial_number: text(row.rawSummary.serial_number),
          order_id: text(row.rawSummary.order_id),
          mark_pulled: true,
        });
        onRowSaved?.(Number(row.order.id), result.patch, result.data);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to mark row as pulled.';
        setSaveError(message);
        window.alert(message);
      } finally {
        setPullingRowKey(null);
      }
    },
    [onRowSaved, showRowActionsColumn],
  );

  const loseRow = useCallback(
    async (row: SortableProcessedRow) => {
      if (!showRowActionsColumn || marketplaceRowIsLost(row.rawSummary)) return;
      setLosingRowKey(row.key);
      setSaveError('');
      try {
        const result = await patchMarketplaceSummaryRow(Number(row.order.id), {
          serial_number: text(row.rawSummary.serial_number),
          order_id: text(row.rawSummary.order_id),
          mark_lost: true,
        });
        onRowSaved?.(Number(row.order.id), result.patch, result.data);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to mark row as lost.';
        setSaveError(message);
        window.alert(message);
      } finally {
        setLosingRowKey(null);
      }
    },
    [onRowSaved, showRowActionsColumn],
  );

  const pushRowToProcessed = useCallback(
    async (row: SortableProcessedRow) => {
      if (!showPushColumn) return;
      setPushingToProcessedRowKey(row.key);
      setSaveError('');
      try {
        await returnMarketplaceRowToProcessed(Number(row.order.id), {
          lookup_serial_number: text(row.rawSummary.serial_number),
          lookup_order_id: text(row.rawSummary.order_id),
        });
        onRowSaved?.(Number(row.order.id), {}, {
          returns_return_to_processed: true,
          returns_row_key: row.key,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to push row to Processed.';
        setSaveError(message);
        window.alert(message);
      } finally {
        setPushingToProcessedRowKey(null);
      }
    },
    [onRowSaved, showPushColumn],
  );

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
    const currentPkTeamNotes = text(editingRow.rawSummary.pk_team_notes);
    const currentListedType = normalizeMarketplaceListedType(
      text(editingRow.rawSummary.marketplace_listed_type),
      resolvedListedTypeOptions,
    );
    const nextShipment = draftShipmentId.trim();
    const nextShipmentDate = shipmentDateValue(draftShipmentDate);
    const nextPkTeamNotes = draftPkTeamNotes.trim();
    const nextListedType = normalizeMarketplaceListedType(draftListedType, resolvedListedTypeOptions);
    const shipmentChanged = nextShipment !== currentShipment || nextShipmentDate !== currentShipmentDate;
    const notesChanged = nextPkTeamNotes !== currentPkTeamNotes;
    if (stage !== 'processed') {
      return shipmentChanged || notesChanged;
    }
    return (
      shipmentChanged ||
      notesChanged ||
      nextListedType !== currentListedType
    );
  }, [
    draftListedType,
    draftPkTeamNotes,
    draftShipmentDate,
    draftShipmentId,
    editingRow,
    resolvedListedTypeOptions,
    stage,
  ]);

  const openReturnsRowModal = useCallback((row: SortableProcessedRow) => {
    const draft = buildReturnsSummaryDraft(row.rawSummary);
    setReturnsModalError('');
    setReturnsModalRow(row);
    setReturnsModalDraft(draft);
    setReturnsModalBaseline(draft);
  }, []);

  const closeReturnsRowModal = useCallback(() => {
    setReturnsModalRow(null);
    setReturnsModalDraft({});
    setReturnsModalBaseline({});
    setReturnsModalError('');
    setReturnsModalSaving(false);
  }, []);

  const saveReturnsRowModal = useCallback(async () => {
    if (!returnsModalRow || saveInFlightRef.current) return;
    const patchBody: Record<string, string | boolean> = {
      lookup_serial_number: text(returnsModalRow.rawSummary.serial_number),
      lookup_order_id: text(returnsModalRow.rawSummary.order_id),
    };
    for (const columnId of RETURNS_EDITABLE_SUMMARY_COLUMN_IDS) {
      const field = returnsSummaryFieldKey(columnId);
      const nextValue = returnsModalDraft[field] ?? '';
      const currentValue = returnsModalBaseline[field] ?? '';
      if (nextValue === currentValue) continue;
      if (columnId === 'data_wipe_enabled') {
        patchBody.data_wipe_enabled = nextValue.toLowerCase() === 'yes';
      } else if (columnId === 'data_wipe_calendar') {
        patchBody.data_wipe_calendar = normalizeWipeCalendarValue(nextValue);
      } else {
        patchBody[field] = nextValue;
      }
    }
    for (const field of RETURNS_EDITABLE_EXTRA_FIELD_IDS) {
      const nextValue = returnsModalDraft[field] ?? '';
      const currentValue = returnsModalBaseline[field] ?? '';
      if (nextValue === currentValue) continue;
      patchBody[field] = nextValue;
    }
    if (Object.keys(patchBody).length <= 2) {
      closeReturnsRowModal();
      return;
    }
    saveInFlightRef.current = true;
    setReturnsModalSaving(true);
    setReturnsModalError('');
    try {
      const result = await patchReturnsSummaryRow(Number(returnsModalRow.order.id), patchBody);
      closeReturnsRowModal();
      onRowSaved?.(Number(returnsModalRow.order.id), {}, {
        returns_summary: result.summary,
        returns_row_key: returnsModalRow.key,
      });
    } catch (err) {
      setReturnsModalError(err instanceof Error ? err.message : 'Unable to save returns row.');
    } finally {
      saveInFlightRef.current = false;
      setReturnsModalSaving(false);
    }
  }, [
    closeReturnsRowModal,
    onRowSaved,
    returnsModalBaseline,
    returnsModalDraft,
    returnsModalRow,
  ]);

  const beginEdit = useCallback(
    (row: SortableProcessedRow) => {
      if (canEditReturnsSummary) {
        openReturnsRowModal(row);
        return;
      }
      if (!canEditShipmentFields && !canEditProcessedListedType && !canEditPkTeamNotes) return;
      setSaveError('');
      setEditingRowKey(row.key);
      setDraftShipmentId(text(row.rawSummary.marketplace_shipment_id));
      setDraftShipmentDate(shipmentDateValue(row.rawSummary.marketplace_shipment_date) || todayIsoLocal());
      setDraftListingStatus(
        normalizeMarketplaceListingStatus(text(row.rawSummary.marketplace_listing_status), resolvedListingStatusOptions),
      );
      setDraftListedType(
        normalizeMarketplaceListedType(text(row.rawSummary.marketplace_listed_type), resolvedListedTypeOptions),
      );
      setDraftPkTeamNotes(text(row.rawSummary.pk_team_notes));
    },
    [
      canEditPkTeamNotes,
      canEditProcessedListedType,
      canEditReturnsSummary,
      canEditShipmentFields,
      openReturnsRowModal,
      resolvedListedTypeOptions,
      resolvedListingStatusOptions,
    ],
  );

  const cancelEdit = useCallback(() => {
    setEditingRowKey(null);
    setDraftShipmentId('');
    setDraftShipmentDate('');
    setDraftListingStatus('');
    setDraftListedType('');
    setDraftPkTeamNotes('');
  }, []);

  const commitEdit = useCallback(async () => {
    if (!editingRow || saveInFlightRef.current) return;
    if (!canEditShipmentFields && !canEditProcessedListedType && !canEditPkTeamNotes) return;
    const currentShipment = text(editingRow.rawSummary.marketplace_shipment_id);
    const currentShipmentDate = shipmentDateValue(editingRow.rawSummary.marketplace_shipment_date);
    const currentPkTeamNotes = text(editingRow.rawSummary.pk_team_notes);
    const currentListedType = normalizeMarketplaceListedType(
      text(editingRow.rawSummary.marketplace_listed_type),
      resolvedListedTypeOptions,
    );
    const nextShipment = draftShipmentId.trim();
    const nextShipmentDate = shipmentDateValue(draftShipmentDate) || todayIsoLocal();
    const nextPkTeamNotes = draftPkTeamNotes.trim();
    const nextListedType = normalizeMarketplaceListedType(draftListedType, resolvedListedTypeOptions);
    const effectiveListedType =
      stage === 'processed'
        ? nextListedType
        : normalizeMarketplaceListedType(text(editingRow.rawSummary.marketplace_listed_type), resolvedListedTypeOptions);
    const requiresShipment = marketplaceListedTypeRequiresShipment(effectiveListedType);

    const shipmentUnchanged = nextShipment === currentShipment && nextShipmentDate === currentShipmentDate;
    const pkTeamNotesUnchanged = nextPkTeamNotes === currentPkTeamNotes;
    const listedTypeUnchanged = nextListedType === currentListedType;

    if (stage === 'processed' && requiresShipment && (!nextShipment || !nextShipmentDate)) {
      setSaveError('Shipment ID and Shipment Date are required when Marketplace Listed is FBA.');
      return;
    }
    if (shipmentUnchanged && listedTypeUnchanged && pkTeamNotesUnchanged) {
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
        ...(stage === 'processed' && !listedTypeUnchanged ? { marketplace_listed_type: nextListedType } : {}),
        ...(!shipmentUnchanged
          ? {
              marketplace_shipment_id: nextShipment,
              marketplace_shipment_date: nextShipmentDate,
            }
          : {}),
        ...(!pkTeamNotesUnchanged ? { pk_team_notes: nextPkTeamNotes } : {}),
      });
      cancelEdit();
      onRowSaved?.(Number(editingRow.order.id), result.patch, result.data);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save row.');
    } finally {
      saveInFlightRef.current = false;
      setSavingRowKey(null);
    }
  }, [
    canEditPkTeamNotes,
    canEditProcessedListedType,
    canEditShipmentFields,
    cancelEdit,
    draftListedType,
    draftPkTeamNotes,
    draftShipmentDate,
    draftShipmentId,
    editingRow,
    onRowSaved,
    resolvedListedTypeOptions,
    stage,
  ]);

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

  const openUnlistModal = useCallback((row: SortableProcessedRow) => {
    setSaveError('');
    setUnlistModalRow(row);
    setUnlistReason('');
    setUnlistError('');
  }, []);

  const saveListingStatus = useCallback(
    async (row: SortableProcessedRow, nextStatus: string) => {
      if (!canEditListingStatus) return;
      if (marketplaceListingStatusIsUnlist(nextStatus)) {
        openUnlistModal(row);
        return;
      }
      const currentStatus = normalizeMarketplaceListingStatus(
        text(row.rawSummary.marketplace_listing_status),
        resolvedListingStatusOptions,
      );
      const normalized = normalizeMarketplaceListingStatus(nextStatus, resolvedListingStatusOptions);
      if (!normalized || normalized === currentStatus || saveInFlightRef.current) return;

      saveInFlightRef.current = true;
      setSavingRowKey(row.key);
      setSaveError('');
      try {
        const result = await patchMarketplaceSummaryRow(Number(row.order.id), {
          serial_number: text(row.rawSummary.serial_number),
          order_id: text(row.rawSummary.order_id),
          marketplace_listing_status: normalized,
        });
        if (editingRowKey === row.key) {
          cancelEdit();
        }
        onRowSaved?.(Number(row.order.id), result.patch, result.data);
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Unable to save listing status.');
      } finally {
        saveInFlightRef.current = false;
        setSavingRowKey(null);
      }
    },
    [
      cancelEdit,
      canEditListingStatus,
      editingRowKey,
      onRowSaved,
      openUnlistModal,
      resolvedListingStatusOptions,
    ],
  );

  const closeUnlistModal = () => {
    if (unlistSaving) return;
    setUnlistModalRow(null);
    setUnlistReason('');
    setUnlistError('');
  };

  const confirmUnlist = useCallback(async () => {
    if (!unlistModalRow) return;
    const reason = unlistReason.trim();
    if (!reason) {
      setUnlistError('Reason is required.');
      return;
    }
    if (saveInFlightRef.current) return;

    saveInFlightRef.current = true;
    setUnlistSaving(true);
    setUnlistError('');
    try {
      const result = await patchMarketplaceSummaryRow(Number(unlistModalRow.order.id), {
        serial_number: text(unlistModalRow.rawSummary.serial_number),
        order_id: text(unlistModalRow.rawSummary.order_id),
        unlist: true,
        unlist_reason: reason,
      });
      if (editingRowKey === unlistModalRow.key) {
        cancelEdit();
      }
      onRowSaved?.(Number(unlistModalRow.order.id), result.patch, result.data);
      setUnlistModalRow(null);
      setUnlistReason('');
    } catch (err) {
      setUnlistError(err instanceof Error ? err.message : 'Unable to unlist this row.');
    } finally {
      saveInFlightRef.current = false;
      setUnlistSaving(false);
    }
  }, [cancelEdit, editingRowKey, onRowSaved, unlistModalRow, unlistReason]);

  const showListingStatusColumn = stage === 'listed' || stage === 'sold';
  const showShipmentAndPkColumns = stage !== 'returns';
  const showReturnedDateColumn = stage === 'returns';
  const showListedTypeColumn = stage === 'processed';
  const canEditRow =
    stage === 'sold' || stage === 'returns' || stage === 'lost'
      ? false
      : canEditShipmentFields || canEditProcessedListedType || canEditPkTeamNotes;

  const handleExportProcessedCsv = useCallback(async () => {
    setExportError('');
    setIsExportingCsv(true);
    try {
      const sourceRows = resolveExportRows ? await resolveExportRows() : displayedRows;
      const exportStage = stage === 'listed' ? 'listed' : 'processed';
      if (sourceRows.length === 0) {
        throw new Error(`No ${exportStage} rows to export.`);
      }
      downloadMarketplaceProcessedCsv(
        sourceRows.map((row) => ({
          inventoryType: row.inventoryType,
          summary: row.summary,
        })),
        exportStage,
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export CSV.');
    } finally {
      setIsExportingCsv(false);
    }
  }, [displayedRows, resolveExportRows, stage]);

  return (
    <div className="erp-marketplace-processed-page">
      <div className="erp-marketplace-processed-toolbar">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {stage === 'sold'
              ? 'Sold inventory'
              : stage === 'listed'
                ? 'Listed inventory'
                : stage === 'returns'
                  ? 'Returned inventory'
                : stage === 'lost'
                  ? 'Lost inventory'
                : 'Processed inventory'}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {canEditReturnsSummary
              ? 'Click the edit icon or double-click a row to edit in a modal, or use Push to move a row back to Processed.'
              : canEditRow
              ? 'Use Pull or Lost to flag rows, or double-click Shipment ID, Shipment Date, or PK Team Notes to edit, then click Save.'
              : canEditListingStatus
                ? 'Click the status badge to change listing status.'
                : stage === 'sold'
                  ? 'Sold rows are read-only.'
                  : stage === 'returns'
                    ? 'Returned rows are read-only.'
                  : stage === 'lost'
                    ? 'Lost rows are read-only.'
                  : 'Read-only view.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {(stage === 'processed' || stage === 'listed') && (exportRowTotal ?? displayedRows.length) > 0 ? (
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void handleExportProcessedCsv()}
              disabled={isExportingCsv}
              title={
                resolveExportRows && exportRowTotal != null && exportRowTotal > displayedRows.length
                  ? `Export all ${exportRowTotal} ${stage} rows as ERP CSV`
                  : `Export ${stage} rows as ERP CSV`
              }
            >
              <Download size={14} aria-hidden />
              {isExportingCsv
                ? 'Exporting…'
                : resolveExportRows && exportRowTotal != null && exportRowTotal > displayedRows.length
                  ? `Export All (${exportRowTotal})`
                  : 'Export CSV'}
            </button>
          ) : null}
          {canMoveToListed && selectedMoveToListedCount > 0 ? (
            <button
              type="button"
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void moveSelectedRowsToListed()}
              disabled={movingToListed || Boolean(savingRowKey)}
              title="Move selected rows with Marketplace Listed type to Listed"
            >
              <Check size={14} aria-hidden />
              {movingToListed ? 'Moving…' : `Move to Listed (${selectedMoveToListedCount})`}
            </button>
          ) : null}
          {canEditRow && editingRow ? (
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
          <p className="erp-ledger-label bg-card px-3 py-1 text-xs font-medium tabular-nums text-muted">
            {displayedRows.length} row{displayedRows.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {saveError || exportError ? (
        <p className="erp-marketplace-processed-error">{saveError || exportError}</p>
      ) : null}

      <SummaryTableScrollShell
        className="erp-marketplace-processed-scroll erp-summary-table-scroll--dual"
        aria-label={`${stage === 'sold' ? 'Sold' : stage === 'listed' ? 'Listed' : stage === 'returns' ? 'Returns' : stage === 'lost' ? 'Lost' : 'Processed'} marketplace rows`}
      >
        <table className="table-sticky-head erp-marketplace-summary-table erp-marketplace-processed-table min-w-[3200px] w-full border-separate border-spacing-0 text-[14px]">
          <thead>
            <tr>
              {showRowActionsColumn ? (
                <Th className="erp-mkt-col-row-actions">
                  <span className="sr-only">Row actions</span>
                </Th>
              ) : null}
              {canMoveToListed ? (
                <Th className="erp-mkt-col-select">
                  <input
                    type="checkbox"
                    className="erp-theme-checkbox"
                    checked={
                      moveToListedEligibleRows.length > 0 &&
                      moveToListedEligibleRows.every((row) => selectedMoveToListedKeys.has(row.key))
                    }
                    disabled={moveToListedEligibleRows.length === 0}
                    onChange={(event) => toggleAllMoveToListedRows(event.target.checked)}
                    aria-label="Select all rows ready to move to listed"
                  />
                </Th>
              ) : null}
              {showPushColumn ? (
                <Th className="erp-mkt-col-push-processed">
                  <span className="sr-only">Push to Processed</span>
                </Th>
              ) : null}
              {showReturnsEditColumn ? (
                <Th className="erp-mkt-action-col">
                  <span className="sr-only">Edit row</span>
                </Th>
              ) : null}
              {showReturnedDateColumn ? (
                <SortableHeader
                  columnId="returned_date"
                  label="Returned Date"
                  sortStack={sortStack}
                  onSort={handleSort}
                  className="erp-mkt-col-returned-date"
                />
              ) : null}
              {showListedTypeColumn ? <Th className="erp-mkt-col-listed-type">Marketplace Listed</Th> : null}
              {showListingStatusColumn ? <Th className="erp-mkt-col-listing-status">Status</Th> : null}
              {showShipmentAndPkColumns ? (
                <>
                  <Th className="erp-mkt-col-shipment">Shipment ID</Th>
                  <Th className="erp-mkt-col-shipment-date">Shipment Date</Th>
                  <Th className="erp-mkt-col-pk-status">PK STATUS</Th>
                  <Th className="erp-mkt-col-date">Date</Th>
                  <Th className="erp-mkt-col-asin">ASIN</Th>
                  <Th className="erp-mkt-col-pk-notes">PK Team Notes</Th>
                </>
              ) : null}
              {visibleSummaryColumns.map((column) => (
                <SortableHeader
                  key={column.id}
                  columnId={column.id}
                  label={column.label}
                  sortStack={sortStack}
                  onSort={handleSort}
                  className={`erp-mkt-col-${column.id}`}
                />
              ))}
              {stage === 'returns'
                ? RETURNS_EXTRA_COLUMNS.map((column) => (
                    <th
                      key={column.id}
                      className={cn(
                        'whitespace-nowrap px-3 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-muted',
                        `erp-mkt-col-${column.id}`,
                      )}
                    >
                      {column.label}
                    </th>
                  ))
                : null}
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
              const listedTypeValue = marketplaceListedTypeLabel(
                text(row.rawSummary.marketplace_listed_type),
                resolvedListedTypeOptions,
              );
              const rowMovedToListed =
                canMoveToListed && marketplaceRowIsListed(row.rawSummary);
              const canMoveRow =
                canMoveToListed &&
                marketplaceRowCanMoveToListed(row.rawSummary, {
                  order: row.order,
                  inventoryType: row.inventoryType,
                  summary: row.rawSummary,
                });
              const isMoveRowSelected = !rowMovedToListed && selectedMoveToListedKeys.has(row.key);
              const rowPulled = marketplaceRowIsPulled(row.rawSummary);
              const rowLost = stage === 'lost' || marketplaceRowIsLost(row.rawSummary);
              const isPulling = pullingRowKey === row.key;
              const isLosing = losingRowKey === row.key;
              const isPushingToProcessed = pushingToProcessedRowKey === row.key;
              return (
                <tr
                  key={row.key}
                  className={cn(
                    'transition-colors',
                    isSaving && 'opacity-70',
                    rowPulled && 'erp-summary-row--pulled',
                    rowLost && 'erp-summary-row--lost',
                    (canEditRow || canEditReturnsSummary) &&
                      !rowMovedToListed &&
                      !rowPulled &&
                      'hover:bg-subtle/50',
                    rowMovedToListed && 'erp-summary-row--moved-processed',
                    isEditingRow && !canEditReturnsSummary && 'erp-summary-row--pk-edit',
                  )}
                >
                  {showRowActionsColumn ? (
                    <Td
                      className="erp-mkt-col-row-actions"
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      <div className="erp-mkt-row-actions">
                        {rowPulled ? (
                          <span className="erp-mkt-pulled-badge">pulled</span>
                        ) : (
                          <button
                            type="button"
                            className="erp-mkt-action-btn"
                            onClick={() => void pullRow(row)}
                            disabled={isPulling || isLosing || Boolean(savingRowKey)}
                          >
                            {isPulling ? '…' : 'Pull'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="erp-mkt-action-btn"
                          onClick={() => void loseRow(row)}
                          disabled={isLosing || isPulling || Boolean(savingRowKey)}
                        >
                          {isLosing ? '…' : 'Lost'}
                        </button>
                      </div>
                    </Td>
                  ) : null}
                  {showPushColumn ? (
                    <Td
                      className="erp-mkt-col-push-processed"
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn-primary px-2 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                        onClick={() => void pushRowToProcessed(row)}
                        disabled={isPushingToProcessed || Boolean(savingRowKey)}
                        title="Clear return and move this row to Processed"
                      >
                        {isPushingToProcessed ? 'Pushing…' : 'Push'}
                      </button>
                    </Td>
                  ) : null}
                  {showReturnsEditColumn ? (
                    <Td
                      className="erp-mkt-action-col"
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="erp-table-icon-button"
                        title="Edit return row"
                        aria-label="Edit return row"
                        onClick={() => openReturnsRowModal(row)}
                        disabled={isSaving}
                      >
                        <PencilLine size={14} aria-hidden />
                      </button>
                    </Td>
                  ) : null}
                  {canMoveToListed ? (
                    <Td
                      className="erp-mkt-col-select min-w-[3.5rem]"
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      {rowMovedToListed ? (
                        <span
                          className="text-[10px] font-semibold uppercase tracking-wide text-muted"
                          title="Moved to Listed"
                        >
                          moved
                        </span>
                      ) : canMoveRow ? (
                        <input
                          type="checkbox"
                          className="erp-theme-checkbox"
                          checked={isMoveRowSelected}
                          onChange={(event) => toggleMoveToListedRow(row.key, event.target.checked)}
                          aria-label={`Select row ${text(row.rawSummary.order_id) || text(row.rawSummary.serial_number) || row.key} for move to listed`}
                        />
                      ) : null}
                    </Td>
                  ) : null}
                  {showReturnedDateColumn ? (
                    <Td className="erp-mkt-col-returned-date">
                      {cellText(shipmentDateDisplay(row.rawSummary.returned_date))}
                    </Td>
                  ) : null}
                  {showListedTypeColumn ? (
                    <Td
                      className={cn(
                        'erp-mkt-col-listed-type',
                        canEditProcessedListedType && 'erp-mkt-editable-cell',
                        canEditProcessedListedType && isEditingRow && 'erp-mkt-editable-cell--active',
                      )}
                      onDoubleClick={() => beginEdit(row)}
                    >
                      {canEditProcessedListedType && isEditingRow ? (
                        <OptionDropdown
                          value={draftListedType}
                          options={resolvedListedTypeOptions}
                          onChange={setDraftListedType}
                          disabled={isSaving}
                          ariaLabel="Marketplace listed"
                          placeholder="— Select type —"
                        />
                      ) : listedTypeValue === '—' ? (
                        cellText('—')
                      ) : (
                        <OptionBadge value={listedTypeValue} />
                      )}
                    </Td>
                  ) : null}
                  {showListingStatusColumn ? (
                    <Td
                      className="erp-mkt-col-listing-status"
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      {canEditListingStatus ? (
                        <OptionDropdown
                          value={text(row.rawSummary.marketplace_listing_status)}
                          options={resolvedListingStatusOptions}
                          onChange={(next) => void saveListingStatus(row, next)}
                          isActionOption={marketplaceListingStatusIsUnlist}
                          onActionSelect={() => openUnlistModal(row)}
                          disabled={isSaving}
                          ariaLabel="Listing status"
                          placeholder="— Select status —"
                          allowEmpty={false}
                          variant="badge"
                        />
                      ) : statusValue === '—' ? (
                        cellText('—')
                      ) : (
                        <OptionBadge value={statusValue} />
                      )}
                    </Td>
                  ) : null}
                  {showShipmentAndPkColumns ? (
                    <>
                      <Td
                        className={cn(
                          'erp-mkt-col-shipment',
                          canEditShipmentFields && 'erp-mkt-editable-cell',
                          canEditShipmentFields && isEditingRow && 'erp-mkt-editable-cell--active',
                        )}
                        onDoubleClick={() => beginEdit(row)}
                      >
                        {canEditShipmentFields && isEditingRow ? (
                          <input
                            autoFocus
                            type="text"
                            className="erp-marketplace-inline-field erp-marketplace-inline-field--mono"
                            value={draftShipmentId}
                            onChange={(event) => setDraftShipmentId(event.target.value)}
                            onKeyDown={handleEditKeyDown}
                            disabled={isSaving}
                            aria-label="Shipment ID"
                            required
                          />
                        ) : (
                          cellText(shipmentValue, { mono: true })
                        )}
                      </Td>
                      <Td
                        className={cn(
                          'erp-mkt-col-shipment-date',
                          canEditShipmentFields && 'erp-mkt-editable-cell',
                          canEditShipmentFields && isEditingRow && 'erp-mkt-editable-cell--active',
                        )}
                        onDoubleClick={() => beginEdit(row)}
                      >
                        {canEditShipmentFields && isEditingRow ? (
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
                      <Td
                        className={cn(
                          'erp-mkt-col-pk-notes',
                          canEditPkTeamNotes && 'erp-mkt-editable-cell',
                          canEditPkTeamNotes && isEditingRow && 'erp-mkt-editable-cell--active',
                        )}
                        onDoubleClick={() => beginEdit(row)}
                      >
                        {canEditPkTeamNotes && isEditingRow ? (
                          <input
                            type="text"
                            className="erp-marketplace-inline-field"
                            value={draftPkTeamNotes}
                            onChange={(event) => setDraftPkTeamNotes(event.target.value)}
                            onKeyDown={handleEditKeyDown}
                            disabled={isSaving}
                            aria-label="PK team notes"
                          />
                        ) : (
                          cellText(marketplaceCells.pkTeamNotes, { clamp: true })
                        )}
                      </Td>
                    </>
                  ) : null}
                  {visibleSummaryColumns.map((column) => {
                    const openReturnsEdit = canEditReturnsSummary
                      ? () => openReturnsRowModal(row)
                      : undefined;
                    return (
                      <Td
                        key={column.id}
                        className={cn(
                          `erp-mkt-col-${column.id}`,
                          canEditReturnsSummary && 'erp-mkt-editable-cell',
                        )}
                        onDoubleClick={openReturnsEdit}
                      >
                        {summaryCellDisplay(row, column.id)}
                      </Td>
                    );
                  })}
                  {stage === 'returns'
                    ? RETURNS_EXTRA_COLUMNS.map((column) => {
                        const field = column.id;
                        return (
                          <Td
                            key={column.id}
                            className={cn(
                              `erp-mkt-col-${column.id}`,
                              canEditReturnsSummary && 'erp-mkt-editable-cell',
                            )}
                            onDoubleClick={
                              canEditReturnsSummary ? () => openReturnsRowModal(row) : undefined
                            }
                          >
                            {cellText(text(row.rawSummary[field]), {
                              clamp: field === 'returns_notes',
                            })}
                          </Td>
                        );
                      })
                    : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </SummaryTableScrollShell>

      {returnsModalRow ? (
        <ReturnsSummaryRowModal
          draft={returnsModalDraft}
          orderIdDisplay={formatReturnedOrderIdDisplay(
            returnsModalRow.rawSummary.order_id,
            returnsModalRow.rawSummary.return_count,
          )}
          deviceTypeOptions={deviceTypeOptions}
          nextStepOptions={nextStepNames}
          saving={returnsModalSaving}
          error={returnsModalError}
          onChange={(patch) => setReturnsModalDraft((prev) => ({ ...prev, ...patch }))}
          onClose={closeReturnsRowModal}
          onSave={() => void saveReturnsRowModal()}
        />
      ) : null}

      {unlistModalRow ? (
        <MarketplaceUnlistModal
          orderIdDisplay={String(unlistModalRow.order.source_order_id ?? `ERP-${unlistModalRow.order.id}`)}
          deviceLabel={text(unlistModalRow.inventoryType || unlistModalRow.summary.device_type)}
          reason={unlistReason}
          saving={unlistSaving}
          error={unlistError}
          onReasonChange={setUnlistReason}
          onClose={closeUnlistModal}
          onConfirm={() => void confirmUnlist()}
        />
      ) : null}
    </div>
  );
}
