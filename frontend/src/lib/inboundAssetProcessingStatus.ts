import type { ErpOrderStatus } from './erpOrderStatus';
import { serializationWorkflowStarted } from './scheduledOrders';

export type InboundAssetProcessingStage = 'dock_received' | ErpOrderStatus;

export const INBOUND_ASSET_PROCESSING_STATUS_OPTIONS: Array<{
  label: string;
  value: InboundAssetProcessingStage;
}> = [
  { label: 'Dock Received', value: 'dock_received' },
  { label: 'Pending Processing', value: 'serialization_pending' },
  { label: 'Sorting In Progress', value: 'serialization_in_progress' },
  { label: 'Sorting Complete - Move to Serialization', value: 'serialization_completed' },
];

export function inboundAssetProcessingStageFromOrder(order: {
  current_statuses?: { serialization?: ErpOrderStatus };
  statuses?: ErpOrderStatus[];
}): InboundAssetProcessingStage {
  const serialization = order.current_statuses?.serialization;
  if (!serializationWorkflowStarted(serialization, order.statuses)) {
    return 'dock_received';
  }
  return serialization ?? 'serialization_pending';
}

export function inboundAssetProcessingStatusPatch(
  stage: InboundAssetProcessingStage,
): { current_statuses: Record<string, ErpOrderStatus | null> } {
  if (stage === 'dock_received') {
    return {
      current_statuses: {
        scheduled: 'scheduled',
        serialization: null,
      },
    };
  }
  return {
    current_statuses: {
      serialization: stage,
    },
  };
}

export function inboundAssetProcessingStatusLabel(stage: InboundAssetProcessingStage): string {
  return INBOUND_ASSET_PROCESSING_STATUS_OPTIONS.find((o) => o.value === stage)?.label ?? stage;
}

/** Shorter label for compact UI (dropdowns, cards). */
export function inboundAssetProcessingStatusShortLabel(stage: InboundAssetProcessingStage): string {
  switch (stage) {
    case 'dock_received':
      return 'Dock received';
    case 'serialization_pending':
      return 'Pending processing';
    case 'serialization_in_progress':
      return 'Sorting in progress';
    case 'serialization_completed':
      return 'Sorting complete';
    default:
      return inboundAssetProcessingStatusLabel(stage);
  }
}

const INBOUND_STAGE_RANK: Partial<Record<InboundAssetProcessingStage, number>> = {
  dock_received: 0,
  serialization_pending: 1,
  serialization_in_progress: 2,
  serialization_completed: 3,
};

export function inboundAssetProcessingStageRank(stage: InboundAssetProcessingStage): number {
  return INBOUND_STAGE_RANK[stage] ?? -1;
}

/** Forward-only: same stage or any later stage (skipping intermediate steps is allowed). */
export function canSelectInboundProcessingStage(
  target: InboundAssetProcessingStage,
  current: InboundAssetProcessingStage,
): boolean {
  return inboundAssetProcessingStageRank(target) >= inboundAssetProcessingStageRank(current);
}

export function inboundProcessingStageSelectionError(
  target: InboundAssetProcessingStage,
  current: InboundAssetProcessingStage,
): string | null {
  if (canSelectInboundProcessingStage(target, current)) return null;
  return 'Inbound status cannot move backward.';
}
