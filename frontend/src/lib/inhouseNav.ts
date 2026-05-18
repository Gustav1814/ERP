import type { ErpOrderStatus } from './erpOrderStatus';
import type { ErpOrderWorkflowTrack } from './erpOrderCurrentStatuses';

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
      return `Orders that finished serialization and are scheduled for ${svc.toLowerCase()}.`;
    case 'in_progress':
      return `Orders actively in ${svc.toLowerCase()}.`;
    case 'completed':
      return `Orders that completed ${svc.toLowerCase()}.`;
  }
}

/** Sidebar group ids to expand when Inhouse Services is active. */
export const INHOUSE_SERVICE_GROUP_IDS = INHOUSE_SERVICES.map(
  (svc) => `inhouse-svc-${svc.id.replace(/_/g, '-')}`,
);

export function inhouseExpandedGroupIds(): string[] {
  return ['inhouse-root', ...INHOUSE_SERVICE_GROUP_IDS];
}

export function isInhouseSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  if (navId === 'inhouse-root' || INHOUSE_SERVICE_GROUP_IDS.includes(navId)) return true;
  return isInhouseQueueNavId(navId);
}

export function inhouseTrackForService(service: InhouseService): ErpOrderWorkflowTrack {
  return service;
}

/** Sidebar tree: Inhouse Services → service groups → queue links (no page tabs). */
export const INHOUSE_SIDEBAR_NAV: InhouseNavItem = {
  id: 'inhouse-root',
  label: 'Inhouse Services',
  children: INHOUSE_SERVICES.map((svc) => ({
    id: `inhouse-svc-${svc.id.replace(/_/g, '-')}`,
    label: svc.label,
    children: stagesForService(svc.id).map((stage) => ({
      id: inhouseQueueNavId(svc.id, stage),
      label: inhouseStageLabel(stage),
    })),
  })),
};

export function inhouseHashRouteForNavId(navId: string): string | null {
  const cfg = inhouseQueueConfigFromNavId(navId);
  return cfg ? inhouseHashPrefix(cfg.service, cfg.stage) : null;
}

export function firstInhouseLeafNavId(): string {
  const firstSvc = INHOUSE_SIDEBAR_NAV.children?.[0];
  const firstLeaf = firstSvc?.children?.[0];
  return firstLeaf?.id ?? DEFAULT_INHOUSE_NAV_ID;
}
