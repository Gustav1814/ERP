import type { OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import {
  enrichOrderSavedPatch,
  mergeOrderSavedPatch,
  type OrderStatusFields,
} from '@/src/lib/orderSavedPatchMerge';
import {
  parseSerializationStageFromRoute,
  serializationAppStageFromOrder,
  serializationHashPrefixForStage,
} from '@/src/lib/queueNav';

type OrderLike = OrderStatusFields & {
  id?: number;
  type_of_equipment?: string;
  crm_payload_json?: Record<string, unknown> | null;
  services?: string[];
};

/**
 * After save/lock, move `#/serialization/...` to the queue that matches the order's sorting stage
 * so sidebar highlight and list filters update without a full reload.
 */
export function maybeSyncSerializationHashRoute(
  orderId: number,
  patch: OrderSavedPatch,
  orderBefore: OrderLike | null | undefined,
  listRoute: string,
  navigate: (orderId: number | null, route: string) => void,
): OrderSavedPatch {
  const enriched = orderBefore ? enrichOrderSavedPatch(orderBefore, patch) : patch;
  if (!listRoute.startsWith('serialization/')) {
    return enriched;
  }

  const merged = orderBefore
    ? mergeOrderSavedPatch(orderBefore, enriched)
    : mergeOrderSavedPatch({ status: 'scheduled', statuses: ['scheduled'] }, enriched);

  const nextStage = serializationAppStageFromOrder(merged);
  if (!nextStage) {
    return enriched;
  }

  const currentStage = parseSerializationStageFromRoute(listRoute);
  if (nextStage !== currentStage) {
    navigate(orderId, serializationHashPrefixForStage(nextStage));
  }

  return enriched;
}
