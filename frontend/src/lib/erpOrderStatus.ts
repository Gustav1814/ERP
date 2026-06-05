export const ERP_ORDER_STATUSES = [
  'scheduled',
  'serialization_pending',
  'serialization_in_progress',
  'serialization_completed',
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
  'itad_serialization_scheduled',
  'itad_serialization_pending',
  'itad_serialization_in_progress',
  'itad_serialization_completed',
] as const;

export type ErpOrderStatus = (typeof ERP_ORDER_STATUSES)[number];

export const ERP_ORDER_STATUS_DEFAULT: ErpOrderStatus = 'scheduled';

export function normalizeErpOrderStatus(raw: unknown): ErpOrderStatus {
  return normalizeErpOrderStatuses(raw)[0] ?? ERP_ORDER_STATUS_DEFAULT;
}

export function normalizeErpOrderStatuses(raw: unknown, fallbackStatus?: unknown): ErpOrderStatus[] {
  const valid = new Set<string>(ERP_ORDER_STATUSES);
  const out: ErpOrderStatus[] = [];

  const push = (value: unknown) => {
    const status = String(value ?? '').trim().toLowerCase();
    if (!valid.has(status) || out.includes(status as ErpOrderStatus)) return;
    out.push(status as ErpOrderStatus);
  };

  if (Array.isArray(raw)) {
    raw.forEach(push);
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    push(raw);
  }

  if (out.length === 0) {
    push(fallbackStatus);
  }

  return out.length > 0 ? out : [ERP_ORDER_STATUS_DEFAULT];
}

const ERP_ORDER_STATUS_DISPLAY_LABELS: Partial<Record<ErpOrderStatus, string>> = {
  serialization_pending: 'Pending Processing',
  serialization_in_progress: 'Sorting In Progress',
  serialization_completed: 'Sorting Complete - Move to Serialization',
};

export function formatErpOrderStatus(status: ErpOrderStatus): string {
  const mapped = ERP_ORDER_STATUS_DISPLAY_LABELS[status];
  if (mapped) return mapped;
  return status.replace(/_/g, ' ');
}

export function erpOrderStatusTone(status: ErpOrderStatus): 'emerald' | 'sky' | 'amber' | 'accent' | 'neutral' {
  if (status.endsWith('_completed')) return 'emerald';
  if (status.endsWith('_in_progress')) return 'sky';
  if (status.endsWith('_pending')) return 'amber';
  if (status.endsWith('_scheduled') || status === 'scheduled') return 'accent';
  return 'neutral';
}

export function orderHasInProgressStatus(statuses: ErpOrderStatus[]): boolean {
  return statuses.some((status) => status.endsWith('_in_progress'));
}

export function orderHasCompletedStatus(statuses: ErpOrderStatus[]): boolean {
  return statuses.some((status) => status.endsWith('_completed'));
}
