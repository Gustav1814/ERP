import { describe, expect, it } from 'vitest';
import {
  emptyItadDashboardPayload,
  itadDashboardOrderRoute,
  itadDashboardQueueRoute,
  normalizeItadDashboardPayload,
} from './itadDashboard';

describe('normalizeItadDashboardPayload', () => {
  it('normalizes missing arrays and counts to safe defaults', () => {
    const payload = normalizeItadDashboardPayload({});

    expect(payload.metrics).toEqual({
      active_orders: 0,
      pending_queues: 0,
      in_progress: 0,
      completed_this_week: 0,
      marketplace_ready: 0,
      uninspected_units: 0,
    });
    expect(payload.service_queues).toEqual([]);
    expect(payload.marketplace_queues).toEqual({
      ready_to_push: [],
      already_pushed: [],
      pending: [],
    });
    expect(payload.attention).toEqual([]);
    expect(payload.recent_activity).toEqual([]);
    expect(payload.serialization_readiness.missing_serials).toBe(0);
    expect(payload.marketplace_readiness.blocked).toBe(0);
  });

  it('keeps service queue counts and order rows when present', () => {
    const payload = normalizeItadDashboardPayload({
      service_queues: [
        {
          service: 'data_wipe',
          label: 'Data Wipe',
          counts: { pending: 2, in_progress: 1, completed: 4 },
          rows: {
            pending: [{ order_id: 191, source_order_id: 'HB058061', company_name: 'Acme' }],
          },
        },
      ],
      workflow_cards: [
        {
          key: 'ready_to_push',
          label: 'Ready to Push',
          count: 1,
          orders: [{ order_id: 191, source_order_id: 'HB058061', company_name: 'Acme' }],
        },
      ],
      marketplace_queues: {
        ready_to_push: [{ order_id: 192, source_order_id: 'HB058062', company_name: 'Beta' }],
        already_pushed: [{ order_id: 193, source_order_id: 'HB058063', company_name: 'Gamma' }],
        pending: [{ order_id: 194, source_order_id: 'HB058064', company_name: 'Delta' }],
      },
    });

    expect(payload.service_queues).toHaveLength(1);
    expect(payload.service_queues[0]?.counts).toEqual({
      pending: 2,
      in_progress: 1,
      completed: 4,
    });
    expect(payload.service_queues[0]?.rows.pending[0]?.source_order_id).toBe('HB058061');
    expect(payload.workflow_cards[0]?.orders[0]?.order_id).toBe(191);
    expect(payload.marketplace_queues.ready_to_push[0]?.source_order_id).toBe('HB058062');
    expect(payload.marketplace_queues.already_pushed[0]?.source_order_id).toBe('HB058063');
    expect(payload.marketplace_queues.pending[0]?.source_order_id).toBe('HB058064');
  });
});

describe('itad dashboard routes', () => {
  it('resolves order and queue links', () => {
    expect(itadDashboardOrderRoute(191)).toBe('orders/191');
    expect(itadDashboardQueueRoute('itad_serialization', 'pending')).toBe(
      'inhouse/itad-serialization/scheduled',
    );
    expect(itadDashboardQueueRoute('data_wipe', 'in_progress')).toBe('inhouse/data-wipe/in-progress');
  });

  it('provides an empty payload helper', () => {
    expect(emptyItadDashboardPayload().metrics.active_orders).toBe(0);
  });
});
