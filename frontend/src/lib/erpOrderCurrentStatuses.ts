import {
  ERP_ORDER_STATUSES,
  ERP_ORDER_STATUS_DEFAULT,
  type ErpOrderStatus,
  normalizeErpOrderStatuses,
} from './erpOrderStatus';
import { tracksForServices, type InhouseStatusTrack } from './inhouseServiceTracks';
import { inboundProcessingIsSummaryOnly, normalizeSerializationServices } from './serializationServices';

export const ERP_ORDER_WORKFLOW_TRACKS = [
  'scheduled',
  'serialization',
  'itad_serialization',
  'data_wipe',
  'physical_destruction',
  'buyback',
] as const;

export type ErpOrderWorkflowTrack = (typeof ERP_ORDER_WORKFLOW_TRACKS)[number];

export type ErpOrderCurrentStatuses = Partial<Record<ErpOrderWorkflowTrack, ErpOrderStatus>>;

const VALID_STATUSES = new Set<string>(ERP_ORDER_STATUSES);

function validStatusesForTrack(track: ErpOrderWorkflowTrack): ErpOrderStatus[] {
  if (track === 'scheduled') {
    return ['scheduled'];
  }

  const prefix = `${track}_`;
  return ERP_ORDER_STATUSES.filter((status) => status.startsWith(prefix));
}

function trackForStatusValue(status: ErpOrderStatus): ErpOrderWorkflowTrack | null {
  for (const track of ERP_ORDER_WORKFLOW_TRACKS) {
    if (track === 'scheduled') continue;
    if (status.startsWith(`${track}_`)) return track;
  }
  return null;
}

function serializationWorkflowActive(serializationStatus: ErpOrderStatus | undefined): boolean {
  if (!serializationStatus) return false;
  return (
    serializationStatus === 'serialization_pending' ||
    serializationStatus === 'serialization_in_progress' ||
    serializationStatus === 'serialization_completed'
  );
}

function hasNonScheduledTrack(out: ErpOrderCurrentStatuses): boolean {
  return ERP_ORDER_WORKFLOW_TRACKS.some((t) => t !== 'scheduled' && Boolean(out[t]));
}

export function normalizeErpOrderCurrentStatuses(
  raw: unknown,
  fallbackStatuses?: unknown,
): ErpOrderCurrentStatuses {
  const out: ErpOrderCurrentStatuses = {};

  const assign = (track: ErpOrderWorkflowTrack, value: unknown) => {
    const status = String(value ?? '').trim().toLowerCase() as ErpOrderStatus;
    if (!VALID_STATUSES.has(status) || !validStatusesForTrack(track).includes(status)) return;
    out[track] = status;
  };

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const track of ERP_ORDER_WORKFLOW_TRACKS) {
      if (Object.prototype.hasOwnProperty.call(raw, track)) {
        assign(track, (raw as Record<string, unknown>)[track]);
      }
    }
  }

  if (!hasNonScheduledTrack(out) && fallbackStatuses != null) {
    normalizeErpOrderStatuses(fallbackStatuses).forEach((status) => {
      if (status === 'scheduled') {
        out.scheduled = status;
        return;
      }
      const track = trackForStatusValue(status);
      if (track) out[track] = status;
    });
  }

  if (serializationWorkflowActive(out.serialization)) {
    delete out.scheduled;
  } else if (!out.scheduled) {
    out.scheduled = ERP_ORDER_STATUS_DEFAULT;
  }

  return out;
}

const INHOUSE_STATUS_TRACKS: InhouseStatusTrack[] = [
  'data_wipe',
  'physical_destruction',
  'buyback',
];

function requiresItadSerializationWorkflow(
  crmPayloadJson?: Record<string, unknown> | null,
): boolean {
  const serializationServices = normalizeSerializationServices(crmPayloadJson ?? null);
  return serializationServices.length > 0 && !inboundProcessingIsSummaryOnly(serializationServices);
}

/** Drop inhouse workflow statuses that do not match the order's selected CRM services. */
export function filterCurrentStatusesBySelectedServices(
  current: ErpOrderCurrentStatuses,
  services: string[],
  crmPayloadJson?: Record<string, unknown> | null,
): ErpOrderCurrentStatuses {
  const allowed = tracksForServices(services);
  const out: ErpOrderCurrentStatuses = { ...current };
  for (const track of INHOUSE_STATUS_TRACKS) {
    if (!allowed.has(track)) {
      delete out[track];
    }
  }
  if (!requiresItadSerializationWorkflow(crmPayloadJson)) {
    delete out.itad_serialization;
  }
  return out;
}

export function flattenErpOrderCurrentStatuses(current: ErpOrderCurrentStatuses): ErpOrderStatus[] {
  const serializationActive = serializationWorkflowActive(current.serialization);
  const values: ErpOrderStatus[] = [];
  for (const track of ERP_ORDER_WORKFLOW_TRACKS) {
    if (track === 'scheduled' && serializationActive) continue;
    const status = current[track];
    if (status) values.push(status);
  }
  return normalizeErpOrderStatuses(values);
}

export function validErpOrderStatusesForTrack(track: ErpOrderWorkflowTrack): ErpOrderStatus[] {
  return validStatusesForTrack(track);
}
