import { normalizeManualServices } from './crmManualServices';
import { normalizeErpOrderCurrentStatuses, type ErpOrderCurrentStatuses } from './erpOrderCurrentStatuses';
import type { ErpOrderStatus } from './erpOrderStatus';
import { tracksForServices } from './inhouseServiceTracks';
import {
  inhouseStatusFor,
  stagesForService,
  type InhouseService,
  type InhouseStage,
} from './inhouseNav';

export type InhouseOrderRow = {
  current_statuses?: ErpOrderCurrentStatuses | null;
  statuses?: ErpOrderStatus[];
  status?: ErpOrderStatus;
  crm_payload_json?: Record<string, unknown> | null;
  services?: string[];
};

/** True when the order's selected CRM services include this inhouse track. */
export function orderHasInhouseServiceSelected(row: InhouseOrderRow, service: InhouseService): boolean {
  const labels =
    row.services?.length
      ? row.services
      : normalizeManualServices(row.crm_payload_json ?? null);
  return tracksForServices(labels).has(service);
}

/** Legacy rows may still have `*_pending` before migration — treat as scheduled. */
function statusMatchesStage(service: InhouseService, stage: InhouseStage, actual: ErpOrderStatus | undefined): boolean {
  if (!actual) return false;
  const expected = inhouseStatusFor(service, stage);
  if (actual === expected) return true;
  if (stage === 'scheduled' && actual === (`${service}_pending` as ErpOrderStatus)) return true;
  return false;
}

export function orderMatchesInhouseQueue(
  row: InhouseOrderRow,
  service: InhouseService,
  stage: InhouseStage,
): boolean {
  if (!stagesForService(service).includes(stage)) return false;

  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') {
    return false;
  }

  if (!orderHasInhouseServiceSelected(row, service)) {
    return false;
  }

  return statusMatchesStage(service, stage, current[service]);
}
