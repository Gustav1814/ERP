import {
  useCallback,
  useEffect,
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
  type MouseEventHandler,
  type ReactNode,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  FileText,
  ImagePlus,
  Images,
  PenLine,
  PencilLine,
  X,
  Mail,
  MapPin,
  Package,
  Phone,
  Download,
  Lock,
  Plus,
  Printer,
  Search,
  Store,
  Unlock,
  User2,
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import {
  formatSummaryWipeDate,
  normalizeWipeCalendarValue,
  parseSummaryCsvImport,
  SUMMARY_CSV_ERP_HEADERS,
  type SummaryCsvImportFormat,
  type SummaryCsvImportRow,
} from '@/src/lib/summaryCsvImport';
import { SUMMARY_TEST_RESULT_FIELDS } from '@/src/lib/summaryTestResultFields';
import { deviceEntriesToErpCsv, downloadSummaryCsv } from '@/src/lib/summaryCsvExport';
import {
  duplicateSerialNumbersInSummaries,
  formatSerialConflict,
  isSerializationTableSaveMessage,
  parseSerialConflictsFromSaveMessage,
  serialNumberDuplicateKey,
} from '@/src/lib/summaryTableValidation';
import {
  buildSimpleSummaryRowBaselines,
  buildSummaryRowBaselinesFromDevices,
  buildSummaryRowBaselinesFromEntries,
  simpleSummaryRowKey,
  summaryRowMergeKey,
} from '@/src/lib/summaryTableConcurrency';
import {
  collectCsvImportConflicts,
  mergeCsvImportIntoDeviceEntries,
  preserveSummaryWorkflowOnCsvReplace,
  summarizeCsvImportApply,
  type CsvImportConflictStrategy,
} from '@/src/lib/summaryCsvImportMerge';
import { tracksForServices, type InhouseStatusTrack } from '@/src/lib/inhouseServiceTracks';
import {
  canSelectInhouseServiceStatus,
  inhouseServiceStatusLocked,
  inhouseServiceStatusSelectionError,
  isItadSerializationCompletedBlocked,
  normalizeInhouseStatusForSelect,
} from '@/src/lib/inhouseServiceStatus';
import {
  formatSummaryCreatedAt,
  loadVisibleSummaryColumns,
  nextSummarySortStack,
  saveVisibleSummaryColumns,
  sortSummariesBySubOrderId,
  sortSummaryRows,
  summaryRowMatchesSearch,
  type SummaryColumnId,
  type SummarySortEntry,
} from '@/src/lib/summaryTableColumns';
import {
  normalizeSummaryRowPhotos,
  type SummaryRowPhotoItem,
} from '@/src/lib/summaryRowPictures';
import { SummaryTableColumnMenu } from '@/src/components/order/SummaryTableColumnMenu';
import { SummaryTableScrollShell } from '@/src/components/order/SummaryTableScrollShell';
import {
  isCarrierPickupBy,
  isHbTeamPickupBy,
  normalizePickupBy,
  pickupBySelectOptions,
  pickupInventoryDetailPatch,
} from '@/src/lib/pickupBy';
import { Empty, ModalFrame, ModalFrameSplit, StatusNotice, ThemedSelect } from '@/src/components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { useUnsavedChanges } from '@/src/context/UnsavedChangesContext';
import {
  confirmClearRecord,
  confirmDeleteRecord,
  confirmPushRowsToMarketplace,
  confirmRemoveRecord,
  confirmUpdateRecord,
} from '@/src/lib/confirmAction';
import { ErpCardActivityLog } from '@/src/components/ui/ErpCardActivityLog';
import { cardActivityWhoWhenDetail } from '@/src/lib/cardActivityDetail';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import { MarketplacePkStatusSelect } from '@/src/components/order/MarketplacePkStatusSelect';
import { OrderStatusTimeline } from '@/src/components/order/OrderStatusTimeline';
import {
  formatIsoAsMdy,
  isIsoDate,
  isIsoWithinBounds,
  MAX_DATE_DISPLAY,
  MAX_DATE_ISO,
  minDateDisplay,
  minDateIso,
  todayIsoLocal,
} from '@/src/lib/erpOrderDates';
import { PickupPhotosInteractiveStrip } from '@/src/components/order/PickupPhotosInteractiveStrip';
import { LeadInformationSection } from '@/src/components/order/LeadInformationSection';
import { SummaryRowPicturesModal } from '@/src/components/order/SummaryRowPicturesModal';
import { normalizeManualServices, stripEquipmentOnlyServiceLabel } from '@/src/lib/crmManualServices';
import {
  canUpdateAnyInboundProcessingStatus,
  canUpdateInboundProcessingStage,
  canUpdateInhouseTrackStatus,
  canUpdateStatus,
  canUploadPickupPhotos,
  canUploadSummaryRowPictures,
  ERP_NAV_PERMISSIONS,
  orderDetailAccess,
  readStoredIsSuperAdmin,
  readStoredIsStrictSuperAdmin,
  readStoredPermissions,
  MARKETPLACE_EDIT_PERMISSION,
} from '@/src/lib/erpPermissions';
import {
  addCustomSerializationService,
  customSerializationServices,
  inboundProcessingIsSummaryOnly,
  isSerializationServiceDisabled,
  normalizeSerializationServices,
  SERIALIZATION_SERVICE_OPTIONS,
  SUMMARY_ONLY_SERIALIZATION_SERVICE,
  toggleSerializationServiceSelection,
} from '@/src/lib/serializationServices';
import {
  extractApiErrorMessage,
  fetchWithFallback,
  postFormDataExpectJson,
  putBlobToPresignedUrl,
  type FormDataPostResult,
} from '@/src/lib/api';
import { hydrateCompany } from '@/src/lib/hydrateCompany';
import { useCrmSharedData } from '@/src/context/CrmSharedDataContext';
import { applyAccountManagerToCompany } from '@/src/lib/companyAccountManager';
import { orderPatchFromApiData, type OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import { normalizeCountryCode } from '@/src/lib/countryCode';
import {
  formatServicesSelectionUpdatedAt,
  isServicesSelectionLocked,
  parseServicesSelectionAudit,
} from '@/src/lib/servicesSelectionAudit';
import {
  buildRoughSummaryPayload,
  isRoughSummaryLocked,
  parseRoughSummaryAudit,
} from '@/src/lib/roughSummaryAudit';
import { orderMarketplaceReadyFromOrder } from '@/src/lib/erpOrderWorkflow';
import {
  inboundAssetProcessingStageFromOrder,
  inboundAssetProcessingStageRank,
  inboundAssetProcessingStatusLabel,
  inboundAssetProcessingStatusShortLabel,
  inboundAssetProcessingStatusPatch,
  inboundProcessingStageSelectionError,
  INBOUND_ASSET_PROCESSING_STATUS_OPTIONS,
  type InboundAssetProcessingStage,
} from '@/src/lib/inboundAssetProcessingStatus';
import { isSummaryTableLocked, parseSummaryTableAudit } from '@/src/lib/summaryTableAudit';
import { collectSummaryStickerOrderIds, printSummaryTableStickers } from '@/src/lib/printSummaryStickers';
import { useArrowKeyScrollContainer } from '@/src/lib/useArrowKeyScrollContainer';
import { type Company, type CompanyAddress, type ErpOrder, type OrderDetailRow } from '@/src/data/companies';
import {
  findMarketplacePkRowsToPersist,
  marketplaceAdjustmentDisplayLabel,
  marketplaceAdjustmentColumnKey,
  marketplaceAdjustmentModalLabel,
  marketplaceAdjustmentsForEditing,
  marketplacePkFingerprint,
  marketplacePkValuesFromSummary,
  formatMarketplacePkDateDisplay,
  marketplacePkDateOrToday,
  normalizeMarketplaceAdjustments,
  normalizeMarketplacePkDate,
  stripMarketplacePkFromInventoryDetail,
  type MarketplaceAdjustmentItem,
} from '@/src/lib/marketplacePkFields';
import {
  normalizeMarketplacePkStatus,
} from '@/src/lib/marketplacePkStatus';
import {
  marketplaceRowCanMoveToProcessed,
  marketplaceRowCanPushToMarketplace,
  marketplaceRowIsPushed,
  isMarketplaceReturnProcessingOrderId,
  orderMarketplacePushedAtOrderLevel,
  marketplaceRowIsProcessed,
  marketplaceRowIsUnlisted,
  marketplaceRowUnlistReason,
  type MarketplaceStageRowFilter,
} from '@/src/lib/marketplaceProcessedRows';
import { patchMarketplaceSummaryRow, pushMarketplaceInventoryRows } from '@/src/lib/marketplaceSummaryRowApi';
import { resolveMarketplaceSummaryCells } from '@/src/lib/marketplaceSummaryRow';
import {
  ERP_ORDER_STATUSES,
  erpOrderStatusTone,
  formatErpOrderStatus,
  type ErpOrderStatus,
} from '@/src/lib/erpOrderStatus';
import { inhouseHashPrefix, type InhouseStage } from '@/src/lib/inhouseNav';
import { inventoryDataClassificationByTypeFromApi } from '@/src/lib/marketplaceServiceExclusion';
import {
  computeTotalsAndUnknownRowsFromSummary,
  inventoryTypeProfilesFromApiResponse,
  quantityPerSummaryRow,
  resolveInventoryTypeForRow,
  type InventoryTypeProfile,
} from '@/src/lib/orderInventoryVolume';

function orderIdSuffixDigitsOnly(s: string): string {
  return String(s ?? '').replace(/\D/g, '');
}

type StatusActivityEntry = {
  status: ErpOrderStatus | null;
  updatedAt: string | null;
  updatedByName: string | null;
  updatedById: number | null;
};

type StatusTimelineTrack = 'scheduled' | 'serialization' | InhouseStatusTrack;

type StatusTimelineEntry = {
  track: StatusTimelineTrack;
  trackLabel: string;
  status: ErpOrderStatus;
  updatedAt: string | null;
  updatedByName: string | null;
  updatedById: number | null;
};

const INHOUSE_STATUS_TRACKS: Array<{ key: InhouseStatusTrack; label: string }> = [
  { key: 'itad_serialization', label: 'ITAD Serialization' },
  { key: 'data_wipe', label: 'Data Wipe' },
  { key: 'physical_destruction', label: 'Physical Destruction' },
  { key: 'buyback', label: 'Buyback' },
];

const INHOUSE_STATUS_VALUES = new Set<string>([
  'itad_serialization_scheduled',
  'itad_serialization_pending',
  'itad_serialization_in_progress',
  'itad_serialization_completed',
  'data_wipe_scheduled',
  'data_wipe_pending',
  'data_wipe_in_progress',
  'data_wipe_completed',
  'physical_destruction_scheduled',
  'physical_destruction_pending',
  'physical_destruction_in_progress',
  'physical_destruction_completed',
  'buyback_scheduled',
  'buyback_pending',
  'buyback_in_progress',
  'buyback_completed',
]);

const INHOUSE_STATUS_SELECT_OPTIONS: Record<InhouseStatusTrack, Array<{ label: string; value: ErpOrderStatus }>> = {
  itad_serialization: [
    { label: 'Pending', value: 'itad_serialization_pending' },
    { label: 'In Progress', value: 'itad_serialization_in_progress' },
    { label: 'Completed', value: 'itad_serialization_completed' },
  ],
  data_wipe: [
    { label: 'Pending', value: 'data_wipe_pending' },
    { label: 'In Progress', value: 'data_wipe_in_progress' },
    { label: 'Completed', value: 'data_wipe_completed' },
  ],
  physical_destruction: [
    { label: 'Pending', value: 'physical_destruction_pending' },
    { label: 'In Progress', value: 'physical_destruction_in_progress' },
    { label: 'Completed', value: 'physical_destruction_completed' },
  ],
  buyback: [
    { label: 'Pending', value: 'buyback_pending' },
    { label: 'In Progress', value: 'buyback_in_progress' },
    { label: 'Completed', value: 'buyback_completed' },
  ],
};


const DEFAULT_NEXT_STEP_OPTIONS = [
  'Clean',
  'Other Markets',
  'eBay w/Issue',
  'USA Repair',
  'Dubai Repair',
  'Recycle',
  'Unknown',
  'Whole Sale',
  'Pending Support',
];

const textValueCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function sortTextValues(values: string[]): string[] {
  return [...values].sort((a, b) => textValueCollator.compare(a, b));
}

function uniqueNonEmptyValues(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
  }
  return out;
}

function parseNextStepValues(value: string): string[] {
  return uniqueNonEmptyValues(
    String(value ?? '')
      .split(',')
      .map((part) => part.trim()),
  );
}

function joinNextStepValues(values: string[]): string {
  return uniqueNonEmptyValues(values).join(', ');
}

function SearchableDeviceTypeSelect({
  value,
  options,
  disabled = false,
  className,
  onChange,
}: {
  value: string;
  options: string[];
  disabled?: boolean;
  className?: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [activeTypeaheadOption, setActiveTypeaheadOption] = useState('');
  const typeaheadRef = useRef('');
  const typeaheadClearRef = useRef<number | null>(null);
  const selectedValue = String(value ?? '').trim();
  const mergedOptions = useMemo(
    () => sortTextValues(uniqueNonEmptyValues([selectedValue, ...options])),
    [options, selectedValue],
  );
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());

  const scrollOptionIntoView = (option: string) => {
    window.requestAnimationFrame(() => {
      optionRefs.current.get(option.toLowerCase())?.scrollIntoView({ block: 'nearest' });
    });
  };

  const clearTypeahead = () => {
    typeaheadRef.current = '';
    setActiveTypeaheadOption('');
    if (typeaheadClearRef.current != null) window.clearTimeout(typeaheadClearRef.current);
    typeaheadClearRef.current = null;
  };

  const close = () => {
    setOpen(false);
    setAnchor(null);
    clearTypeahead();
  };

  const selectValue = (next: string) => {
    onChange(next);
    close();
  };

  const jumpToTypeaheadMatch = (key: string) => {
    const pressed = key.toLowerCase();
    const current = typeaheadRef.current;
    const activeLower = activeTypeaheadOption.toLowerCase();
    let match = '';
    let nextSearch = `${current}${pressed}`;

    if (current === pressed && activeLower.startsWith(pressed)) {
      const sameLetterMatches = mergedOptions.filter((option) => option.toLowerCase().startsWith(pressed));
      const currentIndex = sameLetterMatches.findIndex((option) => option.toLowerCase() === activeLower);
      match = sameLetterMatches[(currentIndex + 1) % sameLetterMatches.length] ?? '';
      nextSearch = pressed;
    } else {
      match =
        mergedOptions.find((option) => option.toLowerCase().startsWith(nextSearch)) ??
        mergedOptions.find((option) => option.toLowerCase().startsWith(pressed)) ??
        '';
      if (!match?.toLowerCase().startsWith(nextSearch)) nextSearch = pressed;
    }

    typeaheadRef.current = nextSearch;
    setActiveTypeaheadOption(match);
    if (match) scrollOptionIntoView(match);
    if (typeaheadClearRef.current != null) window.clearTimeout(typeaheadClearRef.current);
    typeaheadClearRef.current = window.setTimeout(clearTypeahead, 900);
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === 'Enter' && activeTypeaheadOption) {
        event.preventDefault();
        selectValue(activeTypeaheadOption);
        return;
      }
      if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      jumpToTypeaheadMatch(event.key);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeTypeaheadOption, mergedOptions, open]);

  useEffect(() => {
    return () => {
      if (typeaheadClearRef.current != null) window.clearTimeout(typeaheadClearRef.current);
    };
  }, []);

  return (
    <div className="relative w-full">
      <button
        type="button"
        className={cn(
          'input-surface flex h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Device type"
        data-open={open ? 'true' : undefined}
        onClick={(event) => {
          if (disabled) return;
          if (open) {
            close();
            return;
          }
          setAnchor(event.currentTarget);
          clearTypeahead();
          setOpen(true);
        }}
      >
        <span className={cn('min-w-0 truncate', !selectedValue && 'text-muted')}>
          {selectedValue || '—'}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={open ? anchor : null}
        onClose={close}
        minWidth={Math.max(220, anchor?.getBoundingClientRect().width ?? 220)}
        estimatedHeight={320}
        aria-label="Device type options"
        className="p-1"
      >
        <button
          type="button"
          role="option"
          aria-selected={selectedValue === ''}
          data-selected={selectedValue === '' ? 'true' : undefined}
          className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-muted transition-colors"
          onClick={() => selectValue('')}
        >
          <span>—</span>
          {selectedValue === '' ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
        </button>
        {mergedOptions.length > 0 ? (
          mergedOptions.map((option) => {
            const isSelected = option.toLowerCase() === selectedValue.toLowerCase();
            const isActive = option.toLowerCase() === activeTypeaheadOption.toLowerCase();
            return (
              <button
                key={option}
                ref={(el) => {
                  if (el) optionRefs.current.set(option.toLowerCase(), el);
                  else optionRefs.current.delete(option.toLowerCase());
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? 'true' : undefined}
                className={cn(
                  'inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                  isActive && !isSelected && 'bg-subtle text-fg',
                )}
                onClick={() => selectValue(option)}
              >
                <span className="min-w-0 truncate">{option}</span>
                {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
              </button>
            );
          })
        ) : (
          <div className="px-3 py-2 text-sm text-muted">No device types in Settings.</div>
        )}
      </FloatingPortalMenu>
    </div>
  );
}

function NextStepMultiSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const selected = parseNextStepValues(value);
  const mergedOptions = sortTextValues(uniqueNonEmptyValues([...options, ...selected]));
  const selectedLookup = new Set(selected.map((item) => item.toLowerCase()));
  const estimatedHeight = Math.min(320, Math.max(140, mergedOptions.length * 40 + 12));

  const close = () => {
    setOpen(false);
    setAnchor(null);
  };

  const toggleOption = (option: string) => {
    const exists = selectedLookup.has(option.toLowerCase());
    const next = exists
      ? selected.filter((item) => item.toLowerCase() !== option.toLowerCase())
      : [...selected, option];
    onChange(joinNextStepValues(next));
  };

  return (
    <div className="relative w-[180px]">
      <button
        type="button"
        className="input-surface flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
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
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={cn('truncate', selected.length === 0 && 'text-muted')}>
          {selected.length > 0 ? selected.join(', ') : 'Select next step'}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={open ? anchor : null}
        onClose={close}
        minWidth={Math.max(180, anchor?.getBoundingClientRect().width ?? 180)}
        estimatedHeight={estimatedHeight}
        role="listbox"
        aria-label="Next step options"
      >
          {mergedOptions.length > 0 ? (
            mergedOptions.map((option) => {
              const isSelected = selectedLookup.has(option.toLowerCase());
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-selected={isSelected ? 'true' : undefined}
                  className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors"
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleOption(option);
                  }}
                >
                  <span>{option}</span>
                  {isSelected ? <Check className="h-4 w-4" aria-hidden /> : null}
                </button>
              );
            })
          ) : (
            <div className="px-3 py-2 text-sm text-muted">No options in Settings.</div>
          )}
      </FloatingPortalMenu>
    </div>
  );
}

function NextStepPreview({ value }: { value: string }) {
  const trimmed = value.trim();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ left: number; top: number; width: number } | null>(null);

  useEffect(() => {
    if (!open || !trimmed) return;
    const updatePosition = () => {
      const next = ref.current?.getBoundingClientRect();
      if (!next) return;
      setRect({
        left: next.left,
        top: next.bottom + 8,
        width: Math.max(next.width, 220),
      });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, trimmed]);

  if (!trimmed) return <span className="text-muted">—</span>;

  return (
    <>
      <span
        ref={ref}
        className="block max-w-[150px] truncate whitespace-nowrap text-sm font-medium text-fg"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        tabIndex={0}
      >
        {trimmed}
      </span>
      {open && rect
        ? createPortal(
            <div
              className="inhouse-status-menu fixed z-[10000] max-w-[320px] rounded-xl px-3 py-2 text-sm font-medium leading-relaxed text-fg"
              style={{ left: rect.left, top: rect.top, minWidth: rect.width }}
            >
              {trimmed}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function resolveAuditActorName(by: Record<string, unknown>): string | null {
  const name = String(by.name ?? '').trim();
  const email = String(by.email ?? '').trim();
  if (name && ['super admin', 'admin', 'staff'].includes(name.toLowerCase()) && email) {
    return email;
  }
  return name || email || null;
}

function parseCurrentStatusActivity(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): Partial<Record<InhouseStatusTrack, StatusActivityEntry>> {
  const raw = crmPayloadJson?.current_status_activity;
  if (!raw || typeof raw !== 'object') return {};

  const source = raw as Record<string, unknown>;
  const out: Partial<Record<InhouseStatusTrack, StatusActivityEntry>> = {};
  for (const { key } of INHOUSE_STATUS_TRACKS) {
    const row = source[key];
    if (!row || typeof row !== 'object') continue;

    const record = row as Record<string, unknown>;
    const statusValue = String(record.status ?? '').trim() as ErpOrderStatus;
    const updatedBy = record.updated_by;
    const byRecord = updatedBy && typeof updatedBy === 'object' ? (updatedBy as Record<string, unknown>) : null;
    const rawId = byRecord?.id;
    out[key] = {
      status: INHOUSE_STATUS_VALUES.has(statusValue) ? statusValue : null,
      updatedAt: String(record.updated_at ?? '').trim() || null,
      updatedByName: byRecord ? resolveAuditActorName(byRecord) : null,
      updatedById:
        typeof rawId === 'number' && Number.isFinite(rawId)
          ? rawId
          : Number.isFinite(Number(rawId))
            ? Number(rawId)
            : null,
    };
  }
  return out;
}

const STATUS_TIMELINE_TRACKS: Array<{ key: StatusTimelineTrack; label: string }> = [
  { key: 'scheduled', label: 'Dock workflow' },
  { key: 'serialization', label: 'Inbound asset processing' },
  { key: 'itad_serialization', label: 'ITAD Serialization' },
  { key: 'data_wipe', label: 'Data Wipe' },
  { key: 'physical_destruction', label: 'Physical Destruction' },
  { key: 'buyback', label: 'Buyback' },
];

const ERP_ORDER_STATUS_LOOKUP = new Set<string>(ERP_ORDER_STATUSES as unknown as string[]);

function parseStatusTimeline(
  crmPayloadJson: Record<string, unknown> | null | undefined,
): StatusTimelineEntry[] {
  const raw = crmPayloadJson?.current_status_activity;
  if (!raw || typeof raw !== 'object') return [];
  const source = raw as Record<string, unknown>;

  const out: StatusTimelineEntry[] = [];
  for (const { key, label } of STATUS_TIMELINE_TRACKS) {
    const row = source[key];
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const statusValue = String(record.status ?? '').trim().toLowerCase();
    if (!ERP_ORDER_STATUS_LOOKUP.has(statusValue)) continue;
    const updatedBy = record.updated_by;
    const byRecord = updatedBy && typeof updatedBy === 'object' ? (updatedBy as Record<string, unknown>) : null;
    const rawId = byRecord?.id;
    out.push({
      track: key,
      trackLabel: label,
      status: statusValue as ErpOrderStatus,
      updatedAt: String(record.updated_at ?? '').trim() || null,
      updatedByName: byRecord ? resolveAuditActorName(byRecord) : null,
      updatedById:
        typeof rawId === 'number' && Number.isFinite(rawId)
          ? rawId
          : Number.isFinite(Number(rawId))
            ? Number(rawId)
            : null,
    });
  }

  out.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  return out;
}

function formatDateTime(input: string | null): string {
  if (!input) return '—';
  try {
    const d = new Date(input);
    if (!Number.isFinite(d.getTime())) return input;
    return d.toLocaleString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return input;
  }
}

function statusPillClass(status: ErpOrderStatus | null | undefined): string {
  if (!status) return 'inhouse-status-pill--empty';
  switch (erpOrderStatusTone(status)) {
    case 'emerald':
      return 'inhouse-status-pill--emerald';
    case 'sky':
      return 'inhouse-status-pill--sky';
    case 'amber':
      return 'inhouse-status-pill--amber';
    case 'accent':
      return 'inhouse-status-pill--accent';
    default:
      return 'inhouse-status-pill--empty';
  }
}

function inhouseServiceStageKey(status: ErpOrderStatus | null | undefined): 'completed' | 'active' | 'pending' | 'empty' {
  if (!status) return 'empty';
  if (status.endsWith('_completed')) return 'completed';
  if (status.endsWith('_in_progress')) return 'active';
  return 'pending';
}

const INHOUSE_TRACK_INDICATOR: Record<InhouseStatusTrack, string> = {
  itad_serialization: 'inhouse-service-card__indicator--itad-serialization',
  data_wipe: 'inhouse-service-card__indicator--data-wipe',
  physical_destruction: 'inhouse-service-card__indicator--physical-destruction',
  buyback: 'inhouse-service-card__indicator--buyback',
};

function inboundProcessingStageKey(
  stage: InboundAssetProcessingStage,
): 'completed' | 'active' | 'pending' {
  if (stage === 'serialization_completed') return 'completed';
  if (stage === 'serialization_in_progress' || stage === 'serialization_pending') return 'active';
  return 'pending';
}

function inhouseStageFromStatus(status: ErpOrderStatus | null | undefined): InhouseStage | null {
  if (!status) return null;
  if (status.endsWith('_completed')) return 'completed';
  if (status.endsWith('_in_progress')) return 'in_progress';
  // Existing `*_pending` statuses belong in the Scheduled table.
  if (status.endsWith('_scheduled') || status.endsWith('_pending')) return 'scheduled';
  return null;
}

/** First `-` separates locked HB prefix from numeric line suffix. Stored form always includes `-` (e.g. `HB047486-` or `HB047486-9`). */
function splitSummaryOrderId(orderId: string, sourceOrderId: string): { prefix: string; suffix: string } {
  const raw = (orderId || '').trim();
  const src = (sourceOrderId || '').trim();
  const i = raw.indexOf('-');
  if (i >= 0) {
    return { prefix: raw.slice(0, i), suffix: orderIdSuffixDigitsOnly(raw.slice(i + 1)) };
  }
  if (src) {
    const same = raw.toLowerCase() === src.toLowerCase();
    if (same) {
      return { prefix: src, suffix: '' };
    }
    if (raw.toLowerCase().startsWith(src.toLowerCase())) {
      const rest = raw.slice(src.length);
      if (rest.startsWith('-')) {
        return { prefix: src, suffix: orderIdSuffixDigitsOnly(rest.slice(1)) };
      }
      return { prefix: src, suffix: orderIdSuffixDigitsOnly(rest) };
    }
    return { prefix: src, suffix: orderIdSuffixDigitsOnly(raw) };
  }
  return { prefix: '', suffix: orderIdSuffixDigitsOnly(raw) };
}

function joinSummaryOrderId(prefix: string, suffix: string): string {
  const p = (prefix || '').trim();
  const s = orderIdSuffixDigitsOnly(suffix);
  if (!p) return s;
  return `${p}-${s}`;
}

/** Same logical line id should collide (e.g. `HB047486` vs `HB047486-` vs `hb047486-9`). */
function orderIdDuplicateKey(id: string): string {
  const t = String(id ?? '').trim().toLowerCase();
  if (!t) return '';
  return t.endsWith('-') ? t.slice(0, -1) : t;
}

function duplicateOrderIdsInSummaries(
  entries: Array<{ summaries: Array<{ order_id: string }> }>,
): string[] {
  const list: string[] = [];
  for (const e of entries) {
    for (const s of e.summaries) {
      const id = String(s.order_id ?? '').trim();
      if (id) list.push(id);
    }
  }
  const lowerCounts = new Map<string, number>();
  for (const id of list) {
    const k = orderIdDuplicateKey(id);
    if (!k) continue;
    lowerCounts.set(k, (lowerCounts.get(k) ?? 0) + 1);
  }
  const out: string[] = [];
  const added = new Set<string>();
  for (const id of list) {
    const k = orderIdDuplicateKey(id);
    if (!k) continue;
    if ((lowerCounts.get(k) ?? 0) > 1 && !added.has(k)) {
      added.add(k);
      out.push(id);
    }
  }
  return out;
}

function duplicateSummaryIdentifierError(
  entries: Array<{ summaries: Array<{ order_id: string; serial_number?: string }> }>,
): string | null {
  const dupOrderIds = duplicateOrderIdsInSummaries(entries);
  if (dupOrderIds.length > 0) {
    return `Duplicate Order ID(s), each line must be unique: ${dupOrderIds.join(', ')}`;
  }
  return null;
}

function assertNoDuplicateSummaryIdentifiers(
  entries: Array<{ summaries: Array<{ order_id: string; serial_number?: string }> }>,
): void {
  const error = duplicateSummaryIdentifierError(entries);
  if (error) {
    throw new Error(error);
  }
}

function sanitizePickupCountInput(raw: string): string {
  return raw.replace(/\D/g, '');
}

function sanitizePickupWeightInput(raw: string): string {
  let v = raw.replace(/[^0-9.]/g, '');
  const first = v.indexOf('.');
  if (first !== -1) {
    v = `${v.slice(0, first + 1)}${v.slice(first + 1).replace(/\./g, '')}`;
  }
  return v;
}

function isValidOptionalPickupCountDigits(s: string): boolean {
  const t = s.trim();
  if (t === '') return true;
  return /^(?:0|[1-9]\d*)$/.test(t);
}

function isValidOptionalPickupWeightPlain(s: string): boolean {
  const t = s.trim();
  if (t === '') return true;
  if (/[eE+\-]/.test(t)) return false;
  return /^\d+(?:\.\d+)?$/.test(t);
}

type RoughWeightMode = 'settings' | 'manual';

type RoughSummaryLine = {
  id: string;
  device_type: string;
  count: string;
  weight_lbs: string;
  weight_mode: RoughWeightMode;
};

function newRoughLineId(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return `rough-${globalThis.crypto.randomUUID()}`;
  }
  return `rough-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeRoughLine(): RoughSummaryLine {
  return { id: newRoughLineId(), device_type: '', count: '', weight_lbs: '', weight_mode: 'settings' };
}

/** Rough estimate count: leading quantity plus optional container label (e.g. 1 box, 2 bin). */
const ROUGH_COUNT_PATTERN = /^\d{1,5}(?:\s*[A-Za-z][A-Za-z\s-]*)?$/i;

function normalizeRoughCountInput(raw: string): string {
  return raw.replace(/[^\dA-Za-z\s-]/g, '').slice(0, 40);
}

function isValidRoughCount(value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== '' && ROUGH_COUNT_PATTERN.test(trimmed);
}

function roughCountMultiplier(value: string): number | null {
  const match = /^(\d{1,5})/.exec(value.trim());
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function roughLineIsComplete(
  line: RoughSummaryLine,
  inventoryProfiles: Map<string, { weightLbs: number }>,
): boolean {
  const deviceType = String(line.device_type ?? '').trim();
  const count = String(line.count ?? '').trim();
  if (!deviceType || !isValidRoughCount(count)) return false;
  if (line.weight_mode === 'manual') {
    const wt = Number.parseFloat(String(line.weight_lbs ?? ''));
    return Number.isFinite(wt) && wt > 0;
  }
  const mult = roughCountMultiplier(count);
  if (mult === null || mult <= 0) return false;
  return inventoryProfiles.has(deviceType.trim().toLowerCase());
}

function parseRoughSummaryLines(detail: Record<string, unknown>): RoughSummaryLine[] {
  const rs = detail?.rough_summary as Record<string, unknown> | undefined;
  const rawGlobal = String(rs?.weight_mode ?? '').toLowerCase();
  const legacyGlobalMode: RoughWeightMode = rawGlobal === 'manual' ? 'manual' : 'settings';
  const rawLines = Array.isArray(rs?.lines) ? (rs.lines as unknown[]) : [];
  if (rawLines.length === 0) {
    return [makeRoughLine()];
  }
  return rawLines.map((r) => {
    const row = r as Record<string, unknown>;
    const rowMode = String(row?.weight_mode ?? '').toLowerCase();
    const weight_mode: RoughWeightMode =
      rowMode === 'manual' ? 'manual' : rowMode === 'settings' ? 'settings' : legacyGlobalMode;
    return {
      id: newRoughLineId(),
      device_type: String(row?.device_type ?? '').trim(),
      count: String(row?.count ?? '').trim(),
      weight_lbs: String(row?.weight_lbs ?? '').trim(),
      weight_mode,
    };
  });
}

export function OrderInventoryDetailPanel({
  company,
  order,
  onBack,
  crossLinks,
  embedded = false,
  viewMode = 'full',
  stickyHeader = false,
  headerPlacement = 'inline',
  headerAlert,
  onInventoryDetailSaved,
  onCompanyUpdated,
  onPushToMarketplace,
  pushToMarketplaceLoading = false,
  marketplaceStage,
}: {
  company: Company;
  order: ErpOrder;
  onBack: () => void;
  crossLinks?: ReactNode;
  embedded?: boolean;
  /** `marketplace` shows full inventory summary table (read-only). */
  viewMode?: 'full' | 'marketplace';
  /** Pin order header (back, title, actions) while scrolling — legacy inline mode. */
  stickyHeader?: boolean;
  /** `topbar` renders header in app top bar (Orders inventory page only). */
  headerPlacement?: 'inline' | 'topbar';
  /** Optional alert shown under header actions (e.g. marketplace push error). */
  headerAlert?: ReactNode;
  /** Called after PATCH so parent can merge order fields from API (`pickup_address_id`, dates, `crm_payload_json`). */
  onInventoryDetailSaved?: (orderId: number, patch: OrderSavedPatch, apiData?: Record<string, unknown>) => void;
  /** Called after company PATCH (e.g. new pickup address) so parent can refresh `company.addresses`. */
  onCompanyUpdated?: (company: Company) => void;
  /** When all workflow statuses are completed, parent can push this order to Marketplace. */
  onPushToMarketplace?: () => void;
  pushToMarketplaceLoading?: boolean;
  /** Marketplace queue tab when `viewMode` is `marketplace` (enables move-to-processed on pending). */
  marketplaceStage?: MarketplaceStageRowFilter;
}) {
  const confirmAction = useConfirmAction();
  const { setOrderTableUnsaved, guardNavigation } = useUnsavedChanges();
  const isMarketplaceView = viewMode === 'marketplace';
  const marketplacePendingStage = isMarketplaceView && marketplaceStage === 'pending-processing';
  const storedPermissions = readStoredPermissions();
  const isSuperAdmin = readStoredIsSuperAdmin();
  const isStrictSuperAdmin = readStoredIsStrictSuperAdmin();
  const sectionAccess = orderDetailAccess(storedPermissions);
  const canEditFullOrder = storedPermissions.includes(ERP_NAV_PERMISSIONS.ordersEdit);
  const canEditServicesSection = sectionAccess.edit('services');
  const canEditRoughWeightSection = sectionAccess.edit('rough_weight');
  const canEditSummaryTableSection = sectionAccess.edit('summary_table');
  const canManagePickupPhotos = canUploadPickupPhotos(storedPermissions, isMarketplaceView);
  const canEditMarketplacePkFields =
    isMarketplaceView && storedPermissions.includes(MARKETPLACE_EDIT_PERMISSION);
  /** Marketplace PK columns (incl. Date) only persist via marketplace-summary-row, not general inventory PATCH. */
  const sanitizeInventoryDetailForSave = (detail: Record<string, unknown>) =>
    isMarketplaceView ? stripMarketplacePkFromInventoryDetail(detail) : detail;
  const canViewRoughWeightSection = sectionAccess.view('rough_weight');
  const canViewSummaryTableSection = sectionAccess.view('summary_table');
  const crm = useCrmSharedData();
  const inventoryClassificationByType = useMemo(
    () => inventoryDataClassificationByTypeFromApi(crm.inventoryTypesJson),
    [crm.inventoryTypesJson],
  );
  const marketplaceRowExclusionContext = useCallback(
    (row: { summary: Record<string, unknown>; inventoryType?: string }) => ({
      order,
      inventoryType: String(row.summary.device_type ?? row.inventoryType ?? ''),
      summary: row.summary,
      classificationByType: inventoryClassificationByType,
    }),
    [order, inventoryClassificationByType],
  );
  const nextStepOptions = crm.nextStepNames.length > 0 ? crm.nextStepNames : DEFAULT_NEXT_STEP_OPTIONS;
  const cosmeticGradeOptions = [
    'A+',
    'A',
    'A-',
    'B',
    'C',
    'D',
  ];
  const payload = ((order as ErpOrder & { crm_payload_json?: any }).crm_payload_json ?? {}) as Record<string, any>;
  const inventoryDetail = (payload.inventory_detail ?? {}) as Record<string, any>;
  const manual = (payload.manual ?? {}) as Record<string, any>;
  type SummaryFormState = {
    created_at: string;
    order_id: string;
    location: string;
    part_number: string;
    device_type: string;
    serial_number: string;
    model_type: string;
    processor: string;
    gpu: string;
    ram: string;
    storage: string;
    os: string;
    battery_health: string;
    display: string;
    touch: string;
    cosmetic_condition_grade: string;
    notes: string;
    data_wipe_enabled: boolean;
    data_wipe_calendar: string;
    erasure_method_1: string;
    erasure_result_1: string;
    hdd_model: string;
    hdd_serial_number: string;
    secondary_hdd_model: string;
    secondary_hdd_serial_number: string;
    cmos_test_result: string;
    speaker_test_result: string;
    lcd_test_result: string;
    keyboard_test_result: string;
    touchpad_test_result: string;
    wifi_test_result: string;
    battery_test_result: string;
    webcam_test_result: string;
    next_step: string;
    pk_status?: string;
    pk_date?: string;
    asin?: string;
    pk_team_notes?: string;
    marketplace_pushed_at?: string;
    marketplace_pushed_by?: string;
    marketplace_processed_at?: string;
    marketplace_processed_by?: string;
    marketplace_shipment_id?: string;
    marketplace_shipment_date?: string;
    marketplace_listing_status?: string;
    marketplace_listed_at?: string;
    marketplace_unlist_reason?: string;
    marketplace_unlisted_at?: string;
    marketplace_adjustments?: MarketplaceAdjustmentItem[];
    pictures?: SummaryRowPhotoItem[];
  };
  type InventoryDeviceEntry = {
    id: string;
    inventory_type: string;
    inventory_number: string; // quantity
    summaries: SummaryFormState[];
  };
  type SimpleSummaryRow = {
    id: string;
    order_number: string;
    device_type: string;
    count: string;
    weight_lbs: string;
  };

  const simpleSummaryTypeKey = (row: Pick<SimpleSummaryRow, 'device_type'>): string =>
    String(row.device_type ?? '').trim().toLowerCase();

  const positiveSimpleCount = (value: string): number | null => {
    const parsed = Number.parseInt(String(value ?? '').trim(), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const positiveSimpleWeight = (value: string): number | null => {
    const parsed = Number.parseFloat(String(value ?? '').trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const formatSimpleWeight = (value: number): string => {
    const rounded = Math.round(value * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  };

  const aggregateSimpleSummaryRows = (rows: SimpleSummaryRow[]): SimpleSummaryRow[] => {
    const merged: SimpleSummaryRow[] = [];
    const indexByType = new Map<string, number>();
    const countTotals = new Map<string, number>();
    const weightTotals = new Map<string, number>();

    for (const row of rows) {
      const deviceType = String(row.device_type ?? '').trim();
      const key = deviceType.toLowerCase();
      if (!key) {
        merged.push({
          ...row,
          order_number: String(row.order_number ?? '').trim(),
          device_type: deviceType,
          count: String(row.count ?? '').trim(),
          weight_lbs: String(row.weight_lbs ?? '').trim(),
        });
        continue;
      }

      const count = positiveSimpleCount(row.count);
      const weight = positiveSimpleWeight(row.weight_lbs);
      const existingIndex = indexByType.get(key);
      if (existingIndex == null) {
        indexByType.set(key, merged.length);
        if (count != null) countTotals.set(key, count);
        if (weight != null) weightTotals.set(key, weight);
        merged.push({
          ...row,
          order_number: String(row.order_number ?? '').trim(),
          device_type: deviceType,
          count: count != null ? String(count) : String(row.count ?? '').trim(),
          weight_lbs: weight != null ? formatSimpleWeight(weight) : String(row.weight_lbs ?? '').trim(),
        });
        continue;
      }

      const existing = merged[existingIndex]!;
      if (count != null) {
        const nextCount = (countTotals.get(key) ?? positiveSimpleCount(existing.count) ?? 0) + count;
        countTotals.set(key, nextCount);
        existing.count = String(nextCount);
      }
      if (weight != null) {
        const nextWeight = (weightTotals.get(key) ?? positiveSimpleWeight(existing.weight_lbs) ?? 0) + weight;
        weightTotals.set(key, nextWeight);
        existing.weight_lbs = formatSimpleWeight(nextWeight);
      }
      if (!existing.order_number && row.order_number) {
        existing.order_number = String(row.order_number).trim();
      }
    }

    return merged;
  };

  const simpleSummaryRowsEqual = (a: SimpleSummaryRow[], b: SimpleSummaryRow[]): boolean =>
    a.length === b.length &&
    a.every((row, index) => {
      const next = b[index];
      return (
        next != null &&
        row.id === next.id &&
        row.order_number === next.order_number &&
        row.device_type === next.device_type &&
        row.count === next.count &&
        row.weight_lbs === next.weight_lbs
      );
    });

  const parseInitialSimpleRows = (detail: Record<string, any>, fallbackOrderId: string): SimpleSummaryRow[] => {
    const raw = Array.isArray(detail?.simple_summary) ? detail.simple_summary : [];
    const mapped = raw.map((r: any) => ({
      order_number: String(r.order_number ?? fallbackOrderId ?? ''),
      device_type: String(r.device_type ?? '').trim(),
      count: String(r.count ?? '1'),
      weight_lbs: String(r.weight_lbs ?? ''),
    }));
    /** Drop CRM/legacy junk rows (empty device, no weight, default count). */
    const meaningful = mapped.filter((row) => {
      if (row.device_type !== '') return true;
      if (row.weight_lbs.trim() !== '') return true;
      const c = Number.parseInt(String(row.count).trim(), 10);
      return Number.isFinite(c) && c > 1;
    });
    return aggregateSimpleSummaryRows(meaningful.map((row, i) => ({
      id: `simple-${i}`,
      ...row,
    })));
  };

  const makeSummaryState = (summary: Record<string, any> = {}, fallbackOrderId = '', fallbackType = ''): SummaryFormState => ({
    created_at: String(summary.created_at ?? '').trim(),
    order_id: String((summary.order_id ?? fallbackOrderId)).trim(),
    location: String(summary.location ?? '').trim(),
    part_number: String(summary.part_number ?? '').trim(),
    device_type: String(summary.device_type ?? fallbackType).trim(),
    serial_number: String(summary.serial_number ?? '').trim(),
    model_type: String(summary.model_type ?? '').trim(),
    processor: String(summary.processor ?? '').trim(),
    gpu: String(summary.gpu ?? '').trim(),
    ram: String(summary.ram ?? '').trim(),
    storage: String(summary.storage ?? '').trim(),
    os: String(summary.os ?? '').trim(),
    battery_health: String(summary.battery_health ?? '').trim(),
    display: String(summary.display ?? '').trim(),
    touch: String(summary.touch ?? 'No').trim() || 'No',
    cosmetic_condition_grade: String(summary.cosmetic_condition_grade ?? '').trim(),
    notes: String(summary.notes ?? '').trim(),
    data_wipe_enabled: Boolean(summary.data_wipe_enabled ?? false),
    data_wipe_calendar: normalizeWipeCalendarValue(String(summary.data_wipe_calendar ?? '')),
    erasure_method_1: String(summary.erasure_method_1 ?? '').trim(),
    erasure_result_1: String(summary.erasure_result_1 ?? '').trim(),
    hdd_model: String(summary.hdd_model ?? '').trim(),
    hdd_serial_number: String(summary.hdd_serial_number ?? '').trim(),
    secondary_hdd_model: String(summary.secondary_hdd_model ?? '').trim(),
    secondary_hdd_serial_number: String(summary.secondary_hdd_serial_number ?? '').trim(),
    cmos_test_result: String(summary.cmos_test_result ?? '').trim(),
    speaker_test_result: String(summary.speaker_test_result ?? '').trim(),
    lcd_test_result: String(summary.lcd_test_result ?? '').trim(),
    keyboard_test_result: String(summary.keyboard_test_result ?? '').trim(),
    touchpad_test_result: String(summary.touchpad_test_result ?? '').trim(),
    wifi_test_result: String(summary.wifi_test_result ?? '').trim(),
    battery_test_result: String(summary.battery_test_result ?? '').trim(),
    webcam_test_result: String(summary.webcam_test_result ?? '').trim(),
    next_step: String(summary.next_step ?? '').trim(),
    pk_status: normalizeMarketplacePkStatus(summary.pk_status, crm.marketplacePkStatusNames),
    pk_date: String(summary.pk_date ?? '').trim(),
    asin: String(summary.asin ?? '').trim(),
    pk_team_notes: String(summary.pk_team_notes ?? '').trim(),
    marketplace_pushed_at: String(summary.marketplace_pushed_at ?? '').trim(),
    marketplace_pushed_by: String(summary.marketplace_pushed_by ?? '').trim(),
    marketplace_processed_at: String(summary.marketplace_processed_at ?? '').trim(),
    marketplace_processed_by: String(summary.marketplace_processed_by ?? '').trim(),
    marketplace_shipment_id: String(summary.marketplace_shipment_id ?? '').trim(),
    marketplace_shipment_date: String(summary.marketplace_shipment_date ?? '').trim(),
    marketplace_listing_status: String(summary.marketplace_listing_status ?? '').trim(),
    marketplace_listed_at: String(summary.marketplace_listed_at ?? '').trim(),
    marketplace_unlist_reason: String(summary.marketplace_unlist_reason ?? '').trim(),
    marketplace_unlisted_at: String(summary.marketplace_unlisted_at ?? '').trim(),
    marketplace_adjustments: normalizeMarketplaceAdjustments(summary.marketplace_adjustments),
    pictures: normalizeSummaryRowPhotos(summary.pictures),
  });

  const emptySummaryTableStub = (): SummaryFormState => makeSummaryState({}, '', '');

  /**
   * Save sends one API row per summary line (`inventory_number` 1..n within each device group).
   * Rebuild the in-memory grouped entries so the inventory snapshot stays aggregated like pre-save.
   */
  const regroupPersistedDeviceRows = (devices: any[], sid: string): InventoryDeviceEntry[] => {
    if (!Array.isArray(devices) || devices.length === 0) return [];

    const entries: InventoryDeviceEntry[] = [];
    let current: { type: string; summaries: SummaryFormState[]; nextExpected: number } | null = null;

    const flush = () => {
      if (!current || current.summaries.length === 0) return;
      entries.push({
        id: `device-${entries.length + 1}`,
        inventory_type: current.type,
        inventory_number: String(current.summaries.length),
        summaries: current.summaries,
      });
    };

    for (const device of devices) {
      if (!device || typeof device !== 'object') continue;
      const summarySources: Record<string, any>[] =
        Array.isArray(device.summaries) && device.summaries.length > 0
          ? device.summaries
          : [device.summary ?? {}];

      for (const summaryRaw of summarySources) {
        if (!summaryRaw || typeof summaryRaw !== 'object') continue;
        if (isMarketplaceReturnProcessingOrderId(summaryRaw.order_id)) continue;
        const fromType = String(device.inventory_type ?? '').trim();
        const summaryType = String(summaryRaw.device_type ?? '').trim();
        const inventoryType = fromType || summaryType;

        const rawNum = String(device.inventory_number ?? '').trim();
        let seq = Number.parseInt(rawNum, 10);
        if (!Number.isFinite(seq) || seq <= 0) {
          seq = current ? current.nextExpected : 1;
        }

        const summary = makeSummaryState(summaryRaw, sid, inventoryType || summaryType);
        const rowType = (inventoryType || String(summary.device_type ?? '').trim()).trim();

        if (!current || rowType !== current.type) {
          flush();
          current = {
            type: rowType || '—',
            summaries: [summary],
            nextExpected: seq + 1,
          };
        } else {
          current.summaries.push(summary);
          current.nextExpected = Math.max(current.nextExpected, seq + 1);
        }
      }
    }
    flush();

    return entries;
  };

  const buildDeviceEntriesFromDetail = (
    detail: Record<string, any>,
    sourceOrderId: string,
    simpleRows: SimpleSummaryRow[],
  ): InventoryDeviceEntry[] => {
    if (simpleRows.length > 0) return [];
    const existing = Array.isArray(detail.devices) ? detail.devices : [];
    if (existing.length === 0 && Array.isArray(detail.devices)) {
      return [];
    }
    if (existing.length > 0) {
      return regroupPersistedDeviceRows(existing, sourceOrderId);
    }
    const legacy = (detail.summary ?? {}) as Record<string, any>;
    const legacyType = String(legacy.device_type ?? '').trim();
    if (legacyType) {
      return [
        {
          id: 'device-1',
          inventory_type: legacyType,
          inventory_number: '1',
          summaries: [makeSummaryState(legacy, sourceOrderId, legacyType)],
        },
      ];
    }
    return [];
  };
  const refreshSummaryRowBaselines = (
    detail: Record<string, unknown>,
    entries: InventoryDeviceEntry[],
    simpleRows: SimpleSummaryRow[],
  ) => {
    if (simpleRows.length > 0) {
      summaryRowBaselinesRef.current = buildSimpleSummaryRowBaselines(
        simpleRows.map((row) => ({
          order_number: row.order_number,
          device_type: row.device_type,
          count: row.count,
          weight_lbs: row.weight_lbs,
        })),
      );
      return;
    }
    const devices = Array.isArray(detail.devices) ? (detail.devices as Array<Record<string, unknown>>) : [];
    if (devices.length > 0) {
      summaryRowBaselinesRef.current = buildSummaryRowBaselinesFromDevices(
        devices.map((device) => ({ summary: (device.summary ?? {}) as Record<string, unknown> })),
      );
      return;
    }
    summaryRowBaselinesRef.current = buildSummaryRowBaselinesFromEntries(entries);
  };

  const summaryTableMergePayload = () => ({
    summary_row_baselines: summaryRowBaselinesRef.current,
    summary_row_deleted_keys: [...summaryRowDeletedKeysRef.current],
  });

  const resetSummaryTableMergeState = (
    detail: Record<string, unknown>,
    entries: InventoryDeviceEntry[],
    simpleRows: SimpleSummaryRow[],
  ) => {
    summaryRowDeletedKeysRef.current.clear();
    refreshSummaryRowBaselines(detail, entries, simpleRows);
  };

  const initialSimpleRows = parseInitialSimpleRows(inventoryDetail, String(order.source_order_id ?? ''));
  const initialDeviceEntries = buildDeviceEntriesFromDetail(
    inventoryDetail,
    String(order.source_order_id ?? ''),
    initialSimpleRows,
  );
  const inventoryDetailSig = JSON.stringify(
    ((order as ErpOrder & { crm_payload_json?: Record<string, unknown> }).crm_payload_json?.inventory_detail ??
      null) as unknown,
  );
  const manualPayloadSig = JSON.stringify(
    ((order as ErpOrder & { crm_payload_json?: Record<string, unknown> }).crm_payload_json?.manual ??
      null) as unknown,
  );
  const orderPickupsSig = JSON.stringify(
    ((order as ErpOrder & { pickup_photos_json?: unknown[] }).pickup_photos_json ?? null) as unknown,
  );
  const orderUser = getOrderCompanyUser(company, order);
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [contactSaveError, setContactSaveError] = useState('');
  const [contactOverride, setContactOverride] = useState<{ name: string; email: string; phone: string } | null>(null);
  const contactDisplay = contactOverride ?? orderUser;
  const [contactName, setContactName] = useState(contactDisplay.name === '—' ? '' : contactDisplay.name);
  const [contactEmail, setContactEmail] = useState(contactDisplay.email === '—' ? '' : contactDisplay.email);
  const [contactPhone, setContactPhone] = useState(contactDisplay.phone === '—' ? '' : contactDisplay.phone);
  const [pickupAddressesLocal, setPickupAddressesLocal] = useState<CompanyAddress[]>(() =>
    (company.addresses ?? []).filter((a) => a.kind === 'pickup'),
  );
  const pickupAddress =
    company.addresses.find((address) => address.id === order.pickup_address_id) ??
    company.addresses.find((address) => address.kind === 'billing') ??
    null;
  const [pickupDate, setPickupDate] = useState<string>(() => {
    const raw = String(order.pickup_date ?? '').trim();
    return raw ? raw.slice(0, 10) : '';
  });
  const [pickupAddressId, setPickupAddressId] = useState<string>(() =>
    order.pickup_address_id ? String(order.pickup_address_id) : '',
  );
  const pickupAddressResolved =
    pickupAddressesLocal.find((a) => String(a.id) === String(pickupAddressId)) ?? pickupAddress;
  const [pickupBy, setPickupBy] = useState('HB Team');
  const [pickupByOptions, setPickupByOptions] = useState<string[]>(['HB Team', 'Mubarak', 'JKA']);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [accountManager, setAccountManager] = useState('');
  const [accountManagerOptions, setAccountManagerOptions] = useState<string[]>([]);
  const [deliveredDate, setDeliveredDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [bol, setBol] = useState('');
  const extOrder = order as ErpOrder & {
    pickup_inbound_source?: string | null;
    pickup_inbound_count?: number | null;
    pickup_total_weight_lbs?: number | null;
    pickup_photos_json?: unknown[] | null;
    pickup_notes?: string | null;
    pickup_signature?: string | null;
  };
  const pickupNotesText = useMemo(() => {
    const raw = extOrder.pickup_notes;
    return typeof raw === 'string' ? raw.trim() : '';
  }, [extOrder.pickup_notes]);
  const pickupSignatureDataUrl = useMemo(() => {
    const raw = extOrder.pickup_signature;
    return typeof raw === 'string' ? raw.trim() : '';
  }, [extOrder.pickup_signature]);
  const [pickupNotesModalOpen, setPickupNotesModalOpen] = useState(false);
  const [pickupSignatureModalOpen, setPickupSignatureModalOpen] = useState(false);
  const [pickupInboundSource, setPickupInboundSource] = useState<'pallets' | 'bins' | ''>(() => {
    const v = String(extOrder.pickup_inbound_source ?? '').trim();
    return v === 'pallets' || v === 'bins' ? v : '';
  });
  const [pickupInboundCount, setPickupInboundCount] = useState<string>(() => {
    const n = extOrder.pickup_inbound_count;
    return n != null && Number.isFinite(Number(n)) ? String(n) : '';
  });
  const [pickupTotalWeightLbs, setPickupTotalWeightLbs] = useState<string>(() => {
    const w = extOrder.pickup_total_weight_lbs;
    return w != null && Number.isFinite(Number(w)) ? String(w) : '';
  });
  const [pickupPhotos, setPickupPhotos] = useState<Array<{ name: string; url?: string; path?: string | null }>>(() => {
    const raw = Array.isArray(extOrder.pickup_photos_json) ? extOrder.pickup_photos_json : [];
    return normalizeCertificateItems(raw as any[]);
  });
  const [isUploadingPickupPhotos, setIsUploadingPickupPhotos] = useState(false);
  const [isEditingPickupDetails, setIsEditingPickupDetails] = useState(false);
  const [isSavingPickupDetails, setIsSavingPickupDetails] = useState(false);
  const [pickupDetailsError, setPickupDetailsError] = useState('');
  const [pickupPhotoError, setPickupPhotoError] = useState('');
  const [removingPickupPhotoIndex, setRemovingPickupPhotoIndex] = useState<number | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressDraft, setAddressDraft] = useState<{
    id: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  } | null>(null);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressSaveError, setAddressSaveError] = useState('');
  const [serviceOptions, setServiceOptions] = useState<string[]>([
    'Recycle',
    'Data wipe',
    'Physical Destruction',
    'Buyback',
  ]);
  const [deviceTypeOptions, setDeviceTypeOptions] = useState<string[]>([]);
  const [inventoryProfiles, setInventoryProfiles] = useState<Map<string, InventoryTypeProfile>>(
    () => new Map(),
  );
  const [deviceEntries, setDeviceEntries] = useState<InventoryDeviceEntry[]>(initialDeviceEntries);
  const [simpleSummaryRows, setSimpleSummaryRows] = useState<SimpleSummaryRow[]>(initialSimpleRows);
  const [selectedServices, setSelectedServices] = useState<string[]>(() => {
    const fromPayload = stripEquipmentOnlyServiceLabel(
      normalizeManualServices(payload as Record<string, unknown>),
      String(order.type_of_equipment ?? ''),
    );
    if (fromPayload.length > 0) return fromPayload;
    return Array.isArray(order.services)
      ? stripEquipmentOnlyServiceLabel(
          order.services.map((s) => String(s).trim()).filter((s) => s !== ''),
          String(order.type_of_equipment ?? ''),
        )
      : [];
  });
  const [selectedSerializationServices, setSelectedSerializationServices] = useState<string[]>(() =>
    normalizeSerializationServices(payload as Record<string, unknown>),
  );
  const [customSerializationService, setCustomSerializationService] = useState('');
  const [servicesSelectionAudit, setServicesSelectionAudit] = useState(() =>
    parseServicesSelectionAudit(payload as Record<string, unknown>),
  );
  const [servicesUpdateConfirmOpen, setServicesUpdateConfirmOpen] = useState(false);
  const [servicesLockConfirmOpen, setServicesLockConfirmOpen] = useState(false);
  const [isUpdatingServicesSelection, setIsUpdatingServicesSelection] = useState(false);
  const [isLockingServicesSelection, setIsLockingServicesSelection] = useState(false);
  const [servicesUpdateError, setServicesUpdateError] = useState('');
  const [servicesLockError, setServicesLockError] = useState('');
  const [savingInhouseStatusTrack, setSavingInhouseStatusTrack] = useState<InhouseStatusTrack | null>(null);
  const [inhouseStatusSaveError, setInhouseStatusSaveError] = useState('');
  const [inhouseStatusAlert, setInhouseStatusAlert] = useState<string | null>(null);
  const [inhouseMenuAnchor, setInhouseMenuAnchor] = useState<{
    track: InhouseStatusTrack;
    el: HTMLElement;
  } | null>(null);
  const [inboundStageDraft, setInboundStageDraft] = useState<InboundAssetProcessingStage | null>(null);
  const [inboundStageAlert, setInboundStageAlert] = useState<string | null>(null);
  const [inboundMenuAnchor, setInboundMenuAnchor] = useState<HTMLElement | null>(null);
  const [savingInboundProcessingStatus, setSavingInboundProcessingStatus] = useState(false);
  const inhouseServicesRef = useRef<HTMLDivElement | null>(null);
  const inboundProcessingStatusRef = useRef<HTMLDivElement | null>(null);
  const saveInventoryDetailRequestRef = useRef(0);
  const summaryTableDirtyRef = useRef(false);
  const csvImportConflictActiveRef = useRef(false);
  const deviceEntriesRef = useRef(deviceEntries);
  const simpleSummaryRowsRef = useRef(simpleSummaryRows);
  const summaryRowBaselinesRef = useRef<Record<string, string>>({});
  const summaryRowDeletedKeysRef = useRef<Set<string>>(new Set());
  const [certificates, setCertificates] = useState<Array<{ name: string; url?: string; path?: string | null }>>(() => {
    const fromPayload = Array.isArray(inventoryDetail.certificates) ? inventoryDetail.certificates : [];
    return normalizeCertificateItems(fromPayload);
  });
  const [isSavingInventoryDetail, setIsSavingInventoryDetail] = useState(false);
  const [inventorySaveError, setInventorySaveError] = useState('');
  const [inventorySaveOk, setInventorySaveOk] = useState('');
  const [summaryTableDirty, setSummaryTableDirty] = useState(false);
  useEffect(() => {
    summaryTableDirtyRef.current = summaryTableDirty;
  }, [summaryTableDirty]);
  useEffect(() => {
    deviceEntriesRef.current = deviceEntries;
  }, [deviceEntries]);
  useEffect(() => {
    simpleSummaryRowsRef.current = simpleSummaryRows;
  }, [simpleSummaryRows]);
  const [printingSummaryStickers, setPrintingSummaryStickers] = useState(false);
  const [isUploadingCertificates, setIsUploadingCertificates] = useState(false);

  useEffect(() => {
    if (isEditingContact) return;
    setContactName(contactDisplay.name === '—' ? '' : contactDisplay.name);
    setContactEmail(contactDisplay.email === '—' ? '' : contactDisplay.email);
    setContactPhone(contactDisplay.phone === '—' ? '' : contactDisplay.phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company.id, order.id, contactDisplay.name, contactDisplay.email, contactDisplay.phone, isEditingContact]);

  const startEditContact = () => {
    setContactSaveError('');
    setContactName(contactDisplay.name === '—' ? '' : contactDisplay.name);
    setContactEmail(contactDisplay.email === '—' ? '' : contactDisplay.email);
    setContactPhone(contactDisplay.phone === '—' ? '' : contactDisplay.phone);
    setIsEditingContact(true);
  };

  const cancelEditContact = () => {
    setContactSaveError('');
    setIsEditingContact(false);
    setContactName(contactDisplay.name === '—' ? '' : contactDisplay.name);
    setContactEmail(contactDisplay.email === '—' ? '' : contactDisplay.email);
    setContactPhone(contactDisplay.phone === '—' ? '' : contactDisplay.phone);
  };

  const saveContact = async () => {
    if (!(await confirmAction(confirmUpdateRecord('contact details')))) return;
    setIsSavingContact(true);
    setContactSaveError('');
    const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: company.name,
        primary_contact_name: contactName.trim() || null,
        primary_email: contactEmail.trim() || null,
        primary_phone: contactPhone.trim() || null,
        activity_context_order_id: order.id,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setContactSaveError(json?.message || 'Unable to save contact.');
      setIsSavingContact(false);
      return;
    }
    const updated = json?.data ?? null;
    if (updated) {
      setContactOverride({
        name: String(updated?.primary_contact_name ?? '').trim() || '—',
        email: String(updated?.primary_email ?? '').trim() || '—',
        phone: String(updated?.primary_phone ?? '').trim() || '—',
      });
    }
    setIsSavingContact(false);
    setIsEditingContact(false);
  };
  const [editingSummaryRowKey, setEditingSummaryRowKey] = useState<string | null>(null);
  /** Marketplace summary row in inline PK edit mode (double-click); cleared after Save. */
  const [editingMarketplacePkRowKey, setEditingMarketplacePkRowKey] = useState<string | null>(null);
  const [summaryRowModalTarget, setSummaryRowModalTarget] = useState<{
    deviceId: string;
    summaryIdx: number;
  } | null>(null);
  const [summaryRowModalDraft, setSummaryRowModalDraft] = useState<SummaryFormState | null>(null);
  const [marketplaceAdjustmentTarget, setMarketplaceAdjustmentTarget] = useState<{
    deviceId: string;
    summaryIdx: number;
  } | null>(null);
  const [marketplaceAdjustmentDraft, setMarketplaceAdjustmentDraft] = useState<MarketplaceAdjustmentItem[]>([]);
  const [marketplaceAdjustmentCustomLabel, setMarketplaceAdjustmentCustomLabel] = useState('');
  const [unlistReasonModal, setUnlistReasonModal] = useState<{
    orderId: string;
    deviceLabel: string;
    reason: string;
    unlistedAt: string;
  } | null>(null);
  const [savingMarketplacePkRowKey, setSavingMarketplacePkRowKey] = useState<string | null>(null);
  const [marketplacePkSaveError, setMarketplacePkSaveError] = useState('');
  const [selectedMarketplaceMoveKeys, setSelectedMarketplaceMoveKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedMarketplacePushKeys, setSelectedMarketplacePushKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [movingMarketplaceRows, setMovingMarketplaceRows] = useState(false);
  const [pushingMarketplaceRows, setPushingMarketplaceRows] = useState(false);
  const [marketplacePkSavedFingerprint, setMarketplacePkSavedFingerprint] = useState('');
  const [isAddDataModalOpen, setIsAddDataModalOpen] = useState(false);
  const [addModalInventoryType, setAddModalInventoryType] = useState('');
  const [addModalInventoryCount, setAddModalInventoryCount] = useState('1');
  const [addModalSubOrderIdMode, setAddModalSubOrderIdMode] = useState<'auto' | 'manual'>('auto');
  const [editingSimpleRowId, setEditingSimpleRowId] = useState<string | null>(null);
  const [simpleRowDraft, setSimpleRowDraft] = useState<SimpleSummaryRow | null>(null);
  const summaryTableWrapRef = useRef<HTMLDivElement | null>(null);
  const summaryTableHScrollRef = useRef<HTMLDivElement | null>(null);
  const summaryTableScrollSnapshotRef = useRef({ left: 0, top: 0 });
  const [summaryTablePinnedScroll, setSummaryTablePinnedScroll] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const summaryEditFocusCellRef = useRef<HTMLTableCellElement | null>(null);

  const snapshotSummaryTableScroll = () => {
    const viewport = summaryTableWrapRef.current;
    if (!viewport) return;
    summaryTableScrollSnapshotRef.current = {
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
  };

  const restoreSummaryTableScroll = () => {
    const viewport = summaryTableWrapRef.current;
    if (!viewport) return;
    const { left, top } = summaryTableScrollSnapshotRef.current;
    viewport.scrollLeft = left;
    viewport.scrollTop = top;
    const bar = viewport
      .closest('.erp-summary-table-scroll-shell')
      ?.querySelector<HTMLElement>('.erp-summary-table-scroll-x');
    if (bar && !bar.classList.contains('is-hidden')) {
      bar.scrollLeft = left;
    }
  };

  const focusSummaryEditCell = () => {
    const cell = summaryEditFocusCellRef.current;
    if (!cell) return;
    const focusTarget = cell.querySelector<HTMLElement>(
      'input:not([type="checkbox"]), select, textarea, button:not([disabled])',
    );
    focusTarget?.focus({ preventScroll: true });
  };

  const pinSummaryTableScrollForEdit = () => {
    snapshotSummaryTableScroll();
    setSummaryTablePinnedScroll({ ...summaryTableScrollSnapshotRef.current });
    restoreSummaryTableScroll();
  };

  const beginSummaryRowInlineEdit = (rowKey: string, event: MouseEvent<HTMLTableRowElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.target;
    summaryEditFocusCellRef.current =
      target instanceof HTMLElement ? target.closest('td') : null;
    flushSync(() => {
      pinSummaryTableScrollForEdit();
      setEditingSummaryRowKey(rowKey);
    });
    restoreSummaryTableScroll();
  };

  const beginMarketplacePkRowInlineEdit = (rowKey: string, event: MouseEvent<HTMLTableRowElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.target;
    summaryEditFocusCellRef.current =
      target instanceof HTMLElement ? target.closest('td') : null;
    flushSync(() => {
      pinSummaryTableScrollForEdit();
      setEditingMarketplacePkRowKey(rowKey);
    });
    restoreSummaryTableScroll();
  };
  const certificateFileInputRef = useRef<HTMLInputElement | null>(null);
  const pickupPhotoFileInputRef = useRef<HTMLInputElement | null>(null);

  const simpleAutoWeightLbs = (row: Pick<SimpleSummaryRow, 'device_type' | 'count'>): string | null => {
    const profile = inventoryProfiles.get(String(row.device_type ?? '').trim().toLowerCase());
    if (!profile) return null;
    const count = positiveSimpleCount(String(row.count ?? ''));
    if (count == null) return null;
    return formatSimpleWeight(count * profile.weightLbs);
  };

  const withSimpleAutoWeight = (row: SimpleSummaryRow): SimpleSummaryRow => {
    const autoWeight = simpleAutoWeightLbs(row);
    return autoWeight == null ? row : { ...row, weight_lbs: autoWeight };
  };

  const autoWeightSimpleSummaryRows = (rows: SimpleSummaryRow[]): SimpleSummaryRow[] =>
    aggregateSimpleSummaryRows(rows).map(withSimpleAutoWeight);

  const [roughSummaryLines, setRoughSummaryLines] = useState<RoughSummaryLine[]>(() =>
    parseRoughSummaryLines(inventoryDetail as Record<string, unknown>),
  );
  const [summaryLockConfirmOpen, setSummaryLockConfirmOpen] = useState(false);
  const [clearTableConfirmOpen, setClearTableConfirmOpen] = useState(false);
  const [summaryPicturesModal, setSummaryPicturesModal] = useState<{
    deviceId: string;
    summaryIdx: number;
  } | null>(null);
  const [summaryDeleteConfirm, setSummaryDeleteConfirm] = useState<
    | { kind: 'detailed'; deviceId: string; summaryIdx: number }
    | { kind: 'simple'; rowId: string }
    | null
  >(null);
  const [csvImportError, setCsvImportError] = useState<string | null>(null);
  const [csvImportConflict, setCsvImportConflict] = useState<{
    format: SummaryCsvImportFormat;
    rows: SummaryCsvImportRow[];
    conflictingOrderIds: string[];
  } | null>(null);
  useEffect(() => {
    csvImportConflictActiveRef.current = csvImportConflict !== null;
  }, [csvImportConflict]);
  const [isSavingSummaryLock, setIsSavingSummaryLock] = useState(false);
  const [roughLockConfirmOpen, setRoughLockConfirmOpen] = useState(false);
  const [inboundCompleteConfirmOpen, setInboundCompleteConfirmOpen] = useState(false);
  const [roughRequiredForSortingOpen, setRoughRequiredForSortingOpen] = useState(false);
  const [isSavingRoughLock, setIsSavingRoughLock] = useState(false);
  const [isSavingRoughTable, setIsSavingRoughTable] = useState(false);
  const [roughLockError, setRoughLockError] = useState('');
  const [roughTableDirty, setRoughTableDirty] = useState(false);
  const [summaryLockError, setSummaryLockError] = useState('');
  const [summaryTableSaveError, setSummaryTableSaveError] = useState('');

  useEffect(() => {
    setOrderTableUnsaved({
      summary: summaryTableDirty,
      rough: roughTableDirty,
      orderId: order.id,
      sourceOrderId: String(order.source_order_id ?? '').trim() || null,
      companyId: company.id ?? null,
    });
    return () => setOrderTableUnsaved({ summary: false, rough: false, orderId: null, sourceOrderId: null, companyId: null });
  }, [summaryTableDirty, roughTableDirty, order.id, order.source_order_id, company.id, setOrderTableUnsaved]);

  const handleBack = () => guardNavigation(onBack, 'back');

  const handleDownloadCsvTemplate = () => {
    const sampleLine = [
      'Laptop',
      '1',
      String(order.source_order_id ?? ''),
      '',
      '5DD33UP#ABA',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'No',
      '',
      '',
      'No',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ];
    const csv = `${SUMMARY_CSV_ERP_HEADERS.join(',')}\n${sampleLine.join(',')}\n`;
    downloadSummaryCsv(csv, 'inventory_summary_template.csv');
  };

  const handleExportSummaryCsv = () => {
    try {
      const csv = deviceEntriesToErpCsv(deviceEntries);
      const orderId = String(order.source_order_id ?? 'order').trim() || 'order';
      downloadSummaryCsv(csv, `inventory_summary_${orderId}.csv`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to export CSV.';
      setInventorySaveError(message);
    }
  };

  const csvImportRowToSummaryState = (row: SummaryCsvImportRow): SummaryFormState => ({
    created_at: '',
    order_id: row.order_id,
    location: row.location,
    part_number: row.part_number,
    device_type: row.device_type,
    serial_number: row.serial_number,
    model_type: row.model_type,
    processor: row.processor,
    gpu: row.gpu,
    ram: row.ram,
    storage: row.storage,
    os: row.os,
    battery_health: row.battery_health,
    display: row.display,
    touch: row.touch || 'No',
    cosmetic_condition_grade: row.cosmetic_condition_grade,
    notes: row.notes,
    data_wipe_enabled: row.data_wipe_enabled,
    data_wipe_calendar: row.data_wipe_calendar,
    erasure_method_1: row.erasure_method_1,
    erasure_result_1: row.erasure_result_1,
    hdd_model: row.hdd_model,
    hdd_serial_number: row.hdd_serial_number,
    secondary_hdd_model: row.secondary_hdd_model,
    secondary_hdd_serial_number: row.secondary_hdd_serial_number,
    cmos_test_result: row.cmos_test_result,
    speaker_test_result: row.speaker_test_result,
    lcd_test_result: row.lcd_test_result,
    keyboard_test_result: row.keyboard_test_result,
    touchpad_test_result: row.touchpad_test_result,
    wifi_test_result: row.wifi_test_result,
    battery_test_result: row.battery_test_result,
    webcam_test_result: row.webcam_test_result,
    next_step: row.next_step,
  });

  const collectExistingSummaryOrderIds = (): string[] => {
    const ids: string[] = [];
    for (const entry of deviceEntriesRef.current) {
      for (const summary of entry.summaries) {
        const id = String(summary.order_id ?? '').trim();
        if (id) ids.push(id);
      }
    }
    for (const row of simpleSummaryRowsRef.current) {
      const id = String(row.order_number ?? '').trim();
      if (id) ids.push(id);
    }
    return ids;
  };

  const csvImportOnReplace = (existing: SummaryFormState, imported: SummaryFormState): SummaryFormState =>
    preserveSummaryWorkflowOnCsvReplace(existing, imported);

  const normalizeDeviceEntriesAfterCsvImport = (entries: InventoryDeviceEntry[]): InventoryDeviceEntry[] =>
    entries.map((entry) => ({
      ...entry,
      inventory_number: String(Math.max(1, entry.summaries.length)),
    }));

  const applyCsvImport = (
    format: SummaryCsvImportFormat,
    rows: SummaryCsvImportRow[],
    strategy: CsvImportConflictStrategy,
    conflictingOrderIds: string[],
  ) => {
    summaryTableDirtyRef.current = true;
    csvImportConflictActiveRef.current = false;
    setEditingSimpleRowId(null);
    setSimpleRowDraft(null);
    setSimpleSummaryRows([]);
    setDeviceEntries((prev) =>
      normalizeDeviceEntriesAfterCsvImport(
        mergeCsvImportIntoDeviceEntries(prev, rows, strategy, csvImportRowToSummaryState, {
          sortSummaries: sortSummariesBySubOrderId,
          onReplace: csvImportOnReplace,
        }),
      ),
    );
    setSummaryTableDirty(true);

    const formatLabel = format === 'aiken' ? 'Aiken report' : 'ERP template';
    const { replacedOrMerged, appended, skipped } = summarizeCsvImportApply(
      rows,
      conflictingOrderIds,
      strategy,
    );
    let detail = `appended ${appended} row(s)`;
    if (replacedOrMerged > 0) {
      if (strategy === 'fill-empty-merge-notes') {
        detail = `filled empty fields and merged notes on ${replacedOrMerged} row(s), appended ${appended} row(s)`;
      } else if (strategy === 'merge-notes') {
        detail = `overwrote fields and merged notes on ${replacedOrMerged} row(s), appended ${appended} row(s)`;
      } else {
        detail = `overwrote all fields on ${replacedOrMerged} row(s), appended ${appended} row(s)`;
      }
    }
    if (skipped > 0) {
      detail = `appended ${appended} row(s), skipped ${skipped} duplicate order ID(s)`;
    }
    setInventorySaveOk(
      `Imported ${rows.length} row(s) from ${formatLabel} CSV (${detail}). Review and click Save Table or Save Changes. Rows added by other users will be kept when you save.`,
    );
    setIsAddDataModalOpen(false);
    setCsvImportConflict(null);
  };

  const handleCsvUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setInventorySaveError('');
    setInventorySaveOk('');
    setCsvImportError(null);
    try {
      const text = await file.text();
      const { format, rows } = parseSummaryCsvImport(text, String(order.source_order_id ?? ''));
      const existingOrderIds = collectExistingSummaryOrderIds();
      const conflictingOrderIds = collectCsvImportConflicts(existingOrderIds, rows);
      const hasExistingTable =
        deviceEntriesRef.current.length > 0 || simpleSummaryRowsRef.current.length > 0;

      if (hasExistingTable && conflictingOrderIds.length > 0) {
        csvImportConflictActiveRef.current = true;
        setCsvImportConflict({ format, rows, conflictingOrderIds });
        return;
      }

      applyCsvImport(format, rows, 'skip', conflictingOrderIds);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to import CSV.';
      setCsvImportError(message);
    }
  };

  const confirmCsvImport = (strategy: CsvImportConflictStrategy) => {
    if (!csvImportConflict) return;
    applyCsvImport(
      csvImportConflict.format,
      csvImportConflict.rows,
      strategy,
      csvImportConflict.conflictingOrderIds,
    );
  };
  const reportSerializationTableSaveError = (message: string) => {
    setInventorySaveOk('');
    setInventorySaveError('');
    setSummaryTableSaveError(message);
  };

  const reportGeneralSaveError = (message: string) => {
    setInventorySaveOk('');
    if (isSerializationTableSaveMessage(message)) {
      reportSerializationTableSaveError(message);
      return;
    }
    setSummaryTableSaveError('');
    setInventorySaveError(message);
  };

  const patchDeviceSummary = (deviceId: string, summaryIndex: number, patch: Partial<SummaryFormState>) => {
    if (!isMarketplaceView) {
      setSummaryTableDirty(true);
      setSummaryTableSaveError('');
    }
    setDeviceEntries((prev) =>
      prev.map((entry) =>
        entry.id === deviceId
          ? {
              ...entry,
              summaries: entry.summaries.map((summary, idx) =>
                idx === summaryIndex
                  ? {
                      ...summary,
                      ...patch,
                    }
                  : summary,
              ),
            }
          : entry,
      ),
    );
  };
  const removeSummaryRow = (deviceId: string, summaryIndex: number) => {
    setSummaryTableDirty(true);
    const targetEntry = deviceEntriesRef.current.find((entry) => entry.id === deviceId);
    const removedSummary = targetEntry?.summaries[summaryIndex];
    if (removedSummary) {
      const key = summaryRowMergeKey(removedSummary as Record<string, unknown>, summaryIndex);
      if (key) summaryRowDeletedKeysRef.current.add(key);
    }
    setDeviceEntries((prev) => {
      const next = prev
        .map((entry) => {
          if (entry.id !== deviceId) return entry;
          const summaries = entry.summaries.filter((_, idx) => idx !== summaryIndex);
          return {
            ...entry,
            summaries,
            inventory_number: String(summaries.length),
          };
        })
        .filter((entry) => entry.summaries.length > 0);
      return next;
    });
  };

  const confirmRemoveSummaryRow = () => {
    if (!summaryDeleteConfirm) return;
    if (summaryDeleteConfirm.kind === 'detailed') {
      removeSummaryRow(summaryDeleteConfirm.deviceId, summaryDeleteConfirm.summaryIdx);
    } else {
      removeSimpleSummaryRow(summaryDeleteConfirm.rowId);
    }
    setSummaryDeleteConfirm(null);
  };

  const duplicateSummaryRow = (deviceId: string, summaryIndex: number) => {
    setSummaryTableDirty(true);
    const src = String(order.source_order_id ?? '');
    let newRowKey: string | null = null;
    setDeviceEntries((prev) =>
      prev.map((entry) => {
        if (entry.id !== deviceId) return entry;
        const source = entry.summaries[summaryIndex];
        if (!source) return entry;

        const newOrderId = joinSummaryOrderId(
          src,
          String(nextAutoSubOrderSuffix(prev, simpleSummaryRowsRef.current)),
        );
        const duplicated = makeSummaryState(
          { ...source, order_id: newOrderId, serial_number: '' },
          src,
          source.device_type || entry.inventory_type,
        );
        const summaries = sortSummariesBySubOrderId([...entry.summaries, duplicated]);
        const newIdx = summaries.findIndex((row) => row.order_id === newOrderId);
        newRowKey = newIdx >= 0 ? `${entry.id}-${newIdx}` : null;

        return {
          ...entry,
          summaries,
          inventory_number: String(summaries.length),
        };
      }),
    );
    if (newRowKey) {
      queueMicrotask(() => setEditingSummaryRowKey(newRowKey));
    }
  };

  /** Appends one blank line to the last device group (full table). */
  const addEmptyDetailedSummaryRow = () => {
    setSummaryTableDirty(true);
    const src = String(order.source_order_id ?? '');
    const blankOrderId = joinSummaryOrderId(src, '');
    const fallbackType = deviceTypeOptions[0] ?? '';
    let newRowKey: string | null = null;
    setDeviceEntries((prev) => {
      if (prev.length === 0) {
        const id = `device-${Date.now()}`;
        newRowKey = `${id}-0`;
        return [
          {
            id,
            inventory_type: fallbackType,
            inventory_number: '1',
            summaries: [
              makeSummaryState(
                { order_id: blankOrderId, device_type: fallbackType },
                src,
                fallbackType,
              ),
            ],
          },
        ];
      }
      const next = [...prev];
      const lastIdx = next.length - 1;
      const entry = next[lastIdx]!;
      const invType = entry.inventory_type || fallbackType;
      const newSummary = makeSummaryState(
        { order_id: blankOrderId, device_type: invType },
        src,
        invType,
      );
      const summaries = [...entry.summaries, newSummary];
      next[lastIdx] = {
        ...entry,
        summaries,
        inventory_number: String(Math.max(1, summaries.length)),
      };
      newRowKey = `${entry.id}-${summaries.length - 1}`;
      return next;
    });
    if (newRowKey) {
      queueMicrotask(() => setEditingSummaryRowKey(newRowKey));
    }
  };

  /** Appends one blank short-summary row (same Order # pattern as full table). */
  const addEmptySimpleSummaryRow = () => {
    setSummaryTableDirty(true);
    const src = String(order.source_order_id ?? '');
    const newId = `simple-${Date.now()}`;
    const row: SimpleSummaryRow = {
      id: newId,
      order_number: joinSummaryOrderId(src, ''),
      device_type: '',
      count: '1',
      weight_lbs: '',
    };
    setSimpleSummaryRows((prev) => [...prev, row]);
    setEditingSimpleRowId(newId);
    setSimpleRowDraft({ ...row });
  };

  const addEmptySummaryTableRow = () => {
    if (simpleSummaryRows.length > 0) {
      addEmptySimpleSummaryRow();
    } else {
      addEmptyDetailedSummaryRow();
    }
  };

  const confirmClearSummaryTable = () => {
    setClearTableConfirmOpen(false);
    summaryTableDirtyRef.current = true;
    for (const entry of deviceEntriesRef.current) {
      entry.summaries.forEach((summary, summaryIdx) => {
        const key = summaryRowMergeKey(summary as Record<string, unknown>, summaryIdx);
        if (key) summaryRowDeletedKeysRef.current.add(key);
      });
    }
    for (const row of simpleSummaryRowsRef.current) {
      const key = simpleSummaryRowKey(row);
      if (key !== '|') summaryRowDeletedKeysRef.current.add(key);
    }
    summaryRowBaselinesRef.current = {};
    setSummaryTableDirty(true);
    setDeviceEntries([]);
    setSimpleSummaryRows([]);
    setEditingSimpleRowId(null);
    setSimpleRowDraft(null);
    setEditingSummaryRowKey(null);
  };

  const isSimpleInventoryView = simpleSummaryRows.length > 0;
  useEffect(() => {
    if (editingSimpleRowId || simpleSummaryRows.length === 0) return;
    const normalized = autoWeightSimpleSummaryRows(simpleSummaryRows);
    if (!simpleSummaryRowsEqual(simpleSummaryRows, normalized)) {
      setSimpleSummaryRows(normalized);
    }
  }, [editingSimpleRowId, simpleSummaryRows, inventoryProfiles]);

  const summaryRows = useMemo(() => {
    if (isSimpleInventoryView) return [];
    return deviceEntries.flatMap((entry) => {
      const m = Math.max(1, entry.summaries.length);
      const qtyPerRow = quantityPerSummaryRow(entry.inventory_number, m);
      return entry.summaries.map((summary, summaryIdx) => ({
        key: `${entry.id}-${summaryIdx}`,
        deviceId: entry.id,
        summaryIdx,
        inventoryType: resolveInventoryTypeForRow(entry.inventory_type, summary.device_type),
        quantityForRow: qtyPerRow,
        summary,
      }));
    });
  }, [deviceEntries, isSimpleInventoryView]);

  const [visibleSummaryColumns, setVisibleSummaryColumns] = useState<Set<SummaryColumnId>>(() =>
    new Set(loadVisibleSummaryColumns()),
  );
  const [summarySortStack, setSummarySortStack] = useState<SummarySortEntry[]>([]);
  const [summaryTableSearch, setSummaryTableSearch] = useState('');

  useEffect(() => {
    setSummaryTableSearch('');
  }, [order.id]);

  const isSummaryColumnVisible = (id: SummaryColumnId) => visibleSummaryColumns.has(id);

  const handleSummaryColumnVisibilityChange = (next: Set<SummaryColumnId>) => {
    setVisibleSummaryColumns(next);
    saveVisibleSummaryColumns([...next]);
  };

  const handleSummarySortClick = (columnId: SummaryColumnId, shiftKey: boolean) => {
    setSummarySortStack((prev) => nextSummarySortStack(prev, columnId, shiftKey));
  };

  const displayedSummaryRows = useMemo(
    () => sortSummaryRows(summaryRows, summarySortStack),
    [summaryRows, summarySortStack],
  );

  const marketplaceMoveEligibleRows = useMemo(
    () =>
      marketplacePendingStage
        ? displayedSummaryRows.filter((row) =>
            marketplaceRowCanMoveToProcessed(
              row.summary as Record<string, unknown>,
              marketplaceRowExclusionContext(row),
            ),
          )
        : [],
    [displayedSummaryRows, marketplacePendingStage, marketplaceRowExclusionContext],
  );

  // Marketplace views only show rows that were actually pushed (or already processed/sold);
  // rows never pushed from the serialization table stay hidden here.
  const summaryRowsForTable = useMemo(() => {
    let rows = displayedSummaryRows;
    if (isMarketplaceView) {
      rows = rows.filter((row) => {
        const s = row.summary as Record<string, unknown>;
        return (
          marketplaceRowIsPushed(s) ||
          marketplaceRowIsProcessed(s) ||
          String(s.marketplace_listing_status ?? '').trim() !== ''
        );
      });
    }
    const query = summaryTableSearch.trim();
    if (query) {
      rows = rows.filter((row) => summaryRowMatchesSearch(row, query));
    }
    return rows;
  }, [displayedSummaryRows, isMarketplaceView, summaryTableSearch]);

  const summaryTableSearchActive = summaryTableSearch.trim().length > 0;

  const marketplaceAdjustmentColumns = useMemo(() => {
    if (!marketplacePendingStage) return [];
    const columns = new Map<string, { id: string; label: string }>();
    for (const row of summaryRowsForTable) {
      for (const item of normalizeMarketplaceAdjustments(row.summary.marketplace_adjustments)) {
        if (item.enabled || item.value.trim() !== '') {
          columns.set(item.id, { id: item.id, label: item.label });
        }
      }
    }
    return [...columns.values()];
  }, [marketplacePendingStage, summaryRowsForTable]);

  const marketplaceAdjustmentHostColumn = (column: { id: string; label: string }): SummaryColumnId | 'custom' => {
    const normalized = (value: string) =>
      value
        .trim()
        .replace(/^market\s+place\s+/i, '')
        .replace(/^custom-/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '');
    const key = normalized(column.label) || normalized(column.id);
    const map: Record<string, SummaryColumnId> = {
      type: 'type',
      devicetype: 'type',
      orderid: 'order_id',
      location: 'location',
      part: 'part_number',
      partnumber: 'part_number',
      serial: 'serial_number',
      serialnumber: 'serial_number',
      model: 'model_type',
      modeltype: 'model_type',
      processor: 'processor',
      cpu: 'processor',
      gpu: 'gpu',
      ram: 'ram',
      memory: 'ram',
      storage: 'storage',
      ssd: 'storage',
      os: 'os',
      operatingsystem: 'os',
      battery: 'battery_health',
      batteryhealth: 'battery_health',
      display: 'display',
      touch: 'touch',
      grade: 'cosmetic_condition_grade',
      cosmeticconditiongrade: 'cosmetic_condition_grade',
      datawipe: 'data_wipe_enabled',
      wipedate: 'data_wipe_calendar',
      hddmodel: 'hdd_model',
      hddserial: 'hdd_serial_number',
      hddserialnumber: 'hdd_serial_number',
      secondaryhddmodel: 'secondary_hdd_model',
      secondaryhddserial: 'secondary_hdd_serial_number',
      secondaryhddserialnumber: 'secondary_hdd_serial_number',
      nextstep: 'next_step',
      notes: 'notes',
    };
    const matched = map[key];
    if (matched && isSummaryColumnVisible(matched)) return matched;
    return 'custom';
  };

  const marketplaceAdjustmentColumnsAfter = (columnId: string) =>
    marketplaceAdjustmentColumns.filter((column) => marketplaceAdjustmentHostColumn(column) === columnId);

  const marketplaceCustomAdjustmentColumns = marketplaceAdjustmentColumns.filter(
    (column) => marketplaceAdjustmentHostColumn(column) === 'custom',
  );

  const renderMarketplaceAdjustmentHeaders = (columns: Array<{ id: string; label: string }>) =>
    columns.map((column) => (
      <Fragment key={column.id}>
        <Th className="erp-marketplace-adjustment-col min-w-[9rem]">
          {column.label}
        </Th>
      </Fragment>
    ));

  const selectedMarketplaceMoveCount = useMemo(
    () =>
      marketplaceMoveEligibleRows.filter((row) => selectedMarketplaceMoveKeys.has(row.key)).length,
    [marketplaceMoveEligibleRows, selectedMarketplaceMoveKeys],
  );

  const orderMarketplaceDetailRows = useMemo((): OrderDetailRow[] => {
    const o = order as ErpOrder & { detail_rows?: OrderDetailRow[]; detailRows?: OrderDetailRow[] };
    const raw = o.detail_rows ?? o.detailRows;
    return Array.isArray(raw) ? raw : [];
  }, [order]);

  const summaryTableArrowScrollEnabled =
    displayedSummaryRows.length > 0 || simpleSummaryRows.length > 0;
  const summaryStickerOrderIds = useMemo(
    () => collectSummaryStickerOrderIds(deviceEntries, simpleSummaryRows),
    [deviceEntries, simpleSummaryRows],
  );
  const canPrintSummaryStickers = summaryStickerOrderIds.length > 0;
  const summaryTableArrowScroll = useArrowKeyScrollContainer(
    summaryTableWrapRef,
    summaryTableArrowScrollEnabled,
    summaryTableHScrollRef,
  );
  const summaryTableArrowScrollClassName = summaryTableArrowScrollEnabled
    ? summaryTableArrowScroll.scrollContainerClassName
    : '';

  const summaryRowModalMarketplaceCells = useMemo(() => {
    if (!isMarketplaceView || !summaryRowModalTarget || !summaryRowModalDraft) return null;
    const rowIndex = displayedSummaryRows.findIndex(
      (row) =>
        row.deviceId === summaryRowModalTarget.deviceId &&
        row.summaryIdx === summaryRowModalTarget.summaryIdx,
    );
    return resolveMarketplaceSummaryCells(
      orderMarketplaceDetailRows,
      summaryRowModalDraft,
      rowIndex >= 0 ? rowIndex : 0,
      crm.marketplacePkStatusNames,
    );
  }, [
    isMarketplaceView,
    summaryRowModalTarget,
    summaryRowModalDraft,
    displayedSummaryRows,
    orderMarketplaceDetailRows,
    crm.marketplacePkStatusNames,
  ]);

  const openSummaryRowModal = (deviceId: string, summaryIdx: number) => {
    const summary = deviceEntries.find((entry) => entry.id === deviceId)?.summaries[summaryIdx];
    if (!summary) return;
    const rowIndex = displayedSummaryRows.findIndex(
      (row) => row.deviceId === deviceId && row.summaryIdx === summaryIdx,
    );
    const marketplaceCells = isMarketplaceView
      ? resolveMarketplaceSummaryCells(
          orderMarketplaceDetailRows,
          summary,
          rowIndex >= 0 ? rowIndex : 0,
        )
      : null;
    setSummaryRowModalTarget({ deviceId, summaryIdx });
    setSummaryRowModalDraft({
      ...summary,
      pk_status: normalizeMarketplacePkStatus(
        String(summary.pk_status ?? '').trim() ||
          (marketplaceCells && marketplaceCells.pkStatus !== '—' ? marketplaceCells.pkStatus : ''),
        crm.marketplacePkStatusNames,
      ),
      pk_date: marketplacePendingStage
        ? marketplacePkDateOrToday(summary.pk_date)
        : String(summary.pk_date ?? '').trim(),
      asin:
        String(summary.asin ?? '').trim() ||
        (marketplaceCells && marketplaceCells.asin !== '—' ? marketplaceCells.asin : ''),
      pk_team_notes:
        String(summary.pk_team_notes ?? '').trim() ||
        (marketplaceCells && marketplaceCells.pkTeamNotes !== '—' ? marketplaceCells.pkTeamNotes : ''),
    });
    setMarketplacePkSaveError('');
  };

  const closeSummaryRowModal = () => {
    setSummaryRowModalTarget(null);
    setSummaryRowModalDraft(null);
  };

  const patchSummaryRowModalDraft = (patch: Partial<SummaryFormState>) => {
    setSummaryRowModalDraft((draft) => (draft ? { ...draft, ...patch } : draft));
  };

  const openMarketplaceAdjustmentModal = (deviceId: string, summaryIdx: number) => {
    const summary = deviceEntries.find((entry) => entry.id === deviceId)?.summaries[summaryIdx];
    if (!summary) return;
    setMarketplaceAdjustmentTarget({ deviceId, summaryIdx });
    setMarketplaceAdjustmentDraft(marketplaceAdjustmentsForEditing(summary.marketplace_adjustments));
    setMarketplaceAdjustmentCustomLabel('');
    setMarketplacePkSaveError('');
  };

  const closeMarketplaceAdjustmentModal = () => {
    setMarketplaceAdjustmentTarget(null);
    setMarketplaceAdjustmentDraft([]);
    setMarketplaceAdjustmentCustomLabel('');
  };

  const patchMarketplaceAdjustmentDraft = (id: string, patch: Partial<MarketplaceAdjustmentItem>) => {
    setMarketplaceAdjustmentDraft((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addMarketplaceAdjustmentCustomColumn = () => {
    const rawLabel = marketplaceAdjustmentCustomLabel.trim();
    const label = marketplaceAdjustmentDisplayLabel(rawLabel);
    if (!label) return;
    const id = marketplaceAdjustmentColumnKey(rawLabel);
    setMarketplaceAdjustmentDraft((items) => {
      if (items.some((item) => item.id === id || item.label.toLowerCase() === label.toLowerCase())) {
        return items;
      }
      return [...items, { id, label, value: '', enabled: true, custom: true }];
    });
    setMarketplaceAdjustmentCustomLabel('');
  };

  const saveMarketplaceAdjustmentModal = () => {
    if (!marketplaceAdjustmentTarget) return;
    patchDeviceSummary(marketplaceAdjustmentTarget.deviceId, marketplaceAdjustmentTarget.summaryIdx, {
      marketplace_adjustments: normalizeMarketplaceAdjustments(marketplaceAdjustmentDraft),
    });
    closeMarketplaceAdjustmentModal();
  };

  const patchMarketplaceAdjustmentValue = (
    deviceId: string,
    summaryIdx: number,
    summary: SummaryFormState,
    column: { id: string; label: string },
    value: string,
  ) => {
    const items = marketplaceAdjustmentsForEditing(summary.marketplace_adjustments);
    const found = items.some((item) => item.id === column.id);
    const next = found
      ? items.map((item) =>
          item.id === column.id ? { ...item, value, enabled: true } : item,
        )
      : [...items, { id: column.id, label: column.label, value, enabled: true, custom: true }];
    patchDeviceSummary(deviceId, summaryIdx, {
      marketplace_adjustments: normalizeMarketplaceAdjustments(next),
    });
  };

  const marketplacePkTableRows = useMemo(
    () =>
      deviceEntries.flatMap((entry) =>
        entry.summaries.map((summary, summaryIdx) => ({
          deviceId: entry.id,
          summaryIdx,
          summary,
        })),
      ),
    [deviceEntries],
  );

  const marketplacePkRowsForPersist = useMemo(() => {
    if (!summaryRowModalTarget || !summaryRowModalDraft) {
      return marketplacePkTableRows;
    }
    return marketplacePkTableRows.map((row) =>
      row.deviceId === summaryRowModalTarget.deviceId && row.summaryIdx === summaryRowModalTarget.summaryIdx
        ? {
            ...row,
            summary: {
              ...row.summary,
              ...marketplacePkValuesFromSummary(summaryRowModalDraft),
            },
          }
        : row,
    );
  }, [marketplacePkTableRows, summaryRowModalTarget, summaryRowModalDraft]);

  const marketplacePkDirty = useMemo(() => {
    if (!isMarketplaceView || !canEditMarketplacePkFields) return false;
    return marketplacePkFingerprint(marketplacePkRowsForPersist) !== marketplacePkSavedFingerprint;
  }, [
    isMarketplaceView,
    canEditMarketplacePkFields,
    marketplacePkRowsForPersist,
    marketplacePkSavedFingerprint,
  ]);

  const refreshMarketplacePkSavedFingerprint = (entries: InventoryDeviceEntry[]) => {
    setMarketplacePkSavedFingerprint(
      marketplacePkFingerprint(
        entries.flatMap((entry) =>
          entry.summaries.map((summary, summaryIdx) => ({
            deviceId: entry.id,
            summaryIdx,
            summary,
          })),
        ),
      ),
    );
  };

  const applyMarketplaceRowModalToTable = () => {
    if (!summaryRowModalTarget || !summaryRowModalDraft) return;
    patchDeviceSummary(
      summaryRowModalTarget.deviceId,
      summaryRowModalTarget.summaryIdx,
      marketplacePkValuesFromSummary(summaryRowModalDraft),
    );
    closeSummaryRowModal();
  };

  const saveSummaryRowModal = () => {
    if (!summaryRowModalTarget || !summaryRowModalDraft) return;
    if (isMarketplaceView && canEditMarketplacePkFields) {
      applyMarketplaceRowModalToTable();
      return;
    }
    patchDeviceSummary(summaryRowModalTarget.deviceId, summaryRowModalTarget.summaryIdx, summaryRowModalDraft);
    setEditingSummaryRowKey(null);
    closeSummaryRowModal();
  };

  const saveMarketplacePkFields = async (
    deviceId: string,
    summaryIdx: number,
    draft: Pick<SummaryFormState, 'pk_status' | 'pk_date' | 'asin' | 'pk_team_notes'> &
      Partial<SummaryFormState>,
    options?: {
      closeModal?: boolean;
      reloadFromResponse?: boolean;
      refreshFingerprint?: boolean;
      keepSavingState?: boolean;
      skipConfirm?: boolean;
    },
  ) => {
    if (!canEditMarketplacePkFields) return;
    if (
      !options?.skipConfirm &&
      !(await confirmAction(confirmUpdateRecord('marketplace row fields')))
    ) {
      return;
    }
    const rowKey = `${deviceId}-${summaryIdx}`;
    if (!options?.keepSavingState) {
      setSavingMarketplacePkRowKey(rowKey);
    }
    setMarketplacePkSaveError('');
    const pkPatch = marketplacePkValuesFromSummary(draft);
    if (marketplacePendingStage && !pkPatch.pk_date) {
      pkPatch.pk_date = marketplacePkDateOrToday('');
    }
    patchDeviceSummary(deviceId, summaryIdx, pkPatch);
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}/marketplace-summary-row`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          serial_number: draft.serial_number,
          order_id: draft.order_id,
          ...pkPatch,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save marketplace fields.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json && options?.reloadFromResponse !== false) {
        const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
        const sid = String(order.source_order_id ?? '');
        const entries = buildDeviceEntriesFromDetail(savedDetail, sid, simpleSummaryRows);
        setDeviceEntries(entries);
        if (options?.refreshFingerprint !== false) {
          refreshMarketplacePkSavedFingerprint(entries);
        }
      } else if (options?.refreshFingerprint !== false) {
        refreshMarketplacePkSavedFingerprint(deviceEntries);
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        const apiData =
          json?.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : undefined;
        onInventoryDetailSaved(order.id, patch, apiData);
      }
      if (options?.closeModal !== false) {
        closeSummaryRowModal();
      }
    } catch (err) {
      setMarketplacePkSaveError(err instanceof Error ? err.message : 'Unable to save marketplace fields.');
      throw err;
    } finally {
      if (!options?.keepSavingState) {
        setSavingMarketplacePkRowKey(null);
      }
    }
  };

  const saveAllMarketplacePkChanges = async () => {
    if (!canEditMarketplacePkFields) return;
    const toSave = findMarketplacePkRowsToPersist(
      marketplacePkRowsForPersist,
      marketplacePkSavedFingerprint,
    );
    if (summaryRowModalTarget && summaryRowModalDraft) {
      applyMarketplaceRowModalToTable();
    }
    if (toSave.length === 0) {
      setEditingMarketplacePkRowKey(null);
      return;
    }
    if (
      !(await confirmAction(
        confirmUpdateRecord(
          toSave.length === 1 ? 'marketplace row fields' : `${toSave.length} marketplace rows`,
        ),
      ))
    ) {
      return;
    }
    setSavingMarketplacePkRowKey('__batch__');
    setMarketplacePkSaveError('');
    try {
      for (let i = 0; i < toSave.length; i += 1) {
        const row = toSave[i]!;
        const isLast = i === toSave.length - 1;
        await saveMarketplacePkFields(row.deviceId, row.summaryIdx, row.summary, {
          closeModal: false,
          reloadFromResponse: isLast,
          refreshFingerprint: isLast,
          keepSavingState: true,
          skipConfirm: true,
        });
      }
      setEditingMarketplacePkRowKey(null);
    } catch {
      // saveMarketplacePkFields sets marketplacePkSaveError
    } finally {
      setSavingMarketplacePkRowKey(null);
    }
  };

  const toggleMarketplaceMoveRow = (key: string, checked: boolean) => {
    setSelectedMarketplaceMoveKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleAllMarketplaceMoveRows = (checked: boolean) => {
    if (checked) {
      setSelectedMarketplaceMoveKeys(new Set(marketplaceMoveEligibleRows.map((row) => row.key)));
      return;
    }
    setSelectedMarketplaceMoveKeys(new Set());
  };

  const moveSelectedMarketplaceRowsToProcessed = async () => {
    if (!canEditMarketplacePkFields || !marketplacePendingStage) return;
    const selected = displayedSummaryRows.filter(
      (row) =>
        selectedMarketplaceMoveKeys.has(row.key) &&
        marketplaceRowCanMoveToProcessed(
          row.summary as Record<string, unknown>,
          marketplaceRowExclusionContext(row),
        ),
    );
    if (!selected.length) return;
    if (
      !(await confirmAction(
        confirmUpdateRecord(
          selected.length === 1 ? 'this row to Processed' : `${selected.length} rows to Processed`,
        ),
      ))
    ) {
      return;
    }
    setMovingMarketplaceRows(true);
    setMarketplacePkSaveError('');
    try {
      let lastPatch: OrderSavedPatch | null = null;
      let lastData: Record<string, unknown> | undefined;
      for (let i = 0; i < selected.length; i += 1) {
        const row = selected[i]!;
        const summary = row.summary;
        const result = await patchMarketplaceSummaryRow(order.id, {
          serial_number: String(summary.serial_number ?? ''),
          order_id: String(summary.order_id ?? ''),
          move_to_processed: true,
        });
        lastPatch = result.patch;
        lastData = result.data;
        const savedDetail = (result.patch.crm_payload_json?.inventory_detail ?? {}) as Record<
          string,
          unknown
        >;
        const sid = String(order.source_order_id ?? '');
        const entries = buildDeviceEntriesFromDetail(savedDetail, sid, simpleSummaryRows);
        setDeviceEntries(entries);
        if (i === selected.length - 1) {
          refreshMarketplacePkSavedFingerprint(entries);
        }
      }
      setSelectedMarketplaceMoveKeys(new Set());
      if (onInventoryDetailSaved && lastPatch && Object.keys(lastPatch).length > 0) {
        onInventoryDetailSaved(order.id, lastPatch, lastData);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to move rows to Processed.';
      if (/already on processed/i.test(message)) {
        for (const row of selected) {
          patchDeviceSummary(row.deviceId, row.summaryIdx, {
            marketplace_processed_at: row.summary.marketplace_processed_at || new Date().toISOString(),
            marketplace_shipment_date:
              row.summary.marketplace_shipment_date || todayIsoLocal(),
          });
        }
        setSelectedMarketplaceMoveKeys(new Set());
        setMarketplacePkSaveError('');
      } else {
        setMarketplacePkSaveError(message);
      }
    } finally {
      setMovingMarketplaceRows(false);
    }
  };

  const inventoryAnalysis = useMemo(
    () => computeTotalsAndUnknownRowsFromSummary(summaryRows, inventoryProfiles),
    [summaryRows, inventoryProfiles],
  );

  const settingsInventoryResolved = inventoryProfiles.size > 0;
  const hasBlockingUnknownTypes =
    !isSimpleInventoryView && settingsInventoryResolved && inventoryAnalysis.unknownRowKeys.size > 0;

  const goToInventorySettingsInner = () => {
    try {
      sessionStorage.setItem('erp_settings_focus', 'inventory-types');
    } catch {
      /* ignore */
    }
    window.location.hash = '#/settings';
  };

  const handleGoToInventorySettings = () => {
    guardNavigation(goToInventorySettingsInner, 'settings');
  };

  const commitInFlightSimpleRowEdit = (rows: SimpleSummaryRow[]): SimpleSummaryRow[] => {
    if (!editingSimpleRowId || !simpleRowDraft) return autoWeightSimpleSummaryRows(rows);
    return autoWeightSimpleSummaryRows(
      rows.map((row) => (row.id === editingSimpleRowId ? { ...simpleRowDraft } : row)),
    );
  };

  const openAddDataModal = () => {
    const rowsForFallback = commitInFlightSimpleRowEdit(simpleSummaryRows);
    if (editingSimpleRowId && simpleRowDraft) {
      setSummaryTableDirty(true);
      setSimpleSummaryRows(rowsForFallback);
      setEditingSimpleRowId(null);
      setSimpleRowDraft(null);
    }
    const fallbackType =
      deviceEntries[0]?.inventory_type ||
      rowsForFallback[0]?.device_type ||
      deviceTypeOptions[0] ||
      '';
    setAddModalInventoryType(fallbackType);
    setAddModalInventoryCount('1');
    setAddModalSubOrderIdMode('auto');
    setIsAddDataModalOpen(true);
  };

  const patchSimpleRowDraft = (patch: Partial<SimpleSummaryRow>) => {
    setSummaryTableDirty(true);
    setSimpleRowDraft((d) => {
      if (!d) return null;
      const next = { ...d, ...patch };
      return 'device_type' in patch || 'count' in patch ? withSimpleAutoWeight(next) : next;
    });
  };
  const commitSimpleRowEdit = () => {
    if (!editingSimpleRowId || !simpleRowDraft) return;
    setSummaryTableDirty(true);
    setSimpleSummaryRows((prev) =>
      autoWeightSimpleSummaryRows(
        prev.map((row) => (row.id === editingSimpleRowId ? { ...simpleRowDraft } : row)),
      ),
    );
    setEditingSimpleRowId(null);
    setSimpleRowDraft(null);
  };
  const discardSimpleRowEdit = () => {
    setEditingSimpleRowId(null);
    setSimpleRowDraft(null);
  };
  const startEditSimpleRow = (id: string) => {
    if (editingSimpleRowId && editingSimpleRowId !== id) {
      setInventorySaveError('Save or cancel the row you are editing before opening another.');
      return;
    }
    const row = simpleSummaryRows.find((r) => r.id === id);
    if (!row) return;
    setInventorySaveError('');
    setEditingSimpleRowId(id);
    setSimpleRowDraft({ ...row });
  };
  const removeSimpleSummaryRow = (id: string) => {
    setSummaryTableDirty(true);
    const row = simpleSummaryRowsRef.current.find((entry) => entry.id === id);
    if (row) {
      const key = simpleSummaryRowKey(row);
      if (key !== '|') summaryRowDeletedKeysRef.current.add(key);
    }
    if (editingSimpleRowId === id) {
      discardSimpleRowEdit();
    }
    setSimpleSummaryRows((prev) => prev.filter((entry) => entry.id !== id));
  };

  /** Short summary: `weight_lbs` is total lbs for the row (orders list Volume uses the sum as-is). */
  const simpleSummaryTotalLbs = useMemo(() => {
    let total = 0;
    const rows = autoWeightSimpleSummaryRows(
      simpleSummaryRows.map((row) =>
        editingSimpleRowId === row.id && simpleRowDraft ? { ...simpleRowDraft } : row,
      ),
    );
    for (const row of rows) {
      const w = Number.parseFloat(String(row.weight_lbs ?? '0'));
      if (Number.isFinite(w) && w > 0) total += w;
    }
    return Math.round(total * 100) / 100;
  }, [simpleSummaryRows, editingSimpleRowId, simpleRowDraft, inventoryProfiles]);

  const simpleSnapshotRows = useMemo(
    () =>
      autoWeightSimpleSummaryRows(
        simpleSummaryRows.map((row) =>
          editingSimpleRowId === row.id && simpleRowDraft ? { ...simpleRowDraft } : row,
        ),
      ).map((row) => {
        const w = Number.parseFloat(String(row.weight_lbs ?? '0'));
        const c = Number.parseInt(String(row.count ?? '').trim(), 10);
        return {
          id: row.id,
          deviceType: String(row.device_type ?? '').trim() || '—',
          countDisplay: Number.isFinite(c) && c > 0 ? String(c) : '—',
          weightLbs: Number.isFinite(w) && w > 0 ? Math.round(w * 100) / 100 : null,
        };
      }),
    [simpleSummaryRows, editingSimpleRowId, simpleRowDraft, inventoryProfiles],
  );

  const detailedSnapshotRows = useMemo(() => {
    if (simpleSummaryRows.length > 0 || deviceEntries.length === 0) return null;
    const grouped = new Map<
      string,
      {
        id: string;
        deviceType: string;
        lineCount: number;
        unitCount: number;
        weightLbs: number;
        unknown: boolean;
      }
    >();
    for (const entry of deviceEntries) {
      const m = Math.max(1, entry.summaries.length);
      const qtyPerRow = quantityPerSummaryRow(entry.inventory_number, m);
      const parsedInv = Number.parseInt(String(entry.inventory_number || '').trim(), 10);
      const unitTotal = Number.isFinite(parsedInv) && parsedInv > 0 ? parsedInv : m;
      let weightLbs = 0;
      let unknown = false;
      for (const summary of entry.summaries) {
        const invType = resolveInventoryTypeForRow(entry.inventory_type, summary.device_type);
        const key = invType.trim().toLowerCase();
        const prof = inventoryProfiles.get(key);
        if (!invType || prof === undefined) {
          unknown = true;
          continue;
        }
        weightLbs += qtyPerRow * prof.weightLbs;
      }
      const label = String(entry.inventory_type || entry.summaries[0]?.device_type || '').trim() || '—';
      const key = label.toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.lineCount += m;
        existing.unitCount += unitTotal;
        existing.weightLbs += weightLbs;
        existing.unknown = existing.unknown || unknown;
      } else {
        grouped.set(key, {
          id: `snapshot-${key || grouped.size}`,
          deviceType: label,
          lineCount: m,
          unitCount: unitTotal,
          weightLbs,
          unknown,
        });
      }
    }
    const resolved = inventoryProfiles.size > 0;
    return Array.from(grouped.values()).map((row) => ({
      ...row,
      weightLbs:
        !resolved || row.unknown ? null : Math.round(row.weightLbs * 100) / 100,
    }));
  }, [simpleSummaryRows.length, deviceEntries, inventoryProfiles]);

  const roughTotalLbs = useMemo(() => {
    let total = 0;
    for (const line of roughSummaryLines) {
      if (line.weight_mode === 'manual') {
        const w = Number.parseFloat(String(line.weight_lbs ?? '').trim());
        if (Number.isFinite(w) && w > 0) total += w;
      } else {
        const c = roughCountMultiplier(String(line.count ?? ''));
        if (c === null || c <= 0) continue;
        const key = String(line.device_type ?? '').trim().toLowerCase();
        if (!key) continue;
        const prof = inventoryProfiles.get(key);
        if (!prof) continue;
        total += c * prof.weightLbs;
      }
    }
    return Math.round(total * 100) / 100;
  }, [roughSummaryLines, inventoryProfiles]);

  const readAddModalTypeAndCount = (): { inventoryType: string; count: number } | null => {
    const inventoryType = addModalInventoryType.trim();
    const count = Number.parseInt(String(addModalInventoryCount || '').trim(), 10);
    if (!inventoryType) {
      setInventorySaveError('Select or enter a device / inventory type.');
      return null;
    }
    if (!Number.isFinite(count) || count <= 0) {
      setInventorySaveError('Inventory count must be a whole number greater than 0.');
      return null;
    }
    setInventorySaveError('');
    return { inventoryType, count };
  };

  const nextAutoSubOrderSuffix = (
    entries: InventoryDeviceEntry[],
    simpleRows: SimpleSummaryRow[] = [],
  ): number => {
    const src = String(order.source_order_id ?? '');
    let maxSuffix = 0;
    for (const entry of entries) {
      for (const summary of entry.summaries) {
        const { prefix, suffix } = splitSummaryOrderId(String(summary.order_id ?? ''), src);
        if (!prefix || prefix.toLowerCase() !== src.toLowerCase()) continue;
        const n = Number.parseInt(suffix, 10);
        if (Number.isFinite(n) && n > maxSuffix) maxSuffix = n;
      }
    }
    for (const row of simpleRows) {
      const { prefix, suffix } = splitSummaryOrderId(row.order_number, src);
      if (!prefix || prefix.toLowerCase() !== src.toLowerCase()) continue;
      const n = Number.parseInt(suffix, 10);
      if (Number.isFinite(n) && n > maxSuffix) maxSuffix = n;
    }
    return maxSuffix + 1;
  };

  const appendSummariesFromAddModalToDeviceEntries = (
    prev: InventoryDeviceEntry[],
    inventoryType: string,
    count: number,
    subOrderIdMode: 'auto' | 'manual',
  ): { entries: InventoryDeviceEntry[]; newRowKey: string | null } => {
    const next = [...prev];
    const idx = next.findIndex(
      (entry) => entry.inventory_type.toLowerCase() === inventoryType.toLowerCase(),
    );
    const src = String(order.source_order_id ?? '');
    const assignSuffixes = subOrderIdMode === 'auto' || count > 1;
    const startSuffix = assignSuffixes ? nextAutoSubOrderSuffix(next) : null;
    const generated = Array.from({ length: count }).map((_, i) => {
      const orderId =
        assignSuffixes && startSuffix != null
          ? joinSummaryOrderId(src, String(startSuffix + i))
          : joinSummaryOrderId(src, '');
      return makeSummaryState(
        {
          device_type: inventoryType,
          order_id: orderId,
        },
        src,
        inventoryType,
      );
    });
    let newRowKey: string | null = null;
    if (idx >= 0) {
      const entry = next[idx]!;
      const merged = sortSummariesBySubOrderId([...entry.summaries, ...generated]);
      next[idx] = {
        ...entry,
        summaries: merged,
        inventory_number: String(merged.length),
      };
      newRowKey = `${entry.id}-${merged.length - 1}`;
    } else {
      const id = `device-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const summaries = sortSummariesBySubOrderId(generated);
      next.push({
        id,
        inventory_type: inventoryType,
        inventory_number: String(count),
        summaries,
      });
      newRowKey = `${id}-${summaries.length - 1}`;
    }
    return { entries: next, newRowKey };
  };

  const handleAddDetailedTableFromModal = () => {
    const parsed = readAddModalTypeAndCount();
    if (!parsed) return;
    const { inventoryType, count } = parsed;
    setSummaryTableDirty(true);
    setEditingSimpleRowId(null);
    setSimpleRowDraft(null);
    setSimpleSummaryRows([]);
    setDeviceEntries((prev) =>
      appendSummariesFromAddModalToDeviceEntries(prev, inventoryType, count, addModalSubOrderIdMode)
        .entries,
    );
    setIsAddDataModalOpen(false);
  };

  const handleAddSimpleSummaryRowFromModal = () => {
    const parsed = readAddModalTypeAndCount();
    if (!parsed) return;
    const { inventoryType, count } = parsed;
    setSummaryTableDirty(true);
    const committedSimpleRows = commitInFlightSimpleRowEdit(simpleSummaryRows);

    // Full per-unit table already has rows — append the next line(s), do not switch to simple layout.
    if (committedSimpleRows.length === 0 && deviceEntries.length > 0) {
      setEditingSimpleRowId(null);
      setSimpleRowDraft(null);
      let newRowKey: string | null = null;
      setDeviceEntries((prev) => {
        const result = appendSummariesFromAddModalToDeviceEntries(
          prev,
          inventoryType,
          count,
          addModalSubOrderIdMode,
        );
        newRowKey = result.newRowKey;
        return result.entries;
      });
      if (newRowKey) {
        queueMicrotask(() => setEditingSummaryRowKey(newRowKey));
      }
      setIsAddDataModalOpen(false);
      return;
    }

    const src = String(order.source_order_id ?? '');
    const stamp = Date.now();
    const rowToAdd: SimpleSummaryRow = {
      id: `simple-${stamp}-${Math.random().toString(36).slice(2, 6)}`,
      order_number: joinSummaryOrderId(src, ''),
      device_type: inventoryType,
      count: String(count),
      weight_lbs: '',
    };
    const nextRows = autoWeightSimpleSummaryRows([...committedSimpleRows, rowToAdd]);
    setSimpleSummaryRows(nextRows);
    const focusRow = nextRows.find((row) => simpleSummaryTypeKey(row) === simpleSummaryTypeKey(rowToAdd)) ?? rowToAdd;
    setEditingSimpleRowId(focusRow.id);
    setSimpleRowDraft({ ...focusRow });
    setIsAddDataModalOpen(false);
  };
  useEffect(() => {
    if (!editingSummaryRowKey && !editingMarketplacePkRowKey) {
      setSummaryTablePinnedScroll(null);
      return;
    }
    if (!summaryTablePinnedScroll) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setSummaryTablePinnedScroll(null);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [editingSummaryRowKey, editingMarketplacePkRowKey, summaryTablePinnedScroll]);

  useLayoutEffect(() => {
    if (!editingSummaryRowKey && !editingMarketplacePkRowKey) return;
    restoreSummaryTableScroll();
    const raf = requestAnimationFrame(() => {
      restoreSummaryTableScroll();
      focusSummaryEditCell();
      requestAnimationFrame(() => {
        restoreSummaryTableScroll();
        summaryEditFocusCellRef.current = null;
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [editingSummaryRowKey, editingMarketplacePkRowKey]);

  useEffect(() => {
    if (!editingSummaryRowKey) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const wrapper = summaryTableWrapRef.current;
      if (!wrapper) return;
      const target = event.target;
      if (!target || !(target instanceof Node)) return;
      if (target instanceof HTMLElement && target.closest('.inhouse-status-menu')) return;

      let activeRow: HTMLElement | null = null;
      wrapper.querySelectorAll('tr[data-summary-row-key]').forEach((tr) => {
        if (tr.getAttribute('data-summary-row-key') === editingSummaryRowKey) {
          activeRow = tr as HTMLElement;
        }
      });
      if (!activeRow) {
        setEditingSummaryRowKey(null);
        return;
      }
      if (!activeRow.contains(target)) {
        setEditingSummaryRowKey(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [editingSummaryRowKey]);

  useEffect(() => {
    if (!editingSimpleRowId) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const wrapper = summaryTableWrapRef.current;
      if (!wrapper) return;
      const target = event.target;
      if (!target || !(target instanceof Node)) return;
      if (target instanceof HTMLElement && target.closest('.inhouse-status-menu')) return;

      let activeRow: HTMLElement | null = null;
      wrapper.querySelectorAll('tr[data-simple-summary-row]').forEach((tr) => {
        if (tr.getAttribute('data-simple-summary-row') === editingSimpleRowId) {
          activeRow = tr as HTMLElement;
        }
      });
      if (!activeRow) {
        setEditingSimpleRowId(null);
        setSimpleRowDraft(null);
        return;
      }
      if (!activeRow.contains(target)) {
        setSummaryTableDirty(true);
        setSimpleSummaryRows((prev) =>
          autoWeightSimpleSummaryRows(
            prev.map((row) => (row.id === editingSimpleRowId && simpleRowDraft ? { ...simpleRowDraft } : row)),
          ),
        );
        setEditingSimpleRowId(null);
        setSimpleRowDraft(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [editingSimpleRowId, simpleRowDraft]);

  useEffect(() => {
    const payload = ((order as ErpOrder & { crm_payload_json?: Record<string, unknown> }).crm_payload_json ??
      {}) as Record<string, unknown>;
    const detail = (payload.inventory_detail ?? {}) as Record<string, any>;
    const sid = String(order.source_order_id ?? '');
    const simple = parseInitialSimpleRows(detail, sid);
    const entries = buildDeviceEntriesFromDetail(detail, sid, simple);
    // Keep save baselines from when the user started editing; refreshing while dirty
    // would treat another user's server changes as the client's baseline and overwrite them on save.
    if (!summaryTableDirtyRef.current && !csvImportConflictActiveRef.current) {
      refreshSummaryRowBaselines(detail as Record<string, unknown>, entries, simple);
    }
    if (!summaryTableDirtyRef.current && !csvImportConflictActiveRef.current) {
      setSimpleSummaryRows(simple);
      setDeviceEntries(entries);
      setEditingSimpleRowId(null);
      setSimpleRowDraft(null);
      setEditingSummaryRowKey(null);
      setEditingMarketplacePkRowKey(null);
      setSummaryTableDirty(false);
    }
    if (viewMode === 'marketplace') {
      setMarketplacePkSavedFingerprint(
        marketplacePkFingerprint(
          entries.flatMap((entry) =>
            entry.summaries.map((summary, summaryIdx) => ({
              deviceId: entry.id,
              summaryIdx,
              summary,
            })),
          ),
        ),
      );
      setMarketplacePkSaveError('');
    }
    const certs = Array.isArray(detail.certificates) ? detail.certificates : [];
    setCertificates(normalizeCertificateItems(certs));
    const rawPickups = (order as ErpOrder & { pickup_photos_json?: unknown[] }).pickup_photos_json;
    const photos = Array.isArray(rawPickups) ? rawPickups : [];
    setPickupPhotos(normalizeCertificateItems(photos as any[]));
    const inbound = String(
      (order as ErpOrder & { pickup_inbound_source?: string | null }).pickup_inbound_source ?? '',
    ).trim();
    setPickupInboundSource(inbound === 'pallets' || inbound === 'bins' ? inbound : '');
    const cnt = (order as ErpOrder & { pickup_inbound_count?: number | null }).pickup_inbound_count;
    setPickupInboundCount(cnt != null && Number.isFinite(Number(cnt)) ? String(cnt) : '');
    const wt = (order as ErpOrder & { pickup_total_weight_lbs?: number | null }).pickup_total_weight_lbs;
    setPickupTotalWeightLbs(wt != null && Number.isFinite(Number(wt)) ? String(wt) : '');
    setRoughSummaryLines(parseRoughSummaryLines(detail as Record<string, unknown>));
    setRoughTableDirty(false);
    setRoughLockError('');
    setSelectedServices(
      stripEquipmentOnlyServiceLabel(
        normalizeManualServices(payload),
        String(order.type_of_equipment ?? ''),
      ),
    );
    setSelectedSerializationServices(normalizeSerializationServices(payload));
    setServicesSelectionAudit(parseServicesSelectionAudit(payload));
    setCustomSerializationService('');
  }, [order.id, inventoryDetailSig, manualPayloadSig, orderPickupsSig]);

  useEffect(() => {
    if (!crm.loaded || crm.pickupByNames.length === 0) return;
    const options = crm.pickupByNames;
    setPickupByOptions(options);
    const preferred = String(inventoryDetail.pickup_by ?? '').trim();
    const normalized = normalizePickupBy(preferred, options);
    if (normalized) {
      setPickupBy(normalized);
    } else if (preferred) {
      setPickupBy(preferred);
    } else {
      setPickupBy((prev) => (options.includes(prev) ? prev : options[0] ?? ''));
    }
  }, [crm.loaded, crm.pickupByNames, inventoryDetail.pickup_by]);

  useEffect(() => {
    setTrackingNumber(String(inventoryDetail.tracking_number ?? '').trim());
  }, [inventoryDetail.tracking_number, inventoryDetailSig]);

  useEffect(() => {
    if (!crm.loaded || crm.accountManagerNames.length === 0) return;
    const options = crm.accountManagerNames;
    setAccountManagerOptions(options);
    const companyManager = String(company.project_manager ?? '').trim();
    const orderManager = String(inventoryDetail.account_manager ?? '').trim();
    const preferred = companyManager || orderManager;
    if (preferred) {
      setAccountManager(preferred);
      return;
    }
    setAccountManager((prev) => (options.includes(prev) ? prev : ''));
  }, [crm.loaded, crm.accountManagerNames, inventoryDetail.account_manager, company.project_manager]);

  useEffect(() => {
    if (!crm.loaded || crm.serviceNames.length === 0) return;
    setServiceOptions(crm.serviceNames);
  }, [crm.loaded, crm.serviceNames]);

  useEffect(() => {
    if (!crm.loaded || !crm.inventoryTypesJson) return;
    const json = crm.inventoryTypesJson;
    setInventoryProfiles(inventoryTypeProfilesFromApiResponse(json));
    const options = Array.isArray((json as { data?: unknown }).data)
      ? ((json as { data: unknown[] }).data as Record<string, unknown>[])
          .map((item) => String(item?.name ?? '').trim())
          .filter((name: string) => name !== '')
      : [];
    if (options.length > 0) {
      setDeviceTypeOptions(options);
      setDeviceEntries((prev) =>
        prev.map((entry, idx) => {
          if (idx !== 0 || entry.inventory_type) return entry;
          return {
            ...entry,
            inventory_type: options[0],
            summaries: entry.summaries.map((summary) => ({
              ...summary,
              device_type: summary.device_type || options[0],
            })),
          };
        }),
      );
    }
  }, [crm.loaded, crm.inventoryTypesJson]);

  useEffect(() => {
    const savedDeliveredDate = String(inventoryDetail.delivered_date ?? '').trim();
    const savedDeliveryDate = String(inventoryDetail.delivery_date ?? '').trim();
    const savedBol = String(inventoryDetail.bol ?? '').trim();
    if (savedDeliveredDate) {
      const iso = savedDeliveredDate.slice(0, 10);
      setDeliveredDate(isIsoDate(iso) ? iso : savedDeliveredDate);
    }
    if (savedDeliveryDate) {
      const iso = savedDeliveryDate.slice(0, 10);
      setDeliveryDate(isIsoDate(iso) ? iso : savedDeliveryDate);
    }
    if (savedBol) {
      setBol(savedBol);
    }
  }, [inventoryDetail.delivered_date, inventoryDetail.delivery_date, inventoryDetail.bol]);

  useEffect(() => {
    const raw = String(order.pickup_date ?? '').trim();
    setPickupDate(raw ? raw.slice(0, 10) : '');
    setPickupAddressId(order.pickup_address_id ? String(order.pickup_address_id) : '');
  }, [order.id, order.pickup_date, order.pickup_address_id]);

  useEffect(() => {
    setPickupAddressesLocal((company.addresses ?? []).filter((a) => a.kind === 'pickup'));
  }, [company.id, company.addresses]);

  const publishAccountManagerChange = (manager: string) => {
    const normalized = manager.trim();
    if (!normalized || !onCompanyUpdated) return;
    onCompanyUpdated(applyAccountManagerToCompany(company, normalized));
  };

  const openEditPickupDetails = () => {
    setPickupDetailsError('');
    setPickupPhotoError('');
    setIsEditingPickupDetails(true);
  };

  const cancelEditPickupDetails = () => {
    setPickupDetailsError('');
    setPickupPhotoError('');
    setIsEditingPickupDetails(false);
    const raw = String(order.pickup_date ?? '').trim();
    setPickupDate(raw ? raw.slice(0, 10) : '');
    setPickupAddressId(order.pickup_address_id ? String(order.pickup_address_id) : '');
    const savedDelivered = String(inventoryDetail.delivered_date ?? '').trim();
    const deliveredIso = savedDelivered.slice(0, 10);
    setDeliveredDate(isIsoDate(deliveredIso) ? deliveredIso : savedDelivered);
    const savedDelivery = String(inventoryDetail.delivery_date ?? '').trim();
    const deliveryIso = savedDelivery.slice(0, 10);
    setDeliveryDate(isIsoDate(deliveryIso) ? deliveryIso : savedDelivery);
    setBol(String(inventoryDetail.bol ?? '').trim());
    const preferred = String(inventoryDetail.pickup_by ?? '').trim();
    const normalized = normalizePickupBy(preferred, pickupByOptions);
    setPickupBy(normalized || preferred);
    setTrackingNumber(String(inventoryDetail.tracking_number ?? '').trim());
    setAccountManager(String(company.project_manager ?? inventoryDetail.account_manager ?? '').trim());
    const inbound = String(
      (order as ErpOrder & { pickup_inbound_source?: string | null }).pickup_inbound_source ?? '',
    ).trim();
    setPickupInboundSource(inbound === 'pallets' || inbound === 'bins' ? inbound : '');
    const cnt = (order as ErpOrder & { pickup_inbound_count?: number | null }).pickup_inbound_count;
    setPickupInboundCount(cnt != null && Number.isFinite(Number(cnt)) ? String(cnt) : '');
    const wt = (order as ErpOrder & { pickup_total_weight_lbs?: number | null }).pickup_total_weight_lbs;
    setPickupTotalWeightLbs(wt != null && Number.isFinite(Number(wt)) ? String(wt) : '');
    const rawPickups = (order as ErpOrder & { pickup_photos_json?: unknown[] }).pickup_photos_json;
    const photos = Array.isArray(rawPickups) ? rawPickups : [];
    setPickupPhotos(normalizeCertificateItems(photos as any[]));
  };

  const savePickupDetails = async () => {
    if (!(await confirmAction(confirmUpdateRecord('pickup details')))) return;
    setIsSavingPickupDetails(true);
    setPickupDetailsError('');
    try {
      if (pickupDate.trim() !== '' && !isIsoWithinBounds(pickupDate)) {
        throw new Error(`Pickup Date must be between ${minDateDisplay()} and ${MAX_DATE_DISPLAY}.`);
      }
      if (deliveredDate.trim() !== '' && !isIsoWithinBounds(deliveredDate)) {
        throw new Error(`Completed Date must be between ${minDateDisplay()} and ${MAX_DATE_DISPLAY}.`);
      }
      if (deliveryDate.trim() !== '' && !isIsoWithinBounds(deliveryDate)) {
        throw new Error(`Delivery Date must be between ${minDateDisplay()} and ${MAX_DATE_DISPLAY}.`);
      }
      if (!isValidOptionalPickupCountDigits(pickupInboundCount)) {
        throw new Error(
          'Number of pallets / bins must be digits only (whole number, optional). No +/− or decimals.',
        );
      }
      if (!isValidOptionalPickupWeightPlain(pickupTotalWeightLbs)) {
        throw new Error(
          'Total weight must use digits with at most one decimal point (optional). No +/− or scientific notation.',
        );
      }
      if (isCarrierPickupBy(pickupBy, pickupByOptions) && !trackingNumber.trim()) {
        throw new Error('Tracking number is required when Pickup By is UPS/USPS/FedEx/DHL.');
      }
      const inboundCountParsed =
        pickupInboundCount.trim() === '' ? null : Number.parseInt(pickupInboundCount.trim(), 10);
      if (pickupInboundCount.trim() !== '') {
        if (!Number.isFinite(inboundCountParsed) || inboundCountParsed < 0) {
          throw new Error('Number of pallets / bins must be a non-negative whole number.');
        }
      }
      const weightParsed =
        pickupTotalWeightLbs.trim() === '' ? null : Number.parseFloat(pickupTotalWeightLbs.trim());
      if (pickupTotalWeightLbs.trim() !== '') {
        if (!Number.isFinite(weightParsed) || weightParsed < 0) {
          throw new Error('Total weight must be a non-negative number.');
        }
      }

      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickup_date: pickupDate.trim() !== '' ? pickupDate : null,
          pickup_address_id: pickupAddressId ? Number(pickupAddressId) : null,
          pickup_inbound_source: pickupInboundSource || null,
          pickup_inbound_count: inboundCountParsed,
          pickup_total_weight_lbs: weightParsed,
          inventory_detail: pickupInventoryDetailPatch(
            pickupBy,
            pickupByOptions,
            accountManager,
            deliveredDate.trim() !== '' ? deliveredDate : '',
            bol,
            trackingNumber,
            isHbTeamPickupBy(pickupBy) ? '' : deliveryDate.trim() !== '' ? deliveryDate : '',
          ),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save pickup details.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      publishAccountManagerChange(accountManager);
      setIsEditingPickupDetails(false);
    } catch (e) {
      setPickupDetailsError(e instanceof Error ? e.message : 'Unable to save pickup details.');
    } finally {
      setIsSavingPickupDetails(false);
    }
  };

  const saveServicesSelection = async () => {
    if (!canEditServicesSection) return;
    setServicesUpdateConfirmOpen(false);
    setIsUpdatingServicesSelection(true);
    setServicesUpdateError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          services: selectedServices,
          serialization_services: selectedSerializationServices,
          record_services_selection_update: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to update services.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
    } catch (e) {
      setServicesUpdateError(e instanceof Error ? e.message : 'Unable to update services.');
    } finally {
      setIsUpdatingServicesSelection(false);
    }
  };

  const lockServicesSelection = async () => {
    if (!canEditServicesSection) return;
    setServicesLockConfirmOpen(false);
    setIsLockingServicesSelection(true);
    setServicesLockError('');
    setServicesUpdateError('');
    try {
      if (selectedServices.length === 0 && selectedSerializationServices.length === 0) {
        throw new Error('Select at least one service or inbound asset processing service before locking.');
      }
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          services: selectedServices,
          serialization_services: selectedSerializationServices,
          lock_services_selection: true,
          record_services_selection_update: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to lock services.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to lock services.';
      setServicesLockError(message);
      setServicesUpdateError(message);
    } finally {
      setIsLockingServicesSelection(false);
    }
  };

  const servicesSelectionLocked = isServicesSelectionLocked(servicesSelectionAudit);
  const servicesLockedForEdit = servicesSelectionLocked && !isSuperAdmin;

  /** When services are locked, omit them from inventory PATCH so Save Changes can still update other fields. */
  const servicesSelectionPatchBody = useMemo((): Record<string, unknown> => {
    if (servicesLockedForEdit) return {};
    return {
      services: selectedServices,
      serialization_services: selectedSerializationServices,
    };
  }, [servicesLockedForEdit, selectedServices, selectedSerializationServices]);

  const effectiveSerializationServices = useMemo(() => {
    if (servicesLockedForEdit) {
      return normalizeSerializationServices(payload);
    }
    return selectedSerializationServices;
  }, [servicesLockedForEdit, payload, selectedSerializationServices]);

  const inboundIsSummaryOnly = useMemo(
    () => inboundProcessingIsSummaryOnly(effectiveSerializationServices),
    [effectiveSerializationServices],
  );
  const hasPersistedRoughSummaryRows = useMemo(() => {
    const rough = inventoryDetail.rough_summary;
    if (!rough || typeof rough !== 'object') return false;
    const lines = (rough as Record<string, unknown>).lines;
    return Array.isArray(lines) && lines.length > 0;
  }, [inventoryDetailSig]);
  const hasPersistedSummaryRows = simpleSummaryRows.length > 0 || summaryRows.length > 0;

  const summaryTableLocked = useMemo(
    () => isSummaryTableLocked(inventoryDetail as Record<string, unknown>),
    [inventoryDetailSig],
  );

  const highlightedDuplicateSerialKeys = useMemo(() => {
    if (!summaryTableSaveError || !summaryTableSaveError.toLowerCase().includes('duplicate serial')) {
      return new Set<string>();
    }
    return new Set(
      duplicateSerialNumbersInSummaries(deviceEntries).map((row) => serialNumberDuplicateKey(row.serial)),
    );
  }, [summaryTableSaveError, deviceEntries]);

  const serializationTableSaveErrorContent = useMemo(() => {
    if (!summaryTableSaveError) return null;
    const lower = summaryTableSaveError.toLowerCase();

    if (lower.includes('duplicate serial') || lower.includes('already exists on another row')) {
      const fromTable = lower.includes('duplicate serial')
        ? duplicateSerialNumbersInSummaries(deviceEntries)
        : [];
      const conflicts =
        fromTable.length > 0 ? fromTable : parseSerialConflictsFromSaveMessage(summaryTableSaveError);
      const intro = lower.includes('already exists on another row')
        ? 'This serial number is already used on another order row. Update or remove the duplicate and try again.'
        : 'Each row must have a unique serial number. Resolve the duplicates below and try again.';

      return (
        <>
          <p>{intro}</p>
          {conflicts.length > 0 ? (
            <ul className="mt-2.5 flex flex-col gap-1.5" role="list">
              {conflicts.map((row) => (
                <li key={`${serialNumberDuplicateKey(row.serial)}::${row.orderId}`}>
                  <code className="erp-serialization-error-chip">
                    {formatSerialConflict(row.serial, row.orderId)}
                  </code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5">{summaryTableSaveError}</p>
          )}
        </>
      );
    }

    if (lower.includes('duplicate order id')) {
      const colonIdx = summaryTableSaveError.indexOf(':');
      const orderIds =
        colonIdx >= 0
          ? summaryTableSaveError
              .slice(colonIdx + 1)
              .split(',')
              .map((id) => id.trim())
              .filter(Boolean)
          : [];

      return (
        <>
          <p>Each row must have a unique Order ID. Resolve the duplicates below and try again.</p>
          {orderIds.length > 0 ? (
            <ul className="mt-2.5 flex flex-col gap-1.5" role="list">
              {orderIds.map((orderId) => (
                <li key={orderId}>
                  <code className="erp-serialization-error-chip">{orderId}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5">{summaryTableSaveError}</p>
          )}
        </>
      );
    }

    return <p>{summaryTableSaveError}</p>;
  }, [summaryTableSaveError, deviceEntries]);

  const roughSummaryLocked = useMemo(
    () => isRoughSummaryLocked(inventoryDetail as Record<string, unknown>),
    [inventoryDetailSig],
  );

  const showSortingEntry = (servicesSelectionLocked || hasPersistedRoughSummaryRows || hasPersistedSummaryRows) && !isMarketplaceView;
  const showRoughWeightSection = showSortingEntry;
  /** Summary table is available for every order after services are locked and sorting has started. */
  const showSummaryTableSection = showSortingEntry;

  const servicesSelectionLockedDetail = useMemo(
    () =>
      cardActivityWhoWhenDetail(
        servicesSelectionAudit.lockedByName,
        formatServicesSelectionUpdatedAt(servicesSelectionAudit.lockedAt),
        { verb: 'locked' },
      ),
    [servicesSelectionAudit.lockedAt, servicesSelectionAudit.lockedByName],
  );

  const servicesSelectionUpdatedDetail = useMemo(
    () =>
      cardActivityWhoWhenDetail(
        servicesSelectionAudit.updatedByName,
        formatServicesSelectionUpdatedAt(servicesSelectionAudit.updatedAt),
        { verb: 'updated' },
      ),
    [servicesSelectionAudit.updatedAt, servicesSelectionAudit.updatedByName],
  );

  const canLockServicesSelection = useMemo(() => {
    if (servicesLockedForEdit || isMarketplaceView) return false;
    return selectedServices.length > 0 || selectedSerializationServices.length > 0;
  }, [
    servicesLockedForEdit,
    isMarketplaceView,
    selectedServices.length,
    selectedSerializationServices.length,
  ]);


  const inhouseStatusActivity = useMemo(() => parseCurrentStatusActivity(payload), [payload]);
  const statusTimeline = useMemo(() => parseStatusTimeline(payload), [payload]);
  const statusTimelineActivity = useMemo(
    () =>
      statusTimeline.map((entry) => ({
        track: entry.track,
        trackLabel: entry.trackLabel,
        status: entry.status,
        updatedAt: entry.updatedAt,
        updatedByName: entry.updatedByName,
      })),
    [statusTimeline],
  );
  const activeInhouseTracks = useMemo(() => tracksForServices(selectedServices), [selectedServices]);
  const serializationCompleted =
    (order.current_statuses?.serialization ?? null) === 'serialization_completed';

  const summaryTableAudit = useMemo(
    () => parseSummaryTableAudit(inventoryDetail as Record<string, unknown>),
    [inventoryDetailSig],
  );

  const summaryTableLockedDetail = useMemo(
    () =>
      cardActivityWhoWhenDetail(
        summaryTableAudit.lockedByName,
        formatServicesSelectionUpdatedAt(summaryTableAudit.lockedAt),
        { verb: 'locked' },
      ),
    [summaryTableAudit.lockedAt, summaryTableAudit.lockedByName],
  );

  const roughLockedForEdit = roughSummaryLocked && !isSuperAdmin;
  const summaryLockedForEdit = summaryTableLocked && !isSuperAdmin;
  const roughWeightReadOnly = roughLockedForEdit || !canEditRoughWeightSection;

  const roughSummaryAudit = useMemo(
    () => parseRoughSummaryAudit(inventoryDetail as Record<string, unknown>),
    [inventoryDetailSig],
  );

  const roughSummaryLockedDetail = useMemo(
    () =>
      cardActivityWhoWhenDetail(
        roughSummaryAudit.lockedByName,
        formatServicesSelectionUpdatedAt(roughSummaryAudit.lockedAt),
        { verb: 'locked' },
      ),
    [roughSummaryAudit.lockedAt, roughSummaryAudit.lockedByName],
  );

  const roughCanLock = useMemo(() => {
    if (roughSummaryLocked || roughLockedForEdit || isMarketplaceView) {
      return false;
    }
    return roughSummaryLines.some((line) => roughLineIsComplete(line, inventoryProfiles));
  }, [roughSummaryLocked, roughLockedForEdit, isMarketplaceView, roughSummaryLines, inventoryProfiles]);

  const summaryCanLock = useMemo(() => {
    if (summaryTableLocked || summaryLockedForEdit || isMarketplaceView) return false;
    if (isSimpleInventoryView) {
      return simpleSummaryRows.some((row) => {
        const deviceType = String(row.device_type ?? '').trim();
        const cnt = Number.parseInt(String(row.count ?? '').trim(), 10);
        const wt = Number.parseFloat(String(row.weight_lbs ?? '').trim());
        return deviceType !== '' && Number.isFinite(cnt) && cnt > 0 && Number.isFinite(wt) && wt > 0;
      });
    }
    return summaryRows.length > 0;
  }, [summaryTableLocked, summaryLockedForEdit, isMarketplaceView, isSimpleInventoryView, simpleSummaryRows, summaryRows.length]);

  const marketplacePushed = orderMarketplacePushedAtOrderLevel(order);

  const effectiveServiceLabelsForMarketplace = useMemo(
    () =>
      stripEquipmentOnlyServiceLabel(
        servicesLockedForEdit ? normalizeManualServices(payload) : selectedServices,
        String(order.type_of_equipment ?? ''),
      ),
    [servicesLockedForEdit, payload, selectedServices, order.type_of_equipment],
  );

  const marketplaceWorkflowReady = useMemo(
    () =>
      orderMarketplaceReadyFromOrder({
        ...order,
        services: effectiveServiceLabelsForMarketplace,
      }),
    [
      order,
      effectiveServiceLabelsForMarketplace,
      order.id,
      order.current_statuses,
      order.crm_payload_json,
      order.statuses,
      order.status,
    ],
  );

  /** Row-level marketplace push — independent of summary lock, serialization status, and ITAD tracks. */
  const serializationMarketplacePushEnabled = useMemo(
    () =>
      !isMarketplaceView &&
      !isSimpleInventoryView &&
      summaryRows.length > 0 &&
      storedPermissions.includes(MARKETPLACE_EDIT_PERMISSION) &&
      canViewSummaryTableSection,
    [
      isMarketplaceView,
      isSimpleInventoryView,
      summaryRows.length,
      storedPermissions,
      canViewSummaryTableSection,
    ],
  );

  const marketplacePushEligibleRows = useMemo(
    () =>
      serializationMarketplacePushEnabled
        ? displayedSummaryRows.filter((row) =>
            marketplaceRowCanPushToMarketplace(
              row.summary as Record<string, unknown>,
              marketplaceRowExclusionContext(row),
            ),
          )
        : [],
    [displayedSummaryRows, serializationMarketplacePushEnabled, marketplaceRowExclusionContext],
  );

  const selectedMarketplacePushCount = useMemo(
    () =>
      marketplacePushEligibleRows.filter((row) => selectedMarketplacePushKeys.has(row.key)).length,
    [marketplacePushEligibleRows, selectedMarketplacePushKeys],
  );

  const showPushToMarketplace =
    !isMarketplaceView &&
    !marketplacePushed &&
    marketplaceWorkflowReady &&
    typeof onPushToMarketplace === 'function';

  const toggleMarketplacePushRow = (key: string, checked: boolean) => {
    setSelectedMarketplacePushKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleAllMarketplacePushRows = (checked: boolean) => {
    if (checked) {
      setSelectedMarketplacePushKeys(new Set(marketplacePushEligibleRows.map((row) => row.key)));
      return;
    }
    setSelectedMarketplacePushKeys(new Set());
  };

  const pushSelectedRowsToMarketplace = async () => {
    if (!serializationMarketplacePushEnabled) return;
    const selected = displayedSummaryRows.filter(
      (row) =>
        selectedMarketplacePushKeys.has(row.key) &&
        marketplaceRowCanPushToMarketplace(
          row.summary as Record<string, unknown>,
          marketplaceRowExclusionContext(row),
        ),
    );
    if (!selected.length) return;
    if (
      !(await confirmAction(
        confirmPushRowsToMarketplace(
          selected.map((row) => ({
            key: row.key,
            deviceType: String(row.summary.device_type ?? row.inventoryType ?? ''),
            orderId: String(row.summary.order_id ?? ''),
            serialNumber: String(row.summary.serial_number ?? ''),
          })),
        ),
      ))
    ) {
      return;
    }
    setPushingMarketplaceRows(true);
    setInventorySaveError('');
    try {
      const result = await pushMarketplaceInventoryRows(
        order.id,
        selected.map((row) => ({ summary: row.summary as Record<string, unknown> })),
      );
      if (result) {
        const savedDetail = (result.patch.crm_payload_json?.inventory_detail ?? {}) as Record<
          string,
          unknown
        >;
        const sid = String(order.source_order_id ?? '');
        setDeviceEntries(buildDeviceEntriesFromDetail(savedDetail, sid, simpleSummaryRows));
        setSelectedMarketplacePushKeys(new Set());
        if (onInventoryDetailSaved && Object.keys(result.patch).length > 0) {
          onInventoryDetailSaved(order.id, result.patch, result.data);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to push rows to Marketplace.';
      if (/already on marketplace/i.test(message)) {
        for (const row of selected) {
          patchDeviceSummary(row.deviceId, row.summaryIdx, {
            marketplace_pushed_at: row.summary.marketplace_pushed_at || new Date().toISOString(),
          });
        }
        setSelectedMarketplacePushKeys(new Set());
        setInventorySaveError('');
      } else {
        setInventorySaveError(message);
      }
    } finally {
      setPushingMarketplaceRows(false);
    }
  };

  const handlePushToMarketplace = async () => {
    if (!onPushToMarketplace) return;
    if (
      !(await confirmAction({
        title: 'Push to Marketplace?',
        message:
          'Are you sure you want to push this order to Marketplace? Order summary data will be published.',
        confirmLabel: 'Push',
      }))
    ) {
      return;
    }
    onPushToMarketplace();
  };

  const inhouseStatusRows = useMemo(
    () =>
      INHOUSE_STATUS_TRACKS.filter(({ key }) => {
        if (key === 'itad_serialization') return true;
        return activeInhouseTracks.has(key);
      }).map(({ key, label }) => {
        const currentStatus = (order.current_statuses?.[key] ?? null) as ErpOrderStatus | null;
        const activity = inhouseStatusActivity[key] ?? null;
        const when = formatServicesSelectionUpdatedAt(activity?.updatedAt ?? null);
        const who = activity?.updatedByName?.trim() || null;
        const tableStage = inhouseStageFromStatus(currentStatus);
        return {
          key,
          label,
          status: currentStatus,
          tableHref: tableStage ? `#/${inhouseHashPrefix(key, tableStage)}` : null,
          activityDetail: when
            ? cardActivityWhoWhenDetail(who, when, { verb: 'changed' })
            : null,
        };
      }),
    [activeInhouseTracks, inhouseStatusActivity, order.current_statuses, order.id],
  );

  const inboundProcessingStage = useMemo(
    () => inboundAssetProcessingStageFromOrder(order),
    [order.current_statuses?.serialization, order.statuses],
  );

  const selectedInboundProcessingStage = inboundStageDraft ?? inboundProcessingStage;
  const inboundStageDirty = selectedInboundProcessingStage !== inboundProcessingStage;

  useEffect(() => {
    setInboundStageDraft(null);
  }, [order.id, inboundProcessingStage]);

  const applyInboundStageUpdate = async () => {
    const stage = selectedInboundProcessingStage;
    setInboundStageAlert(null);
    setInboundMenuAnchor(null);
    if (!inboundStageDirty) {
      return;
    }
    const sequenceError = inboundProcessingStageSelectionError(stage, inboundProcessingStage);
    if (sequenceError) {
      setInboundStageAlert(sequenceError);
      return;
    }
    if (stage === 'serialization_completed') {
      if (!showRoughWeightSection) {
        setInboundStageAlert('Lock services above to enable rough weight entry.');
        return;
      }
      if (!roughSummaryLocked) {
        setInboundStageAlert(null);
        setRoughRequiredForSortingOpen(true);
        return;
      }
      setInboundCompleteConfirmOpen(true);
      return;
    }
    if (!(await confirmAction(confirmUpdateRecord('inbound asset processing status')))) return;
    await saveInboundAssetProcessingStatus(stage);
  };

  const confirmInboundSortingComplete = async () => {
    setInboundCompleteConfirmOpen(false);
    if (!roughSummaryLocked) {
      setInboundStageAlert(null);
      setRoughRequiredForSortingOpen(true);
      return;
    }
    await saveInboundAssetProcessingStatus('serialization_completed');
  };

  const saveInboundAssetProcessingStatus = async (stage: InboundAssetProcessingStage) => {
    if (!canUpdateInboundProcessingStage(storedPermissions, stage)) return;
    setSavingInboundProcessingStatus(true);
    setInboundStageAlert(null);
    setInboundMenuAnchor(null);
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(inboundAssetProcessingStatusPatch(stage)),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to update inbound asset processing status.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setInboundStageDraft(null);
    } catch (e) {
      setInboundStageAlert(
        e instanceof Error ? e.message : 'Unable to update inbound asset processing status.',
      );
    } finally {
      setSavingInboundProcessingStatus(false);
    }
  };

  const requestInhouseStatus = async (
    track: InhouseStatusTrack,
    status: ErpOrderStatus,
    current: ErpOrderStatus | null,
  ) => {
    setInhouseStatusSaveError('');
    if (status === current) return;
    if (!canUpdateInhouseTrackStatus(storedPermissions, track) || !canUpdateStatus(storedPermissions, status)) {
      setInhouseStatusSaveError('You do not have permission to update this status.');
      return;
    }
    const sequenceError = inhouseServiceStatusSelectionError(status, current, {
      track,
      summaryTableLocked,
    });
    if (sequenceError) {
      if (isItadSerializationCompletedBlocked(track, status, summaryTableLocked)) {
        setInhouseStatusAlert(sequenceError);
      } else {
        setInhouseStatusSaveError(sequenceError);
      }
      return;
    }
    if (!(await confirmAction(confirmUpdateRecord('ITAD processing status')))) return;
    await saveInhouseStatus(track, status);
  };

  const saveInhouseStatus = async (track: InhouseStatusTrack, status: ErpOrderStatus) => {
    if (!canUpdateInhouseTrackStatus(storedPermissions, track) || !canUpdateStatus(storedPermissions, status)) {
      return;
    }
    setSavingInhouseStatusTrack(track);
    setInhouseStatusSaveError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          current_statuses: {
            [track]: status,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to update inhouse status.'));
      }

      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
    } catch (e) {
      setInhouseStatusSaveError(e instanceof Error ? e.message : 'Unable to update inhouse status.');
    } finally {
      setSavingInhouseStatusTrack(null);
    }
  };

  const customSerializationOptions = useMemo(
    () => customSerializationServices(selectedSerializationServices),
    [selectedSerializationServices],
  );
  const serializationCustomInputDisabled = selectedSerializationServices.includes(
    SUMMARY_ONLY_SERIALIZATION_SERVICE,
  );

  const commitCustomSerializationService = () => {
    if (!canEditServicesSection) return;
    const next = addCustomSerializationService(selectedSerializationServices, customSerializationService);
    if (next === selectedSerializationServices) return;
    setSelectedSerializationServices(next);
    setCustomSerializationService('');
  };

  const openAddressModal = () => {
    if (!sectionAccess.edit('pickup')) return;
    setAddressSaveError('');
    const id = String(pickupAddressId || '');
    const selected = pickupAddressesLocal.find((a) => String(a.id) === id) ?? null;
    if (!selected) {
      setAddressDraft({
        id: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        zip: '',
        country: 'US',
      });
      setAddressModalOpen(true);
      return;
    }
    setAddressDraft({
      id: String(selected.id),
      line1: String(selected.line1 ?? ''),
      line2: String(selected.line2 ?? ''),
      city: String(selected.city ?? ''),
      state: String(selected.state ?? ''),
      zip: String(selected.zip ?? ''),
      country: String(selected.country ?? 'US'),
    });
    setAddressModalOpen(true);
  };

  const closeAddressModal = () => {
    setAddressModalOpen(false);
    setAddressDraft(null);
    setAddressSaveError('');
    setIsSavingAddress(false);
  };

  const savePickupAddress = async () => {
    if (!addressDraft) return;
    if (!(await confirmAction(confirmUpdateRecord('pickup address')))) return;
    setIsSavingAddress(true);
    setAddressSaveError('');
    try {
      const isNew =
        String(addressDraft.id).trim() === '' ||
        !pickupAddressesLocal.some((a) => String(a.id) === String(addressDraft.id));

      const pickupRow = (a: CompanyAddress) => ({
        id: a.id,
        line1: a.line1,
        line2: a.line2 ?? '',
        city: a.city,
        state: a.state,
        zip: a.zip,
        country: normalizeCountryCode(a.country ?? 'US'),
      });

      const pickupsPayload = isNew
        ? [
            ...pickupAddressesLocal.map(pickupRow),
            {
              line1: addressDraft.line1,
              line2: addressDraft.line2 ?? '',
              city: addressDraft.city,
              state: addressDraft.state,
              zip: addressDraft.zip,
              country: normalizeCountryCode(addressDraft.country || 'US'),
            },
          ]
        : pickupAddressesLocal.map((a) =>
            String(a.id) === String(addressDraft.id)
              ? {
                  id: a.id,
                  line1: addressDraft.line1,
                  line2: addressDraft.line2 ?? '',
                  city: addressDraft.city,
                  state: addressDraft.state,
                  zip: addressDraft.zip,
                  country: normalizeCountryCode(addressDraft.country || 'US'),
                }
              : pickupRow(a),
          );

      const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: company.name,
          addresses: {
            pickups: pickupsPayload,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save pickup address.'));
      }
      const freshCompany = json?.data;
      if (freshCompany && onCompanyUpdated) {
        onCompanyUpdated(hydrateCompany(freshCompany));
      }
      const nextPickups = (freshCompany?.addresses ?? []).filter((a) => a.kind === 'pickup');
      setPickupAddressesLocal(nextPickups);

      let linkedPickupId: number | null = null;
      if (isNew && nextPickups.length > 0) {
        const match = nextPickups.find(
          (a) =>
            String(a.line1 ?? '').trim() === String(addressDraft.line1).trim() &&
            String(a.city ?? '').trim() === String(addressDraft.city).trim() &&
            String(a.zip ?? '').trim() === String(addressDraft.zip).trim(),
        );
        const created = match ?? nextPickups[nextPickups.length - 1];
        if (created) {
          linkedPickupId = created.id;
          setPickupAddressId(String(created.id));
        }
      } else if (!isNew && String(addressDraft.id).trim() !== '') {
        const idNum = Number(addressDraft.id);
        linkedPickupId = Number.isFinite(idNum) && idNum > 0 ? idNum : null;
      }

      if (linkedPickupId != null && onInventoryDetailSaved) {
        const orderRes = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pickup_address_id: linkedPickupId }),
        });
        const orderJson = await orderRes.json().catch(() => ({}));
        if (orderRes.ok) {
          onInventoryDetailSaved(order.id, orderPatchFromApiData(orderJson?.data));
        }
      }

      closeAddressModal();
    } catch (e) {
      setAddressSaveError(e instanceof Error ? e.message : 'Unable to save pickup address.');
    } finally {
      setIsSavingAddress(false);
    }
  };

  useEffect(() => {
    return () => {
      certificates.forEach((file) => {
        if (file.url && file.url.startsWith('blob:')) {
          URL.revokeObjectURL(file.url);
        }
      });
    };
  }, [certificates]);

  const handleCertificatesUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const list = input.files;
    if (!list?.length) return;
    const seen = new Set<string>();
    const files: File[] = [];
    for (const file of Array.from(list) as File[]) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (seen.has(key)) continue;
      seen.add(key);
      files.push(file);
    }
    if (!files.length) return;
    setIsUploadingCertificates(true);
    setInventorySaveError('');
    setInventorySaveOk('');
    try {
      const presignPath = `/api/v1/crm/orders/${order.id}/certificates/presign`;
      const presignRes = await fetchWithFallback(presignPath, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          files: files.map((f) => ({ name: f.name, size: f.size })),
        }),
      });

      const presignJson = (await presignRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!presignRes.ok && presignRes.status !== 409) {
        throw new Error(
          extractApiErrorMessage(presignJson, 'Unable to prepare certificate upload.'),
        );
      }

      let result: FormDataPostResult | null = null;

      if (presignRes.ok) {
        const uploadsUnknown = (presignJson?.data as Record<string, unknown> | undefined)?.uploads;
        const uploads = Array.isArray(uploadsUnknown) ? uploadsUnknown : [];
        const slotsOk =
          uploads.length === files.length &&
          uploads.every(
            (u) =>
              u &&
              typeof u === 'object' &&
              typeof (u as { url?: string }).url === 'string' &&
              typeof (u as { path?: string }).path === 'string',
          );

        if (slotsOk) {
          const slots = uploads as Array<{ path: string; url: string; headers?: Record<string, string> }>;
          try {
            await Promise.all(
              slots.map((slot, i) => putBlobToPresignedUrl(slot.url, files[i], slot.headers ?? {})),
            );
            const registerPath = `/api/v1/crm/orders/${order.id}/certificates/register`;
            const registerRes = await fetchWithFallback(registerPath, {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: JSON.stringify({
                rows: slots.map((slot, i) => ({ path: slot.path, name: files[i].name })),
              }),
            });
            const registerJson = (await registerRes.json().catch(() => ({}))) as Record<string, unknown>;
            if (registerRes.ok) {
              result = { ok: true, status: registerRes.status, json: registerJson };
            }
          } catch {
            result = null;
          }
        }
      }

      if (!result) {
        const formData = new FormData();
        for (const file of files) {
          formData.append('certificates[]', file);
        }
        result = await postFormDataExpectJson(`/api/v1/crm/orders/${order.id}/certificates`, formData);
      }

      if (!result.ok) {
        if (result.status === 401) {
          throw new Error(
            'Not signed in for this exact site URL (session is per-origin). Use the same host you used at login—e.g. do not mix localhost and 127.0.0.1—or sign in again.',
          );
        }
        throw new Error(extractApiErrorMessage(result.json, 'Unable to upload certificates.'));
      }

      const json = result.json;
      const mergedFromServer = Array.isArray(json?.data) ? json.data : [];
      const normalized = normalizeCertificateItems(mergedFromServer);

      if (normalized.length === 0) {
        setInventorySaveError(
          String(json?.message ?? '').trim() ||
            'Upload finished but no certificate list was returned. Check API response and storage permissions.',
        );
        return;
      }

      setCertificates(normalized);
      setInventorySaveOk('Certificates uploaded.');

      const syncOrder = json?.order as Record<string, unknown> | undefined;
      if (syncOrder && onInventoryDetailSaved) {
        const patch = orderPatchFromApiData(syncOrder);
        if (Object.keys(patch).length > 0) {
          onInventoryDetailSaved(order.id, patch);
        }
      }
    } catch (error) {
      setInventorySaveError(error instanceof Error ? error.message : 'Unable to upload certificates.');
    } finally {
      setIsUploadingCertificates(false);
      input.value = '';
    }
  };

  const openCertificate = async (certIndex: number, download: boolean) => {
    const qs = download ? '?download=1' : '';
    const apiPath = `/api/v1/crm/orders/${order.id}/certificates/${certIndex}/link${qs}`;
    setInventorySaveError('');
    try {
      const res = await fetchWithFallback(apiPath, {
        headers: { Accept: 'application/json' },
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 401) {
          setInventorySaveError(
            'Not signed in for this site URL. Use the same host as login (do not mix localhost and 127.0.0.1), or sign in again.',
          );
          return;
        }
        setInventorySaveError(extractApiErrorMessage(json, 'Unable to get certificate link.'));
        return;
      }
      const data = json?.data as Record<string, unknown> | undefined;
      const url = String(data?.url ?? '').trim();
      if (!url) {
        setInventorySaveError('No file link returned.');
        return;
      }
      const safeName = String(certificates[certIndex]?.name ?? '').trim() || 'certificate.pdf';
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName;
        a.rel = 'noopener';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        const w = window.open(url, '_blank', 'noopener,noreferrer');
        if (!w) {
          setInventorySaveError('Popup blocked. Allow popups for this site or use Download.');
        }
      }
    } catch (error) {
      setInventorySaveError(error instanceof Error ? error.message : 'Could not open certificate.');
    }
  };

  const handlePickupPhotosUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const list = input.files;
    if (!list?.length) return;
    const seen = new Set<string>();
    const files: File[] = [];
    for (const file of Array.from(list) as File[]) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (seen.has(key)) continue;
      seen.add(key);
      files.push(file);
    }
    if (!files.length) return;
    setIsUploadingPickupPhotos(true);
    setPickupPhotoError('');
    try {
      const presignPath = `/api/v1/crm/orders/${order.id}/pickup-photos/presign`;
      const presignRes = await fetchWithFallback(presignPath, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          files: files.map((f) => ({ name: f.name, size: f.size })),
        }),
      });

      const presignJson = (await presignRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!presignRes.ok && presignRes.status !== 409) {
        throw new Error(
          extractApiErrorMessage(presignJson, 'Unable to prepare pickup photo upload.'),
        );
      }

      let result: FormDataPostResult | null = null;

      if (presignRes.ok) {
        const uploadsUnknown = (presignJson?.data as Record<string, unknown> | undefined)?.uploads;
        const uploads = Array.isArray(uploadsUnknown) ? uploadsUnknown : [];
        const slotsOk =
          uploads.length === files.length &&
          uploads.every(
            (u) =>
              u &&
              typeof u === 'object' &&
              typeof (u as { url?: string }).url === 'string' &&
              typeof (u as { path?: string }).path === 'string',
          );

        if (slotsOk) {
          const slots = uploads as Array<{ path: string; url: string; headers?: Record<string, string> }>;
          try {
            await Promise.all(
              slots.map((slot, i) => putBlobToPresignedUrl(slot.url, files[i], slot.headers ?? {})),
            );
            const registerPath = `/api/v1/crm/orders/${order.id}/pickup-photos/register`;
            const registerRes = await fetchWithFallback(registerPath, {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: JSON.stringify({
                rows: slots.map((slot, i) => ({ path: slot.path, name: files[i].name })),
              }),
            });
            const registerJson = (await registerRes.json().catch(() => ({}))) as Record<string, unknown>;
            if (registerRes.ok) {
              result = { ok: true, status: registerRes.status, json: registerJson };
            }
          } catch {
            result = null;
          }
        }
      }

      if (!result) {
        const formData = new FormData();
        for (const file of files) {
          formData.append('pickup_photos[]', file);
        }
        result = await postFormDataExpectJson(`/api/v1/crm/orders/${order.id}/pickup-photos`, formData);
      }

      if (!result.ok) {
        if (result.status === 401) {
          throw new Error(
            'Not signed in for this exact site URL (session is per-origin). Use the same host you used at login—e.g. do not mix localhost and 127.0.0.1—or sign in again.',
          );
        }
        throw new Error(extractApiErrorMessage(result.json, 'Unable to upload pickup photos.'));
      }

      const json = result.json;
      const mergedFromServer = Array.isArray(json?.data) ? json.data : [];
      const normalized = normalizeCertificateItems(mergedFromServer);

      if (normalized.length === 0) {
        setPickupPhotoError(
          String(json?.message ?? '').trim() ||
            'Upload finished but no photo list was returned. Check API response and storage permissions.',
        );
        return;
      }

      setPickupPhotos(normalized);

      const syncOrder = json?.order as Record<string, unknown> | undefined;
      if (syncOrder && onInventoryDetailSaved) {
        const patch = orderPatchFromApiData(syncOrder);
        if (Object.keys(patch).length > 0) {
          onInventoryDetailSaved(order.id, patch);
        }
      }
    } catch (error) {
      setPickupPhotoError(error instanceof Error ? error.message : 'Unable to upload pickup photos.');
    } finally {
      setIsUploadingPickupPhotos(false);
      input.value = '';
    }
  };

  const openPickupPhoto = async (photoIndex: number, download: boolean) => {
    const qs = download ? '?download=1' : '';
    const apiPath = `/api/v1/crm/orders/${order.id}/pickup-photos/${photoIndex}/link${qs}`;
    setPickupPhotoError('');
    try {
      const res = await fetchWithFallback(apiPath, {
        headers: { Accept: 'application/json' },
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 401) {
          setPickupPhotoError(
            'Not signed in for this site URL. Use the same host as login (do not mix localhost and 127.0.0.1), or sign in again.',
          );
          return;
        }
        setPickupPhotoError(extractApiErrorMessage(json, 'Unable to get pickup photo link.'));
        return;
      }
      const data = json?.data as Record<string, unknown> | undefined;
      const url = String(data?.url ?? '').trim();
      if (!url) {
        setPickupPhotoError('No file link returned.');
        return;
      }
      const safeName = String(pickupPhotos[photoIndex]?.name ?? '').trim() || 'photo.jpg';
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName;
        a.rel = 'noopener';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        const w = window.open(url, '_blank', 'noopener,noreferrer');
        if (!w) {
          setPickupPhotoError('Popup blocked. Allow popups for this site or use Download.');
        }
      }
    } catch (error) {
      setPickupPhotoError(error instanceof Error ? error.message : 'Could not open pickup photo.');
    }
  };

  const removePickupPhotoAt = async (photoIndex: number) => {
    if (!(await confirmAction(confirmRemoveRecord('this pickup photo')))) return;
    setPickupPhotoError('');
    setRemovingPickupPhotoIndex(photoIndex);
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}/pickup-photos/${photoIndex}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 401) {
          setPickupPhotoError(
            'Not signed in for this site URL. Use the same host as login (do not mix localhost and 127.0.0.1), or sign in again.',
          );
          return;
        }
        setPickupPhotoError(extractApiErrorMessage(json, 'Unable to remove pickup photo.'));
        return;
      }
      const mergedFromServer = Array.isArray(json?.data) ? json.data : [];
      setPickupPhotos(normalizeCertificateItems(mergedFromServer as any[]));
      const syncOrder = json?.order as Record<string, unknown> | undefined;
      if (syncOrder && onInventoryDetailSaved) {
        const patch = orderPatchFromApiData(syncOrder);
        if (Object.keys(patch).length > 0) {
          onInventoryDetailSaved(order.id, patch);
        }
      }
    } catch (error) {
      setPickupPhotoError(error instanceof Error ? error.message : 'Unable to remove pickup photo.');
    } finally {
      setRemovingPickupPhotoIndex(null);
    }
  };

  const buildRoughSummaryPayloadFromState = () =>
    buildRoughSummaryPayload(
      roughSummaryLines.map((l) => ({
        device_type: l.device_type,
        count: l.count,
        weight_lbs: l.weight_lbs,
        weight_mode: l.weight_mode,
      })),
    );

  const patchSummaryTableOnly = async (
    inventoryDetailBody: Record<string, unknown>,
    extraTopLevel: Record<string, unknown> = {},
  ): Promise<{ patch: OrderSavedPatch; mergePreserved: string[] }> => {
    const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        inventory_detail: sanitizeInventoryDetailForSave(inventoryDetailBody),
        ...summaryTableMergePayload(),
        ...extraTopLevel,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(extractApiErrorMessage(json, 'Unable to save summary table.'));
    }
    const mergePreserved = Array.isArray(json?.summary_row_merge_preserved)
      ? (json.summary_row_merge_preserved as string[])
      : [];
    return { patch: orderPatchFromApiData(json?.data), mergePreserved };
  };

  const summaryMergePreservedMessage = (keys: string[]): string | null => {
    if (keys.length === 0) return null;
    const count = keys.length;
    return `${count} row${count === 1 ? '' : 's'} updated by another user ${count === 1 ? 'was' : 'were'} kept from the server.`;
  };

  const lockSummaryTableAndCompleteSerialization = async (options?: { propagateError?: boolean }) => {
    if (!canEditSummaryTableSection) return;
    setSummaryLockConfirmOpen(false);
    setIsSavingSummaryLock(true);
    setSummaryLockError('');
    setInventorySaveError('');
    try {
      let inventoryDetailBody: Record<string, unknown>;

      if (isSimpleInventoryView) {
        const effectiveSimpleSummaryRows = autoWeightSimpleSummaryRows(
          simpleSummaryRows.map((row) =>
            editingSimpleRowId === row.id && simpleRowDraft ? { ...simpleRowDraft } : row,
          ),
        );
        for (const row of effectiveSimpleSummaryRows) {
          if (!String(row.device_type ?? '').trim()) {
            throw new Error('Each summary row needs a device type.');
          }
          const cnt = Number.parseInt(String(row.count ?? '').trim(), 10);
          if (!Number.isFinite(cnt) || cnt <= 0) {
            throw new Error('Count must be a whole number greater than 0 on each summary row.');
          }
          const wt = Number.parseFloat(String(row.weight_lbs ?? '').trim());
          if (!Number.isFinite(wt) || wt <= 0) {
            throw new Error('Enter a total weight (lbs) greater than 0 for each summary row.');
          }
        }
        const first = effectiveSimpleSummaryRows[0]!;
        inventoryDetailBody = {
          summary_layout: 'simple',
          summary: makeSummaryState(
            {
              device_type: first.device_type,
              order_id: first.order_number || String(order.source_order_id ?? ''),
            },
            String(order.source_order_id ?? ''),
            first.device_type,
          ),
          devices: [],
          simple_summary: effectiveSimpleSummaryRows.map((row) => ({
            order_number: String(row.order_number ?? '').trim(),
            device_type: String(row.device_type ?? '').trim(),
            count: String(row.count ?? '').trim(),
            weight_lbs: String(row.weight_lbs ?? '').trim(),
          })),
        };
      } else {
        const normalizedEntries = deviceEntries.map((entry) => {
          const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
          const count = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
          const summaries = [...entry.summaries];
          while (summaries.length < count) {
            summaries.push(
              makeSummaryState(
                { device_type: entry.inventory_type },
                String(order.source_order_id ?? ''),
                entry.inventory_type,
              ),
            );
          }
          if (summaries.length > count) {
            summaries.length = count;
          }
          return {
            ...entry,
            inventory_number: String(count),
            summaries,
          };
        });
        if (normalizedEntries.length === 0) {
          throw new Error('Add at least one summary table row before locking.');
        }
        assertNoDuplicateSummaryIdentifiers(normalizedEntries);
        inventoryDetailBody = {
          summary_layout: 'detailed',
          summary:
            normalizedEntries[0]?.summaries?.[0] ?? emptySummaryTableStub(),
          devices: normalizedEntries.flatMap((entry) =>
            entry.summaries.map((summary, idx) => ({
              inventory_type: String((summary.device_type || entry.inventory_type || '') as string).trim(),
              inventory_number: String(idx + 1),
              summary,
            })),
          ),
          simple_summary: [],
        };
      }

      const { patch, mergePreserved } = await patchSummaryTableOnly(inventoryDetailBody, {
        lock_summary_table: true,
        current_statuses: {
          serialization: 'serialization_completed',
        },
      });
      if (patch.crm_payload_json) {
        const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
        const sid = String(order.source_order_id ?? '');
        const simple = parseInitialSimpleRows(savedDetail, sid);
        setSimpleSummaryRows(simple);
        const nextEntries = buildDeviceEntriesFromDetail(savedDetail, sid, simple);
        setDeviceEntries(nextEntries);
        resetSummaryTableMergeState(savedDetail, nextEntries, simple);
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setSummaryTableDirty(false);
      setEditingSimpleRowId(null);
      setSimpleRowDraft(null);
      setEditingSummaryRowKey(null);
      setSummaryLockError('');
      setSummaryTableSaveError('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to lock summary table.';
      if (isSerializationTableSaveMessage(message)) {
        setSummaryTableSaveError(message);
        setSummaryLockError('');
      } else {
        setSummaryLockError(message);
        setSummaryTableSaveError('');
      }
      setInventorySaveError('');
      if (options?.propagateError) {
        throw error instanceof Error ? error : new Error(message);
      }
    } finally {
      setIsSavingSummaryLock(false);
    }
  };

  const saveRoughWeightTable = async () => {
    if (!canEditRoughWeightSection) return;
    if (!(await confirmAction(confirmUpdateRecord('rough weight estimate')))) return;
    setIsSavingRoughTable(true);
    setRoughLockError('');
    setInventorySaveError('');
    try {
      const roughPartialInvalid = roughSummaryLines.some((l) => {
        const d = String(l.device_type ?? '').trim();
        const c = String(l.count ?? '').trim();
        const w = String(l.weight_lbs ?? '').trim();
        if (!d && !c && !w) return false;
        if (!d || !isValidRoughCount(c)) return true;
        if (l.weight_mode === 'manual') {
          const wt = Number.parseFloat(w);
          if (!Number.isFinite(wt) || wt <= 0) return true;
        }
        return false;
      });
      if (roughPartialInvalid) {
        throw new Error(
          'Finish each started line (device type and count). For Manual lbs, enter weight; for Auto, use a type from Settings.',
        );
      }

      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          inventory_detail: {
            rough_summary: buildRoughSummaryPayloadFromState(),
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save rough weight table.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setRoughSummaryLines(
          parseRoughSummaryLines((patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>),
        );
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setRoughTableDirty(false);
      setInventorySaveOk('Rough weight table saved.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save rough weight table.';
      setRoughLockError(message);
      setInventorySaveError(message);
    } finally {
      setIsSavingRoughTable(false);
    }
  };

  const lockRoughWeightAndCompleteSorting = async (options?: { propagateError?: boolean }) => {
    if (!canEditRoughWeightSection) return;
    setRoughLockConfirmOpen(false);
    setIsSavingRoughLock(true);
    setRoughLockError('');
    setInventorySaveError('');
    try {
      const hasCompleteLine = roughSummaryLines.some((line) => roughLineIsComplete(line, inventoryProfiles));
      if (!hasCompleteLine) {
        throw new Error(
          'Add at least one complete rough weight line (device type, count, and weight) before locking.',
        );
      }
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          inventory_detail: {
            rough_summary: buildRoughSummaryPayloadFromState(),
          },
          lock_rough_summary: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to lock rough weight.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setRoughSummaryLines(
          parseRoughSummaryLines((patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>),
        );
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setRoughTableDirty(false);
      setRoughLockError('');
      setInventorySaveOk('Rough weight is locked.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to lock rough weight.';
      setRoughLockError(message);
      setInventorySaveError(message);
      if (options?.propagateError) {
        throw error instanceof Error ? error : new Error(message);
      }
    } finally {
      setIsSavingRoughLock(false);
    }
  };

  const unlockRoughWeightTable = async () => {
    if (!isStrictSuperAdmin || !canEditRoughWeightSection) return;
    if (!(await confirmAction({
      title: 'Unlock rough weight?',
      message: 'This unlocks the rough weight table for all users with edit permission. Order statuses will not change.',
      confirmLabel: 'Unlock',
    }))) return;
    setIsSavingRoughLock(true);
    setRoughLockError('');
    setInventorySaveError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ unlock_rough_summary: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to unlock rough weight.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setRoughSummaryLines(
          parseRoughSummaryLines((patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>),
        );
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setRoughTableDirty(false);
      setInventorySaveOk('Rough weight table unlocked.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to unlock rough weight.';
      setRoughLockError(message);
      setInventorySaveError(message);
    } finally {
      setIsSavingRoughLock(false);
    }
  };

  const unlockSummaryTable = async () => {
    if (!isStrictSuperAdmin || !canEditSummaryTableSection) return;
    if (!(await confirmAction({
      title: 'Unlock summary table?',
      message: 'This unlocks the summary table for all users with edit permission. Order statuses will not change.',
      confirmLabel: 'Unlock',
    }))) return;
    setIsSavingSummaryLock(true);
    setSummaryLockError('');
    setInventorySaveError('');
    try {
      const { patch } = await patchSummaryTableOnly({}, { unlock_summary_table: true });
      if (patch.crm_payload_json) {
        const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
        const sid = String(order.source_order_id ?? '');
        const simple = parseInitialSimpleRows(savedDetail, sid);
        setSimpleSummaryRows(simple);
        const nextEntries = buildDeviceEntriesFromDetail(savedDetail, sid, simple);
        setDeviceEntries(nextEntries);
        resetSummaryTableMergeState(savedDetail, nextEntries, simple);
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setSummaryTableDirty(false);
      setInventorySaveOk('Summary table unlocked.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to unlock summary table.';
      setSummaryLockError(message);
      setInventorySaveError(message);
    } finally {
      setIsSavingSummaryLock(false);
    }
  };

  const saveInventoryDetail = async (options?: { summaryTableOnly?: boolean }) => {
    const requestId = ++saveInventoryDetailRequestRef.current;

    if (!options?.summaryTableOnly && !canEditFullOrder) return;

    const saveLabel = options?.summaryTableOnly ? 'summary table' : 'inventory details';
    if (!(await confirmAction(confirmUpdateRecord(saveLabel)))) return;

    if (hasBlockingUnknownTypes) {
      setInventorySaveError(
        'Add missing inventory types in Settings (with weight, and dimensions for volume) before saving.',
      );
      setInventorySaveOk('');
      return;
    }

    if (options?.summaryTableOnly) {
      if (!canEditSummaryTableSection) return;
      setIsSavingInventoryDetail(true);
      setInventorySaveError('');
      setSummaryTableSaveError('');
      setInventorySaveOk('');
      try {
        let mergePreserved: string[] = [];
        if (isSimpleInventoryView) {
          const effectiveSimpleSummaryRows = autoWeightSimpleSummaryRows(
            simpleSummaryRows.map((row) =>
              editingSimpleRowId === row.id && simpleRowDraft ? { ...simpleRowDraft } : row,
            ),
          );
          for (const row of effectiveSimpleSummaryRows) {
            if (!String(row.device_type ?? '').trim()) {
              throw new Error('Each summary row needs a device type.');
            }
            const cnt = Number.parseInt(String(row.count ?? '').trim(), 10);
            if (!Number.isFinite(cnt) || cnt <= 0) {
              throw new Error('Count must be a whole number greater than 0 on each summary row.');
            }
            const wt = Number.parseFloat(String(row.weight_lbs ?? '').trim());
            if (!Number.isFinite(wt) || wt <= 0) {
              throw new Error('Enter a total weight (lbs) greater than 0 for each summary row.');
            }
          }
          const first = effectiveSimpleSummaryRows[0]!;
          const simpleSave = await patchSummaryTableOnly({
            summary_layout: 'simple',
            summary: makeSummaryState(
              {
                device_type: first.device_type,
                order_id: first.order_number || String(order.source_order_id ?? ''),
              },
              String(order.source_order_id ?? ''),
              first.device_type,
            ),
            devices: [],
            simple_summary: effectiveSimpleSummaryRows.map((row) => ({
              order_number: String(row.order_number ?? '').trim(),
              device_type: String(row.device_type ?? '').trim(),
              count: String(row.count ?? '').trim(),
              weight_lbs: String(row.weight_lbs ?? '').trim(),
            })),
          });
          const patch = simpleSave.patch;
          mergePreserved = simpleSave.mergePreserved;
          if (patch.crm_payload_json) {
            const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
            const sid = String(order.source_order_id ?? '');
            const mergedSimple = parseInitialSimpleRows(savedDetail, sid);
            setSimpleSummaryRows(mergedSimple);
            resetSummaryTableMergeState(savedDetail, [], mergedSimple);
          } else {
            setSimpleSummaryRows(effectiveSimpleSummaryRows);
            resetSummaryTableMergeState(
              (patch.crm_payload_json?.inventory_detail ?? {}) as Record<string, unknown>,
              [],
              effectiveSimpleSummaryRows,
            );
          }
          if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
            onInventoryDetailSaved(order.id, patch);
          }
          setEditingSimpleRowId(null);
          setSimpleRowDraft(null);
        } else {
          const invalidCountEntry = deviceEntries.find((entry) => {
            const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
            return !Number.isFinite(parsed) || parsed <= 0;
          });
          if (invalidCountEntry) {
            throw new Error('Inventory number must be greater than 0 for all device types.');
          }
          const normalizedEntries = deviceEntries.map((entry) => {
            const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
            const count = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
            const summaries = [...entry.summaries];
            while (summaries.length < count) {
              summaries.push(
                makeSummaryState(
                  { device_type: entry.inventory_type },
                  String(order.source_order_id ?? ''),
                  entry.inventory_type,
                ),
              );
            }
            if (summaries.length > count) {
              summaries.length = count;
            }
            return {
              ...entry,
              inventory_number: String(count),
              summaries,
            };
          });
          assertNoDuplicateSummaryIdentifiers(normalizedEntries);
          setDeviceEntries(normalizedEntries);
          const detailedSave = await patchSummaryTableOnly({
            summary_layout: 'detailed',
            summary:
              normalizedEntries[0]?.summaries?.[0] ?? emptySummaryTableStub(),
            devices: normalizedEntries.flatMap((entry) =>
              entry.summaries.map((summary, idx) => ({
                inventory_type: String(
                  (summary.device_type || entry.inventory_type || '') as string,
                ).trim(),
                inventory_number: String(idx + 1),
                summary,
              })),
            ),
            simple_summary: [],
          });
          const patch = detailedSave.patch;
          mergePreserved = detailedSave.mergePreserved;
          if (patch.crm_payload_json) {
            const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
            const sid = String(order.source_order_id ?? '');
            const simple = parseInitialSimpleRows(savedDetail, sid);
            setSimpleSummaryRows(simple);
            const nextEntries = buildDeviceEntriesFromDetail(savedDetail, sid, simple);
            setDeviceEntries(nextEntries);
            resetSummaryTableMergeState(savedDetail, nextEntries, simple);
          }
          if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
            onInventoryDetailSaved(order.id, patch);
          }
          setEditingSummaryRowKey(null);
        }
        setSummaryTableDirty(false);
        if (requestId === saveInventoryDetailRequestRef.current) {
          setSummaryTableSaveError('');
          setInventorySaveError('');
          const mergeNote = summaryMergePreservedMessage(mergePreserved);
          setInventorySaveOk(
            mergeNote ? `Summary table saved. ${mergeNote}` : 'Summary table saved.',
          );
        }
      } catch (error) {
        if (requestId === saveInventoryDetailRequestRef.current) {
          reportSerializationTableSaveError(
            error instanceof Error ? error.message : 'Unable to save summary table.',
          );
        }
      } finally {
        if (requestId === saveInventoryDetailRequestRef.current) {
          setIsSavingInventoryDetail(false);
        }
      }
      return;
    }

    const certificatesPayload = certificates
      .map((file) => ({
        name: String(file.name ?? '').trim(),
        url: file.url ?? null,
        path: file.path ?? null,
      }))
      .filter((file) => file.name !== '');

    const roughPartialInvalid = roughSummaryLines.some((l) => {
      const d = String(l.device_type ?? '').trim();
      const c = String(l.count ?? '').trim();
      const w = String(l.weight_lbs ?? '').trim();
      if (!d && !c && !w) return false;
      if (!d || !isValidRoughCount(c)) return true;
      if (l.weight_mode === 'manual') {
        const wt = Number.parseFloat(w);
        if (!Number.isFinite(wt) || wt <= 0) return true;
      }
      return false;
    });
    if (roughPartialInvalid) {
      setInventorySaveError(
        'Rough summary: finish each started line (device type and count like 1, 2 box, or 1 bin). For rows on Manual lbs, enter weight; for Auto (settings), use a type that exists in Settings.',
      );
      setInventorySaveOk('');
      return;
    }

    const roughSummaryPayload = buildRoughSummaryPayloadFromState();

    if (isSimpleInventoryView) {
      const effectiveSimpleSummaryRows = summaryLockedForEdit
        ? autoWeightSimpleSummaryRows(simpleSummaryRows)
        : autoWeightSimpleSummaryRows(
            simpleSummaryRows.map((row) =>
              editingSimpleRowId === row.id && simpleRowDraft ? { ...simpleRowDraft } : row,
            ),
          );
      if (!summaryLockedForEdit) {
      for (const row of effectiveSimpleSummaryRows) {
        if (!String(row.device_type ?? '').trim()) {
          reportSerializationTableSaveError('Each summary row needs a device type.');
          return;
        }
        const cnt = Number.parseInt(String(row.count ?? '').trim(), 10);
        if (!Number.isFinite(cnt) || cnt <= 0) {
          reportSerializationTableSaveError('Count must be a whole number greater than 0 on each summary row.');
          return;
        }
        const wt = Number.parseFloat(String(row.weight_lbs ?? '').trim());
        if (!Number.isFinite(wt) || wt <= 0) {
          reportSerializationTableSaveError('Enter a total weight (lbs) greater than 0 for each summary row.');
          return;
        }
      }
      }
      const first = effectiveSimpleSummaryRows[0]!;
      const summaryStub = makeSummaryState(
        {
          device_type: first.device_type,
          order_id: first.order_number || String(order.source_order_id ?? ''),
        },
        String(order.source_order_id ?? ''),
        first.device_type,
      );
      setIsSavingInventoryDetail(true);
      setInventorySaveError('');
      setInventorySaveOk('');
      try {
        const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...servicesSelectionPatchBody,
            pickup_date: pickupDate || null,
            pickup_address_id: pickupAddressId ? Number(pickupAddressId) : null,
            ...summaryTableMergePayload(),
            inventory_detail: sanitizeInventoryDetailForSave({
              ...pickupInventoryDetailPatch(
                pickupBy,
                pickupByOptions,
                accountManager,
                deliveredDate,
                bol,
                trackingNumber,
              ),
              summary_layout: 'simple',
              summary: summaryStub,
              devices: [],
              simple_summary: effectiveSimpleSummaryRows.map((row) => ({
                order_number: String(row.order_number ?? '').trim(),
                device_type: String(row.device_type ?? '').trim(),
                count: String(row.count ?? '').trim(),
                weight_lbs: String(row.weight_lbs ?? '').trim(),
              })),
              rough_summary: roughSummaryPayload,
              certificates: certificatesPayload,
            }),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(extractApiErrorMessage(json, 'Unable to save inventory detail changes.'));
        }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
        const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
        const sid = String(order.source_order_id ?? '');
        const simple = parseInitialSimpleRows(savedDetail, sid);
        setSimpleSummaryRows(simple);
        const nextEntries = buildDeviceEntriesFromDetail(savedDetail, sid, simple);
        setDeviceEntries(nextEntries);
        resetSummaryTableMergeState(savedDetail, nextEntries, simple);
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setEditingSimpleRowId(null);
      setSimpleRowDraft(null);
      setSummaryTableDirty(false);
      publishAccountManagerChange(accountManager);
      if (requestId === saveInventoryDetailRequestRef.current) {
        setSummaryTableSaveError('');
        setInventorySaveError('');
        setInventorySaveOk('Inventory detail changes saved.');
      }
      } catch (error) {
        if (requestId === saveInventoryDetailRequestRef.current) {
          reportGeneralSaveError(
            error instanceof Error ? error.message : 'Unable to save inventory detail changes.',
          );
        }
      } finally {
        if (requestId === saveInventoryDetailRequestRef.current) {
          setIsSavingInventoryDetail(false);
        }
      }
      return;
    }

    if (summaryLockedForEdit) {
      const storedDetail = inventoryDetail as Record<string, unknown>;
      setIsSavingInventoryDetail(true);
      setInventorySaveError('');
      setInventorySaveOk('');
      try {
        const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...servicesSelectionPatchBody,
            pickup_date: pickupDate || null,
            pickup_address_id: pickupAddressId ? Number(pickupAddressId) : null,
            inventory_detail: sanitizeInventoryDetailForSave({
              ...pickupInventoryDetailPatch(
                pickupBy,
                pickupByOptions,
                accountManager,
                deliveredDate,
                bol,
                trackingNumber,
              ),
              summary_layout: storedDetail.summary_layout ?? 'detailed',
              summary: (storedDetail.summary ?? {}) as Record<string, unknown>,
              devices: (storedDetail.devices ?? []) as Record<string, unknown>[],
              simple_summary: storedDetail.simple_summary ?? [],
              rough_summary: roughSummaryPayload,
              certificates: certificatesPayload,
            }),
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(extractApiErrorMessage(json, 'Unable to save inventory detail changes.'));
        }
        const patch = orderPatchFromApiData(json?.data);
        if (patch.crm_payload_json) {
          setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
        }
        if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
          onInventoryDetailSaved(order.id, patch);
        }
        if (requestId === saveInventoryDetailRequestRef.current) {
          setInventorySaveError('');
          setInventorySaveOk('Inventory detail changes saved.');
        }
      } catch (error) {
        if (requestId === saveInventoryDetailRequestRef.current) {
          reportGeneralSaveError(
            error instanceof Error ? error.message : 'Unable to save inventory detail changes.',
          );
        }
      } finally {
        if (requestId === saveInventoryDetailRequestRef.current) {
          setIsSavingInventoryDetail(false);
        }
      }
      return;
    }

    const invalidCountEntry = deviceEntries.find((entry) => {
      const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
      return !Number.isFinite(parsed) || parsed <= 0;
    });
    if (invalidCountEntry) {
      reportSerializationTableSaveError('Inventory number must be greater than 0 for all device types.');
      return;
    }

    const normalizedEntries = deviceEntries.map((entry) => {
      const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
      const count = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
      const summaries = [...entry.summaries];
      while (summaries.length < count) {
        summaries.push(
          makeSummaryState(
            { device_type: entry.inventory_type },
            String(order.source_order_id ?? ''),
            entry.inventory_type,
          ),
        );
      }
      if (summaries.length > count) {
        summaries.length = count;
      }
      return {
        ...entry,
        inventory_number: String(count),
        summaries,
      };
    });

    const duplicateError = duplicateSummaryIdentifierError(normalizedEntries);
    if (duplicateError) {
      reportSerializationTableSaveError(duplicateError);
      return;
    }

    setDeviceEntries(normalizedEntries);
    setIsSavingInventoryDetail(true);
    setInventorySaveError('');
    setInventorySaveOk('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...servicesSelectionPatchBody,
          pickup_date: pickupDate || null,
          pickup_address_id: pickupAddressId ? Number(pickupAddressId) : null,
          ...summaryTableMergePayload(),
          inventory_detail: sanitizeInventoryDetailForSave({
            ...pickupInventoryDetailPatch(
              pickupBy,
              pickupByOptions,
              accountManager,
              deliveredDate,
              bol,
              trackingNumber,
            ),
            summary_layout: 'detailed',
            summary: normalizedEntries[0]?.summaries?.[0] ?? emptySummaryTableStub(),
            devices: normalizedEntries.flatMap((entry) =>
              entry.summaries.map((summary, idx) => ({
                inventory_type: String(
                  (summary.device_type || entry.inventory_type || '') as string,
                ).trim(),
                inventory_number: String(idx + 1),
                summary,
              })),
            ),
            simple_summary: [],
            rough_summary: roughSummaryPayload,
            certificates: certificatesPayload,
          }),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save inventory detail changes.'));
      }
      const patch = orderPatchFromApiData(json?.data);
      if (patch.crm_payload_json) {
        setServicesSelectionAudit(parseServicesSelectionAudit(patch.crm_payload_json));
        const savedDetail = (patch.crm_payload_json.inventory_detail ?? {}) as Record<string, unknown>;
        const sid = String(order.source_order_id ?? '');
        const simple = parseInitialSimpleRows(savedDetail, sid);
        setSimpleSummaryRows(simple);
        const nextEntries = buildDeviceEntriesFromDetail(savedDetail, sid, simple);
        setDeviceEntries(nextEntries);
        resetSummaryTableMergeState(savedDetail, nextEntries, simple);
      }
      if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
        onInventoryDetailSaved(order.id, patch);
      }
      setEditingSummaryRowKey(null);
      setSummaryTableDirty(false);
      publishAccountManagerChange(accountManager);
      if (requestId === saveInventoryDetailRequestRef.current) {
        setSummaryTableSaveError('');
        setInventorySaveError('');
        setInventorySaveOk('Inventory detail changes saved.');
      }
    } catch (error) {
      if (requestId === saveInventoryDetailRequestRef.current) {
        reportGeneralSaveError(
          error instanceof Error ? error.message : 'Unable to save inventory detail changes.',
        );
      }
    } finally {
      if (requestId === saveInventoryDetailRequestRef.current) {
        setIsSavingInventoryDetail(false);
      }
    }
  };

  const orderDetailHeader = useMemo(
    () => (
      <div className="space-y-2">
        {embedded ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {showPushToMarketplace ? (
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                disabled={pushToMarketplaceLoading}
                onClick={() => void handlePushToMarketplace()}
              >
                <Store size={14} aria-hidden />
                {pushToMarketplaceLoading ? 'Pushing…' : 'Push to Marketplace'}
              </button>
            ) : null}
            {crossLinks}
            {!isMarketplaceView && canEditFullOrder ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void saveInventoryDetail()}
                disabled={isSavingInventoryDetail || hasBlockingUnknownTypes}
              >
                {isSavingInventoryDetail ? 'Saving...' : 'Save Changes'}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-divider bg-[color-mix(in_srgb,var(--bg-card)_88%,transparent)] px-3 py-3 shadow-[0_10px_30px_color-mix(in_srgb,var(--card-shadow)_45%,transparent),inset_0_1px_0_var(--card-shine)] sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div
              className="pointer-events-none absolute -left-12 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full bg-accent/10 blur-2xl"
              aria-hidden
            />
            <div className="relative flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={handleBack}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-divider bg-subtle text-muted shadow-sm transition-all duration-200 hover:-translate-x-0.5 hover:border-accent/35 hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                aria-label="Back to orders"
                title="Back to orders"
              >
                <ArrowLeft size={17} aria-hidden />
              </button>
              <div className="min-w-0">
                <p className="label-mono flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_7px_var(--accent)]" aria-hidden />
                  {isMarketplaceView ? 'Marketplace' : 'Order Detail'}
                </p>
                <h2 className="font-display mt-0.5 truncate text-2xl font-bold leading-tight text-fg">
                  {order.source_order_id || `Order #${order.id}`}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted">
                  <Building2 size={13} className="shrink-0" aria-hidden />
                  <span className="truncate">{company.name}</span>
                </p>
                {isMarketplaceView && marketplacePushed ? (
                  <p className="mt-1 text-xs text-muted">
                    Order pushed {new Date(String(order.marketplace_pushed_at)).toLocaleString()}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="relative flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
              {showPushToMarketplace ? (
                <button
                  type="button"
                  className="btn-secondary inline-flex !h-11 items-center gap-1.5 !px-4 !py-0 text-xs"
                  disabled={pushToMarketplaceLoading}
                  onClick={() => void handlePushToMarketplace()}
                >
                  <Store size={14} aria-hidden />
                  {pushToMarketplaceLoading ? 'Pushing…' : 'Push to Marketplace'}
                </button>
              ) : null}
              {crossLinks}
              {!isMarketplaceView && canEditFullOrder ? (
                <button
                  type="button"
                  className="btn-primary ml-auto inline-flex !h-11 items-center justify-center gap-2 !px-4 !py-0 text-xs sm:ml-0"
                  onClick={() => void saveInventoryDetail()}
                  disabled={isSavingInventoryDetail || hasBlockingUnknownTypes}
                >
                  <Check size={15} aria-hidden />
                  {isSavingInventoryDetail ? 'Saving...' : 'Save Changes'}
                </button>
              ) : null}
            </div>
          </div>
        )}
        {headerAlert}
        {inventorySaveError ? (
          <ErpCardActivityLog variant="error" className="mt-2" title="Could not save" message={inventorySaveError} />
        ) : null}
        {inventorySaveOk ? (
          <ErpCardActivityLog variant="milestone" className="mt-2" title={inventorySaveOk} hideIcon />
        ) : null}
        {!isMarketplaceView && hasBlockingUnknownTypes ? (
          <StatusNotice
            tone="warning"
            title="Device / inventory type not in ERP"
            actions={
              <button type="button" className="btn-primary px-3 py-1.5 text-xs" onClick={handleGoToInventorySettings}>
                Open Settings
              </button>
            }
          >
            <p className="mt-1 text-muted">
              Not defined under Settings → Inventory Types (match Type column or CSV{' '}
              <span className="font-mono">inventory_type</span>):{' '}
              <span className="font-medium text-fg">{inventoryAnalysis.unknownTypeLabels.join(', ')}</span>
            </p>
            <p className="mt-2 text-xs text-muted">
              Add each type with default weight (lbs). For volume, add length, width, and height in inches. Save is
              blocked until every row type exists in Settings.
            </p>
          </StatusNotice>
        ) : null}
      </div>
    ),
    [
      embedded,
      crossLinks,
      showPushToMarketplace,
      marketplaceWorkflowReady,
      pushToMarketplaceLoading,
      onPushToMarketplace,
      isMarketplaceView,
      canEditFullOrder,
      isSavingInventoryDetail,
      hasBlockingUnknownTypes,
      handleBack,
      order.id,
      order.source_order_id,
      order.marketplace_pushed_at,
      company.name,
      headerAlert,
      inventorySaveError,
      inventorySaveOk,
      inventoryAnalysis.unknownTypeLabels,
      saveInventoryDetail,
      goToInventorySettingsInner,
      handleGoToInventorySettings,
    ],
  );

  const headerShellClass = stickyHeader
    ? 'sticky top-0 z-30 -mx-4 space-y-2 px-4 py-2 backdrop-blur-xl lg:-mx-6 lg:px-6'
    : 'space-y-2';

  return (
    <div className="space-y-6">
      <div className="space-y-6">
      <div
        className={headerShellClass}
        style={
          stickyHeader
            ? { backgroundColor: 'color-mix(in srgb, var(--subtle) 86%, transparent)' }
            : undefined
        }
      >
        {orderDetailHeader}
      </div>

      {!isMarketplaceView && sectionAccess.view('status') ? (
        <div className="-mt-2">
          <OrderStatusTimeline
            currentStatuses={order.current_statuses}
            statuses={order.statuses}
            activity={statusTimelineActivity}
            activeInhouseTracks={activeInhouseTracks}
            showItadSerializationWorkflow
            itadWorkflowOrder={{
              current_statuses: order.current_statuses,
              statuses: order.statuses,
              status: order.status,
              crm_payload_json: order.crm_payload_json,
              services: order.services,
            }}
            footer={
              sectionAccess.view('inbound') ? (
              <div
                ref={inboundProcessingStatusRef}
                className={cn('order-status-stepper__inbound', inboundMenuAnchor && 'relative z-40')}
              >
                <span className="order-status-stepper__inbound-label">Inbound stage</span>
                {serializationCompleted ? (
                  <span className="order-status-stepper__inbound-value">
                    {inboundAssetProcessingStatusShortLabel(inboundProcessingStage)}
                  </span>
                ) : (
                  <div className="relative min-w-0 flex-1 sm:max-w-[15rem]">
                    <button
                      id="inbound-asset-processing-status"
                      type="button"
                      disabled={savingInboundProcessingStatus || !canUpdateAnyInboundProcessingStatus(storedPermissions)}
                      onClick={(event) => {
                        if (inboundMenuAnchor) {
                          setInboundMenuAnchor(null);
                          return;
                        }
                        setInboundMenuAnchor(event.currentTarget);
                      }}
                      className={cn(
                        'inhouse-status-trigger w-full',
                        savingInboundProcessingStatus && 'opacity-60',
                      )}
                      data-open={inboundMenuAnchor ? 'true' : undefined}
                      aria-haspopup="listbox"
                      aria-expanded={!!inboundMenuAnchor}
                      aria-label="Inbound asset processing status"
                    >
                      <span className="truncate">
                        {inboundAssetProcessingStatusShortLabel(selectedInboundProcessingStage)}
                      </span>
                      <ChevronDown
                        className={cn(
                          'inhouse-status-trigger__chevron',
                          inboundMenuAnchor && 'inhouse-status-trigger__chevron--open',
                        )}
                        aria-hidden
                      />
                    </button>
                    <FloatingPortalMenu
                      open={!!inboundMenuAnchor}
                      anchor={inboundMenuAnchor}
                      onClose={() => setInboundMenuAnchor(null)}
                      minWidth={220}
                      maxWidth={280}
                      estimatedHeight={240}
                      aria-label="Inbound asset processing status"
                    >
                      {INBOUND_ASSET_PROCESSING_STATUS_OPTIONS.map((option) => {
                        const selected = option.value === selectedInboundProcessingStage;
                        const sequenceBlocked =
                          inboundAssetProcessingStageRank(option.value) <
                          inboundAssetProcessingStageRank(inboundProcessingStage);
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors"
                            data-selected={selected ? 'true' : undefined}
                            disabled={
                              savingInboundProcessingStatus ||
                              sequenceBlocked ||
                              !canUpdateInboundProcessingStage(storedPermissions, option.value)
                            }
                            title={
                              sequenceBlocked
                                ? (inboundProcessingStageSelectionError(
                                    option.value,
                                    inboundProcessingStage,
                                  ) ?? undefined)
                                : option.label
                            }
                            onClick={() => {
                              setInboundStageDraft(option.value);
                              setInboundMenuAnchor(null);
                            }}
                          >
                            <span>{option.label}</span>
                            {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                          </button>
                        );
                      })}
                    </FloatingPortalMenu>
                  </div>
                )}
                {!serializationCompleted && canUpdateAnyInboundProcessingStatus(storedPermissions) ? (
                  <button
                    type="button"
                    className="btn-primary order-status-stepper__update-button shrink-0 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => void applyInboundStageUpdate()}
                    disabled={!inboundStageDirty || savingInboundProcessingStatus}
                  >
                    {savingInboundProcessingStatus ? 'Updating...' : 'Update'}
                  </button>
                ) : null}
                <span
                  className="inhouse-service-card__indicator inbound-processing-indicator"
                  data-stage={inboundProcessingStageKey(inboundProcessingStage)}
                  title={inboundAssetProcessingStatusLabel(inboundProcessingStage)}
                  aria-hidden
                />
                {serializationCompleted ? (
                  <span className="order-status-stepper__inbound-hint">
                    Rough weight locked — lock Summary Table to finalize serialization.
                  </span>
                ) : null}
              </div>
              ) : null
            }
          />
        </div>
      ) : null}

      {!isMarketplaceView ? (
      <>
      {sectionAccess.view('contact') ? (
      <div className="glass-card p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="label-mono">Contact</p>
          {isEditingContact ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={cancelEditContact}
                disabled={isSavingContact}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void saveContact()}
                disabled={isSavingContact}
              >
                {isSavingContact ? 'Saving...' : 'Save'}
              </button>
            </div>
          ) : sectionAccess.edit('contact') ? (
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={startEditContact}>
              Edit
            </button>
          ) : null}
        </div>
        {contactSaveError ? <p className="mt-2 text-sm text-rose">{contactSaveError}</p> : null}
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <InfoRow icon={Building2} label="HB Order ID" value={order.source_order_id || '—'} />
          {isEditingContact ? (
            <label className="flex items-center gap-3 rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <User2 size={14} className="text-muted" />
              <div className="min-w-0 flex-1">
                <p className="label-mono">Pick up POC</p>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Enter name"
                  className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
                />
              </div>
            </label>
          ) : (
            <InfoRow icon={User2} label="Pick up POC" value={contactDisplay.name || '—'} />
          )}
          {isEditingContact ? (
            <label className="flex items-center gap-3 rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <Mail size={14} className="text-muted" />
              <div className="min-w-0 flex-1">
                <p className="label-mono">Email</p>
                <input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Enter email"
                  className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
                />
              </div>
            </label>
          ) : (
            <InfoRow icon={Mail} label="Email" value={contactDisplay.email || '—'} />
          )}
          {isEditingContact ? (
            <label className="flex items-center gap-3 rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <Phone size={14} className="text-muted" />
              <div className="min-w-0 flex-1">
                <p className="label-mono">Phone</p>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Enter phone"
                  className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
                />
              </div>
            </label>
          ) : (
            <InfoRow icon={Phone} label="Phone" value={formatPhone(contactDisplay.phone || '—')} />
          )}
        </div>
      </div>
      ) : null}

      {sectionAccess.view('pickup') ? (
      <div className="glass-card p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="label-mono">Pickup details</p>
          {isEditingPickupDetails ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={cancelEditPickupDetails}
                disabled={isSavingPickupDetails}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void savePickupDetails()}
                disabled={isSavingPickupDetails}
              >
                {isSavingPickupDetails ? 'Saving...' : 'Save'}
              </button>
            </div>
          ) : sectionAccess.edit('pickup') ? (
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={openEditPickupDetails}>
              Edit
            </button>
          ) : null}
        </div>
        {pickupDetailsError ? <p className="mt-2 text-sm text-rose">{pickupDetailsError}</p> : null}
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 md:items-stretch">
          {isEditingPickupDetails ? (
            <div className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Pickup Date</p>
              <div className="mt-1">
                <MdyDatePicker
                  value={pickupDate}
                  onChange={setPickupDate}
                  minIso={minDateIso()}
                  maxIso={MAX_DATE_ISO}
                  placeholder="MM/DD/YYYY"
                  aria-label="Pickup date"
                />
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <InfoRow icon={Calendar} label="Pickup Date" value={pickupDate ? formatDate(pickupDate) : '—'} />
            </div>
          )}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Pickup By</p>
              <ThemedSelect
                embedded
                value={pickupBy}
                onChange={(event) => setPickupBy(event.target.value)}
                wrapperClassName="mt-1 w-full"
                className="text-sm"
              >
                {pickupBySelectOptions(pickupByOptions, String(inventoryDetail.pickup_by ?? pickupBy)).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </ThemedSelect>
            </label>
          ) : (
            <div className="min-w-0">
              <InfoRow icon={User2} label="Pickup By" value={pickupBy || '—'} />
            </div>
          )}

          {!isHbTeamPickupBy(pickupBy) ? (
            isEditingPickupDetails ? (
              <div className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
                <p className="label-mono">Delivery Date (Optional)</p>
                <div className="mt-1">
                  <MdyDatePicker
                    value={deliveryDate}
                    onChange={setDeliveryDate}
                    minIso={minDateIso()}
                    maxIso={MAX_DATE_ISO}
                    placeholder="MM/DD/YYYY"
                    aria-label="Delivery date"
                  />
                </div>
              </div>
            ) : (
              <div className="min-w-0">
                <InfoRow
                  icon={Calendar}
                  label="Delivery Date"
                  value={deliveryDate ? formatDate(deliveryDate) : '—'}
                />
              </div>
            )
          ) : null}

          {isEditingPickupDetails && isCarrierPickupBy(pickupBy, pickupByOptions) ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">
                Tracking number <span className="text-rose">*</span>
              </p>
              <input
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                placeholder="Enter carrier tracking number"
                required
                className="mt-1 w-full min-w-0 bg-transparent text-sm text-fg outline-none"
              />
            </label>
          ) : !isEditingPickupDetails && trackingNumber.trim() ? (
            <div className="min-w-0">
              <InfoRow icon={Package} label="Tracking number" value={trackingNumber.trim()} />
            </div>
          ) : null}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Account Manager</p>
              <ThemedSelect
                embedded
                value={accountManager}
                onChange={(event) => setAccountManager(event.target.value)}
                wrapperClassName="mt-1 w-full"
                className="text-sm"
              >
                <option value="">Select account manager</option>
                {accountManager && !accountManagerOptions.includes(accountManager) ? (
                  <option value={accountManager}>{accountManager}</option>
                ) : null}
                {accountManagerOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </ThemedSelect>
            </label>
          ) : (
            <div className="min-w-0">
              <InfoRow icon={User2} label="Account Manager" value={accountManager || '—'} />
            </div>
          )}

          <div
            className="flex min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5 md:col-span-2"
            title="Updates the company pickup address and this order without reloading."
          >
            <div className="flex items-start gap-3">
              <MapPin size={14} className="mt-0.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="label-mono">Pickup address</p>
                  {sectionAccess.edit('pickup') ? (
                  <button
                    type="button"
                    className="shrink-0 text-xs font-semibold text-accent hover:underline"
                    onClick={openAddressModal}
                  >
                    Change address
                  </button>
                  ) : null}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-snug text-fg">
                  {pickupAddressResolved ? formatAddressInline(pickupAddressResolved) : '—'}
                </p>
              </div>
            </div>
          </div>

          {isEditingPickupDetails ? (
            <div className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Completed Date</p>
              <div className="mt-1">
                <MdyDatePicker
                  value={deliveredDate}
                  onChange={setDeliveredDate}
                  minIso={minDateIso()}
                  maxIso={MAX_DATE_ISO}
                  placeholder="MM/DD/YYYY"
                  aria-label="Completed date"
                />
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <InfoRow icon={Calendar} label="Completed Date" value={deliveredDate ? formatDate(deliveredDate) : '—'} />
            </div>
          )}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">BOL (Optional)</p>
              <input
                value={bol}
                onChange={(event) => setBol(event.target.value)}
                placeholder="Enter BOL number"
                className="mt-1 w-full min-w-0 bg-transparent text-sm text-fg outline-none"
              />
            </label>
          ) : (
            <div className="min-w-0">
              <InfoRow icon={Plus} label="BOL" value={bol.trim() ? bol.trim() : '—'} />
            </div>
          )}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Inbound source (optional)</p>
              <ThemedSelect
                embedded
                value={pickupInboundSource}
                onChange={(event) =>
                  setPickupInboundSource(event.target.value as 'pallets' | 'bins' | '')
                }
                wrapperClassName="mt-1 w-full"
                className="text-sm"
              >
                <option value="">—</option>
                <option value="pallets">Pallets</option>
                <option value="bins">Bins</option>
              </ThemedSelect>
            </label>
          ) : (
            <div className="min-w-0">
              <InfoRow
                icon={Package}
                label="Inbound source (optional)"
                value={
                  pickupInboundSource === 'pallets'
                    ? 'Pallets'
                    : pickupInboundSource === 'bins'
                      ? 'Bins'
                      : '—'
                }
              />
            </div>
          )}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5">
              <p className="label-mono">Number of pallets / bins (optional)</p>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={pickupInboundCount}
                onChange={(event) => setPickupInboundCount(sanitizePickupCountInput(event.target.value))}
                placeholder="Digits only"
                className="mt-1 w-full min-w-0 bg-transparent text-sm tabular-nums text-fg outline-none"
              />
            </label>
          ) : (
            <div className="min-w-0">
              <InfoRow
                icon={Package}
                label="Number of pallets / bins (optional)"
                value={pickupInboundCount.trim() ? pickupInboundCount.trim() : '—'}
                valueClassName="tabular-nums"
              />
            </div>
          )}

          {isEditingPickupDetails ? (
            <label className="flex min-h-full min-w-0 flex-col rounded-xl border border-divider bg-subtle px-3 py-2.5 md:col-span-2">
              <p className="label-mono">Total weight (lbs, optional)</p>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={pickupTotalWeightLbs}
                onChange={(event) => setPickupTotalWeightLbs(sanitizePickupWeightInput(event.target.value))}
                placeholder="e.g. 1250 or 125.5"
                className="mt-1 w-full min-w-0 bg-transparent text-sm tabular-nums text-fg outline-none"
              />
            </label>
          ) : (
            <div className="min-w-0 md:col-span-2">
              <InfoRow
                icon={Package}
                label="Total weight (lbs, optional)"
                value={pickupTotalWeightLbs.trim() ? pickupTotalWeightLbs.trim() : '—'}
                valueClassName="tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="mt-4 space-y-3 border-t border-divider pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="label-mono">Pickup photos</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pickupNotesText ? (
                <button
                  type="button"
                  aria-label="View pickup notes"
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  onClick={() => setPickupNotesModalOpen(true)}
                >
                  <FileText size={14} />
                  Pickup notes
                </button>
              ) : null}
              {pickupSignatureDataUrl ? (
                <button
                  type="button"
                  aria-label="View pickup signature"
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  onClick={() => setPickupSignatureModalOpen(true)}
                >
                  <PenLine size={14} />
                  Pickup signature
                </button>
              ) : null}
              {canManagePickupPhotos ? (
                <>
                  <input
                    ref={pickupPhotoFileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/gif,.heic,.heif"
                    className="sr-only"
                    tabIndex={-1}
                    disabled={isUploadingPickupPhotos || removingPickupPhotoIndex !== null}
                    onChange={handlePickupPhotosUpload}
                  />
                  <button
                    type="button"
                    aria-label="Upload pickup photos"
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isUploadingPickupPhotos || removingPickupPhotoIndex !== null}
                    onClick={() => pickupPhotoFileInputRef.current?.click()}
                  >
                    <ImagePlus size={14} />
                    {isUploadingPickupPhotos ? 'Uploading…' : 'Upload photos'}
                  </button>
                </>
              ) : null}
            </div>
          </div>
          {pickupPhotoError ? <p className="text-sm text-rose">{pickupPhotoError}</p> : null}
          {pickupPhotos.length === 0 ? (
            <p className="text-sm text-muted">No pickup photos yet.</p>
          ) : (
            <PickupPhotosInteractiveStrip
              orderId={order.id}
              photos={pickupPhotos}
              onRemove={(idx) => void removePickupPhotoAt(idx)}
              onDownload={(idx) => void openPickupPhoto(idx, true)}
              removingIndex={removingPickupPhotoIndex}
              busy={isUploadingPickupPhotos || isSavingPickupDetails}
              allowRemove={canManagePickupPhotos}
              onError={(m) => setPickupPhotoError(m)}
            />
          )}
        </div>
      </div>
      ) : null}

      {sectionAccess.view('pickup') ? (
        <LeadInformationSection
          orderId={order.id}
          message={order.message}
          images={(order as ErpOrder & { lead_images_json?: unknown[] }).lead_images_json}
          canEdit={sectionAccess.edit('pickup')}
          onSaved={(patch, apiData) => {
            if (onInventoryDetailSaved && Object.keys(patch).length > 0) {
              onInventoryDetailSaved(order.id, patch, apiData);
            }
          }}
        />
      ) : null}

      {pickupNotesModalOpen && pickupNotesText ? (
        <ModalFrame onBackdropClick={() => setPickupNotesModalOpen(false)} panelClassName="max-w-lg p-0">
          <div className="border-b border-divider px-6 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-fg">Pickup notes</h3>
                <p className="mt-1 text-sm text-muted">Notes recorded for this pickup.</p>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setPickupNotesModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
          <div className="max-h-[min(60vh,24rem)] overflow-y-auto px-6 py-5">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{pickupNotesText}</p>
          </div>
        </ModalFrame>
      ) : null}

      {pickupSignatureModalOpen && pickupSignatureDataUrl ? (
        <ModalFrame onBackdropClick={() => setPickupSignatureModalOpen(false)} panelClassName="max-w-lg p-0">
          <div className="border-b border-divider px-6 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-fg">Pickup signature</h3>
                <p className="mt-1 text-sm text-muted">Customer signature captured at pickup.</p>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setPickupSignatureModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="overflow-hidden rounded-xl border border-divider bg-white p-3">
              <img
                src={pickupSignatureDataUrl}
                alt="Customer pickup signature"
                className="mx-auto max-h-[min(50vh,20rem)] w-full object-contain"
              />
            </div>
          </div>
        </ModalFrame>
      ) : null}

      {addressModalOpen ? (
        <ModalFrame onBackdropClick={closeAddressModal} panelClassName="max-w-xl p-0">
          <div className="border-b border-divider px-6 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-fg">
                  {addressDraft?.id ? 'Edit pickup address' : 'Add pickup address'}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  {addressDraft?.id
                    ? 'Changes update the company pickup address and any linked orders.'
                    : 'Creates a company pickup address. Save pickup details below to attach it to this order.'}
                </p>
              </div>
              <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={closeAddressModal}>
                Close
              </button>
            </div>
          </div>
          <div className="px-6 py-5">
            {addressSaveError ? (
              <StatusNotice tone="error" compact className="mb-4" title="Address not saved">
                {addressSaveError}
              </StatusNotice>
            ) : null}
            {addressDraft ? (
              <div className="space-y-4">
                <div>
                  <label className="label-mono">Address line 1</label>
                  <input
                    value={addressDraft.line1}
                    onChange={(e) => setAddressDraft((p) => (p ? { ...p, line1: e.target.value } : p))}
                    className="input-surface mt-1 w-full"
                  />
                </div>
                <div>
                  <label className="label-mono">Address line 2</label>
                  <input
                    value={addressDraft.line2}
                    onChange={(e) => setAddressDraft((p) => (p ? { ...p, line2: e.target.value } : p))}
                    className="input-surface mt-1 w-full"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label-mono">City</label>
                    <input
                      value={addressDraft.city}
                      onChange={(e) => setAddressDraft((p) => (p ? { ...p, city: e.target.value } : p))}
                      className="input-surface mt-1 w-full"
                    />
                  </div>
                  <div>
                    <label className="label-mono">State</label>
                    <input
                      value={addressDraft.state}
                      onChange={(e) => setAddressDraft((p) => (p ? { ...p, state: e.target.value } : p))}
                      className="input-surface mt-1 w-full"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label-mono">ZIP</label>
                    <input
                      value={addressDraft.zip}
                      onChange={(e) => setAddressDraft((p) => (p ? { ...p, zip: e.target.value } : p))}
                      className="input-surface mt-1 w-full"
                    />
                  </div>
                  <div>
                    <label className="label-mono">Country</label>
                    <input
                      value={addressDraft.country}
                      onChange={(e) => setAddressDraft((p) => (p ? { ...p, country: e.target.value } : p))}
                      className="input-surface mt-1 w-full"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary px-4 py-2 text-sm"
                    onClick={closeAddressModal}
                    disabled={isSavingAddress}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary px-4 py-2 text-sm"
                    onClick={() => void savePickupAddress()}
                    disabled={isSavingAddress}
                  >
                    {isSavingAddress ? 'Saving...' : 'Save address'}
                  </button>
                </div>
              </div>
            ) : (
              <Empty label="No pickup address selected." />
            )}
          </div>
        </ModalFrame>
      ) : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {sectionAccess.view('services') ? (
        <div className="glass-card p-6">
          <p className="label-mono">Services</p>
          {servicesSelectionLocked ? (
            <ErpCardActivityLog
              variant="milestone"
              className="mt-3"
              title="Services locked"
              badge="Ready for sorting"
              detail={servicesSelectionLockedDetail}
            />
          ) : canEditServicesSection ? (
            <p className="mt-2 text-[12px] text-muted">
              Choose ITAD services and inbound asset processing options, then lock your selections to begin sorting.
              Locking does not change inbound status; update that separately in Inbound asset processing when you are
              ready.
            </p>
          ) : (
            <p className="mt-2 text-[12px] text-muted">Selected services for this order.</p>
          )}
          {canEditServicesSection ? (
            <>
          <div className={cn('mt-4 flex flex-wrap gap-2', servicesLockedForEdit && 'opacity-90')}>
            {serviceOptions.map((service) => {
              const checked = selectedServices.includes(service);
              return (
                <button
                  key={service}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={servicesLockedForEdit}
                  onClick={() => {
                    if (servicesLockedForEdit) return;
                    setSelectedServices((prev) => {
                      if (prev.includes(service)) return prev.filter((item) => item !== service);
                      return [...prev, service];
                    });
                  }}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                    checked
                      ? 'border-accent/35 bg-accent/10 text-fg'
                      : 'border-divider bg-subtle text-muted hover:text-fg',
                    servicesLockedForEdit && 'cursor-not-allowed',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                      checked ? 'border-accent bg-accent text-white' : 'border-divider bg-transparent text-transparent',
                    )}
                    aria-hidden
                  >
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span className="whitespace-nowrap">{service}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 border-t border-divider pt-6">
            <p className="label-mono">Inbound Asset Processing Services</p>
            <div className={cn('mt-4 flex flex-wrap gap-2', servicesLockedForEdit && 'opacity-90')}>
              {SERIALIZATION_SERVICE_OPTIONS.map((service) => {
                const checked = selectedSerializationServices.includes(service);
                const disabled = isSerializationServiceDisabled(selectedSerializationServices, service);
                return (
                  <button
                    key={service}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-disabled={disabled}
                    disabled={disabled || servicesLockedForEdit}
                    onClick={() => {
                      if (servicesLockedForEdit) return;
                      setSelectedSerializationServices((prev) => toggleSerializationServiceSelection(prev, service));
                    }}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                      checked
                        ? 'border-accent/35 bg-accent/10 text-fg'
                        : 'border-divider bg-subtle text-muted hover:text-fg',
                      disabled && 'cursor-not-allowed opacity-50 hover:text-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                        checked ? 'border-accent bg-accent text-white' : 'border-divider bg-transparent text-transparent',
                      )}
                      aria-hidden
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span className="whitespace-nowrap">{service}</span>
                  </button>
                );
              })}
              {customSerializationOptions.map((service) => {
                const checked = selectedSerializationServices.includes(service);
                const disabled = isSerializationServiceDisabled(selectedSerializationServices, service);
                return (
                  <button
                    key={`custom-serialization-${service}`}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-disabled={disabled}
                    disabled={disabled || servicesLockedForEdit}
                    onClick={() => {
                      if (servicesLockedForEdit) return;
                      setSelectedSerializationServices((prev) => toggleSerializationServiceSelection(prev, service));
                    }}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                      checked
                        ? 'border-accent/35 bg-accent/10 text-fg'
                        : 'border-divider bg-subtle text-muted hover:text-fg',
                      disabled && 'cursor-not-allowed opacity-50 hover:text-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                        checked ? 'border-accent bg-accent text-white' : 'border-divider bg-transparent text-transparent',
                      )}
                      aria-hidden
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span className="whitespace-nowrap">{service}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={customSerializationService}
                onChange={(e) => setCustomSerializationService(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCustomSerializationService();
                  }
                }}
                placeholder="Custom inbound asset processing service"
                disabled={serializationCustomInputDisabled || servicesLockedForEdit}
                className="input-surface w-full disabled:cursor-not-allowed disabled:opacity-60"
              />
              <button
                type="button"
                className="btn-secondary inline-flex shrink-0 items-center justify-center gap-1.5 px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                onClick={commitCustomSerializationService}
                disabled={
                  serializationCustomInputDisabled || servicesLockedForEdit || !customSerializationService.trim()
                }
              >
                <Plus size={14} />
                Add
              </button>
            </div>
          </div>
            </>
          ) : (
            <>
              {selectedServices.length === 0 && selectedSerializationServices.length === 0 ? (
                <p className="mt-4 text-sm text-muted">None selected.</p>
              ) : (
                <>
              {selectedServices.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {selectedServices.map((service) => (
                    <span
                      key={service}
                      className="inline-flex items-center rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-sm font-medium text-fg"
                    >
                      {service}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className={cn(selectedServices.length > 0 && 'mt-6 border-t border-divider pt-6')}>
                <p className="label-mono">Inbound Asset Processing Services</p>
                {selectedSerializationServices.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {selectedSerializationServices.map((service) => (
                      <span
                        key={service}
                        className="inline-flex items-center rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-sm font-medium text-fg"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted">None selected.</p>
                )}
              </div>
                </>
              )}
            </>
          )}

          <div className="mt-6 flex flex-col gap-3 border-t border-divider pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              {servicesSelectionLocked ? (
                servicesSelectionLockedDetail ? (
                  <ErpCardActivityLog
                    variant="milestone"
                    size="compact"
                    hideIcon
                    message={servicesSelectionLockedDetail}
                  />
                ) : null
              ) : servicesSelectionUpdatedDetail ? (
                <ErpCardActivityLog
                  variant="neutral"
                  size="compact"
                  hideIcon
                  message={servicesSelectionUpdatedDetail}
                />
              ) : (
                <ErpCardActivityLog
                  variant="neutral"
                  size="compact"
                  hideIcon
                  message="No services update recorded yet."
                />
              )}
              {servicesLockError ? <p className="mt-1 text-sm text-red-600">{servicesLockError}</p> : null}
              {servicesUpdateError ? <p className="mt-1 text-sm text-red-600">{servicesUpdateError}</p> : null}
            </div>
            {canEditServicesSection && !servicesLockedForEdit ? (
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary shrink-0 px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => setServicesUpdateConfirmOpen(true)}
                    disabled={isUpdatingServicesSelection || isLockingServicesSelection}
                  >
                    {isUpdatingServicesSelection ? 'Updating...' : 'Update'}
                  </button>
                  {canLockServicesSelection ? (
                    <button
                      type="button"
                      className="btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => setServicesLockConfirmOpen(true)}
                      disabled={isLockingServicesSelection || isUpdatingServicesSelection}
                    >
                      <Lock size={14} aria-hidden />
                      {isLockingServicesSelection ? 'Locking...' : 'Lock'}
                    </button>
                  ) : null}
            </div>
            ) : null}
          </div>
        </div>

        ) : null}

        {sectionAccess.view('certificates') ? (
        <div className="glass-card p-6">
          <p className="label-mono">Certificates</p>
          <p className="mt-2 text-sm text-muted">Upload and download certificates.</p>
          {sectionAccess.edit('certificates') ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              ref={certificateFileInputRef}
              type="file"
              multiple
              accept="application/pdf,.pdf"
              className="sr-only"
              tabIndex={-1}
              disabled={isUploadingCertificates}
              onChange={handleCertificatesUpload}
            />
            <button
              type="button"
              aria-label="Upload certificates"
              className="btn-secondary cursor-pointer px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isUploadingCertificates}
              onClick={() => certificateFileInputRef.current?.click()}
            >
              {isUploadingCertificates ? 'Uploading…' : 'Upload Certificates'}
            </button>
            {certificates.length > 0 ? (
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() =>
                  void (async () => {
                    if (!(await confirmAction(confirmClearRecord('all certificates')))) return;
                    setCertificates([]);
                  })()
                }
              >
                Clear All
              </button>
            ) : null}
          </div>
          ) : null}
          <div className="mt-3 space-y-2">
            {certificates.length === 0 ? (
              <p className="text-sm text-muted">No certificates uploaded.</p>
            ) : (
              certificates.map((file, idx) => (
                <div
                  key={`${file.name}-${file.url ?? idx}`}
                  className="flex items-center justify-between rounded-lg border border-divider bg-subtle px-3 py-2"
                >
                    {file.url || file.path ? (
                      <button
                        type="button"
                        onClick={() => void openCertificate(idx, false)}
                        className="truncate text-left text-sm text-accent hover:underline"
                      >
                        {file.name}
                      </button>
                    ) : (
                      <span className="truncate text-sm text-fg">{file.name}</span>
                    )}
                  <div className="ml-3 flex items-center gap-2">
                    {file.url || file.path ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-accent hover:underline"
                        onClick={() => void openCertificate(idx, true)}
                      >
                        Download
                      </button>
                    ) : null}
                    {sectionAccess.edit('certificates') ? (
                    <button
                      type="button"
                      className="text-xs font-semibold text-rose hover:underline"
                      onClick={() =>
                        void (async () => {
                          if (!(await confirmAction(confirmRemoveRecord('this certificate')))) return;
                          setCertificates((prev) => prev.filter((_, itemIdx) => itemIdx !== idx));
                        })()
                      }
                    >
                      Remove
                    </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        ) : null}
      </div>

      {sectionAccess.view('itad') ? (
      <div
        ref={inhouseServicesRef}
        className={cn('glass-card overflow-visible p-5 sm:p-6', inhouseMenuAnchor && 'z-40')}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="label-mono">ITAD Processing Center</p>
            <p className="mt-1 text-[13px] text-muted">
              Update ITAD Serialization, Data Wipe, Physical Destruction, and Buyback for this order.
            </p>
          </div>
        </div>
        {inhouseStatusSaveError ? (
          <ErpCardActivityLog
            variant="error"
            className="mt-3"
            title="Status not saved"
            message={inhouseStatusSaveError}
          />
        ) : null}

        {inhouseStatusRows.length === 0 ? (
          <StatusNotice tone="neutral" className="mt-4" title="No applicable ITAD services">
            No ITAD processing center services apply to this order. Select Data Wipe, Physical Destruction, or
            Buyback in
            <span className="font-semibold text-fg"> Services </span>
            above to enable those status tracks. ITAD Serialization applies to every order.
          </StatusNotice>
        ) : !serializationCompleted ? (
          <StatusNotice tone="warning" className="mt-4" title="Complete inbound sorting first">
            Lock rough weight before marking sorting complete from the inbound stage above. ITAD Processing Center
            status tracking unlocks once sorting is marked completed.
          </StatusNotice>
        ) : null}

        <div
          className={cn(
            'inhouse-services-grid mt-5',
            (inhouseStatusRows.length === 0 || !serializationCompleted) && 'hidden',
          )}
        >
          {inhouseStatusRows.map((row) => {
            const isSaving = savingInhouseStatusTrack === row.key;
            const options = INHOUSE_STATUS_SELECT_OPTIONS[row.key];
            const selectedValue = normalizeInhouseStatusForSelect(row.key, row.status);
            const selectedOption = options.find((option) => option.value === selectedValue) ?? null;
            const serviceLocked = !isSuperAdmin && inhouseServiceStatusLocked(row.status);
            const isDropdownOpen = inhouseMenuAnchor?.track === row.key;
            const canEditTrackStatus = canUpdateInhouseTrackStatus(storedPermissions, row.key);
            const isDisabled = savingInhouseStatusTrack !== null || serviceLocked || !canEditTrackStatus;
            const stageKey = inhouseServiceStageKey(row.status);
            const stageLabel = selectedOption?.label ?? 'Not set';

            return (
              <article
                key={row.key}
                className="inhouse-service-card"
                data-stage={stageKey}
              >
                <div className="inhouse-service-card__inner">
                  <header className="inhouse-service-card__header">
                    <p className="inhouse-service-card__title">{row.label}</p>
                    <span
                      className={cn('inhouse-service-card__indicator', INHOUSE_TRACK_INDICATOR[row.key])}
                      data-stage={stageKey}
                      title={stageLabel}
                      aria-hidden
                    />
                  </header>

                  <div className="inhouse-service-card__control">
                    <label className="inhouse-service-card__field-label" htmlFor={`inhouse-status-${row.key}`}>
                      Status
                    </label>
                    <div className="relative">
                      <button
                        id={`inhouse-status-${row.key}`}
                        type="button"
                        disabled={isDisabled}
                        onClick={(event) => {
                          if (serviceLocked || !canEditTrackStatus) return;
                          if (isDropdownOpen) {
                            setInhouseMenuAnchor(null);
                            return;
                          }
                          setInhouseMenuAnchor({ track: row.key, el: event.currentTarget });
                        }}
                        className={cn(
                          'inhouse-status-trigger w-full',
                          isDisabled && 'inhouse-status-trigger--locked',
                        )}
                        data-open={isDropdownOpen ? 'true' : undefined}
                        aria-haspopup="listbox"
                        aria-expanded={isDropdownOpen}
                        aria-label={`${row.label} status`}
                      >
                        <span className={cn('truncate', !selectedOption && 'text-muted')}>
                          {stageLabel}
                        </span>
                        {!serviceLocked ? (
                          <ChevronDown
                            className={cn(
                              'inhouse-status-trigger__chevron',
                              isDropdownOpen && 'inhouse-status-trigger__chevron--open',
                            )}
                            aria-hidden
                          />
                        ) : null}
                      </button>

                      <FloatingPortalMenu
                        open={isDropdownOpen && !isDisabled}
                        anchor={isDropdownOpen ? inhouseMenuAnchor?.el ?? null : null}
                        onClose={() => setInhouseMenuAnchor(null)}
                        minWidth={180}
                        maxWidth={220}
                        estimatedHeight={220}
                        aria-label={`${row.label} status`}
                      >
                        {options.map((option) => {
                          const isSelected = option.value === selectedValue;
                          const optionBlocked =
                            isItadSerializationCompletedBlocked(
                              row.key,
                              option.value,
                              summaryTableLocked,
                            ) ||
                            !canSelectInhouseServiceStatus(option.value, row.status) ||
                            !canUpdateStatus(storedPermissions, option.value);
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              disabled={optionBlocked || isSelected}
                              title={
                                optionBlocked
                                  ? (inhouseServiceStatusSelectionError(option.value, row.status, {
                                      track: row.key,
                                      summaryTableLocked,
                                    }) ?? undefined)
                                  : undefined
                              }
                              onClick={() => {
                                setInhouseMenuAnchor(null);
                                requestInhouseStatus(row.key, option.value, row.status);
                              }}
                              className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                              data-selected={isSelected ? 'true' : undefined}
                            >
                              <span>{option.label}</span>
                              {isSelected ? <Check className="h-4 w-4" aria-hidden /> : null}
                            </button>
                          );
                        })}
                      </FloatingPortalMenu>
                    </div>
                  </div>

                  <footer className="inhouse-service-card__footer">
                    {isSaving ? (
                      <p className="inhouse-service-card__meta">Saving status…</p>
                    ) : row.activityDetail ? (
                      <p className="inhouse-service-card__meta">{row.activityDetail}</p>
                    ) : (
                      <p className="inhouse-service-card__meta inhouse-service-card__meta--empty">
                        No status activity recorded yet.
                      </p>
                    )}
                  </footer>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      ) : null}

      {canViewRoughWeightSection && !showSortingEntry ? (
        <div className="glass-card p-5 sm:p-6">
          <p className="label-mono">Sorting</p>
          <p className="mt-2 text-sm text-muted">
            Lock services above to start sorting. Enter rough weight and summary details after sorting starts. Rough
            weight must be locked before sorting can be marked complete.
          </p>
        </div>
      ) : null}

      {canViewRoughWeightSection && showRoughWeightSection ? (
      <div className="glass-card p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="label-mono">Summary Table</p>
            {roughSummaryLocked ? (
              <ErpCardActivityLog
                variant="milestone"
                className="mt-3"
                title="Rough weight locked"
                badge="Locked"
                detail={roughSummaryLockedDetail}
              />
            ) : (
              <p className="mt-1 text-[12px] text-muted">
                Enter device lines and save. Lock rough weight here before marking sorting complete from the inbound
                stage above.
              </p>
            )}
            {showPushToMarketplace ? (
              <p className="mt-2 text-sm text-muted">
                This order is ready for marketplace when you use Push to Marketplace above.
              </p>
            ) : null}
            {roughLockError ? <p className="mt-2 text-sm text-rose">{roughLockError}</p> : null}
          </div>
          {!roughLockedForEdit && canEditRoughWeightSection ? (
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              {(inboundIsSummaryOnly || roughTableDirty) ? (
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => void saveRoughWeightTable()}
                  disabled={isSavingRoughTable || isSavingRoughLock || isSavingInventoryDetail}
                >
                  {isSavingRoughTable ? 'Saving...' : 'Save Table'}
                </button>
              ) : null}
              {roughCanLock ? (
                <button
                  type="button"
                  className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => setRoughLockConfirmOpen(true)}
                  disabled={isSavingRoughLock || isSavingRoughTable}
                >
                  <Lock size={14} aria-hidden />
                  {isSavingRoughLock ? 'Locking...' : 'Lock'}
                </button>
              ) : null}
              {roughSummaryLocked && isStrictSuperAdmin && !isMarketplaceView ? (
                <button
                  type="button"
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => void unlockRoughWeightTable()}
                  disabled={isSavingRoughLock || isSavingRoughTable || isSavingInventoryDetail}
                  title="Unlock rough weight for all users with edit permission"
                >
                  <Unlock size={14} aria-hidden />
                  {isSavingRoughLock ? 'Unlocking...' : 'Unlock'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={cn('mt-4 overflow-hidden rounded-xl border border-divider bg-subtle/20', roughLockedForEdit && 'opacity-90')}>
          <table className="w-full table-fixed border-collapse text-[13px]">
            <colgroup>
              <col />
              <col className="w-[10rem]" />
              <col className="w-[9.25rem]" />
              <col className="w-[6rem]" />
              <col className="w-[3rem]" />
            </colgroup>
            <thead>
              <tr className="border-b border-divider bg-subtle/60">
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Device type
                </th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Count
                </th>
                <th className="whitespace-nowrap px-1 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Lbs source
                </th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Lbs
                </th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted" />
              </tr>
            </thead>
            <tbody>
              {roughSummaryLines.map((line) => (
                <tr
                  key={line.id}
                  className="border-b border-divider/80 bg-transparent last:border-b-0 hover:bg-subtle/40"
                >
                  <td className="min-w-0 px-3 py-2.5">
                    {deviceTypeOptions.length > 0 ? (
                      <SearchableDeviceTypeSelect
                        value={line.device_type}
                        options={deviceTypeOptions}
                        disabled={roughWeightReadOnly}
                        onChange={(next) => {
                          if (roughWeightReadOnly) return;
                          setRoughTableDirty(true);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, device_type: next } : l,
                            ),
                          );
                        }}
                      />
                    ) : (
                      <input
                        className="input-surface h-10 w-full max-w-[26rem] min-w-0 py-2 px-3 text-[13px] leading-normal disabled:cursor-not-allowed disabled:opacity-60"
                        value={line.device_type}
                        placeholder="Type"
                        disabled={roughWeightReadOnly}
                        onChange={(e) => {
                          if (roughWeightReadOnly) return;
                          setRoughSummaryLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, device_type: e.target.value } : l,
                            ),
                          );
                        }}
                      />
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 align-middle">
                    <div className="flex min-w-0 justify-end">
                      <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={40}
                        placeholder="1 box"
                        aria-label="Count"
                        disabled={roughWeightReadOnly}
                        className="input-surface box-border h-10 w-full min-w-0 py-2 px-3 text-left text-[13px] leading-normal disabled:cursor-not-allowed disabled:opacity-60"
                        value={line.count}
                        onChange={(e) => {
                          if (roughWeightReadOnly) return;
                          setRoughTableDirty(true);
                          const next = normalizeRoughCountInput(e.target.value);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) => (l.id === line.id ? { ...l, count: next } : l)),
                          );
                        }}
                        onBlur={(e) => {
                          if (roughWeightReadOnly) return;
                          const trimmed = e.target.value.trim();
                          if (trimmed === line.count) return;
                          setRoughTableDirty(true);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) => (l.id === line.id ? { ...l, count: trimmed } : l)),
                          );
                        }}
                      />
                    </div>
                  </td>
                  <td className="px-1 py-2.5">
                    <div className="flex justify-center">
                      <div className="flex h-10 w-full max-w-[8rem] gap-1 rounded-lg border border-divider bg-subtle p-1">
                      <button
                        type="button"
                        title="Weight from Settings (default lbs × count)"
                        disabled={roughWeightReadOnly}
                        className={cn(
                          'min-w-0 flex-1 rounded-md px-1.5 py-1 text-[11px] font-bold uppercase leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          line.weight_mode === 'settings'
                            ? 'bg-accent text-white shadow-sm'
                            : 'text-muted hover:text-fg',
                        )}
                        onClick={() => {
                          if (roughWeightReadOnly) return;
                          setRoughTableDirty(true);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, weight_mode: 'settings' as const } : l,
                            ),
                          );
                        }}
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        title="Enter lbs manually for this row"
                        disabled={roughWeightReadOnly}
                        className={cn(
                          'min-w-0 flex-1 rounded-md px-1.5 py-1 text-[11px] font-bold uppercase leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          line.weight_mode === 'manual'
                            ? 'bg-accent text-white shadow-sm'
                            : 'text-muted hover:text-fg',
                        )}
                        onClick={() => {
                          if (roughWeightReadOnly) return;
                          setRoughTableDirty(true);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, weight_mode: 'manual' as const } : l,
                            ),
                          );
                        }}
                      >
                        Manual
                      </button>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    {line.weight_mode === 'manual' ? (
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={roughWeightReadOnly}
                        className="input-surface h-10 w-full py-2 px-3 text-right text-[13px] leading-normal tabular-nums disabled:cursor-not-allowed disabled:opacity-60"
                        value={line.weight_lbs}
                        placeholder="lbs"
                        onChange={(e) => {
                          if (roughWeightReadOnly) return;
                          setRoughTableDirty(true);
                          setRoughSummaryLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, weight_lbs: e.target.value } : l,
                            ),
                          );
                        }}
                      />
                    ) : (
                      <div className="flex h-10 items-center justify-end tabular-nums text-[13px] font-medium text-fg">
                        {(() => {
                          const c = roughCountMultiplier(String(line.count ?? ''));
                          if (c === null || c <= 0) return '—';
                          const key = String(line.device_type ?? '').trim().toLowerCase();
                          if (!key) return '—';
                          const prof = inventoryProfiles.get(key);
                          if (!prof) return '—';
                          return (Math.round(c * prof.weightLbs * 100) / 100).toLocaleString();
                        })()}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <button
                      type="button"
                      disabled={roughWeightReadOnly}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-rose/10 hover:text-rose disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => {
                        if (roughWeightReadOnly) return;
                        setRoughTableDirty(true);
                        setRoughSummaryLines((prev) =>
                          prev.length <= 1 ? [makeRoughLine()] : prev.filter((l) => l.id !== line.id),
                        );
                      }}
                      aria-label="Remove row"
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {!roughLockedForEdit && canEditRoughWeightSection ? (
          <button
            type="button"
            className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            onClick={() => {
              setRoughTableDirty(true);
              setRoughSummaryLines((prev) => [...prev, makeRoughLine()]);
            }}
          >
            <Plus size={14} aria-hidden />
            Add device line
          </button>
          ) : (
            <span />
          )}
          <div className="text-right">
            <span className="text-[12px] font-semibold text-muted">Approx. total (lbs)</span>
            <span className="ml-2 text-base font-bold tabular-nums text-fg">
              {roughTotalLbs > 0 ? roughTotalLbs.toLocaleString() : '—'}
            </span>
          </div>
        </div>
        {roughSummaryLines.some((l) => l.weight_mode === 'settings') && inventoryProfiles.size === 0 ? (
          <p className="mt-2 text-[11px] text-muted">
            Load inventory types from Settings to use Auto lbs, or set those rows to Manual.
          </p>
        ) : null}
      </div>
      ) : null}

      {canViewSummaryTableSection && showSummaryTableSection && (simpleSummaryRows.length > 0 || summaryRows.length > 0) && (
        <div className="glass-card p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <p className="label-mono">Inventory snapshot</p>
            <p className="text-[12px] leading-snug text-muted">
              Quick roll-up of the summary below (totals match the table and orders list volume where applicable).
            </p>
          </div>
          {isSimpleInventoryView ? (
            <div className="mt-4 overflow-hidden rounded-lg border border-divider">
              <table className="w-full table-fixed border-collapse text-[13px]">
                <colgroup>
                  <col />
                  <col className="w-[4.5rem]" />
                  <col className="w-[5.75rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-divider bg-subtle/60">
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Device type
                    </th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Count
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Total (lbs)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {simpleSnapshotRows.map((r) => (
                    <tr key={r.id} className="border-b border-divider/80 last:border-b-0">
                      <td className="min-w-0 px-3 py-2.5">
                        <span className="block truncate font-semibold text-fg">{r.deviceType}</span>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums font-medium text-fg">{r.countDisplay}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium text-fg">
                        {r.weightLbs != null ? r.weightLbs.toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-divider bg-subtle/40">
                    <td
                      colSpan={2}
                      className="px-3 py-2.5 text-left text-[12px] font-semibold text-muted"
                    >
                      Sum of row weights
                    </td>
                    <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-fg">
                      {simpleSummaryTotalLbs > 0 ? simpleSummaryTotalLbs.toLocaleString() : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : detailedSnapshotRows && detailedSnapshotRows.length > 0 ? (
            <div className="mt-4 overflow-hidden rounded-lg border border-divider">
              <table className="w-full table-fixed border-collapse text-[13px]">
                <colgroup>
                  <col />
                  <col className="w-[6.25rem]" />
                  <col className="w-[5.75rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-divider bg-subtle/60">
                    <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Device type
                    </th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Lines / units
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Est. (lbs)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detailedSnapshotRows.map((r) => (
                    <tr key={r.id} className="border-b border-divider/80 last:border-b-0">
                      <td className="min-w-0 px-3 py-2.5">
                        <span className="block truncate font-semibold text-fg">{r.deviceType}</span>
                        {r.unknown ? (
                          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wide text-rose">
                            Not in ERP
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums font-medium text-fg">
                        {r.lineCount} / {r.unitCount}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium text-fg">
                        {r.weightLbs != null ? r.weightLbs.toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-divider bg-subtle/40">
                    <td
                      colSpan={2}
                      className="px-3 py-2.5 text-left text-[12px] font-semibold text-muted"
                    >
                      Grand total
                    </td>
                    <td className="px-3 py-2.5 text-right text-sm font-bold tabular-nums text-fg">
                      {settingsInventoryResolved ? inventoryAnalysis.overallWeightLbs.toLocaleString() : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : null}
        </div>
      )}
      </>
      ) : null}
      </div>

      {isMarketplaceView || (showSummaryTableSection && canViewSummaryTableSection) ? (
      <div className="glass-card glass-card--scrollable-table overflow-visible p-6">
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="label-mono">Serialization Table</p>
            {summaryTableArrowScrollEnabled && isMarketplaceView && canEditMarketplacePkFields ? (
              <p className="mt-1 text-[11px] text-muted">
                Double-click a row to edit PK fields, then click Save. Use the row button to view full details.
              </p>
            ) : null}
            {marketplacePkSaveError ? (
              <p className="mt-2 text-[11px] font-medium text-rose">{marketplacePkSaveError}</p>
            ) : null}
            {summaryTableLocked && !isMarketplaceView ? (
              <ErpCardActivityLog
                variant="milestone"
                className="mt-3"
                title="Summary table locked"
                badge="ITAD serialization"
                detail={summaryTableLockedDetail}
              />
            ) : null}
            {summaryLockError && !isMarketplaceView ? (
              <ErpCardActivityLog
                variant="error"
                className="mt-3"
                title="Could not lock summary table"
                message={summaryLockError}
              />
            ) : null}
            {summaryTableLocked &&
            !isMarketplaceView &&
            serializationCompleted &&
            !marketplaceWorkflowReady &&
            activeInhouseTracks.size > 0 &&
            !marketplacePushed ? (
              <StatusNotice tone="warning" compact className="mt-3" title="Marketplace workflow incomplete">
                Summary table is locked. Set every selected Data Wipe, Physical Destruction, and Buyback status to
                Completed in ITAD Processing Center before pushing to Marketplace.
              </StatusNotice>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {false && !isMarketplaceView && canPrintSummaryStickers && canViewSummaryTableSection ? (
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => {
                  setPrintingSummaryStickers(true);
                  void printSummaryTableStickers(deviceEntries, simpleSummaryRows).finally(() => {
                    setPrintingSummaryStickers(false);
                  });
                }}
                disabled={printingSummaryStickers}
                title={`Print first order ID (${summaryStickerOrderIds[0] ?? '—'}) to the DP23 label printer. 48×24 mm QR + order ID.`}
              >
                <Printer size={14} aria-hidden />
                {printingSummaryStickers ? 'Printing…' : 'Print Sticker'}
              </button>
            ) : null}
            {serializationMarketplacePushEnabled && selectedMarketplacePushCount > 0 ? (
              <button
                type="button"
                className="btn-primary inline-flex items-center gap-1.5 border border-accent/30 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void pushSelectedRowsToMarketplace()}
                disabled={pushingMarketplaceRows}
                title="Push selected rows to Marketplace Pending Processing (no lock or ITAD status required)"
              >
                <Store size={14} aria-hidden />
                {pushingMarketplaceRows
                  ? 'Pushing…'
                  : `Push rows (${selectedMarketplacePushCount})`}
              </button>
            ) : null}
            {marketplacePendingStage &&
            canEditMarketplacePkFields &&
            selectedMarketplaceMoveCount > 0 ? (
              <button
                type="button"
                className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void moveSelectedMarketplaceRowsToProcessed()}
                disabled={movingMarketplaceRows}
                title="Move selected rows with PK status to Processed"
              >
                <Check size={14} aria-hidden />
                {movingMarketplaceRows
                  ? 'Moving…'
                  : `Move to Processed (${selectedMarketplaceMoveCount})`}
              </button>
            ) : null}
            {!isSimpleInventoryView && summaryRows.length > 0 && (isMarketplaceView || canViewSummaryTableSection) ? (
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                onClick={handleExportSummaryCsv}
                title="Download summary table as ERP CSV (same format as Upload CSV)"
              >
                <Download size={14} aria-hidden />
                Export CSV
              </button>
            ) : null}
            {summaryCanLock && canEditSummaryTableSection ? (
              <button
                type="button"
                className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => setSummaryLockConfirmOpen(true)}
                disabled={isSavingSummaryLock}
                title="Lock summary table and mark serialization completed"
              >
                <Lock size={14} aria-hidden />
                {isSavingSummaryLock ? 'Locking...' : 'Lock'}
              </button>
            ) : null}
            {summaryTableLocked && isStrictSuperAdmin && !isMarketplaceView && canEditSummaryTableSection ? (
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void unlockSummaryTable()}
                disabled={isSavingSummaryLock || isSavingInventoryDetail}
                title="Unlock summary table for all users with edit permission"
              >
                <Unlock size={14} aria-hidden />
                {isSavingSummaryLock ? 'Unlocking...' : 'Unlock'}
              </button>
            ) : null}
            {!isMarketplaceView && summaryTableDirty && !summaryLockedForEdit && canEditSummaryTableSection ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void saveInventoryDetail({ summaryTableOnly: true })}
                disabled={isSavingInventoryDetail || hasBlockingUnknownTypes}
                title="Save summary table changes now"
              >
                {isSavingInventoryDetail ? 'Saving...' : 'Save Table'}
              </button>
            ) : null}
            {!isMarketplaceView && !summaryLockedForEdit && canEditSummaryTableSection ? (
              <>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs text-rose"
                  onClick={() => setClearTableConfirmOpen(true)}
                >
                  Clear Table
                </button>
                <button
                  type="button"
                  className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                  onClick={addEmptySummaryTableRow}
                  title="Add empty row (base order # locked, digits after — only)"
                >
                  <Plus size={14} aria-hidden />
                  Row
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={openAddDataModal}
                >
                  Add Data
                </button>
              </>
            ) : null}
            {isMarketplaceView &&
            canEditMarketplacePkFields &&
            (marketplacePkDirty || editingMarketplacePkRowKey != null) ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void saveAllMarketplacePkChanges()}
                disabled={savingMarketplacePkRowKey != null}
                title="Save marketplace PK field changes and return to read-only view"
              >
                {savingMarketplacePkRowKey != null ? 'Saving…' : 'Save'}
              </button>
            ) : null}
            {!isSimpleInventoryView && summaryRows.length > 0 ? (
              <SummaryTableColumnMenu
                visibleColumns={visibleSummaryColumns}
                onChange={handleSummaryColumnVisibilityChange}
              />
            ) : null}
            {!isSimpleInventoryView && summarySortStack.length > 0 ? (
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setSummarySortStack([])}
              >
                Clear sort
              </button>
            ) : null}
          </div>
        </div>
        {summaryTableSaveError && !isMarketplaceView ? (
          <StatusNotice tone="error" className="mt-[10px] mb-5" title="Could not save serialization table">
            {serializationTableSaveErrorContent}
          </StatusNotice>
        ) : null}
        {!isSimpleInventoryView && summaryRows.length > 0 && (isMarketplaceView || canViewSummaryTableSection) ? (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="input-surface group flex h-10 min-w-0 flex-1 items-center gap-2.5 !px-3 !py-0 transition-[border-color,box-shadow] duration-200 focus-within:border-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_15%,transparent)]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent transition-colors group-focus-within:bg-accent/15">
                <Search size={15} aria-hidden />
              </span>
              <input
                type="search"
                value={summaryTableSearch}
                onChange={(event) => setSummaryTableSearch(event.target.value)}
                placeholder="Search type, order ID, serial, model, location…"
                aria-label="Search serialization table"
                className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-muted/75 focus:outline-none"
              />
              {summaryTableSearch ? (
                <button
                  type="button"
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-divider bg-card px-2 text-[11px] font-medium text-muted transition-colors hover:border-rose/30 hover:bg-rose/10 hover:text-rose"
                  onClick={() => setSummaryTableSearch('')}
                  aria-label="Clear table search"
                  title="Clear search"
                >
                  <X size={12} aria-hidden />
                  Clear
                </button>
              ) : null}
            </label>
            {summaryTableSearchActive ? (
              <span
                className={cn(
                  'inline-flex shrink-0 items-center rounded-xl border px-3 py-2 text-[11px] font-semibold tabular-nums',
                  summaryRowsForTable.length === 0
                    ? 'border-rose/30 bg-rose/10 text-rose'
                    : 'border-accent/25 bg-accent/10 text-accent',
                )}
              >
                {summaryRowsForTable.length === 0
                  ? 'No matches'
                  : `${summaryRowsForTable.length.toLocaleString()} of ${displayedSummaryRows.length.toLocaleString()} rows`}
              </span>
            ) : (
              <span className="hidden shrink-0 text-[11px] text-muted sm:inline">
                {displayedSummaryRows.length.toLocaleString()} rows
              </span>
            )}
          </div>
        ) : null}
        {summaryRows.length === 0 && simpleSummaryRows.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-divider bg-subtle/40 px-6 py-14 text-center">
            <p className="text-sm text-muted">
              No inventory summary yet.
            </p>
            {!isMarketplaceView ? (
            <p className="mt-1 text-xs text-muted">
              Use Add Data for a short summary line (order #, type, count, total weight lbs) or a full per-unit table.
            </p>
            ) : null}
          </div>
        ) : isSimpleInventoryView ? (
          <SummaryTableScrollShell
            scrollRef={summaryTableWrapRef}
            horizontalScrollRef={summaryTableHScrollRef}
            lockScrollPosition={summaryTablePinnedScroll != null}
            pinnedScroll={summaryTablePinnedScroll}
            className={cn('mt-4 erp-summary-table-scroll--dual', summaryTableArrowScrollClassName)}
            aria-label="Summary table"
          >
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr>
                  <Th>Order #</Th>
                  <Th>Device type</Th>
                  <Th>Count</Th>
                  <Th>Total weight (lbs)</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {simpleSummaryRows.map((row) => {
                  const isEditing = editingSimpleRowId === row.id && simpleRowDraft != null;
                  const d = isEditing ? simpleRowDraft! : row;
                  const autoWeight = simpleAutoWeightLbs(d);
                  return (
                    <tr
                      key={row.id}
                      data-simple-summary-row={isEditing ? row.id : undefined}
                      className={cn('hover:bg-subtle', !isEditing && 'cursor-pointer')}
                      onDoubleClick={() => {
                        if (!isEditing && !summaryLockedForEdit) startEditSimpleRow(row.id);
                      }}
                    >
                      <Td>
                        {isEditing ? (
                          <SummaryOrderIdField
                            orderId={d.order_number}
                            sourceOrderId={String(order.source_order_id ?? '')}
                            onChange={(next) => patchSimpleRowDraft({ order_number: next })}
                          />
                        ) : (
                          <span className="font-mono text-sm text-fg">{row.order_number || '—'}</span>
                        )}
                      </Td>
                      <Td>
                        {isEditing ? (
                          deviceTypeOptions.length > 0 ? (
                            <ThemedSelect
                              wrapperClassName="min-w-[160px]"
                              className="h-10 text-[13px]"
                              value={d.device_type}
                              onChange={(e) => patchSimpleRowDraft({ device_type: e.target.value })}
                            >
                              <option value="">—</option>
                              {d.device_type && !deviceTypeOptions.includes(d.device_type) ? (
                                <option value={d.device_type}>{d.device_type}</option>
                              ) : null}
                              {deviceTypeOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </ThemedSelect>
                          ) : (
                            <input
                              className="input-surface min-w-[160px]"
                              value={d.device_type}
                              onChange={(e) => patchSimpleRowDraft({ device_type: e.target.value })}
                            />
                          )
                        ) : (
                          <span className="font-medium text-fg">{row.device_type || '—'}</span>
                        )}
                      </Td>
                      <Td>
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            step={1}
                            className="input-surface w-[100px]"
                            value={d.count}
                            onChange={(e) => patchSimpleRowDraft({ count: e.target.value })}
                          />
                        ) : (
                          <span className="tabular-nums text-fg">{row.count || '—'}</span>
                        )}
                      </Td>
                      <Td>
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            className="input-surface w-[120px]"
                            placeholder={autoWeight != null ? 'Auto lbs' : 'Total lbs'}
                            value={autoWeight ?? d.weight_lbs}
                            readOnly={autoWeight != null}
                            title={
                              autoWeight != null
                                ? 'Calculated from Settings default lbs × count.'
                                : 'Total lbs for this device type.'
                            }
                            onChange={(e) => {
                              if (autoWeight != null) return;
                              patchSimpleRowDraft({ weight_lbs: e.target.value });
                            }}
                          />
                        ) : (
                          <span className="tabular-nums text-fg">{row.weight_lbs || '—'}</span>
                        )}
                      </Td>
                      <Td>
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="btn-primary px-2 py-1 text-xs"
                              onClick={() => commitSimpleRowEdit()}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn-secondary px-2 py-1 text-xs"
                              onClick={() => discardSimpleRowEdit()}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="text-xs font-semibold text-rose hover:underline"
                              onClick={() => setSummaryDeleteConfirm({ kind: 'simple', rowId: row.id })}
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="text-xs font-semibold text-accent hover:underline"
                              onClick={() => startEditSimpleRow(row.id)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="text-xs font-semibold text-rose hover:underline"
                              onClick={() => setSummaryDeleteConfirm({ kind: 'simple', rowId: row.id })}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </SummaryTableScrollShell>
        ) : (
          <SummaryTableScrollShell
            scrollRef={summaryTableWrapRef}
            horizontalScrollRef={summaryTableHScrollRef}
            lockScrollPosition={summaryTablePinnedScroll != null}
            pinnedScroll={summaryTablePinnedScroll}
            className={cn('mt-4 erp-summary-table-scroll--dual', summaryTableArrowScrollClassName)}
            aria-label="Summary table"
          >
            <table
              className={cn(
                isMarketplaceView
                  ? 'erp-marketplace-summary-table min-w-[2480px]'
                  : 'min-w-[2140px] text-sm',
              )}
            >
              <thead>
                <tr>
                  {serializationMarketplacePushEnabled ? (
                    <Th className="erp-mkt-col-select min-w-[3.75rem] border-l-2 border-accent/25 pl-2">
                      <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-accent">
                        Mkt
                      </span>
                      <input
                        type="checkbox"
                        className="erp-theme-checkbox"
                        checked={
                          marketplacePushEligibleRows.length > 0 &&
                          marketplacePushEligibleRows.every((row) =>
                            selectedMarketplacePushKeys.has(row.key),
                          )
                        }
                        disabled={marketplacePushEligibleRows.length === 0}
                        onChange={(event) => toggleAllMarketplacePushRows(event.target.checked)}
                        aria-label="Select all rows ready to push to marketplace"
                      />
                    </Th>
                  ) : null}
                  {marketplacePendingStage ? (
                    <Th className="erp-mkt-col-select min-w-[3.5rem]">
                      <input
                        type="checkbox"
                        className="erp-theme-checkbox"
                        checked={
                          marketplaceMoveEligibleRows.length > 0 &&
                          marketplaceMoveEligibleRows.every((row) =>
                            selectedMarketplaceMoveKeys.has(row.key),
                          )
                        }
                        disabled={marketplaceMoveEligibleRows.length === 0}
                        onChange={(event) => toggleAllMarketplaceMoveRows(event.target.checked)}
                        aria-label="Select all rows ready to move"
                      />
                    </Th>
                  ) : null}
                  {marketplacePendingStage ? <Th className="erp-mkt-action-col">{' '}</Th> : null}
                  {isMarketplaceView ? <Th className="erp-mkt-action-col">{' '}</Th> : null}
                  {isMarketplaceView ? (
                    <>
                      <Th className="erp-mkt-col-pk-status">PK STATUS</Th>
                      <Th className="erp-mkt-col-date">Date</Th>
                      <Th className="erp-mkt-col-asin">ASIN</Th>
                      <Th className="min-w-[12rem] max-w-[16rem]">PK Team Notes</Th>
                    </>
                  ) : null}
                  {!isMarketplaceView && !summaryLockedForEdit ? <Th>{' '}</Th> : null}
                  {isSummaryColumnVisible('created_at') ? (
                    <SortableSummaryTh
                      columnId="created_at"
                      label="Created at"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('type') ? (
                    <SortableSummaryTh
                      columnId="type"
                      label="Type"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('order_id') ? (
                    <SortableSummaryTh
                      columnId="order_id"
                      label="Order ID"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('location') ? (
                    <SortableSummaryTh
                      columnId="location"
                      label="Location"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('part_number') ? (
                    <SortableSummaryTh
                      columnId="part_number"
                      label="Part #"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('serial_number') ? (
                    <SortableSummaryTh
                      columnId="serial_number"
                      label="Serial"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('model_type') ? (
                    <SortableSummaryTh
                      columnId="model_type"
                      label="Model"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
	                  {isSummaryColumnVisible('processor') ? (
	                    <>
	                      <SortableSummaryTh
	                        columnId="processor"
	                        label="Processor"
	                        sortStack={summarySortStack}
	                        onSort={handleSummarySortClick}
	                        readOnly={isMarketplaceView}
	                      />
	                      {renderMarketplaceAdjustmentHeaders(marketplaceAdjustmentColumnsAfter('processor'))}
	                    </>
	                  ) : null}
	                  {isSummaryColumnVisible('gpu') ? (
	                    <>
	                      <SortableSummaryTh
	                        columnId="gpu"
	                        label="GPU"
	                        sortStack={summarySortStack}
	                        onSort={handleSummarySortClick}
	                        readOnly={isMarketplaceView}
	                      />
	                      {renderMarketplaceAdjustmentHeaders(marketplaceAdjustmentColumnsAfter('gpu'))}
	                    </>
	                  ) : null}
	                  {isSummaryColumnVisible('ram') ? (
	                    <>
	                      <SortableSummaryTh
	                        columnId="ram"
	                        label="RAM"
	                        sortStack={summarySortStack}
	                        onSort={handleSummarySortClick}
	                        readOnly={isMarketplaceView}
	                      />
	                      {renderMarketplaceAdjustmentHeaders(marketplaceAdjustmentColumnsAfter('ram'))}
	                    </>
	                  ) : null}
	                  {isSummaryColumnVisible('storage') ? (
	                    <>
	                      <SortableSummaryTh
	                        columnId="storage"
	                        label="Storage"
	                        sortStack={summarySortStack}
	                        onSort={handleSummarySortClick}
	                        readOnly={isMarketplaceView}
	                      />
	                      {renderMarketplaceAdjustmentHeaders(marketplaceAdjustmentColumnsAfter('storage'))}
	                    </>
	                  ) : null}
                  {isSummaryColumnVisible('os') ? (
                    <SortableSummaryTh
                      columnId="os"
                      label="OS"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('battery_health') ? (
                    <SortableSummaryTh
                      columnId="battery_health"
                      label="Battery"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('display') ? (
                    <SortableSummaryTh
                      columnId="display"
                      label="Display"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('touch') ? (
                    <SortableSummaryTh
                      columnId="touch"
                      label="Touch"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('cosmetic_condition_grade') ? (
                    <SortableSummaryTh
                      columnId="cosmetic_condition_grade"
                      label="Grade"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('data_wipe_enabled') ? (
                    <SortableSummaryTh
                      columnId="data_wipe_enabled"
                      label="Data Wipe"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('data_wipe_calendar') ? (
                    <SortableSummaryTh
                      columnId="data_wipe_calendar"
                      label="Wipe Date"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('erasure_method_1') ? (
                    <SortableSummaryTh
                      columnId="erasure_method_1"
                      label="Erasure method 1"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('erasure_result_1') ? (
                    <SortableSummaryTh
                      columnId="erasure_result_1"
                      label="Erasure result 1"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('hdd_model') ? (
                    <SortableSummaryTh
                      columnId="hdd_model"
                      label="HDD Model"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('hdd_serial_number') ? (
                    <SortableSummaryTh
                      columnId="hdd_serial_number"
                      label="HDD Serial"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('secondary_hdd_model') ? (
                    <SortableSummaryTh
                      columnId="secondary_hdd_model"
                      label="Secondary HDD Model"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('secondary_hdd_serial_number') ? (
                    <SortableSummaryTh
                      columnId="secondary_hdd_serial_number"
                      label="Secondary HDD Serial"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {SUMMARY_TEST_RESULT_FIELDS.map((field) =>
                    isSummaryColumnVisible(field.id) ? (
                      <Fragment key={field.id}>
                        <SortableSummaryTh
                          columnId={field.id}
                          label={field.label}
                          sortStack={summarySortStack}
                          onSort={handleSummarySortClick}
                          readOnly={isMarketplaceView}
                        />
                      </Fragment>
                    ) : null,
                  )}
                  {isSummaryColumnVisible('next_step') ? (
                    <SortableSummaryTh
                      columnId="next_step"
                      label="Next Step"
                      sortStack={summarySortStack}
                      onSort={handleSummarySortClick}
                      readOnly={isMarketplaceView}
                    />
                  ) : null}
                  {isSummaryColumnVisible('notes') ? (
                    <>
                      <SortableSummaryTh
                        columnId="notes"
                        label="Notes"
                        sortStack={summarySortStack}
                        onSort={handleSummarySortClick}
                        readOnly={isMarketplaceView}
                      />
                      {renderMarketplaceAdjustmentHeaders(marketplaceAdjustmentColumnsAfter('notes'))}
                    </>
                  ) : null}
	                  {renderMarketplaceAdjustmentHeaders(marketplaceCustomAdjustmentColumns)}
                  {!isMarketplaceView ? <Th className="text-center">Pictures</Th> : null}
                  {!isMarketplaceView && !summaryLockedForEdit ? <Th>Actions</Th> : null}
                </tr>
              </thead>
              <tbody>
                {summaryRowsForTable.map((row, rowIndex) => {
                  const isEditing = !isMarketplaceView && editingSummaryRowKey === row.key;
                  const isEditingMarketplacePk =
                    isMarketplaceView &&
                    canEditMarketplacePkFields &&
                    editingMarketplacePkRowKey === row.key;
                  const s = row.summary;
                  const rowUnknown = settingsInventoryResolved && inventoryAnalysis.unknownRowKeys.has(row.key);
                  const typeSelectValue = (s.device_type || row.inventoryType || '').trim();
                  const marketplaceCells = isMarketplaceView
                    ? resolveMarketplaceSummaryCells(
                        orderMarketplaceDetailRows,
                        s,
                        rowIndex,
                        crm.marketplacePkStatusNames,
                      )
                    : null;
                  const rowMovedToProcessed =
                    marketplacePendingStage &&
                    marketplaceRowIsProcessed(s as Record<string, unknown>);
                  const canMoveRow =
                    marketplacePendingStage &&
                    marketplaceRowCanMoveToProcessed(s as Record<string, unknown>, {
                      ...marketplaceRowExclusionContext(row),
                    });
                  const isMoveRowSelected = !rowMovedToProcessed && selectedMarketplaceMoveKeys.has(row.key);
                  const rowPushedToMarketplace =
                    serializationMarketplacePushEnabled &&
                    marketplaceRowIsPushed(s as Record<string, unknown>);
                  const rowUnlisted = marketplaceRowIsUnlisted(s as Record<string, unknown>);
                  const rowUnlistReason = marketplaceRowUnlistReason(s as Record<string, unknown>);
	                  const canPushRow =
	                    serializationMarketplacePushEnabled &&
	                    marketplaceRowCanPushToMarketplace(s as Record<string, unknown>, {
                        ...marketplaceRowExclusionContext(row),
                      });
	                  const isPushRowSelected = !rowPushedToMarketplace && selectedMarketplacePushKeys.has(row.key);
                  const renderMarketplaceAdjustmentCellsForRow = (columns: Array<{ id: string; label: string }>) =>
                    columns.map((column) => {
                      const adjustment = normalizeMarketplaceAdjustments(s.marketplace_adjustments).find(
                        (item) => item.id === column.id,
                      );
                      const enabled = Boolean(adjustment?.enabled || adjustment?.value);
                      const value = adjustment?.value ?? '';
                      return (
                        <Fragment key={column.id}>
                          <Td
                            className={cn(
                              'erp-marketplace-adjustment-col min-w-[9rem]',
                              !enabled && 'erp-marketplace-adjustment-col--empty',
                            )}
                          >
                            {!enabled ? (
                              <span aria-hidden="true">&nbsp;</span>
                            ) : canEditMarketplacePkFields && marketplacePendingStage && !rowMovedToProcessed ? (
                              <input
                                className="erp-marketplace-pk-field w-[9rem]"
                                value={value}
                                aria-label={column.label}
                                onChange={(event) =>
                                  patchMarketplaceAdjustmentValue(
                                    row.deviceId,
                                    row.summaryIdx,
                                    s,
                                    column,
                                    event.target.value,
                                  )
                                }
                                onClick={(event) => event.stopPropagation()}
                                onDoubleClick={(event) => event.stopPropagation()}
                              />
                            ) : (
                              <MarketplaceSummaryCellText value={value} />
                            )}
                          </Td>
                        </Fragment>
                      );
                    });
	                  return (
                    <tr
                      key={row.key}
                      data-summary-row-key={row.key}
                      className={cn(
                        'hover:bg-subtle',
                        rowUnknown && 'bg-rose/[0.06] ring-1 ring-rose/30 ring-inset',
                        isEditingMarketplacePk && 'erp-summary-row--pk-edit',
                        isMarketplaceView &&
                          canEditMarketplacePkFields &&
                          !rowMovedToProcessed &&
                          'cursor-pointer',
                        isMoveRowSelected && 'bg-accent/5',
                        isPushRowSelected && 'bg-accent/5',
                        rowMovedToProcessed && 'erp-summary-row--moved-processed',
                        rowPushedToMarketplace && 'erp-summary-row--pushed-marketplace',
                        rowUnlisted && 'erp-summary-row--unlisted',
                      )}
                      onDoubleClick={
                        isMarketplaceView
                          ? canEditMarketplacePkFields && !rowMovedToProcessed
                            ? (event) => beginMarketplacePkRowInlineEdit(row.key, event)
                            : undefined
                          : summaryLockedForEdit
                            ? undefined
                            : (event) => beginSummaryRowInlineEdit(row.key, event)
                      }
                    >
                      {serializationMarketplacePushEnabled ? (
                        <Td
                          className="erp-mkt-col-select min-w-[3.75rem] border-l-2 border-accent/25 pl-2"
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          {rowPushedToMarketplace ? (
                            <span
                              className="text-[10px] font-semibold uppercase tracking-wide text-muted"
                              title="Pushed to Marketplace"
                            >
                              pushed
                            </span>
	                          ) : canPushRow ? (
	                            <input
	                              type="checkbox"
	                              className="erp-theme-checkbox"
                              checked={isPushRowSelected}
                              onChange={(event) =>
                                toggleMarketplacePushRow(row.key, event.target.checked)
                              }
                              aria-label={`Select row ${String(s.order_id ?? s.serial_number ?? row.key)} for marketplace push`}
                            />
                          ) : null}
                        </Td>
                      ) : null}
                      {marketplacePendingStage ? (
                        <Td
                          className="erp-mkt-col-select min-w-[3.5rem]"
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          {rowMovedToProcessed ? (
                            <span
                              className="text-[10px] font-semibold uppercase tracking-wide text-muted"
                              title="Moved to Processed"
                            >
                              moved
                            </span>
	                          ) : canMoveRow ? (
	                            <input
	                              type="checkbox"
	                              className="erp-theme-checkbox"
                              checked={isMoveRowSelected}
                              onChange={(event) =>
                                toggleMarketplaceMoveRow(row.key, event.target.checked)
                              }
                              aria-label={`Select row ${String(s.order_id ?? s.serial_number ?? row.key)}`}
                            />
                          ) : null}
                        </Td>
	                      ) : null}
                      {marketplacePendingStage ? (
                        <Td
                          className="erp-mkt-action-col"
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          {canEditMarketplacePkFields && !rowMovedToProcessed ? (
                            <button
                              type="button"
                              className="erp-table-icon-button"
                              title="Marketplace adjustment"
                              aria-label="Marketplace adjustment"
                              onClick={(event) => {
                                event.stopPropagation();
                                openMarketplaceAdjustmentModal(row.deviceId, row.summaryIdx);
                              }}
                            >
                              <Plus size={15} aria-hidden />
                            </button>
                          ) : null}
                        </Td>
                      ) : null}
	                      {isMarketplaceView ? (
	                        <Td className="erp-mkt-action-col">
	                          <div className="flex items-center gap-1">
	                            {rowUnlistReason ? (
	                              <button
	                                type="button"
	                                className="erp-table-icon-button erp-marketplace-unlist-reason-button"
	                                title="View unlist reason"
	                                aria-label="View unlist reason"
	                                onClick={(event) => {
	                                  event.stopPropagation();
	                                  setUnlistReasonModal({
	                                    orderId: String(s.order_id ?? '').trim() || String(order.source_order_id ?? ''),
	                                    deviceLabel: String(s.device_type ?? row.inventoryType ?? '').trim(),
	                                    reason: rowUnlistReason,
	                                    unlistedAt: String(s.marketplace_unlisted_at ?? '').trim(),
	                                  });
	                                }}
	                              >
	                                <CircleAlert size={14} aria-hidden />
	                              </button>
	                            ) : null}
	                            {canEditMarketplacePkFields && !rowMovedToProcessed ? (
	                              <button
	                                type="button"
	                                className="erp-table-icon-button"
	                                title="Edit marketplace row"
	                                aria-label="Edit marketplace row"
	                                onClick={(event) => {
	                                  event.stopPropagation();
	                                  openSummaryRowModal(row.deviceId, row.summaryIdx);
	                                }}
	                              >
	                                <PencilLine size={14} aria-hidden />
	                              </button>
	                            ) : null}
	                          </div>
	                        </Td>
                      ) : null}
                      {isMarketplaceView ? (
                        <>
                          <MarketplacePkTableCell
                            label="PK STATUS"
                            variant="select"
                            value={
                              normalizeMarketplacePkStatus(s.pk_status, crm.marketplacePkStatusNames) ||
                              (marketplaceCells?.pkStatus !== '—'
                                ? normalizeMarketplacePkStatus(
                                    marketplaceCells?.pkStatus,
                                    crm.marketplacePkStatusNames,
                                  )
                                : '')
                            }
                            editable={isEditingMarketplacePk && !rowMovedToProcessed}
                            pkStatusAllowedNames={crm.marketplacePkStatusNames}
                            onChange={(next) =>
                              patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                pk_status: normalizeMarketplacePkStatus(next, crm.marketplacePkStatusNames),
                              })
                            }
                          />
                          <MarketplacePkTableCell
                            label="Date"
                            variant="date"
                            value={
                              marketplacePendingStage
                                ? marketplacePkDateOrToday(s.pk_date)
                                : String(s.pk_date ?? '').trim()
                            }
                            editable={isEditingMarketplacePk && !rowMovedToProcessed}
                            onChange={(next) =>
                              patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                pk_date: normalizeMarketplacePkDate(next),
                              })
                            }
                          />
                          <MarketplacePkTableCell
                            label="ASIN"
                            value={
                              isEditingMarketplacePk
                                ? String(s.asin ?? '')
                                : String(s.asin ?? '').trim() || marketplaceCells?.asin
                            }
                            editable={isEditingMarketplacePk && !rowMovedToProcessed}
                            mono
                            onChange={(next) => patchDeviceSummary(row.deviceId, row.summaryIdx, { asin: next })}
                          />
                          <MarketplacePkTableCell
                            label="PK Team Notes"
                            value={
                              isEditingMarketplacePk
                                ? String(s.pk_team_notes ?? '')
                                : String(s.pk_team_notes ?? '').trim() || marketplaceCells?.pkTeamNotes
                            }
                            editable={isEditingMarketplacePk && !rowMovedToProcessed}
                            multiline
                            onChange={(next) =>
                              patchDeviceSummary(row.deviceId, row.summaryIdx, { pk_team_notes: next })
                            }
                          />
                        </>
                      ) : null}
                      {!isMarketplaceView && !summaryLockedForEdit ? (
                      <Td>
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-card text-muted shadow-sm transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                          title="Open row editor"
                          aria-label="Open row editor"
                          onClick={(event) => {
                            event.stopPropagation();
                            openSummaryRowModal(row.deviceId, row.summaryIdx);
                          }}
                        >
                          <PencilLine size={14} aria-hidden />
                        </button>
                      </Td>
                      ) : null}
                      {isSummaryColumnVisible('created_at') ? (
                        <Td className="whitespace-nowrap text-[12px]">
                          {formatSummaryCreatedAt(s.created_at)}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('type') ? (
                        <Td className={isMarketplaceView ? 'erp-mkt-col-type' : undefined}>
                          {isEditing ? (
                            deviceTypeOptions.length > 0 ? (
                              <ThemedSelect
                                wrapperClassName="min-w-[140px]"
                                className="h-10 text-[13px]"
                                value={typeSelectValue}
                                onChange={(e) =>
                                  patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                    device_type: e.target.value,
                                  })
                                }
                              >
                                <option value="">—</option>
                                {typeSelectValue && !deviceTypeOptions.includes(typeSelectValue) ? (
                                  <option value={typeSelectValue}>{typeSelectValue}</option>
                                ) : null}
                                {deviceTypeOptions.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </ThemedSelect>
                            ) : (
                              <input
                                className="input-surface min-w-[140px]"
                                value={s.device_type}
                                onChange={(e) =>
                                  patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                    device_type: e.target.value,
                                  })
                                }
                              />
                            )
                          ) : isMarketplaceView ? (
                            <MarketplaceSummaryCellText value={row.inventoryType} unknown={rowUnknown} />
                          ) : (
                            <>
                              <div className={cn('font-medium', rowUnknown && 'text-rose')}>
                                {row.inventoryType || '—'}
                              </div>
                              {rowUnknown ? (
                                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose">
                                  Not in ERP
                                </p>
                              ) : null}
                            </>
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('order_id') ? (
                        <Td className={isMarketplaceView ? 'erp-mkt-col-order_id' : undefined}>
                          {isEditing ? (
                            <SummaryOrderIdField
                              orderId={s.order_id}
                              sourceOrderId={String(order.source_order_id ?? '')}
                              onChange={(next) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { order_id: next })
                              }
                            />
                          ) : (
                            <MarketplaceSummaryCellText value={s.order_id} mono />
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('location') ? (
                        <Td className={isMarketplaceView ? 'erp-mkt-col-location' : undefined}>
                          {isEditing ? (
                            <input
                              className="input-surface w-[140px]"
                              value={s.location}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { location: e.target.value })
                              }
                            />
                          ) : (
                            <MarketplaceSummaryCellText value={s.location} clamp />
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('part_number') ? (
                        <Td className={isMarketplaceView ? 'erp-mkt-col-part_number' : undefined}>
                          {isEditing ? (
                            <input
                              className="input-surface w-[140px]"
                              value={s.part_number}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { part_number: e.target.value })
                              }
                            />
                          ) : (
                            <MarketplaceSummaryCellText value={s.part_number} />
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('serial_number') ? (
                        <Td className={isMarketplaceView ? 'erp-mkt-col-serial' : undefined}>
                          <SummarySerialCopyValue
                            value={s.serial_number}
                            mono
                            editing={isEditing}
                            ariaLabel="Copy serial number"
                            inputClassName={cn(
                              'w-[140px]',
                              highlightedDuplicateSerialKeys.has(serialNumberDuplicateKey(s.serial_number)) &&
                                'border-rose ring-1 ring-rose/40',
                            )}
                            className={
                              highlightedDuplicateSerialKeys.has(serialNumberDuplicateKey(s.serial_number))
                                ? 'font-semibold text-rose'
                                : undefined
                            }
                            onChange={
                              isEditing
                                ? (next) =>
                                    patchDeviceSummary(row.deviceId, row.summaryIdx, { serial_number: next })
                                : undefined
                            }
                          />
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('model_type') ? (
                        <Td className={isMarketplaceView ? 'min-w-[10rem] max-w-[14rem]' : undefined}>
                          {isEditing ? (
                            <input
                              className="input-surface w-[140px]"
                              value={s.model_type}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { model_type: e.target.value })
                              }
                            />
                          ) : isMarketplaceView ? (
                            <MarketplaceSummaryCellText value={s.model_type} clamp />
                          ) : (
                            s.model_type || '—'
                          )}
                        </Td>
                      ) : null}
	                      {isSummaryColumnVisible('processor') ? (
	                        <>
	                          <Td>
	                            {isEditing ? (
	                              <input
	                                className="input-surface w-[140px]"
	                                value={s.processor}
	                                onChange={(e) =>
	                                  patchDeviceSummary(row.deviceId, row.summaryIdx, { processor: e.target.value })
	                                }
	                              />
	                            ) : (
	                              s.processor || '—'
	                            )}
	                          </Td>
	                          {renderMarketplaceAdjustmentCellsForRow(marketplaceAdjustmentColumnsAfter('processor'))}
	                        </>
	                      ) : null}
	                      {isSummaryColumnVisible('gpu') ? (
	                        <>
	                          <Td>
	                            {isEditing ? (
	                              <input
	                                className="input-surface w-[140px]"
	                                value={s.gpu}
	                                onChange={(e) =>
	                                  patchDeviceSummary(row.deviceId, row.summaryIdx, { gpu: e.target.value })
	                                }
	                              />
	                            ) : (
	                              s.gpu || '—'
	                            )}
	                          </Td>
	                          {renderMarketplaceAdjustmentCellsForRow(marketplaceAdjustmentColumnsAfter('gpu'))}
	                        </>
	                      ) : null}
	                      {isSummaryColumnVisible('ram') ? (
	                        <>
	                          <Td>
	                            {isEditing ? (
	                              <input
	                                className="input-surface w-[100px]"
	                                value={s.ram}
	                                onChange={(e) =>
	                                  patchDeviceSummary(row.deviceId, row.summaryIdx, { ram: e.target.value })
	                                }
	                              />
	                            ) : (
	                              s.ram || '—'
	                            )}
	                          </Td>
	                          {renderMarketplaceAdjustmentCellsForRow(marketplaceAdjustmentColumnsAfter('ram'))}
	                        </>
	                      ) : null}
	                      {isSummaryColumnVisible('storage') ? (
	                        <>
	                          <Td>
	                            {isEditing ? (
	                              <input
	                                className="input-surface w-[120px]"
	                                value={s.storage}
	                                onChange={(e) =>
	                                  patchDeviceSummary(row.deviceId, row.summaryIdx, { storage: e.target.value })
	                                }
	                              />
	                            ) : (
	                              s.storage || '—'
	                            )}
	                          </Td>
	                          {renderMarketplaceAdjustmentCellsForRow(marketplaceAdjustmentColumnsAfter('storage'))}
	                        </>
	                      ) : null}
                      {isSummaryColumnVisible('os') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[120px]"
                              value={s.os}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { os: e.target.value })
                              }
                            />
                          ) : (
                            s.os || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('battery_health') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[120px]"
                              value={s.battery_health}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { battery_health: e.target.value })
                              }
                            />
                          ) : (
                            s.battery_health || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('display') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[120px]"
                              value={s.display}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { display: e.target.value })
                              }
                            />
                          ) : (
                            s.display || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('touch') ? (
                        <Td>
                          {isEditing ? (
                            <ThemedSelect
                              wrapperClassName="w-[90px]"
                              className="h-10 text-[13px]"
                              value={s.touch}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { touch: e.target.value })
                              }
                            >
                              <option value="Yes">Yes</option>
                              <option value="No">No</option>
                            </ThemedSelect>
                          ) : (
                            s.touch || 'No'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('cosmetic_condition_grade') ? (
                        <Td>
                          {isEditing ? (
                            <ThemedSelect
                              wrapperClassName="w-[90px]"
                              className="h-10 text-[13px]"
                              value={s.cosmetic_condition_grade}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  cosmetic_condition_grade: e.target.value,
                                })
                              }
                            >
                              <option value="">-</option>
                              {cosmeticGradeOptions.map((gradeOption) => (
                                <option key={gradeOption} value={gradeOption}>
                                  {gradeOption}
                                </option>
                              ))}
                            </ThemedSelect>
                          ) : (
                            s.cosmetic_condition_grade || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('data_wipe_enabled') ? (
                        <Td>
                          {isEditing ? (
                            <ThemedSelect
                              wrapperClassName="w-[90px]"
                              className="h-10 text-[13px]"
                              value={s.data_wipe_enabled ? 'Yes' : 'No'}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  data_wipe_enabled: e.target.value === 'Yes',
                                })
                              }
                            >
                              <option value="No">No</option>
                              <option value="Yes">Yes</option>
                            </ThemedSelect>
                          ) : (
                            s.data_wipe_enabled ? 'Yes' : 'No'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('data_wipe_calendar') ? (
                        <Td>
                          {isEditing ? (
                            <MdyDatePicker
                              value={normalizeWipeCalendarValue(s.data_wipe_calendar)}
                              onChange={(iso) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  data_wipe_calendar: iso,
                                })
                              }
                              minIso={minDateIso()}
                              maxIso={MAX_DATE_ISO}
                              size="compact"
                              className="w-[140px]"
                              placeholder="MM/DD/YYYY"
                              aria-label="Wipe date"
                            />
                          ) : (
                            formatSummaryWipeDate(s.data_wipe_calendar)
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('erasure_method_1') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[130px]"
                              value={s.erasure_method_1}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  erasure_method_1: e.target.value,
                                })
                              }
                            />
                          ) : (
                            s.erasure_method_1 || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('erasure_result_1') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[130px]"
                              value={s.erasure_result_1}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  erasure_result_1: e.target.value,
                                })
                              }
                            />
                          ) : (
                            s.erasure_result_1 || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('hdd_model') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[130px]"
                              value={s.hdd_model}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { hdd_model: e.target.value })
                              }
                            />
                          ) : (
                            s.hdd_model || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('hdd_serial_number') ? (
                        <Td>
                          <SummarySerialCopyValue
                            value={s.hdd_serial_number}
                            mono
                            editing={isEditing}
                            ariaLabel="Copy HDD serial"
                            inputClassName="w-[130px]"
                            onChange={
                              isEditing
                                ? (next) =>
                                    patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                      hdd_serial_number: next,
                                    })
                                : undefined
                            }
                          />
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('secondary_hdd_model') ? (
                        <Td>
                          {isEditing ? (
                            <input
                              className="input-surface w-[130px]"
                              value={s.secondary_hdd_model}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                  secondary_hdd_model: e.target.value,
                                })
                              }
                            />
                          ) : (
                            s.secondary_hdd_model || '—'
                          )}
                        </Td>
                      ) : null}
                      {isSummaryColumnVisible('secondary_hdd_serial_number') ? (
                        <Td>
                          <SummarySerialCopyValue
                            value={s.secondary_hdd_serial_number}
                            mono
                            editing={isEditing}
                            ariaLabel="Copy secondary HDD serial"
                            inputClassName="w-[130px]"
                            onChange={
                              isEditing
                                ? (next) =>
                                    patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                      secondary_hdd_serial_number: next,
                                    })
                                : undefined
                            }
                          />
                        </Td>
                      ) : null}
                      {SUMMARY_TEST_RESULT_FIELDS.map((field) =>
                        isSummaryColumnVisible(field.id) ? (
                          <Fragment key={field.id}>
                            <Td>
                              {isEditing ? (
                                <input
                                  className="input-surface w-[120px]"
                                  value={s[field.id]}
                                  onChange={(e) =>
                                    patchDeviceSummary(row.deviceId, row.summaryIdx, {
                                      [field.id]: e.target.value,
                                    })
                                  }
                                />
                              ) : (
                                s[field.id] || '—'
                              )}
                            </Td>
                          </Fragment>
                        ) : null,
                      )}
                      {isSummaryColumnVisible('next_step') ? (
                        <Td>
                          {isEditing ? (
                            <NextStepMultiSelect
                              value={s.next_step}
                              options={nextStepOptions}
                              onChange={(next) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { next_step: next })
                              }
                            />
                          ) : (
                            <NextStepPreview value={s.next_step} />
                          )}
                        </Td>
                      ) : null}
	                      {isSummaryColumnVisible('notes') ? (
	                        <>
	                          <Td>
	                            {isEditing ? (
                            <input
                              className="input-surface w-[180px]"
                              value={s.notes}
                              onChange={(e) =>
                                patchDeviceSummary(row.deviceId, row.summaryIdx, { notes: e.target.value })
                              }
                            />
                          ) : (
                            s.notes || '—'
	                          )}
	                          </Td>
	                          {renderMarketplaceAdjustmentCellsForRow(marketplaceAdjustmentColumnsAfter('notes'))}
	                        </>
	                      ) : null}
	                      {renderMarketplaceAdjustmentCellsForRow(marketplaceCustomAdjustmentColumns)}
	                      {!isMarketplaceView ? (
	                        <Td className="text-center">
                          {(() => {
                            const pics = normalizeSummaryRowPhotos(s.pictures);
                            const hasPics = pics.length > 0;
                            return (
                              <button
                                type="button"
                                className={cn(
                                  'inline-flex h-8 w-8 items-center justify-center rounded-lg border shadow-sm transition-colors',
                                  hasPics
                                    ? 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/15'
                                    : 'border-divider/60 bg-card text-muted hover:border-accent/30 hover:text-accent',
                                )}
                                title={hasPics ? `View ${pics.length} photo(s)` : 'Add or view pictures'}
                                aria-label={hasPics ? `View ${pics.length} pictures` : 'Pictures — none uploaded'}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setSummaryPicturesModal({
                                    deviceId: row.deviceId,
                                    summaryIdx: row.summaryIdx,
                                  });
                                }}
                              >
                                {hasPics ? (
                                  <span className="relative inline-flex">
                                    <Images size={15} aria-hidden />
                                    <span className="erp-compact-counter absolute -right-1.5 -top-1.5 h-3.5 min-w-3.5 px-0.5 text-[9px] leading-none text-white">
                                      {pics.length > 9 ? '9+' : pics.length}
                                    </span>
                                  </span>
                                ) : (
                                  <ImagePlus size={15} aria-hidden />
                                )}
                              </button>
                            );
                          })()}
                        </Td>
                      ) : null}
                      {!isMarketplaceView && !summaryLockedForEdit ? (
                      <Td>
                        {isEditing ? (
                          <div className="flex gap-2">
                            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingSummaryRowKey(null)}>Save Row</button>
                            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingSummaryRowKey(null)}>Close</button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              className="text-xs font-semibold text-accent hover:underline"
                              onClick={() => duplicateSummaryRow(row.deviceId, row.summaryIdx)}
                            >
                              Duplicate
                            </button>
                            <button
                              type="button"
                              className="text-xs font-semibold text-rose hover:underline"
                              onClick={() =>
                                setSummaryDeleteConfirm({
                                  kind: 'detailed',
                                  deviceId: row.deviceId,
                                  summaryIdx: row.summaryIdx,
                                })
                              }
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </Td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </SummaryTableScrollShell>
        )}
        {isSimpleInventoryView ? (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-divider pt-4 text-sm">
            <span className="label-mono text-muted">Total weight (lbs)</span>
            <span className="text-lg font-bold tabular-nums text-fg">{simpleSummaryTotalLbs.toLocaleString()}</span>
            <span className="text-xs text-muted">
              Sum of total weight (lbs) per row. The orders list Volume column shows this value (no count × weight).
            </span>
          </div>
        ) : summaryRows.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-divider pt-4 text-sm">
            <span className="label-mono text-muted">Total weight (lbs)</span>
            <span className="text-lg font-bold tabular-nums text-fg">
              {settingsInventoryResolved ? inventoryAnalysis.overallWeightLbs.toLocaleString() : '—'}
            </span>
            <span className="text-xs text-muted">
              Sum of (inventory # for that line ÷ rows on line) × default weight for each row&apos;s type.
            </span>
          </div>
        ) : null}
      </div>
      ) : null}
      {marketplaceAdjustmentTarget ? (
        <ModalFrame
          panelClassName="max-w-xl p-0 !overflow-hidden"
          onBackdropClick={closeMarketplaceAdjustmentModal}
        >
          <div className="flex max-h-[min(86vh,680px)] min-h-0 flex-col">
          <div className="shrink-0 px-6 pb-4 pt-6 shadow-[0_12px_24px_color-mix(in_srgb,var(--card-shadow)_22%,transparent)]">
            <p className="label-mono">Marketplace Adjustment</p>
            <h3 className="font-display mt-1 text-xl font-semibold text-fg">Add row columns</h3>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-hidden px-6 py-5">
            <div className="flex max-h-[min(46vh,380px)] min-h-[220px] flex-col overflow-hidden rounded-2xl bg-subtle p-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--divider)_45%,transparent),inset_0_1px_0_var(--card-shine)]">
              <div className="sticky top-0 z-[1] mb-2 flex shrink-0 items-center justify-between gap-3 rounded-xl bg-bg-card/95 px-3 py-2 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--divider)_35%,transparent)] backdrop-blur">
                <span className="label-mono">Selected fields</span>
                <span className="erp-ledger-label bg-subtle px-2.5 py-1 text-[11px] font-semibold text-muted">
                  {marketplaceAdjustmentDraft.filter((item) => item.enabled || item.value.trim() !== '').length} active
                </span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                <div className="grid gap-2">
	                {marketplaceAdjustmentDraft.map((item) => (
	                  <label
	                    key={item.id}
	                    className="erp-marketplace-adjustment-row rounded-xl bg-bg-card px-3 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--divider)_35%,transparent)]"
	                  >
                    <input
                      type="checkbox"
                      className="erp-theme-checkbox"
                      checked={item.enabled}
                      onChange={(event) =>
                        patchMarketplaceAdjustmentDraft(item.id, { enabled: event.target.checked })
                      }
	                    />
		                    <span className="erp-marketplace-adjustment-row__label text-sm font-semibold text-fg" title={marketplaceAdjustmentModalLabel(item.label)}>{marketplaceAdjustmentModalLabel(item.label)}</span>
                    <input
	                      className="erp-marketplace-pk-field erp-marketplace-adjustment-row__input h-9"
                      value={item.value}
                      placeholder="Value"
                      onChange={(event) =>
                        patchMarketplaceAdjustmentDraft(item.id, {
                          value: event.target.value,
                          enabled: true,
                        })
                      }
	                    />
	                  </label>
	                ))}
                </div>
              </div>
            </div>
            <div className="shrink-0 rounded-2xl bg-bg-card p-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--divider)_45%,transparent),inset_0_1px_0_var(--card-shine)]">
              <p className="label-mono mb-2">Custom add</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className="input-surface min-w-0 flex-1"
                  value={marketplaceAdjustmentCustomLabel}
                  placeholder="Column name"
                  onChange={(event) => setMarketplaceAdjustmentCustomLabel(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addMarketplaceAdjustmentCustomColumn();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm"
                  onClick={addMarketplaceAdjustmentCustomColumn}
                >
                  <Plus size={14} aria-hidden />
                  Add
                </button>
              </div>
            </div>
          </div>
          <div className="shrink-0 flex flex-wrap justify-end gap-2 bg-gradient-to-b from-bg-card to-subtle px-6 py-4 shadow-[0_-12px_28px_color-mix(in_srgb,var(--card-shadow)_35%,transparent)]">
            <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeMarketplaceAdjustmentModal}>
              Cancel
            </button>
            <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={saveMarketplaceAdjustmentModal}>
              Done
            </button>
          </div>
          </div>
        </ModalFrame>
      ) : null}
      {unlistReasonModal ? (
        <ModalFrame onBackdropClick={() => setUnlistReasonModal(null)} panelClassName="max-w-lg p-0">
          <div className="border-b border-divider px-6 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="label-mono">Marketplace</p>
                <h3 className="font-display mt-1 text-xl font-semibold text-fg">Unlist reason</h3>
                <p className="mt-1 text-sm text-muted">
                  {unlistReasonModal.orderId}
                  {unlistReasonModal.deviceLabel ? ` · ${unlistReasonModal.deviceLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setUnlistReasonModal(null)}
              >
                Close
              </button>
            </div>
          </div>
          <div className="space-y-4 px-6 py-5">
            {unlistReasonModal.unlistedAt ? (
              <p className="text-xs text-muted">
                Unlisted{' '}
                {Number.isNaN(Date.parse(unlistReasonModal.unlistedAt))
                  ? unlistReasonModal.unlistedAt
                  : new Date(unlistReasonModal.unlistedAt).toLocaleString()}
              </p>
            ) : null}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{unlistReasonModal.reason}</p>
          </div>
        </ModalFrame>
      ) : null}
      {summaryRowModalDraft ? (
        <ModalFrame
          panelClassName="max-w-[calc(100vw-2rem)] p-5 sm:p-6 lg:max-w-[min(56rem,calc(100vw-26rem))]"
          onBackdropClick={closeSummaryRowModal}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="label-mono">
                {isMarketplaceView
                  ? canEditMarketplacePkFields
                    ? 'Edit marketplace fields'
                    : 'View Summary Row'
                  : 'Edit Summary Row'}
              </p>
              <h3 className="font-display mt-1 text-xl font-semibold text-fg">
                {summaryRowModalDraft.device_type || 'Inventory row'}
              </h3>
            </div>
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={closeSummaryRowModal}>
              Close
            </button>
          </div>

          {isMarketplaceView && summaryRowModalDraft ? (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {canEditMarketplacePkFields ? (
                <>
                  <label className="block">
                    <span className="label-mono">PK STATUS</span>
                    <MarketplacePkStatusSelect
                      className="mt-1"
                      allowedNames={crm.marketplacePkStatusNames}
                      value={normalizeMarketplacePkStatus(
                        summaryRowModalDraft.pk_status,
                        crm.marketplacePkStatusNames,
                      )}
                      onChange={(next) =>
                        patchSummaryRowModalDraft({
                          pk_status: normalizeMarketplacePkStatus(
                            next,
                            crm.marketplacePkStatusNames,
                          ),
                        })
                      }
                      aria-label="PK status"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono">Date</span>
                    <MdyDatePicker
                      className="erp-marketplace-pk-datepicker mt-1 w-full"
                      value={normalizeMarketplacePkDate(
                        marketplacePendingStage
                          ? marketplacePkDateOrToday(summaryRowModalDraft.pk_date)
                          : summaryRowModalDraft.pk_date,
                      )}
                      onChange={(iso) => patchSummaryRowModalDraft({ pk_date: iso })}
                      size="compact"
                      placeholder="Select date"
                      aria-label="Marketplace PK date (not linked to order schedule or wipe dates)"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono">ASIN</span>
                    <input
                      className="input-surface mt-1 w-full font-mono"
                      value={summaryRowModalDraft.asin ?? ''}
                      onChange={(e) => patchSummaryRowModalDraft({ asin: e.target.value })}
                    />
                  </label>
	                  <label className="block sm:col-span-2 lg:col-span-3">
	                    <span className="label-mono">PK Team Notes</span>
	                    <textarea
	                      className="input-surface mt-1 min-h-20 w-full resize-y"
	                      value={summaryRowModalDraft.pk_team_notes ?? ''}
	                      onChange={(e) => patchSummaryRowModalDraft({ pk_team_notes: e.target.value })}
	                    />
	                  </label>
                  {marketplaceAdjustmentsForEditing(summaryRowModalDraft.marketplace_adjustments)
                    .filter((item) => item.enabled || item.value.trim() !== '' || item.custom)
                    .map((item) => (
                      <label key={item.id} className="block">
                        <span className="label-mono">{item.label}</span>
                        <input
                          className="erp-marketplace-pk-field mt-1 w-full"
                          value={item.value}
                          onChange={(event) => {
                            const current = marketplaceAdjustmentsForEditing(
                              summaryRowModalDraft.marketplace_adjustments,
                            );
                            patchSummaryRowModalDraft({
                              marketplace_adjustments: normalizeMarketplaceAdjustments(
                                current.map((adjustment) =>
                                  adjustment.id === item.id
                                    ? { ...adjustment, value: event.target.value, enabled: true }
                                    : adjustment,
                                ),
                              ),
                            });
                          }}
                        />
                      </label>
                    ))}
	                </>
	              ) : (
                <>
                  <SummaryRowReadOnlyField label="PK STATUS" value={summaryRowModalMarketplaceCells?.pkStatus ?? '—'} />
                  <SummaryRowReadOnlyField
                    label="Date"
                    value={
                      formatMarketplacePkDateDisplay(
                        marketplacePendingStage
                          ? marketplacePkDateOrToday(summaryRowModalDraft.pk_date)
                          : summaryRowModalDraft.pk_date,
                      ) || '—'
                    }
                  />
                  <SummaryRowReadOnlyField label="ASIN" value={summaryRowModalMarketplaceCells?.asin ?? '—'} />
                  <SummaryRowReadOnlyField
                    label="PK Team Notes"
                    value={summaryRowModalMarketplaceCells?.pkTeamNotes ?? '—'}
                    className="sm:col-span-2 lg:col-span-3"
                  />
                </>
              )}
              <SummaryRowReadOnlyField
                label="Created at"
                value={formatSummaryCreatedAt(summaryRowModalDraft.created_at)}
              />
              <SummaryRowReadOnlyField
                label="Type"
                value={
                  resolveInventoryTypeForRow(
                    deviceEntries.find((e) => e.id === summaryRowModalTarget?.deviceId)?.inventory_type ?? '',
                    summaryRowModalDraft.device_type,
                  ) || '—'
                }
              />
              <SummaryRowReadOnlyField label="Order ID" value={summaryRowModalDraft.order_id} />
              <SummaryRowReadOnlyField label="Location" value={summaryRowModalDraft.location} />
              <SummaryRowReadOnlyField label="Part #" value={summaryRowModalDraft.part_number} />
              <SummaryRowReadOnlyField label="Serial" value={summaryRowModalDraft.serial_number} />
              <SummaryRowReadOnlyField label="Model" value={summaryRowModalDraft.model_type} />
              <SummaryRowReadOnlyField label="Processor" value={summaryRowModalDraft.processor} />
              <SummaryRowReadOnlyField label="GPU" value={summaryRowModalDraft.gpu} />
              <SummaryRowReadOnlyField label="RAM" value={summaryRowModalDraft.ram} />
              <SummaryRowReadOnlyField label="Storage" value={summaryRowModalDraft.storage} />
              <SummaryRowReadOnlyField label="OS" value={summaryRowModalDraft.os} />
              <SummaryRowReadOnlyField label="Battery" value={summaryRowModalDraft.battery_health} />
              <SummaryRowReadOnlyField label="Display" value={summaryRowModalDraft.display} />
              <SummaryRowReadOnlyField label="Touch" value={summaryRowModalDraft.touch} />
              <SummaryRowReadOnlyField label="Grade" value={summaryRowModalDraft.cosmetic_condition_grade} />
              <SummaryRowReadOnlyField
                label="Data Wipe"
                value={summaryRowModalDraft.data_wipe_enabled ? 'Yes' : 'No'}
              />
              <SummaryRowReadOnlyField
                label="Wipe Date"
                value={formatSummaryWipeDate(summaryRowModalDraft.data_wipe_calendar) || '—'}
              />
              <SummaryRowReadOnlyField label="Erasure method 1" value={summaryRowModalDraft.erasure_method_1} />
              <SummaryRowReadOnlyField label="Erasure result 1" value={summaryRowModalDraft.erasure_result_1} />
              <SummaryRowReadOnlyField label="HDD Model" value={summaryRowModalDraft.hdd_model} />
              <SummaryRowReadOnlyField label="HDD Serial" value={summaryRowModalDraft.hdd_serial_number} />
              <SummaryRowReadOnlyField label="Secondary HDD Model" value={summaryRowModalDraft.secondary_hdd_model} />
              <SummaryRowReadOnlyField label="Secondary HDD Serial" value={summaryRowModalDraft.secondary_hdd_serial_number} />
              {SUMMARY_TEST_RESULT_FIELDS.map((field) => (
                <Fragment key={field.id}>
                  <SummaryRowReadOnlyField label={field.label} value={summaryRowModalDraft[field.id]} />
                </Fragment>
              ))}
              <SummaryRowReadOnlyField label="Next Step" value={summaryRowModalDraft.next_step} className="sm:col-span-2" />
              <SummaryRowReadOnlyField label="Notes" value={summaryRowModalDraft.notes} className="sm:col-span-2 lg:col-span-3" />
            </div>
          ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="label-mono">Type</span>
              {deviceTypeOptions.length > 0 ? (
                <ThemedSelect
                  wrapperClassName="mt-1 w-full"
                  className="h-10 text-sm"
                  value={summaryRowModalDraft.device_type}
                  onChange={(event) => patchSummaryRowModalDraft({ device_type: event.target.value })}
                >
                  <option value="">—</option>
                  {summaryRowModalDraft.device_type && !deviceTypeOptions.includes(summaryRowModalDraft.device_type) ? (
                    <option value={summaryRowModalDraft.device_type}>{summaryRowModalDraft.device_type}</option>
                  ) : null}
                  {deviceTypeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </ThemedSelect>
              ) : (
                <input
                  className="input-surface mt-1 w-full"
                  value={summaryRowModalDraft.device_type}
                  onChange={(event) => patchSummaryRowModalDraft({ device_type: event.target.value })}
                />
              )}
            </label>

            <label className="block">
              <span className="label-mono">Order ID</span>
              <div className="mt-1">
                <SummaryOrderIdField
                  orderId={summaryRowModalDraft.order_id}
                  sourceOrderId={String(order.source_order_id ?? '')}
                  onChange={(next) => patchSummaryRowModalDraft({ order_id: next })}
                />
              </div>
            </label>

            <label className="block">
              <span className="label-mono">Location</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.location} onChange={(event) => patchSummaryRowModalDraft({ location: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Part #</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.part_number} onChange={(event) => patchSummaryRowModalDraft({ part_number: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Serial</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.serial_number} onChange={(event) => patchSummaryRowModalDraft({ serial_number: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Model</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.model_type} onChange={(event) => patchSummaryRowModalDraft({ model_type: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Processor</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.processor} onChange={(event) => patchSummaryRowModalDraft({ processor: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">GPU</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.gpu} onChange={(event) => patchSummaryRowModalDraft({ gpu: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">RAM</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.ram} onChange={(event) => patchSummaryRowModalDraft({ ram: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Storage</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.storage} onChange={(event) => patchSummaryRowModalDraft({ storage: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">OS</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.os} onChange={(event) => patchSummaryRowModalDraft({ os: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Battery</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.battery_health} onChange={(event) => patchSummaryRowModalDraft({ battery_health: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Display</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.display} onChange={(event) => patchSummaryRowModalDraft({ display: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Touch</span>
              <ThemedSelect wrapperClassName="mt-1 w-full" className="h-10 text-sm" value={summaryRowModalDraft.touch} onChange={(event) => patchSummaryRowModalDraft({ touch: event.target.value })}>
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </ThemedSelect>
            </label>

            <label className="block">
              <span className="label-mono">Grade</span>
              <ThemedSelect wrapperClassName="mt-1 w-full" className="h-10 text-sm" value={summaryRowModalDraft.cosmetic_condition_grade} onChange={(event) => patchSummaryRowModalDraft({ cosmetic_condition_grade: event.target.value })}>
                <option value="">—</option>
                {cosmeticGradeOptions.map((gradeOption) => (
                  <option key={gradeOption} value={gradeOption}>
                    {gradeOption}
                  </option>
                ))}
              </ThemedSelect>
            </label>

            <label className="block">
              <span className="label-mono">Data Wipe</span>
              <ThemedSelect wrapperClassName="mt-1 w-full" className="h-10 text-sm" value={summaryRowModalDraft.data_wipe_enabled ? 'Yes' : 'No'} onChange={(event) => patchSummaryRowModalDraft({ data_wipe_enabled: event.target.value === 'Yes' })}>
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </ThemedSelect>
            </label>

            <label className="block">
              <span className="label-mono">Wipe Date</span>
              <div className="mt-1">
                <MdyDatePicker
                  value={normalizeWipeCalendarValue(summaryRowModalDraft.data_wipe_calendar)}
                  onChange={(iso) =>
                    patchSummaryRowModalDraft({
                      data_wipe_calendar: iso,
                    })
                  }
                  minIso={minDateIso()}
                  maxIso={MAX_DATE_ISO}
                  placeholder="MM/DD/YYYY"
                  aria-label="Wipe date"
                />
              </div>
            </label>

            <label className="block">
              <span className="label-mono">Erasure method 1</span>
              <input
                className="input-surface mt-1 w-full"
                value={summaryRowModalDraft.erasure_method_1}
                onChange={(event) => patchSummaryRowModalDraft({ erasure_method_1: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="label-mono">Erasure result 1</span>
              <input
                className="input-surface mt-1 w-full"
                value={summaryRowModalDraft.erasure_result_1}
                onChange={(event) => patchSummaryRowModalDraft({ erasure_result_1: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="label-mono">HDD Model</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.hdd_model} onChange={(event) => patchSummaryRowModalDraft({ hdd_model: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">HDD Serial</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.hdd_serial_number} onChange={(event) => patchSummaryRowModalDraft({ hdd_serial_number: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Secondary HDD Model</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.secondary_hdd_model} onChange={(event) => patchSummaryRowModalDraft({ secondary_hdd_model: event.target.value })} />
            </label>

            <label className="block">
              <span className="label-mono">Secondary HDD Serial</span>
              <input className="input-surface mt-1 w-full" value={summaryRowModalDraft.secondary_hdd_serial_number} onChange={(event) => patchSummaryRowModalDraft({ secondary_hdd_serial_number: event.target.value })} />
            </label>

            {SUMMARY_TEST_RESULT_FIELDS.map((field) => (
              <label key={field.id} className="block">
                <span className="label-mono">{field.label}</span>
                <input
                  className="input-surface mt-1 w-full"
                  value={summaryRowModalDraft[field.id]}
                  onChange={(event) => patchSummaryRowModalDraft({ [field.id]: event.target.value })}
                />
              </label>
            ))}

            <label className="block">
              <span className="label-mono">Next Step</span>
              <div className="mt-1">
                <NextStepMultiSelect
                  value={summaryRowModalDraft.next_step}
                  options={nextStepOptions}
                  onChange={(next) => patchSummaryRowModalDraft({ next_step: next })}
                />
              </div>
            </label>

            <label className="block md:col-span-2">
              <span className="label-mono">Notes</span>
              <textarea
                className="input-surface mt-1 min-h-24 w-full resize-y"
                value={summaryRowModalDraft.notes}
                onChange={(event) => patchSummaryRowModalDraft({ notes: event.target.value })}
              />
            </label>
          </div>
          )}

          {marketplacePkSaveError && isMarketplaceView ? (
            <p className="mt-4 text-sm text-rose">{marketplacePkSaveError}</p>
          ) : null}

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            {isMarketplaceView ? (
              canEditMarketplacePkFields ? (
                <>
                  <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeSummaryRowModal}>
                    Cancel
                  </button>
                  <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={saveSummaryRowModal}>
                    Done
                  </button>
                </>
              ) : (
                <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={closeSummaryRowModal}>
                  Close
                </button>
              )
            ) : (
              <>
                <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeSummaryRowModal}>
                  Cancel
                </button>
                <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={saveSummaryRowModal}>
                  Save Row
                </button>
              </>
            )}
          </div>
        </ModalFrame>
      ) : null}
      {inhouseStatusAlert ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="inhouse-status-alert-title">
            <p id="inhouse-status-alert-title" className="text-base font-semibold text-fg">
              Cannot update ITAD status
            </p>
            <p className="mt-2 text-sm text-muted">{inhouseStatusAlert}</p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => setInhouseStatusAlert(null)}
              >
                OK
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {inboundStageAlert ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="inbound-stage-alert-title">
            <p id="inbound-stage-alert-title" className="text-base font-semibold text-fg">
              Cannot update inbound stage
            </p>
            <p className="mt-2 text-sm text-muted">{inboundStageAlert}</p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => setInboundStageAlert(null)}
              >
                OK
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {roughRequiredForSortingOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="rough-required-sorting-title">
            <p id="rough-required-sorting-title" className="text-base font-semibold text-fg">
              Lock rough weight first
            </p>
            <p className="mt-2 text-sm text-muted">
              Rough Weight Estimate must be locked before this order can move to Sorting Complete.
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => setRoughRequiredForSortingOpen(false)}
              >
                OK
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {inboundCompleteConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div
            role="alertdialog"
            aria-labelledby="inbound-complete-confirm-title"
            aria-describedby="inbound-complete-confirm-desc"
          >
            <p id="inbound-complete-confirm-title" className="text-base font-semibold text-fg">
              Mark sorting complete?
            </p>
            <div id="inbound-complete-confirm-desc" className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
              <p>
                The order will move to <span className="font-semibold text-fg">Sorting Complete</span>. Rough weight
                must already be locked before this action.
              </p>
              <p>
                The summary table is not changed by this action. Lock the summary table when it is ready for ITAD
                processing.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setInboundCompleteConfirmOpen(false)}
                disabled={savingInboundProcessingStatus}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void confirmInboundSortingComplete()}
                disabled={savingInboundProcessingStatus}
              >
                {savingInboundProcessingStatus ? 'Saving...' : 'Mark sorting complete'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {canEditRoughWeightSection && roughLockConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="rough-lock-confirm-title">
            <p id="rough-lock-confirm-title" className="text-base font-semibold text-fg">
              Lock rough weight?
            </p>
            <p className="mt-2 text-sm text-muted">
              After locking, rough weight cannot be edited. Mark sorting complete separately from the inbound stage when
              ready.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setRoughLockConfirmOpen(false)}
                disabled={isSavingRoughLock}
              >
                No
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void lockRoughWeightAndCompleteSorting()}
                disabled={isSavingRoughLock}
              >
                {isSavingRoughLock ? 'Locking...' : 'Yes, lock'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}

      {summaryPicturesModal ? (() => {
        const entry = deviceEntries.find((e) => e.id === summaryPicturesModal.deviceId);
        const summary = entry?.summaries[summaryPicturesModal.summaryIdx];
        if (!summary) return null;
        const label =
          [summary.serial_number, summary.device_type || entry?.inventory_type]
            .map((v) => String(v ?? '').trim())
            .filter(Boolean)
            .join(' · ') || 'Device';
        return (
          <SummaryRowPicturesModal
            open
            onClose={() => setSummaryPicturesModal(null)}
            orderId={order.id}
            rowLabel={label}
            serialNumber={summary.serial_number}
            orderIdRef={summary.order_id}
            pictures={normalizeSummaryRowPhotos(summary.pictures)}
            canEdit={canUploadSummaryRowPictures(storedPermissions, isMarketplaceView)}
            onPicturesSaved={(nextPictures, patch) => {
              patchDeviceSummary(summaryPicturesModal.deviceId, summaryPicturesModal.summaryIdx, {
                pictures: nextPictures,
              });
              if (patch && onInventoryDetailSaved && Object.keys(patch).length > 0) {
                onInventoryDetailSaved(order.id, patch);
              }
            }}
          />
        );
      })() : null}
      {csvImportError ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-lg p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="csv-import-error-title">
            <p id="csv-import-error-title" className="text-base font-semibold text-fg">
              CSV import failed
            </p>
            <div className="mt-3 rounded-xl border border-rose/30 bg-rose/10 px-4 py-3">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{csvImportError}</p>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => setCsvImportError(null)}
              >
                OK
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {csvImportConflict ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-lg p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="csv-import-conflict-title">
            <p id="csv-import-conflict-title" className="text-base font-semibold text-fg">
              Order ID already in summary table
            </p>
            <p className="mt-2 text-sm text-muted">
              {csvImportConflict.conflictingOrderIds.length === 1
                ? 'This order ID from your file already exists:'
                : `${csvImportConflict.conflictingOrderIds.length} order IDs from your file already exist:`}
            </p>
            <p className="mt-2 max-h-28 overflow-y-auto rounded-lg border border-divider bg-subtle px-3 py-2 font-mono text-xs text-fg">
              {csvImportConflict.conflictingOrderIds.slice(0, 12).join(', ')}
              {csvImportConflict.conflictingOrderIds.length > 12
                ? ` … +${csvImportConflict.conflictingOrderIds.length - 12} more`
                : ''}
            </p>
            <p className="mt-3 text-sm text-muted">
              New rows will be appended. Choose how to handle matching order IDs:
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                className="btn-primary px-4 py-3 text-left text-sm"
                onClick={() => confirmCsvImport('replace')}
              >
                <span className="block font-medium">Overwrite all fields</span>
                <span className="mt-0.5 block text-xs font-normal opacity-90">
                  This will overwrite all fields including notes
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary px-4 py-3 text-left text-sm"
                onClick={() => confirmCsvImport('merge-notes')}
              >
                <span className="block font-medium">Overwrite and merge notes</span>
                <span className="mt-0.5 block text-xs font-normal text-muted">
                  This will overwrite all fields and merge notes (existing and new)
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary px-4 py-3 text-left text-sm"
                onClick={() => confirmCsvImport('fill-empty-merge-notes')}
              >
                <span className="block font-medium">Fill all the empty spaces and merge notes</span>
                <span className="mt-0.5 block text-xs font-normal text-muted">
                  Only fills blank fields in ERP; merges notes with existing text without overwriting
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => confirmCsvImport('skip')}
              >
                Do Not Import
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {summaryDeleteConfirm ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="summary-delete-confirm-title">
            <p id="summary-delete-confirm-title" className="text-base font-semibold text-fg">
              Delete this row?
            </p>
            <p className="mt-2 text-sm text-muted">
              Are you sure you want to delete this summary row? Click Save Table or Save Changes to apply
              the deletion on the server.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setSummaryDeleteConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose px-4 py-2 text-sm hover:brightness-110"
                onClick={confirmRemoveSummaryRow}
              >
                Delete
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {clearTableConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="clear-table-confirm-title">
            <p id="clear-table-confirm-title" className="text-base font-semibold text-fg">
              Clear summary table?
            </p>
            <p className="mt-2 text-sm text-muted">
              Are you sure you want to clear the table? All rows will be removed from this view. Save the table to
              persist the change.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setClearTableConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm text-rose"
                onClick={confirmClearSummaryTable}
              >
                Yes, clear table
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {summaryLockConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="summary-lock-confirm-title">
            <p id="summary-lock-confirm-title" className="text-base font-semibold text-fg">
              Lock summary table?
            </p>
            <p className="mt-2 text-sm text-muted">
              Are you sure serialization is completed? The summary table will be locked and the order will move to ITAD
              Serialization · Completed.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setSummaryLockConfirmOpen(false)}
                disabled={isSavingSummaryLock}
              >
                No
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void lockSummaryTableAndCompleteSerialization()}
                disabled={isSavingSummaryLock}
              >
                {isSavingSummaryLock ? 'Locking...' : 'Yes'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {canEditServicesSection && servicesLockConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="services-lock-confirm-title" aria-describedby="services-lock-confirm-desc">
            <p id="services-lock-confirm-title" className="text-base font-semibold text-fg">
              Lock service selections?
            </p>
            <div id="services-lock-confirm-desc" className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
              <p>
                This locks ITAD services and inbound asset processing options for this order. You will not be able to
                change them afterward.
              </p>
              <p>
                Inbound workflow status is not updated automatically (for example, it can remain at Dock Received).
                Change status when ready in <span className="font-medium text-fg">Inbound asset processing</span>.
              </p>
              <p>
                Sorting will be enabled, including rough weight and the summary table.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setServicesLockConfirmOpen(false)}
                disabled={isLockingServicesSelection}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void lockServicesSelection()}
                disabled={isLockingServicesSelection}
              >
                {isLockingServicesSelection ? 'Locking...' : 'Lock services'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {canEditServicesSection && servicesUpdateConfirmOpen ? (
        <ModalFrameSplit
          backdropZClass="z-[55]"
          shellZClass="z-[56]"
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="services-update-confirm-title">
            <p id="services-update-confirm-title" className="text-base font-semibold text-fg">
              Update services?
            </p>
            <p className="mt-2 text-sm text-muted">Save selections without locking. Use Lock when ready to start sorting.</p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => setServicesUpdateConfirmOpen(false)}
                disabled={isUpdatingServicesSelection}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void saveServicesSelection()}
                disabled={isUpdatingServicesSelection}
              >
                {isUpdatingServicesSelection ? 'Updating...' : 'Yes, update'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
      {isAddDataModalOpen ? (
        <ModalFrame
          panelClassName="max-w-lg p-6"
          onBackdropClick={() => setIsAddDataModalOpen(false)}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="label-mono">Add Data</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-2.5 py-1 text-[11px] leading-tight"
                  onClick={handleDownloadCsvTemplate}
                >
                  Download CSV Template
                </button>
                <label className="btn-secondary cursor-pointer px-2.5 py-1 text-[11px] leading-tight">
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={handleCsvUpload}
                    title="ERP template or Aiken report (save Excel as CSV)"
                  />
                </label>
                <button
                  type="button"
                  className="btn-secondary px-2.5 py-1 text-[11px] leading-tight"
                  onClick={() => setIsAddDataModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              <span className="font-medium text-fg">Upload CSV</span> uses the{' '}
              <span className="font-mono text-fg">order_id</span> column from your file (e.g. HB057966-2). It does not
              use auto-generate or manual entry below.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              ERP template or Aiken export (save Excel as CSV); format is detected from headers.
            </p>
            <div className="mt-5 border-t border-divider pt-5">
              <p className="label-mono text-muted">Add rows manually</p>
            </div>
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="label-mono">Device / inventory type</span>
                {deviceTypeOptions.length > 0 ? (
                  <ThemedSelect
                    wrapperClassName="mt-2 w-full"
                    className="h-10 text-sm"
                    value={addModalInventoryType}
                    onChange={(e) => setAddModalInventoryType(e.target.value)}
                  >
                    <option value="">— Select —</option>
                    {deviceTypeOptions.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </ThemedSelect>
                ) : (
                  <input
                    className="input-surface mt-2 w-full"
                    value={addModalInventoryType}
                    onChange={(e) => setAddModalInventoryType(e.target.value)}
                    placeholder="e.g. Laptop"
                  />
                )}
              </label>
              <label className="block">
                <span className="label-mono">Inventory count</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="input-surface mt-2 w-full"
                  value={addModalInventoryCount}
                  onChange={(e) => setAddModalInventoryCount(e.target.value)}
                />
              </label>
              <div role="radiogroup" aria-label="Order serial number" className="block">
                <span className="label-mono">Order serial number</span>
                <div className="erp-choice-toggle mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={addModalSubOrderIdMode === 'auto'}
                    className={cn(
                      'erp-choice-toggle__option',
                      addModalSubOrderIdMode === 'auto' && 'erp-choice-toggle__option--active',
                    )}
                    onClick={() => setAddModalSubOrderIdMode('auto')}
                  >
                    <span className="erp-choice-toggle__label">Auto-generate</span>
                    {addModalSubOrderIdMode === 'auto' ? (
                      <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={addModalSubOrderIdMode === 'manual'}
                    className={cn(
                      'erp-choice-toggle__option',
                      addModalSubOrderIdMode === 'manual' && 'erp-choice-toggle__option--active',
                    )}
                    onClick={() => setAddModalSubOrderIdMode('manual')}
                  >
                    <span className="erp-choice-toggle__label">Manual entry</span>
                    {addModalSubOrderIdMode === 'manual' ? (
                      <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                    ) : null}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  Applies only to Short summary and Full per-unit table — not CSV upload. Auto generates{' '}
                  {String(order.source_order_id ?? 'HBxxxx')}-1..N per row; manual leaves serial blank to type in the
                  table.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                className="btn-primary w-full px-3 py-2 text-center text-[11px] leading-snug"
                onClick={handleAddSimpleSummaryRowFromModal}
              >
                Short summary
              </button>
              <button
                type="button"
                className="btn-secondary w-full px-3 py-2 text-center text-[11px] leading-snug"
                onClick={handleAddDetailedTableFromModal}
              >
                Full per-unit table
              </button>
            </div>
        </ModalFrame>
      ) : null}
    </div>
  );
}

function SummaryOrderIdField({
  orderId,
  sourceOrderId,
  onChange,
}: {
  orderId: string;
  sourceOrderId: string;
  onChange: (nextFullOrderId: string) => void;
}) {
  const { prefix, suffix } = splitSummaryOrderId(orderId, sourceOrderId);
  if (!prefix) {
    return (
      <input
        className="input-surface w-[180px] font-mono text-sm"
        value={orderId}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Order ID"
      />
    );
  }
  return (
    <div className="flex min-w-[168px] max-w-[280px] items-stretch overflow-hidden rounded-lg border border-divider bg-subtle">
      <span
        className="pointer-events-none select-none whitespace-nowrap bg-subtle px-2 py-1.5 text-sm text-fg/90"
        tabIndex={-1}
        title="HB order prefix (read-only)"
      >
        {prefix || '—'}
      </span>
      <span
        className="flex select-none items-center border-l border-divider bg-subtle px-0.5 text-sm text-muted"
        aria-hidden
      >
        -
      </span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]*"
        className="min-w-[2.5rem] flex-1 border-0 bg-subtle py-1.5 pl-2 pr-2 font-mono text-sm text-fg outline-none focus:ring-2 focus:ring-inset focus:ring-accent/35"
        value={suffix}
        onChange={(e) => onChange(joinSummaryOrderId(prefix, e.target.value))}
        placeholder="0"
        aria-label="Order line number (digits only)"
      />
    </div>
  );
}

function SummarySerialCopyValue({
  value,
  mono = false,
  className,
  editing = false,
  onChange,
  inputClassName,
  ariaLabel = 'Copy serial',
}: {
  value: string;
  mono?: boolean;
  className?: string;
  editing?: boolean;
  onChange?: (value: string) => void;
  inputClassName?: string;
  ariaLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const text = String(value ?? '').trim();

  const handleCopy = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const copyButton =
    text.length > 0 ? (
      <button
        type="button"
        className="inline-flex shrink-0 items-center justify-center rounded-md border border-divider bg-card p-1 text-muted transition-colors hover:text-fg"
        onClick={(event) => void handleCopy(event)}
        title={copied ? 'Copied' : ariaLabel}
        aria-label={ariaLabel}
      >
        {copied ? <Check size={12} className="text-emerald" /> : <Copy size={12} />}
      </button>
    ) : null;

  if (editing && onChange) {
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <input
          className={cn('input-surface', inputClassName)}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {copyButton}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <MarketplaceSummaryCellText value={text} mono={mono} className={cn('min-w-0', className)} />
      {copyButton}
    </div>
  );
}

function MarketplaceSummaryCellText({
  value,
  mono = false,
  clamp = false,
  unknown = false,
  className,
}: {
  value?: string | null;
  mono?: boolean;
  clamp?: boolean;
  unknown?: boolean;
  className?: string;
}) {
  const raw = String(value ?? '').trim();
  const empty = !raw || raw === '—';
  return (
    <span
      className={cn(
        'erp-summary-cell-text',
        empty && 'erp-summary-cell-text--muted',
        mono && 'erp-summary-cell-text--mono',
        clamp && 'erp-summary-cell-text--clamp',
        unknown && '!text-rose',
        className,
      )}
      title={!empty ? raw : undefined}
    >
      {empty ? '—' : raw}
    </span>
  );
}

function MarketplacePkTableCell({
  label,
  value,
  editable,
  onChange,
  mono = false,
  multiline = false,
  variant = 'text',
  pkStatusAllowedNames,
}: {
  label: string;
  value: string | null | undefined;
  editable: boolean;
  onChange: (next: string) => void;
  mono?: boolean;
  multiline?: boolean;
  variant?: 'text' | 'select' | 'date' | 'multiline';
  pkStatusAllowedNames?: string[];
}) {
  const raw = String(value ?? '');
  const trimmed = raw.trim();
  const display = editable ? (trimmed === '—' ? '' : raw) : trimmed === '—' || trimmed === '' ? '' : trimmed;
  const resolvedVariant = variant === 'multiline' || multiline ? 'multiline' : variant;
  if (!editable) {
    const readOnly =
      resolvedVariant === 'date'
        ? formatMarketplacePkDateDisplay(display)
        : display || '—';
    const empty = readOnly === '—';
    return (
      <Td
        className={cn(
          resolvedVariant === 'select' && 'erp-mkt-col-pk-status',
          resolvedVariant === 'date' && 'erp-mkt-col-date',
          resolvedVariant === 'multiline' && 'min-w-[12rem] max-w-[16rem]',
          mono && resolvedVariant === 'text' && 'erp-mkt-col-asin',
        )}
      >
        <span
          className={cn(
            'erp-summary-cell-text',
            empty && 'erp-summary-cell-text--muted',
            mono && 'erp-summary-cell-text--mono',
            resolvedVariant === 'multiline' && 'erp-summary-cell-text--clamp',
          )}
          title={!empty ? readOnly : label}
        >
          {readOnly}
        </span>
      </Td>
    );
  }
  if (resolvedVariant === 'date') {
    return (
      <Td
        className="erp-mkt-col-date min-w-[6.5rem]"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <MdyDatePicker
          value={normalizeMarketplacePkDate(display)}
          onChange={onChange}
          size="compact"
          className="erp-marketplace-pk-datepicker inhouse-status-trigger w-full min-w-[140px]"
          placeholder="Select date"
          aria-label={label}
        />
      </Td>
    );
  }
  if (resolvedVariant === 'select' || pkStatusAllowedNames) {
    return (
      <Td
        className="erp-mkt-col-pk-status"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <MarketplacePkStatusSelect
          compact
          allowedNames={pkStatusAllowedNames ?? []}
          value={display}
          onChange={onChange}
          aria-label={label}
        />
      </Td>
    );
  }
  if (multiline) {
    return (
      <Td className="min-w-[200px] max-w-[280px]">
        <textarea
          className="erp-marketplace-pk-field erp-marketplace-pk-field--multiline w-full"
          value={display}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        />
      </Td>
    );
  }
  return (
    <Td className="min-w-[120px]">
      <input
        className={cn('erp-marketplace-pk-field', mono && 'font-mono')}
        value={display}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      />
    </Td>
  );
}

function SummaryRowReadOnlyField({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  const display = String(value ?? '').trim() || '—';
  return (
    <div className={cn('min-w-0 rounded-lg bg-subtle/35 px-3 py-2', className)}>
      <p className="label-mono text-[10px] text-muted">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm font-medium text-fg">{display}</p>
    </div>
  );
}

function SortableSummaryTh({
  columnId,
  label,
  sortStack,
  onSort,
  className,
  readOnly = false,
}: {
  columnId: SummaryColumnId;
  label: string;
  sortStack: SummarySortEntry[];
  onSort: (columnId: SummaryColumnId, shiftKey: boolean) => void;
  className?: string;
  readOnly?: boolean;
}) {
  if (readOnly) {
    return <Th className={className}>{label}</Th>;
  }
  const entry = sortStack.find((item) => item.id === columnId);
  const sortOrder = entry ? sortStack.findIndex((item) => item.id === columnId) + 1 : null;
  return (
    <th
      className={cn(
        'whitespace-nowrap px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted',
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

function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th className={cn('whitespace-nowrap px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted', className)}>
      {children}
    </th>
  );
}

function Td({
  children,
  className,
  onMouseDown,
  onClick,
  onDoubleClick,
}: {
  children: ReactNode;
  className?: string;
  onMouseDown?: MouseEventHandler<HTMLTableCellElement>;
  onClick?: MouseEventHandler<HTMLTableCellElement>;
  onDoubleClick?: MouseEventHandler<HTMLTableCellElement>;
}) {
  return (
    <td
      className={cn('px-6 py-4 align-middle text-fg', className)}
      onMouseDown={onMouseDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {children}
    </td>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  valueClassName,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex h-full min-h-[4.25rem] items-start gap-3 rounded-xl border border-divider bg-subtle px-3 py-2.5">
      <Icon size={14} className="mt-0.5 shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <p className="label-mono">{label}</p>
        <p className={cn('mt-0.5 text-sm leading-snug text-fg', valueClassName)}>{value}</p>
      </div>
    </div>
  );
}

function formatDate(input: string) {
  if (!input) return '—';
  if (isIsoDate(input)) return formatIsoAsMdy(input);
  try {
    const d = new Date(input);
    if (!Number.isFinite(d.getTime())) return input;
    return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
  } catch {
    return input;
  }
}

function formatPhone(phone: string) {
  const raw = (phone || '').trim();
  if (!raw || raw === '—') return '—';
  const keepPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');

  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (keepPlus) {
    return `+${digits}`;
  }
  return digits || raw;
}

function formatAddressInline(address: CompanyAddress | null) {
  if (!address) return '—';
  return `${address.line1}${address.line2 ? `, ${address.line2}` : ''}, ${address.city}, ${address.state} ${address.zip}, ${address.country}`;
}

function getOrderCompanyUser(company: Company, order: ErpOrder) {
  const orderWithUser = order as ErpOrder & { company_user_id?: number | null };
  const matchedUser = (company.users ?? []).find((user) => user.id === orderWithUser.company_user_id);
  if (matchedUser) {
    return {
      name: matchedUser.name || '—',
      email: matchedUser.email || '—',
      phone: matchedUser.phone || '—',
    };
  }
  return {
    name: company.primary_contact_name || '—',
    email: company.primary_email || '—',
    phone: company.primary_phone || '—',
  };
}

function normalizeCertificateItems(
  items: any[],
): Array<{ name: string; url?: string; path?: string | null }> {
  const map = new Map<string, { name: string; url?: string; path?: string | null }>();

  items.forEach((item, idx) => {
    let next: { name: string; url?: string; path?: string | null } | null = null;
    if (typeof item === 'string') {
      const name = item.trim();
      if (!name) return;
      next = { name };
    } else if (item && typeof item === 'object') {
      const name = String(item.name ?? '').trim();
      const url = String(item.url ?? '').trim();
      const path = String(item.path ?? '').trim();
      if (!name && !url && !path) return;
      next = {
        name: name || (path ? path.split('/').pop() || 'certificate.pdf' : 'certificate.pdf'),
        url: url || undefined,
        path: path || null,
      };
    }
    if (!next) return;
    const pathKey = String(next.path ?? '').trim();
    const urlKey = String(next.url ?? '').trim();
    const dedupeKey = pathKey
      ? `path:${pathKey}`
      : urlKey
        ? `url:${urlKey}`
        : `legacy:${idx}:${next.name.trim().toLowerCase()}`;
    const existing = map.get(dedupeKey);
    if (!existing) {
      map.set(dedupeKey, next);
      return;
    }
    const existingHasUrl = Boolean(existing.url);
    const nextHasUrl = Boolean(next.url);
    if (!existingHasUrl && nextHasUrl) {
      map.set(dedupeKey, next);
      return;
    }
    const existingHasPath = Boolean(existing.path);
    const nextHasPath = Boolean(next.path);
    if (!existingHasPath && nextHasPath) {
      map.set(dedupeKey, next);
    }
  });

  return Array.from(map.values());
}
