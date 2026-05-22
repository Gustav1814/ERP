import type { ErpOrderStatus } from './erpOrderStatus';
import type { ErpOrderWorkflowTrack } from './erpOrderCurrentStatuses';
import {
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS,
  parseSerializationStageFromRoute,
  serializationAppStageForQueueNavId,
  serializationHashPrefixForStage,
  serializationQueueNavIdForStage,
} from './queueNav';

export type InhouseService = 'data_wipe' | 'physical_destruction' | 'buyback';

export type InhouseStage = 'scheduled' | 'in_progress' | 'completed';

export type InhouseNavItem = {
  id: string;
  label: string;
  children?: InhouseNavItem[];
};

export const INHOUSE_SERVICES: Array<{ id: InhouseService; label: string }> = [
  { id: 'data_wipe', label: 'Data Wipe' },
  { id: 'physical_destruction', label: 'Physical Destruction' },
  { id: 'buyback', label: 'Buyback' },
];

export function stagesForService(service: InhouseService): InhouseStage[] {
  return ['scheduled', 'in_progress', 'completed'];
}

export function inhouseStageLabel(stage: InhouseStage): string {
  if (stage === 'in_progress') return 'In Progress';
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}

export function inhouseStatusFor(service: InhouseService, stage: InhouseStage): ErpOrderStatus {
  return `${service}_${stage}` as ErpOrderStatus;
}

export function inhouseQueueNavId(service: InhouseService, stage: InhouseStage): string {
  const serviceSeg = service.replace(/_/g, '-');
  const stageSeg = stage === 'in_progress' ? 'in-progress' : stage;
  return `inhouse-${serviceSeg}-${stageSeg}`;
}

export function inhouseHashPrefix(service: InhouseService, stage: InhouseStage): string {
  const serviceSeg = service.replace(/_/g, '-');
  const stageSeg = stage === 'in_progress' ? 'in-progress' : stage;
  return `inhouse/${serviceSeg}/${stageSeg}`;
}

/** True when `route` is an inhouse services hash (e.g. `inhouse/data-wipe/scheduled`). */
export function isInhouseHashRoute(route: string): boolean {
  const parts = route.split('/').filter(Boolean);
  return parts[0] === 'inhouse' && parts.length >= 2;
}

export function parseInhouseServiceFromRoute(route: string): InhouseService {
  const parts = route.split('/').filter(Boolean);
  if (parts[0] !== 'inhouse' || parts.length < 2) return 'data_wipe';
  const seg = parts[1];
  if (seg === 'physical-destruction') return 'physical_destruction';
  if (seg === 'buyback') return 'buyback';
  return 'data_wipe';
}

export function parseInhouseStageFromRoute(route: string): InhouseStage {
  const parts = route.split('/').filter(Boolean);
  if (parts[0] !== 'inhouse' || parts.length < 3) return 'scheduled';
  const seg = parts[2];
  if (seg === 'in-progress') return 'in_progress';
  if (seg === 'completed') return 'completed';
  if (/^\d+$/.test(seg)) return 'scheduled';
  return 'scheduled';
}

export type InhouseQueueConfig = {
  service: InhouseService;
  stage: InhouseStage;
  statusFilter: ErpOrderStatus;
  navId: string;
};

export const INHOUSE_QUEUE_CONFIGS: InhouseQueueConfig[] = INHOUSE_SERVICES.flatMap((svc) =>
  stagesForService(svc.id).map((stage) => ({
    service: svc.id,
    stage,
    statusFilter: inhouseStatusFor(svc.id, stage),
    navId: inhouseQueueNavId(svc.id, stage),
  })),
);

export const INHOUSE_QUEUE_NAV_IDS = new Set(INHOUSE_QUEUE_CONFIGS.map((c) => c.navId));

export const DEFAULT_INHOUSE_NAV_ID = inhouseQueueNavId('data_wipe', 'scheduled');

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

export function inhousePageTitle(service: InhouseService, stage: InhouseStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  return `${svc} · ${inhouseStageLabel(stage)}`;
}

export function inhousePageDescription(service: InhouseService, stage: InhouseStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  switch (stage) {
    case 'scheduled':
      return `Orders that finished inbound asset processing and are scheduled for ${svc.toLowerCase()}.`;
    case 'in_progress':
      return `Orders actively in ${svc.toLowerCase()}.`;
    case 'completed':
      return `Orders that completed ${svc.toLowerCase()}.`;
  }
}

/** Sidebar group id for Inbound Asset Processing under ITAD Processing Center. */
export const INHOUSE_SERIALIZATION_GROUP_ID = 'inhouse-serialization';

/** Sidebar group ids for inhouse service queues (Data Wipe, etc.). */
export const INHOUSE_SERVICE_GROUP_IDS = INHOUSE_SERVICES.map(
  (svc) => `inhouse-svc-${svc.id.replace(/_/g, '-')}`,
);

/** ITAD sidebar service entries (flat — stages use page tabs). */
export const ITAD_SERVICE_NAV_IDS = [INHOUSE_SERIALIZATION_GROUP_ID, ...INHOUSE_SERVICE_GROUP_IDS] as const;

