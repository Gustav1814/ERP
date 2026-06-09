import type { ErpOrderStatus } from './erpOrderStatus';
import type { InhouseStatusTrack } from './inhouseServiceTracks';

export const INHOUSE_SERVICE_SUB_STAGES = ['Pending', 'In Progress', 'Completed'] as const;

export type InhouseServiceSubStage = (typeof INHOUSE_SERVICE_SUB_STAGES)[number];

export function normalizeInhouseStatusForSelect(
  track: InhouseStatusTrack,
  status: ErpOrderStatus | null,
): ErpOrderStatus | null {
  if (!status) return null;
  if (status.endsWith('_scheduled')) {
    return `${track}_pending` as ErpOrderStatus;
  }
  return status;
}

export function inhouseServiceStatusRank(status: ErpOrderStatus | null): number {
  if (!status) return 0;
  if (status.endsWith('_completed')) return 3;
  if (status.endsWith('_in_progress')) return 2;
  if (status.endsWith('_scheduled') || status.endsWith('_pending')) return 1;
  return 0;
}

export function inhouseServiceProgressIndex(status: ErpOrderStatus | null | undefined): number {
  if (!status) return 0;
  if (status.endsWith('_completed')) return 3;
  if (status.endsWith('_in_progress')) return 1;
  return 0;
}

export function inhouseServiceStatusLocked(status: ErpOrderStatus | null): boolean {
  return status != null && status.endsWith('_completed');
}

/** Forward-only within pending → in progress → completed. Completed cannot change. */
export function canSelectInhouseServiceStatus(
  target: ErpOrderStatus,
  current: ErpOrderStatus | null,
): boolean {
  if (inhouseServiceStatusLocked(current)) return false;
  return inhouseServiceStatusRank(target) >= inhouseServiceStatusRank(current);
}

export function itadSerializationCompletedBlockMessage(): string {
  return 'Lock the summary table before marking ITAD Serialization completed.';
}

export function isItadSerializationCompletedBlocked(
  track: InhouseStatusTrack,
  target: ErpOrderStatus,
  summaryTableLocked: boolean,
): boolean {
  return track === 'itad_serialization' && target === 'itad_serialization_completed' && !summaryTableLocked;
}

export function inhouseServiceStatusSelectionError(
  target: ErpOrderStatus,
  current: ErpOrderStatus | null,
  options?: { track?: InhouseStatusTrack; summaryTableLocked?: boolean },
): string | null {
  if (
    options?.track != null &&
    isItadSerializationCompletedBlocked(options.track, target, options.summaryTableLocked === true)
  ) {
    return itadSerializationCompletedBlockMessage();
  }
  if (inhouseServiceStatusLocked(current)) {
    return 'This service is completed and cannot be changed.';
  }
  if (canSelectInhouseServiceStatus(target, current)) return null;
  return 'Service status cannot move backward.';
}
