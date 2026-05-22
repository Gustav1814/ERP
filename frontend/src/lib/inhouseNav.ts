import type { ErpOrderStatus } from './erpOrderStatus';
import type { ErpOrderWorkflowTrack } from './erpOrderCurrentStatuses';

export type InhouseService = 'itad_serialization' | 'data_wipe' | 'physical_destruction' | 'buyback';

export type InhouseStage = 'scheduled' | 'in_progress' | 'completed';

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

export function stagesForService(service: InhouseService): InhouseStage[] {
  return ['scheduled', 'in_progress', 'completed'];
}

/** Sidebar / tab label for workflow stage (scheduled → Pending). */
export function inhouseStageLabel(stage: InhouseStage): string {
  if (stage === 'scheduled') return 'Pending';
  if (stage === 'in_progress') return 'In Progress';
  return 'Completed';
}

export function inhouseStatusFor(service: InhouseService, stage: InhouseStage): ErpOrderStatus | null {
  if (service === 'itad_serialization') return null;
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
  statusFilter: ErpOrderStatus | null;
  navId: string;
  usesCustomFilter: boolean;
};

export const INHOUSE_QUEUE_CONFIGS: InhouseQueueConfig[] = INHOUSE_SERVICES.flatMap((svc) =>
  stagesForService(svc.id).map((stage) => ({
    service: svc.id,
    stage,
    statusFilter: inhouseStatusFor(svc.id, stage),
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

export function inhousePageTitle(service: InhouseService, stage: InhouseStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  return `${svc} · ${inhouseStageLabel(stage)}`;
}

export function inhousePageDescription(service: InhouseService, stage: InhouseStage): string {
  const svc = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  if (service === 'itad_serialization') {
    switch (stage) {
      case 'scheduled':
        return 'Orders that finished inbound asset processing and are ready for serialization.';
      case 'in_progress':
        return 'Orders actively in serialization.';
      case 'completed':
        return 'Orders that completed serialization.';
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

export const INHOUSE_SERVICE_GROUP_IDS = INHOUSE_SERVICES.map(
  (svc) => `inhouse-svc-${svc.id.replace(/_/g, '-')}`,
);

export function inhouseServiceNavId(service: InhouseService): string {
  return `inhouse-svc-${service.replace(/_/g, '-')}`;
}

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
  const cfg = inhouseQueueConfigFromRoute(route);
  if (cfg) return inhouseServiceNavId(cfg.service);
  if (route === 'inhouse' || route.startsWith('inhouse/')) {
    return inhouseServiceNavId(parseInhouseServiceFromRoute(route));
  }
  return null;
}

export function isItadServiceNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return navId === 'inhouse-root' || INHOUSE_SERVICE_GROUP_IDS.includes(navId) || isInhouseQueueNavId(navId);
}

export function itadHashRouteForNavId(navId: string): string | null {
  const cfg = inhouseQueueConfigFromNavId(navId);
  if (cfg) return inhouseHashPrefix(cfg.service, cfg.stage);
  const service = parseInhouseServiceFromServiceNavId(navId);
  if (service) return inhouseHashPrefix(service, 'scheduled');
  return null;
}

export function inhouseExpandedGroupIds(): string[] {
  return ['inhouse-root', ...INHOUSE_SERVICE_GROUP_IDS];
}

export function isInhouseSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  return isItadServiceNavId(navId);
}

export function inhouseTrackForService(service: InhouseService): ErpOrderWorkflowTrack {
  if (service === 'itad_serialization') return 'serialization';
  return service;
}

function itadServiceSidebarChildren(): InhouseNavItem[] {
  return INHOUSE_SERVICES.map((svc) => ({
    id: inhouseServiceNavId(svc.id),
    label: svc.label,
    children: stagesForService(svc.id).map((stage) => ({
      id: inhouseQueueNavId(svc.id, stage),
      label: inhouseStageLabel(stage),
    })),
  }));
}

/** ITAD Processing Center: Serialization first, each service has Pending / In Progress / Completed sub-menus. */
export function buildItadProcessingCenterSidebarNav(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): InhouseNavItem | null {
  const children: InhouseNavItem[] = [];
  if (options.includeSerialization) {
    children.push(...itadServiceSidebarChildren().filter((c) => c.id === inhouseServiceNavId('itad_serialization')));
  }
  if (options.includeInhouseServices) {
    children.push(
      ...itadServiceSidebarChildren().filter((c) => c.id !== inhouseServiceNavId('itad_serialization')),
    );
  }
  if (children.length === 0) return null;
  return {
    id: 'inhouse-root',
    label: 'ITAD Processing Center',
    children,
  };
}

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
  const firstGroup = nav?.children?.[0];
  const firstLeaf = firstGroup?.children?.[0];
  return firstLeaf?.id ?? DEFAULT_INHOUSE_NAV_ID;
}

export function firstItadLeafNavId(options: {
  includeSerialization: boolean;
  includeInhouseServices: boolean;
}): string {
  return firstItadServiceNavId(options);
}

export function firstInhouseLeafNavId(): string {
  return firstItadLeafNavId({ includeSerialization: true, includeInhouseServices: true });
}
