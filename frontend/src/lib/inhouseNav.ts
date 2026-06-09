import type { ErpOrderStatus } from './erpOrderStatus';
import type { ErpOrderWorkflowTrack } from './erpOrderCurrentStatuses';

export type InhouseService = 'itad_serialization' | 'data_wipe' | 'physical_destruction' | 'buyback';

export type InhouseStage = 'scheduled' | 'in_progress' | 'completed';

/** Workflow stage tabs on ITAD Processing Center pages (includes All). */
export type InhouseTabStage = InhouseStage | 'all';

export type InhouseNavItem = {
  id: string;
  label: string;
  children?: InhouseNavItem[];
};

export const INHOUSE_SERVICES: Array<{ id: InhouseService; label: string }> = [
  { id: 'itad_serialization', label: 'Serialization' },
  { id: 'data_wipe', label: 'Data Wipe' },
  { id: 'physical_destruction', label: 'Physical Destruction' },
  { id: 'buyback', label: 'Buyback' },
];

export function stagesForService(_service: InhouseService): InhouseStage[] {
  return ['scheduled', 'in_progress', 'completed'];
}

export function inhouseTabStagesForService(_service: InhouseService): InhouseTabStage[] {
  return ['all', 'scheduled', 'in_progress', 'completed'];
}

/** Sidebar / tab label for workflow stage (scheduled → Pending). */
export function inhouseStageLabel(stage: InhouseTabStage): string {
  if (stage === 'all') return 'All';
  if (stage === 'scheduled') return 'Pending';
  if (stage === 'in_progress') return 'In Progress';
  return 'Completed';
}

export function inhouseStatusFor(service: InhouseService, stage: InhouseStage): ErpOrderStatus | null {
  if (service === 'itad_serialization') {
    if (stage === 'scheduled') return 'itad_serialization_pending';
    return `itad_serialization_${stage}` as ErpOrderStatus;
  }
  return `${service}_${stage}` as ErpOrderStatus;
}

function inhouseStageRouteSegment(stage: InhouseTabStage): string {
  if (stage === 'in_progress') return 'in-progress';
  return stage;
}

export function inhouseQueueNavId(service: InhouseService, stage: InhouseTabStage): string {
  const serviceSeg = service.replace(/_/g, '-');
  return `inhouse-${serviceSeg}-${inhouseStageRouteSegment(stage)}`;
}

export function inhouseHashPrefix(service: InhouseService, stage: InhouseTabStage): string {
  const serviceSeg = service.replace(/_/g, '-');
  return `inhouse/${serviceSeg}/${inhouseStageRouteSegment(stage)}`;
}

export function isInhouseHashRoute(route: string): boolean {
  const parts = route.split('/').filter(Boolean);
  return parts[0] === 'inhouse' && parts.length >= 2;
}

export function parseInhouseServiceFromRoute(route: string): InhouseService {
  const parts = route.split('/').filter(Boolean);
  if (parts[0] !== 'inhouse' || parts.length < 2) return 'data_wipe';
  const seg = parts[1];
  if (seg === 'itad-serialization' || seg === 'serialization') return 'itad_serialization';
  if (seg === 'physical-destruction') return 'physical_destruction';
  if (seg === 'buyback') return 'buyback';
  return 'data_wipe';
}

export function parseInhouseStageFromRoute(route: string): InhouseTabStage {
  const parts = route.split('/').filter(Boolean);
  if (parts[0] !== 'inhouse' || parts.length < 3) return 'scheduled';
  const seg = parts[2];
  if (seg === 'all') return 'all';
  if (seg === 'in-progress') return 'in_progress';
  if (seg === 'completed') return 'completed';
  if (/^\d+$/.test(seg)) return 'scheduled';
  return 'scheduled';
}

export type InhouseQueueConfig = {
  service: InhouseService;
  stage: InhouseTabStage;
  statusFilter: ErpOrderStatus | null;
  navId: string;
  usesCustomFilter: boolean;
};

export const INHOUSE_QUEUE_CONFIGS: InhouseQueueConfig[] = INHOUSE_SERVICES.flatMap((svc) =>
  inhouseTabStagesForService(svc.id).map((stage) => ({
    service: svc.id,
    stage,
    statusFilter: stage === 'all' ? null : inhouseStatusFor(svc.id, stage),
    navId: inhouseQueueNavId(svc.id, stage),
    usesCustomFilter: svc.id === 'itad_serialization',
  })),
);