export const SERIALIZATION_SIDEBAR_QUEUE_NAV_IDS = new Set(
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.filter((item) => !item.hidden).map((item) => item.id),
);

export function inhouseServiceNavId(service: InhouseService): string {
  return `inhouse-svc-${service.replace(/_/g, '-')}`;
}

export function parseInhouseServiceFromServiceNavId(navId: string): InhouseService | null {
  if (!navId.startsWith('inhouse-svc-')) return null;
  const seg = navId.slice('inhouse-svc-'.length);
  if (seg === 'physical-destruction') return 'physical_destruction';
  if (seg === 'buyback') return 'buyback';
  if (seg === 'data-wipe') return 'data_wipe';
  return null;
}

export function isSerializationSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return navId === 'serialization' || navId === INHOUSE_SERIALIZATION_GROUP_ID;
}

export function isInhouseServiceSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return INHOUSE_SERVICE_GROUP_IDS.includes(navId);
}

export function serializationHashRouteForNavId(navId: string): string | null {
  const stage = serializationAppStageForQueueNavId(navId);
  if (stage) return serializationHashPrefixForStage(stage);
  if (navId === INHOUSE_SERIALIZATION_GROUP_ID || navId === 'serialization') {
    return serializationHashPrefixForStage('scheduled');
  }
  return null;
}

/** Sidebar active id for hash routes (one entry per ITAD service, not per stage). */
export function itadServiceNavIdFromRoute(route: string): string | null {
  if (route === 'serialization' || route.startsWith('serialization/')) {
    return INHOUSE_SERIALIZATION_GROUP_ID;
  }
  for (const navId of SERIALIZATION_SIDEBAR_QUEUE_NAV_IDS) {
    if (route === navId || route.startsWith(`${navId}/`)) return INHOUSE_SERIALIZATION_GROUP_ID;
  }
  const cfg = inhouseQueueConfigFromRoute(route);
  if (cfg) return inhouseServiceNavId(cfg.service);
  if (route === 'inhouse' || route.startsWith('inhouse/')) {
    const service = parseInhouseServiceFromRoute(route);
    return inhouseServiceNavId(service);
  }
  return null;
}

export function isItadServiceNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return ITAD_SERVICE_NAV_IDS.includes(navId as (typeof ITAD_SERVICE_NAV_IDS)[number]);
}

export function itadHashRouteForNavId(navId: string): string | null {
  if (navId === INHOUSE_SERIALIZATION_GROUP_ID) {
    return serializationHashPrefixForStage('scheduled');
  }
  const service = parseInhouseServiceFromServiceNavId(navId);
  if (service) return inhouseHashPrefix(service, 'scheduled');
  return serializationHashRouteForNavId(navId) ?? inhouseHashRouteForNavId(navId);
}

export function inhouseExpandedGroupIds(): string[] {
  return ['inhouse-root'];
}

export function isInhouseSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  if (navId === 'inhouse-root' || isItadServiceNavId(navId)) return true;
  return isInhouseQueueNavId(navId);
}

export function inhouseTrackForService(service: InhouseService): ErpOrderWorkflowTrack {
  return service;
}

/** ITAD Processing Center sidebar tree (Inbound Asset Processing first, then service queues). */
export function buildItadProcessingCenterSidebarNav(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): InhouseNavItem | null {
  const children: InhouseNavItem[] = [];
  if (options.includeSerialization) {
    children.push({
      id: INHOUSE_SERIALIZATION_GROUP_ID,
      label: 'Inbound Asset Processing',
    });
  }
  if (options.includeInhouseServices) {
    for (const svc of INHOUSE_SERVICES) {
      children.push({
        id: inhouseServiceNavId(svc.id),
        label: svc.label,
      });
    }
  }
  if (children.length === 0) return null;
  return {
    id: 'inhouse-root',
    label: 'ITAD Processing Center',
    children,
  };
}

/** @deprecated Use buildItadProcessingCenterSidebarNav — kept for imports that expect a static shape. */
export const INHOUSE_SIDEBAR_NAV: InhouseNavItem = buildItadProcessingCenterSidebarNav({
  includeSerialization: true,
  includeInhouseServices: true,
})!;

export function inhouseHashRouteForNavId(navId: string): string | null {
  const cfg = inhouseQueueConfigFromNavId(navId);
  return cfg ? inhouseHashPrefix(cfg.service, cfg.stage) : null;
}

export function firstItadServiceNavId(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): string {
  const nav = buildItadProcessingCenterSidebarNav(options);
  return nav?.children?.[0]?.id ?? DEFAULT_INHOUSE_NAV_ID;
}

/** @deprecated Use firstItadServiceNavId */
export function firstItadLeafNavId(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): string {
  return firstItadServiceNavId(options);
}

/** @deprecated Use firstItadLeafNavId */
export function firstInhouseLeafNavId(): string {
  return firstItadLeafNavId({ includeSerialization: true, includeInhouseServices: true });
}
