export type OrderSummaryPreviewLine = {
  device_type: string;
  count: string;
  weight_lbs: string;
};

function meaningfulSummaryLine(line: unknown): OrderSummaryPreviewLine | null {
  if (!line || typeof line !== 'object' || Array.isArray(line)) return null;
  const row = line as Record<string, unknown>;
  const deviceType = String(row.device_type ?? '').trim();
  const count = String(row.count ?? '').trim();
  const weightLbs = String(row.weight_lbs ?? '').trim();
  if (!deviceType && !count && !weightLbs) return null;
  if (!deviceType && !weightLbs && count === '1') return null;
  return { device_type: deviceType, count, weight_lbs: weightLbs };
}

/** Prefer rough summary lines (Summary Table), then simple summary rows. */
export function orderSummaryPreviewLines(
  crm: Record<string, unknown> | null | undefined,
): OrderSummaryPreviewLine[] {
  const inventoryDetail = (crm?.inventory_detail ?? {}) as Record<string, unknown>;
  const rough = inventoryDetail.rough_summary as { lines?: unknown[] } | undefined;
  const roughLines = Array.isArray(rough?.lines) ? rough.lines : [];
  const fromRough = roughLines
    .map(meaningfulSummaryLine)
    .filter((line): line is OrderSummaryPreviewLine => line != null);
  if (fromRough.length > 0) return fromRough;

  const simpleRows = Array.isArray(inventoryDetail.simple_summary) ? inventoryDetail.simple_summary : [];
  return simpleRows
    .map(meaningfulSummaryLine)
    .filter((line): line is OrderSummaryPreviewLine => line != null);
}

export function formatOrderSummaryPreviewLine(line: OrderSummaryPreviewLine): string {
  const parts: string[] = [];
  const deviceType = line.device_type.trim();
  const count = line.count.trim();
  const weight = line.weight_lbs.trim();
  if (deviceType) parts.push(deviceType);
  if (count) parts.push(count);
  if (weight) parts.push(`${weight} lbs`);
  return parts.join(' · ');
}

export function orderSummaryPreviewText(
  crm: Record<string, unknown> | null | undefined,
  maxLines = 2,
): { lines: string[]; moreCount: number; fullText: string } {
  const previewLines = orderSummaryPreviewLines(crm).map(formatOrderSummaryPreviewLine).filter(Boolean);
  const visible = previewLines.slice(0, maxLines);
  const moreCount = Math.max(0, previewLines.length - visible.length);
  return {
    lines: visible,
    moreCount,
    fullText: previewLines.join('\n'),
  };
}
