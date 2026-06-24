import type {
  MarketplaceDashboardMetrics,
  MarketplaceDashboardRowSummary,
  MarketplaceDashboardStage,
} from './marketplaceDashboard';

export type MarketplacePipelineStageKey = 'pending' | 'processed' | 'listed' | 'sold' | 'returns';

export type MarketplaceActivityTrendPoint = {
  label: string;
  shortLabel: string;
  dateKey: string;
  pending: number;
  processed: number;
  listed: number;
  sold: number;
  returns: number;
  total: number;
};

export type MarketplacePipelineSegment = {
  key: MarketplacePipelineStageKey;
  label: string;
  value: number;
};

const STAGE_TO_CHART_KEY: Partial<Record<MarketplaceDashboardStage, MarketplacePipelineStageKey>> = {
  pending_processing: 'pending',
  processed: 'processed',
  listed: 'listed',
  sold: 'sold',
  returns: 'returns',
};

function startOfLocalDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDayLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatShortDayLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

export function buildMarketplaceActivityTrend(
  rows: MarketplaceDashboardRowSummary[],
  dayCount = 7,
  referenceDate: Date = new Date(),
): MarketplaceActivityTrendPoint[] {
  const end = startOfLocalDay(referenceDate);
  const buckets: MarketplaceActivityTrendPoint[] = [];

  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const day = new Date(end);
    day.setDate(end.getDate() - offset);
    buckets.push({
      label: formatDayLabel(day),
      shortLabel: formatShortDayLabel(day),
      dateKey: toDateKey(day),
      pending: 0,
      processed: 0,
      listed: 0,
      sold: 0,
      returns: 0,
      total: 0,
    });
  }

  const bucketIndex = new Map(buckets.map((bucket, index) => [bucket.dateKey, index]));

  for (const row of rows) {
    const activityAt = row.activity_at?.trim();
    if (!activityAt) continue;

    const parsed = new Date(activityAt);
    if (!Number.isFinite(parsed.getTime())) continue;

    const key = toDateKey(startOfLocalDay(parsed));
    const index = bucketIndex.get(key);
    if (index == null) continue;

    const chartKey = STAGE_TO_CHART_KEY[row.stage];
    if (!chartKey) continue;

    buckets[index][chartKey] += 1;
    buckets[index].total += 1;
  }

  return buckets;
}

export function buildMarketplacePipelineSegments(
  metrics: MarketplaceDashboardMetrics,
): MarketplacePipelineSegment[] {
  return [
    { key: 'pending', label: 'Pending', value: metrics.pending_processing_rows },
    { key: 'processed', label: 'Processed', value: metrics.processed_rows },
    { key: 'listed', label: 'Listed', value: metrics.listed_rows },
    { key: 'sold', label: 'Sold', value: metrics.sold_rows },
    { key: 'returns', label: 'Returns', value: metrics.returns_rows },
  ];
}

export function marketplaceActivityTrendHasEvents(points: MarketplaceActivityTrendPoint[]): boolean {
  return points.some((point) => point.total > 0);
}

export function marketplacePipelineTotal(segments: MarketplacePipelineSegment[]): number {
  return segments.reduce((sum, segment) => sum + segment.value, 0);
}

export type MarketplacePipelineFocus = {
  stageKey: MarketplacePipelineStageKey;
  label: string;
  percent: number;
};

const ACTIVE_PIPELINE_KEYS = new Set<MarketplacePipelineStageKey>(['pending', 'processed', 'listed']);

export function marketplacePipelineFocus(
  metrics: MarketplaceDashboardMetrics,
): MarketplacePipelineFocus | null {
  const segments = buildMarketplacePipelineSegments(metrics);
  const active = segments.filter(
    (segment) => ACTIVE_PIPELINE_KEYS.has(segment.key) && segment.value > 0,
  );
  const total = active.reduce((sum, segment) => sum + segment.value, 0);
  if (total === 0) return null;

  const leader = active.reduce((best, segment) => (segment.value > best.value ? segment : best));
  return {
    stageKey: leader.key,
    label: leader.label,
    percent: Math.round((leader.value / total) * 100),
  };
}

export const MARKETPLACE_STAGE_COLORS: Record<MarketplacePipelineStageKey, string> = {
  pending: '#F59E0B',
  processed: '#6366F1',
  listed: '#0EA5E9',
  sold: '#22C55E',
  returns: '#EF4444',
};

export function marketplaceStageChartKey(
  stage: MarketplaceDashboardStage,
): MarketplacePipelineStageKey | null {
  return STAGE_TO_CHART_KEY[stage] ?? null;
}

export function marketplaceStageColor(stage: MarketplaceDashboardStage): string {
  const key = marketplaceStageChartKey(stage);
  return key ? MARKETPLACE_STAGE_COLORS[key] : MARKETPLACE_STAGE_COLORS.pending;
}
