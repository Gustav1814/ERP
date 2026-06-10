import { normalizeErpOrderCurrentStatuses, type ErpOrderCurrentStatuses } from './erpOrderCurrentStatuses';
import type { ErpOrderStatus } from './erpOrderStatus';
import {
  itadSerializationStageFromOrder,
  orderRequiresItadSerializationWorkflow,
} from './itadSerializationWorkflow';
import { tracksForServices } from './inhouseServiceTracks';
import {
  inhouseStatusFor,
  stagesForService,
  type InhouseService,
  type InhouseStage,
  type InhouseTabStage,
} from './inhouseNav';
import { normalizeManualServices } from './crmManualServices';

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
  return orderRequiresItadSerializationWorkflow(row);
}

/** True when the order's selected CRM services include this inhouse track. */
export function orderHasInhouseServiceSelected(row: InhouseOrderRow, service: InhouseService): boolean {
  if (service === 'itad_serialization') {
    return orderHasSerializationServicesSelected(row);
  }
  return tracksForServices(orderLabels(row)).has(service);
}

/** Legacy rows may still have `*_pending` before migration — treat as scheduled. */
function statusMatchesStage(service: InhouseService, stage: InhouseStage, actual: ErpOrderStatus | undefined): boolean {
  if (!actual) return false;
  const expected = inhouseStatusFor(service, stage);
  if (expected && actual === expected) return true;
  if (stage === 'scheduled') {
    if (actual === (`${service}_pending` as ErpOrderStatus)) return true;
    if (actual === (`${service}_scheduled` as ErpOrderStatus)) return true;
  }
  return false;
}

function orderMatchesItadSerializationQueue(row: InhouseOrderRow, stage: InhouseStage): boolean {
  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') return false;
  if (!orderHasSerializationServicesSelected(row)) return false;

  const explicit = current.itad_serialization;
  if (explicit) {
    return statusMatchesStage('itad_serialization', stage, explicit);
  }

  const derived = itadSerializationStageFromOrder(row);
  return derived === stage;
}

function orderMatchesInhouseQueueForStage(
  row: InhouseOrderRow,
  service: InhouseService,
  stage: InhouseStage,
): boolean {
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

export function orderMatchesInhouseQueue(
  row: InhouseOrderRow,
  service: InhouseService,
  stage: InhouseTabStage,
): boolean {
  if (stage === 'all') {
    return stagesForService(service).some((workflowStage) =>
      orderMatchesInhouseQueueForStage(row, service, workflowStage),
    );
  }

  if (!stagesForService(service).includes(stage)) return false;
  return orderMatchesInhouseQueueForStage(row, service, stage);
}