export const INHOUSE_QUEUE_NAV_IDS = new Set(INHOUSE_QUEUE_CONFIGS.map((c) => c.navId));

export const DEFAULT_INHOUSE_NAV_ID = inhouseQueueNavId('itad_serialization', 'scheduled');

export function isInhouseQueueNavId(navId: string | undefined): navId is string {
  return !!navId && INHOUSE_QUEUE_NAV_IDS.has(navId);
}

export function inhouseQueueConfigFromNavId(navId: string | undefined): InhouseQueueConfig | null {
  if (!navId) return null;
  return INHOUSE_QUEUE_CONFIGS.find((c) => c.navId === navId) ?? null;
}

export function inhouseQueueConfigFromRoute(route: string): InhouseQueueConfig | null {
  if (!isInhouseHashRoute(route)) return null;
  const service = parseInhouseServiceFromRoute(route);
  const stage = parseInhouseStageFromRoute(route);
  return INHOUSE_QUEUE_CONFIGS.find((c) => c.service === service && c.stage === stage) ?? null;
}

export function inhousePageTitle(service: InhouseService, stage: InhouseTabStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  return `${svc} · ${inhouseStageLabel(stage)}`;
}

export function inhousePageDescription(service: InhouseService, stage: InhouseTabStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  if (stage === 'all') {
    if (service === 'itad_serialization') {
      return 'All orders in ITAD serialization (pending, in progress, and completed).';
    }
    return `All orders in ${svc.toLowerCase()} (pending, in progress, and completed).`;
  }
  if (service === 'itad_serialization') {
    switch (stage) {
      case 'scheduled':
        return 'Sorting is complete. Add or import a summary table to begin ITAD serialization.';
      case 'in_progress':
        return 'Summary table has rows but is not locked yet.';
      case 'completed':
        return 'Summary table is locked. ITAD serialization is complete for this order.';
    }
  }
  switch (stage) {
    case 'scheduled':
      return `Orders scheduled for ${svc.toLowerCase()}.`;
    case 'in_progress':
      return `Orders actively in ${svc.toLowerCase()}.`;
    case 'completed':
      return `Orders that completed ${svc.toLowerCase()}.`;
  }
}

/** Sidebar nav ID for a service child under ITAD Processing Center. */
export function inhouseServiceNavId(service: InhouseService): string {
  return `inhouse-svc-${service.replace(/_/g, '-')}`;
}

const INHOUSE_SERVICE_NAV_IDS = new Set(INHOUSE_SERVICES.map((s) => inhouseServiceNavId(s.id)));

export function parseInhouseServiceFromServiceNavId(navId: string): InhouseService | null {
  if (!navId.startsWith('inhouse-svc-')) return null;
  const seg = navId.slice('inhouse-svc-'.length);
  if (seg === 'itad-serialization') return 'itad_serialization';
  if (seg === 'physical-destruction') return 'physical_destruction';
  if (seg === 'buyback') return 'buyback';
  if (seg === 'data-wipe') return 'data_wipe';
  return null;
}

export function itadServiceNavIdFromRoute(route: string): string | null {
  if (route === 'inhouse' || route.startsWith('inhouse/')) {
    const service = parseInhouseServiceFromRoute(route);
    return inhouseServiceNavId(service);
  }
  return null;
}

export function isInhouseSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return navId === 'inhouse-root' || INHOUSE_SERVICE_NAV_IDS.has(navId);
}

export function inhouseTrackForService(service: InhouseService): ErpOrderWorkflowTrack {
  return service;
}

/** ITAD Processing Center: 4 flat service children; stage selection lives in page tabs. */
export function buildItadProcessingCenterSidebarNav(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): InhouseNavItem | null {
  const children: InhouseNavItem[] = INHOUSE_SERVICES
    .filter((svc) => {
      if (svc.id === 'itad_serialization') return options.includeSerialization;
      return options.includeInhouseServices;
    })
    .map((svc) => ({
      id: inhouseServiceNavId(svc.id),
      label: svc.label,
    }));
  if (children.length === 0) return null;
  return {
    id: 'inhouse-root',
    label: 'ITAD Processing Center',
    children,
  };
}

/** Default hash route for the ITAD page. */
export function defaultItadHashRoute(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): string {
  if (options.includeSerialization) return inhouseHashPrefix('itad_serialization', 'scheduled');
  if (options.includeInhouseServices) return inhouseHashPrefix('data_wipe', 'scheduled');
  return inhouseHashPrefix('itad_serialization', 'scheduled');
}
