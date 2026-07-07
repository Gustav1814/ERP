export type OrderSummaryPreviewLine = {
  device_type: string;
  count: string;
  weight_lbs: string;
};

export type OrderSummaryLineTone =
  | 'neutral'
  | 'accent'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'pink'
  | 'sky'
  | 'indigo';

const SUMMARY_LINE_TONE_CYCLE: OrderSummaryLineTone[] = [
  'sky',
  'indigo',
  'emerald',
  'amber',
  'cyan',
  'pink',
  'accent',
  'rose',
];

/** Stable accent color per device type for summary chips in the orders list. */
export function orderSummaryLineTone(deviceType: string): OrderSummaryLineTone {
  const normalized = deviceType.trim().toLowerCase();
  if (!normalized) return 'neutral';

  if (normalized.includes('laptop') || normalized.includes('notebook')) return 'sky';
  if (normalized.includes('desktop') || normalized.includes('workstation') || normalized.includes('pc')) return 'indigo';
  if (normalized.includes('tablet') || normalized.includes('ipad')) return 'pink';
  if (
    normalized.includes('phone') ||
    normalized.includes('mobile') ||
    normalized.includes('smartphone') ||
    normalized.includes('cell')
  ) {
    return 'rose';
  }
  if (normalized.includes('monitor') || normalized.includes('display') || normalized.includes('screen')) return 'cyan';
  if (normalized.includes('server') || normalized.includes('storage') || normalized.includes('nas')) return 'amber';
  if (normalized.includes('printer') || normalized.includes('copier') || normalized.includes('mfp')) return 'accent';
  if (
    normalized.includes('network') ||
    normalized.includes('switch') ||
    normalized.includes('router') ||
    normalized.includes('firewall')
  ) {
    return 'emerald';
  }
  if (normalized.includes('other')) return 'neutral';

  let hash = 0;
  for (let index = 0; index < normalized.length; index += 1) {
    hash = (hash + normalized.charCodeAt(index) * (index + 1)) % SUMMARY_LINE_TONE_CYCLE.length;
  }
  return SUMMARY_LINE_TONE_CYCLE[hash] ?? 'neutral';
}

export const ORDER_SUMMARY_LINE_TEXT_CLASS: Record<OrderSummaryLineTone, string> = {
  neutral: 'text-muted',
  accent: 'text-accent',
  emerald: 'text-emerald',
  amber: 'text-amber',
  rose: 'text-rose',
  cyan: 'text-cyan',
  pink: 'text-pink',
  sky: 'text-sky',
  indigo: 'text-indigo',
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
