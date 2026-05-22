import type { InhouseNavItem } from './inhouseNav';
import {
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS,
  parseSerializationStageFromRoute,
  serializationAppStageForQueueNavId,
  serializationHashPrefixForStage,
  serializationQueueNavIdForStage,
  type SerializationAppStage,
} from './queueNav';

export const INBOUND_ASSET_PROCESSING_ROOT_ID = 'inbound-asset-processing';

export const INBOUND_QUEUE_NAV_IDS = new Set(
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.map((item) => item.id),
);

export function buildInboundAssetProcessingSidebarNav(): InhouseNavItem {
  return {
    id: INBOUND_ASSET_PROCESSING_ROOT_ID,
    label: 'Inbound Asset Processing',
    children: DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.map((item) => ({
      id: item.id,
      label: item.label,
    })),
  };
}

export function isInboundSidebarNavId(navId: string | undefined): boolean {
  if (!navId) return false;
  if (navId === INBOUND_ASSET_PROCESSING_ROOT_ID || navId === 'serialization') return true;
  return INBOUND_QUEUE_NAV_IDS.has(navId);
}

export function inboundNavIdFromRoute(route: string): string | null {
  if (route === 'serialization' || route.startsWith('serialization/')) {
    return serializationQueueNavIdForStage(parseSerializationStageFromRoute(route));
  }
  for (const navId of INBOUND_QUEUE_NAV_IDS) {
    if (route === navId || route.startsWith(`${navId}/`)) return navId;
  }
  return null;
}

export function inboundHashRouteForNavId(navId: string): string | null {
  const stage = serializationAppStageForQueueNavId(navId);
  if (stage) return serializationHashPrefixForStage(stage);
  if (navId === INBOUND_ASSET_PROCESSING_ROOT_ID || navId === 'serialization') {
    return serializationHashPrefixForStage('scheduled');
  }
  return null;
}

export function firstInboundQueueNavId(): string {
  return DOCK_SERIALIZATION_QUEUE_NAV_ITEMS[0]?.id ?? 'dock-serialization-scheduled';
}

export function inboundExpandedGroupIds(): string[] {
  return [INBOUND_ASSET_PROCESSING_ROOT_ID];
}
