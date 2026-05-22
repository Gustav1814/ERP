import { normalizeManualServices } from './crmManualServices';
import { normalizeErpOrderCurrentStatuses, type ErpOrderCurrentStatuses } from './erpOrderCurrentStatuses';
import type { ErpOrderStatus } from './erpOrderStatus';
import { orderAllWorkflowStatusesCompleted } from './erpOrderWorkflow';
import { tracksForServices } from './inhouseServiceTracks';
import {
  inhouseStatusFor,
  stagesForService,
  type InhouseService,
  type InhouseStage,
} from './inhouseNav';
import { normalizeSerializationServices } from './serializationServices';

export type InhouseOrderRow = {
  current_statuses?: ErpOrderCurrentStatuses | null;
  statuses?: ErpOrderStatus[];
  status?: ErpOrderStatus;
  crm_payload_json?: Record<string, unknown> | null;
  services?: string[];
};

function orderLabels(row: InhouseOrderRow): string[] {
  return row.services?.length ? row.services : normalizeManualServices(row.crm_payload_json ?? null);
}

export function orderHasSerializationServicesSelected(row: InhouseOrderRow): boolean {
  return normalizeSerializationServices(row.crm_payload_json ?? null).length > 0;
}

/** True when the order's selected CRM services include this inhouse track. */
export function orderHasInhouseServiceSelected(row: InhouseOrderRow, service: InhouseService): boolean {
  if (service === 'itad_serialization') {
    return orderHasSerializationServicesSelected(row);
  }
  return tracksForServices(orderLabels(row)).has(service);
}

function inhouseTrackInProgress(status: ErpOrderStatus | undefined): boolean {
  return !!status && status.endsWith('_in_progress');
}

function inhouseTrackCompleted(status: ErpOrderStatus | undefined): boolean {
  return !!status && status.endsWith('_completed');
}

function inhouseTrackScheduledOrPending(status: ErpOrderStatus | undefined): boolean {
  if (!status) return true;
  return status.endsWith('_scheduled') || status.endsWith('_pending');
}

/** Legacy rows may still have `*_pending` before migration — treat as scheduled. */
function statusMatchesStage(service: InhouseService, stage: InhouseStage, actual: ErpOrderStatus | undefined): boolean {
  if (!actual) return false;
  const expected = inhouseStatusFor(service, stage);
  if (expected && actual === expected) return true;
  if (stage === 'scheduled' && actual === (`${service}_pending` as ErpOrderStatus)) return true;
  return false;
}

function orderMatchesItadSerializationQueue(row: InhouseOrderRow, stage: InhouseStage): boolean {
  if (!orderHasSerializationServicesSelected(row)) return false;

  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') return false;

  const crmTracks = tracksForServices(orderLabels(row));

  if (crmTracks.size === 0) {
    if (stage === 'scheduled') return true;
    if (stage === 'completed') {
      return orderAllWorkflowStatusesCompleted(current, []);
    }
    return false;
  }

  if (stage === 'scheduled') {
    for (const track of crmTracks) {
      const status = current[track];
      if (status && !inhouseTrackScheduledOrPending(status)) return false;
    }
    return true;
  }

  if (stage === 'in_progress') {
    for (const track of crmTracks) {
      if (inhouseTrackInProgress(current[track])) return true;
    }
    return false;
  }

  if (stage === 'completed') {
    return orderAllWorkflowStatusesCompleted(current, orderLabels(row));
  }

  return false;
}

export function orderMatchesInhouseQueue(
  row: InhouseOrderRow,
  service: InhouseService,
  stage: InhouseStage,
): boolean {
  if (!stagesForService(service).includes(stage)) return false;

  if (service === 'itad_serialization') {
    return orderMatchesItadSerializationQueue(row, stage);
  }

  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') {
    return false;
  }

  if (!orderHasInhouseServiceSelected(row, service)) {
    return false;
  }

  return statusMatchesStage(service, stage, current[service]);
}
