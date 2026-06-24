import { describe, expect, it } from 'vitest';
import {
  buildMarketplaceActivityTrend,
  buildMarketplacePipelineSegments,
  marketplaceActivityTrendHasEvents,
  marketplacePipelineFocus,
} from './marketplaceActivityChart';

describe('marketplaceActivityChart', () => {
  it('buckets recent activity into daily stage counts', () => {
    const referenceDate = new Date('2026-06-23T15:00:00');
    const points = buildMarketplaceActivityTrend(
      [
        {
          row_id: 1,
          order_id: 10,
          source_order_id: 'HB000010',
          company_id: 1,
          company_name: 'Acme',
          stage: 'pending_processing',
          activity_at: '2026-06-23T10:15:00',
        },
        {
          row_id: 2,
          order_id: 11,
          source_order_id: 'HB000011',
          company_id: 1,
          company_name: 'Acme',
          stage: 'sold',
          activity_at: '2026-06-22T08:00:00',
        },
      ],
      7,
      referenceDate,
    );

    expect(points).toHaveLength(7);
    expect(points[points.length - 1]?.pending).toBe(1);
    expect(points[points.length - 2]?.sold).toBe(1);
    expect(marketplaceActivityTrendHasEvents(points)).toBe(true);
  });

  it('builds pipeline segments from dashboard metrics', () => {
    const segments = buildMarketplacePipelineSegments({
      ready_to_push_orders: 2,
      pending_processing_rows: 5,
      processed_rows: 3,
      listed_rows: 8,
      sold_rows: 4,
      returns_rows: 1,
      returns_today: 1,
      pulled_rows: 0,
    });

    expect(segments.map((segment) => segment.value)).toEqual([5, 3, 8, 4, 1]);
  });

  it('identifies the largest active pipeline stage as a share', () => {
    const focus = marketplacePipelineFocus({
      ready_to_push_orders: 2,
      pending_processing_rows: 5,
      processed_rows: 3,
      listed_rows: 12,
      sold_rows: 40,
      returns_rows: 1,
      returns_today: 1,
      pulled_rows: 0,
    });

    expect(focus).toEqual({
      stageKey: 'listed',
      label: 'Listed',
      percent: 60,
    });
  });
});
