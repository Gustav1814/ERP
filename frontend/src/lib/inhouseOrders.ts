import { normalizeErpOrderCurrentStatuses, type ErpOrderCurrentStatuses } from './erpOrderCurrentStatuses';
import type { ErpOrderStatus } from './erpOrderStatus';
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
};

/** Legacy rows may still have `*_pending` before migration — treat as scheduled. */
function statusMatchesStage(service: InhouseService, stage: InhouseStage, actual: ErpOrderStatus | undefined): boolean {
  if (!actual) return false;
  const expected = inhouseStatusFor(service, stage);
  if (actual === expected) return true;
  if (service === 'buyback' && stage === 'completed') {
    return (
      actual === 'buyback_pending' ||
      actual === 'buyback_scheduled' ||
      actual === 'buyback_in_progress'
    );
  }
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

  return statusMatchesStage(service, stage, current[service]);
}
