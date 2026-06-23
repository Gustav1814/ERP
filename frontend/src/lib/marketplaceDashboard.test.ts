import { describe, expect, it } from 'vitest';
import {
  emptyMarketplaceDashboardPayload,
  marketplaceDashboardOrderRoute,
  marketplaceDashboardRowRoute,
  marketplaceDashboardStageRoute,
  marketplaceDashboardStageRouteForRowStage,
  normalizeMarketplaceDashboardPayload,
} from './marketplaceDashboard';

describe('normalizeMarketplaceDashboardPayload', () => {
  it('normalizes missing arrays and counts to safe defaults', () => {
    const payload = normalizeMarketplaceDashboardPayload({});

    expect(payload.metrics).toEqual({
      ready_to_push_orders: 0,
      pending_processing_rows: 0,
      processed_rows: 0,
      listed_rows: 0,
      sold_rows: 0,
      returns_rows: 0,
      returns_today: 0,
      pulled_rows: 0,
    });
    expect(payload.order_queues).toEqual({
      ready_to_push: [],
      pending_blocked: [],
      already_pushed: [],
    });
    expect(payload.row_queues.pending_processing).toEqual([]);
    expect(payload.attention).toEqual([]);
    expect(payload.recent_activity).toEqual([]);
  });

  it('keeps order and row queue data when present', () => {
    const payload = normalizeMarketplaceDashboardPayload({
      metrics: {
        ready_to_push_orders: 2,
        pending_processing_rows: 5,
        returns_today: 1,
      },
      order_queues: {
        ready_to_push: [{ order_id: 191, source_order_id: 'HB058061', company_name: 'Acme' }],
      },
      row_queues: {
        pending_processing: [
          {
            row_id: 44,
            order_id: 191,
            source_order_id: 'HB058061',
            company_name: 'Acme',
            serial_number: 'SN-1',
            stage: 'pending_processing',
          },
        ],
      },
    });

    expect(payload.metrics.ready_to_push_orders).toBe(2);
    expect(payload.metrics.pending_processing_rows).toBe(5);
    expect(payload.order_queues.ready_to_push[0]?.source_order_id).toBe('HB058061');
    expect(payload.row_queues.pending_processing[0]?.serial_number).toBe('SN-1');
  });

  it('preserves safe display values for unknown row fields', () => {
    const payload = normalizeMarketplaceDashboardPayload({
      row_queues: {
        processed: [
          {
            order_id: 10,
            source_order_id: 'HB000010',
            company_name: 'Beta',
            stage: 'unknown-stage',
          },
        ],
      },
    });

    expect(payload.row_queues.processed[0]?.stage).toBe('pending_processing');
    expect(payload.row_queues.processed[0]?.company_name).toBe('Beta');
  });
});

describe('marketplace dashboard routes', () => {
  it('resolves marketplace stage and order links', () => {
    expect(marketplaceDashboardStageRoute('processed')).toBe('marketplace/processed');
    expect(marketplaceDashboardOrderRoute(191)).toBe('orders/191');
    expect(marketplaceDashboardRowRoute('listed', 191)).toBe('marketplace/listed/191');
    expect(marketplaceDashboardStageRouteForRowStage('returns')).toBe('returns');
    expect(marketplaceDashboardStageRouteForRowStage('excluded')).toBeNull();
  });

  it('empty payload helper returns normalized defaults', () => {
    expect(emptyMarketplaceDashboardPayload().metrics.returns_rows).toBe(0);
  });
});
