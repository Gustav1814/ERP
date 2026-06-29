import { describe, expect, it } from 'vitest';
import {
  adminDashboardOrderRoute,
  adminOrderTrendHasActivity,
  adminOrderTrendPeak,
  adminOrderTrendTotal,
  buildAdminOrderTrendSeries,
  emptyAdminDashboardPayload,
  normalizeAdminDashboardPayload,
} from './adminDashboard';

describe('normalizeAdminDashboardPayload', () => {
  it('normalizes missing arrays and counts to safe defaults', () => {
    const payload = normalizeAdminDashboardPayload({});

    expect(payload.metrics).toEqual({
      companies_count: 0,
      orders_count: 0,
      orders_in_progress: 0,
      orders_completed: 0,
      new_orders_24h: 0,
      workflow_attention: 0,
    });
    expect(payload.workflow_health.dock).toEqual({
      sorting_in_progress: 0,
      scheduled_pickups: 0,
    });
    expect(payload.workflow_health.itad).toEqual({
      active_orders: 0,
      sla_attention: 0,
      marketplace_ready: 0,
      uninspected_units: 0,
    });
    expect(payload.order_trend_7d).toEqual([]);
    expect(payload.industry_mix).toEqual([]);
    expect(payload.recent_orders).toEqual([]);
    expect(payload.recent_activity).toEqual([]);
    expect(payload.users_by_role).toEqual([]);
    expect(payload.admin_links).toEqual([]);
  });

  it('keeps metrics, workflow health, and permission-gated sections when present', () => {
    const payload = normalizeAdminDashboardPayload({
      metrics: {
        companies_count: 12,
        workflow_attention: 5,
        users_count: 8,
        active_users_7d: 3,
      },
      workflow_health: {
        dock: { sorting_in_progress: 2, scheduled_pickups: 4 },
        itad: { active_orders: 6, sla_attention: 1, marketplace_ready: 2, uninspected_units: 4 },
        marketplace: { ready_to_push: 3, pending_processing_rows: 9, returns_today: 1 },
      },
      recent_orders: [{ id: 44, source_order_id: 'HB058061', company_id: 1, company_name: 'Acme' }],
      users_by_role: [{ role: 'Staff', count: 5 }],
      admin_links: [{ label: 'User management', route: 'users' }],
    });

    expect(payload.metrics.companies_count).toBe(12);
    expect(payload.metrics.users_count).toBe(8);
    expect(payload.workflow_health.marketplace.pending_processing_rows).toBe(9);
    expect(payload.workflow_health.itad.uninspected_units).toBe(4);
    expect(payload.recent_orders[0]?.source_order_id).toBe('HB058061');
    expect(payload.users_by_role[0]?.role).toBe('Staff');
    expect(payload.admin_links[0]?.route).toBe('users');
  });

  it('builds order routes from ids', () => {
    expect(adminDashboardOrderRoute(191)).toBe('orders/191');
    expect(emptyAdminDashboardPayload().metrics.workflow_attention).toBe(0);
  });
});

describe('buildAdminOrderTrendSeries', () => {
  it('returns seven labeled chart points when API data is missing', () => {
    const series = buildAdminOrderTrendSeries([], 7, new Date('2026-06-24T12:00:00'));

    expect(series).toHaveLength(7);
    expect(series[0]?.date).toBe('2026-06-18');
    expect(series[6]?.date).toBe('2026-06-24');
    expect(series.every((point) => point.shortLabel && point.label)).toBe(true);
  });

  it('keeps server order and counts when API returns seven days', () => {
    const series = buildAdminOrderTrendSeries([
      { date: '2026-06-18', day: 'Thu', orders: 1 },
      { date: '2026-06-19', day: 'Fri', orders: 0 },
      { date: '2026-06-20', day: 'Sat', orders: 2 },
      { date: '2026-06-21', day: 'Sun', orders: 0 },
      { date: '2026-06-22', day: 'Mon', orders: 4 },
      { date: '2026-06-23', day: 'Tue', orders: 0 },
      { date: '2026-06-24', day: 'Wed', orders: 3 },
    ]);

    expect(series).toHaveLength(7);
    expect(series[2]?.orders).toBe(2);
    expect(series[4]?.orders).toBe(4);
    expect(adminOrderTrendTotal(series)).toBe(10);
    expect(adminOrderTrendHasActivity(series)).toBe(true);
    expect(adminOrderTrendPeak(series)).toBe(4);
  });

  it('merges partial API data into a complete seven-day series', () => {
    const series = buildAdminOrderTrendSeries(
      [{ date: '2026-06-23', day: 'Tue', orders: 5 }],
      7,
      new Date('2026-06-24T12:00:00'),
    );

    expect(series).toHaveLength(7);
    expect(series.find((point) => point.date === '2026-06-23')?.orders).toBe(5);
    expect(series.find((point) => point.date === '2026-06-24')?.orders).toBe(0);
  });
});
