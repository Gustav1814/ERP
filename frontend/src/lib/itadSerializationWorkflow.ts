import { normalizeManualServices } from './crmManualServices';
import { normalizeErpOrderCurrentStatuses } from './erpOrderCurrentStatuses';
import type { ErpOrderStatus } from './erpOrderStatus';
import type { InhouseStage } from './inhouseNav';
import {
  inboundProcessingIsSummaryOnly,
  normalizeSerializationServices,
} from './serializationServices';
import { tracksForServices } from './inhouseServiceTracks';
import { isSummaryTableLocked, summaryTableHasContent } from './summaryTableAudit';

export type ItadSerializationOrderRow = {
  current_statuses?: { serialization?: ErpOrderStatus; itad_serialization?: ErpOrderStatus } | null;
  statuses?: ErpOrderStatus[];
  status?: ErpOrderStatus;
  crm_payload_json?: Record<string, unknown> | null;
  services?: string[];
};

function inventoryDetailFromOrder(row: ItadSerializationOrderRow): Record<string, unknown> | undefined {
  const payload = row.crm_payload_json;
  if (!payload || typeof payload !== 'object') return undefined;
  const detail = payload.inventory_detail;
  return detail && typeof detail === 'object' ? (detail as Record<string, unknown>) : undefined;
}

/** Same source of truth as hydrate / locked services on the order detail panel. */
export function resolveOrderServiceLabels(row: ItadSerializationOrderRow): string[] {
  const fromManual = normalizeManualServices(row.crm_payload_json ?? null);
  if (fromManual.length > 0) return fromManual;
  return row.services ?? [];
}

/** Orders that use the per-unit summary table / ITAD serialization queues (not Summary Only). */
export function orderRequiresItadSerializationWorkflow(row: ItadSerializationOrderRow): boolean {
  const serializationServices = normalizeSerializationServices(row.crm_payload_json ?? null);
  if (serializationServices.length === 0) return false;
  return !inboundProcessingIsSummaryOnly(serializationServices);
}

function itadSerializationStageFromExplicitStatus(status: ErpOrderStatus | undefined): InhouseStage | null {
  if (!status) return null;
  if (status.endsWith('_completed')) return 'completed';
  if (status.endsWith('_in_progress')) return 'in_progress';
  if (status.endsWith('_scheduled') || status.endsWith('_pending')) return 'scheduled';
  return null;
}

function itadSerializationStageFromSummaryTable(row: ItadSerializationOrderRow): InhouseStage | null {
  const inventoryDetail = inventoryDetailFromOrder(row);
  if (isSummaryTableLocked(inventoryDetail)) return 'completed';
  if (summaryTableHasContent(inventoryDetail)) return 'in_progress';
  return 'scheduled';
}

/**
 * ITAD serialization queue stage (after inbound sorting is complete).
 * Prefers explicit `current_statuses.itad_serialization`; falls back to summary table state.
 */
export function itadSerializationStageFromOrder(row: ItadSerializationOrderRow): InhouseStage | null {
  if (!orderRequiresItadSerializationWorkflow(row)) return null;

  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') return null;

  const explicit = itadSerializationStageFromExplicitStatus(current.itad_serialization);
  if (explicit) return explicit;

  return itadSerializationStageFromSummaryTable(row);
}

/** Timeline sub-step index for ITAD serialization (pending → in progress → completed). */
export function itadSerializationProgressIndex(
  stage: InhouseStage | null,
  sortingComplete: boolean,
): number {
  if (!sortingComplete) return -1;
  if (stage === 'completed') return 3;
  if (stage === 'in_progress') return 1;
  return 0;
}

function trackIsCompleted(status: ErpOrderStatus | undefined): boolean {
  return !!status && status.endsWith('_completed');
}

/** Selected Data Wipe / Physical Destruction / Buyback tracks are all completed. */
export function orderInhouseCrmTracksCompletedForMarketplace(row: ItadSerializationOrderRow): boolean {
  const allowed = tracksForServices(resolveOrderServiceLabels(row));
  if (allowed.size === 0) return true;

  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  for (const track of allowed) {
    if (!trackIsCompleted(current[track])) return false;
  }
  return true;
}

/** Explicit ITAD serialization completed, or legacy summary table locked after inbound sorting complete. */
export function orderItadSerializationWorkflowComplete(row: ItadSerializationOrderRow): boolean {
  if (!orderRequiresItadSerializationWorkflow(row)) return false;
  const current = normalizeErpOrderCurrentStatuses(row.current_statuses, row.statuses ?? row.status);
  if (current.serialization !== 'serialization_completed') return false;
  if (trackIsCompleted(current.itad_serialization)) return true;
  return isSummaryTableLocked(inventoryDetailFromOrder(row));
}

/** @deprecated Use orderItadSerializationWorkflowComplete */
export function orderItadSerializationTableComplete(row: ItadSerializationOrderRow): boolean {
  return orderItadSerializationWorkflowComplete(row);
}
