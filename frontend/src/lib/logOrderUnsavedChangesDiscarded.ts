import { fetchWithFallback } from '@/src/lib/api';

export type OrderUnsavedSection = 'summary_table' | 'rough_weight';

/** Fire-and-forget audit when user leaves an order without saving table edits. */
export async function logOrderUnsavedChangesDiscarded(params: {
  orderId: number;
  unsavedSections: OrderUnsavedSection[];
  navigationTarget?: string | null;
}): Promise<void> {
  if (!params.orderId || params.unsavedSections.length === 0) return;
  try {
    await fetchWithFallback(`/api/v1/crm/orders/${params.orderId}/unsaved-changes-discarded`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        unsaved_sections: params.unsavedSections,
        choice: 'leave_without_saving',
        navigation_target: params.navigationTarget ?? null,
      }),
    });
  } catch {
    // Never block navigation when audit logging fails.
  }
}
