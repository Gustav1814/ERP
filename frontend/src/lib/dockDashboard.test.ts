import { describe, expect, it } from 'vitest';
import { normalizeDockDashboardPayload } from './dockDashboard';

describe('dockDashboard', () => {
  it('normalizes API payload into view data', () => {
    const data = normalizeDockDashboardPayload({
      generated_at: '2026-06-23T12:00:00Z',
      metrics: {
        week_pickups_count: 2,
        dock_received_count: 1,
        pending_processing_count: 1,
        pending_count: 2,
        in_progress_count: 3,
        data_quality_in_progress_count: 4,
      },
      busiest_day: {
        key: '2026-06-23',
        weekday: 'Mon',
        date_label: 'Jun 23',
        is_today: true,
        orders: [{ id: 9, source_order_id: 'HB001', company_name: 'Acme', pickup_date: '2026-06-23' }],
      },
      next_pickup: { id: 9, source_order_id: 'HB001', company_name: 'Acme', pickup_date: '2026-06-23' },
      pickups_by_day: [
        {
          key: '2026-06-23',
          weekday: 'Mon',
          date_label: 'Jun 23',
          is_today: true,
          orders: [{ id: 9, source_order_id: 'HB001', company_name: 'Acme', pickup_date: '2026-06-23' }],
        },
      ],
      pending_rows: [
        {
          id: 10,
          source_order_id: 'HB002',
          company_name: 'Beta',
          pickup_date: '2026-06-22',
          stage: 'dock_received',
          stage_label: 'Dock Received',
        },
      ],
      in_progress_rows: [],
      stalled_rows: [],
      data_quality_rows: [],
      aging_rows: [],
    });

    expect(data.weekPickupsCount).toBe(2);
    expect(data.pendingCount).toBe(2);
    expect(data.nextPickup?.sourceOrderId).toBe('HB001');
    expect(data.pendingRows[0]?.stageLabel).toBe('Dock Received');
    expect(data.pickupsByDay).toHaveLength(1);
  });
});
