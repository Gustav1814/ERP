import { describe, expect, it } from 'vitest';
import {
  formatActivityLogAction,
  formatActivityLogActorLabel,
  getActivityLogChanges,
  getActivityLogOrderId,
  getActivityLogStatusSummary,
  mergeActivityLogActionOptions,
  summarizeUserAgent,
} from './activityLogDisplay';

describe('activityLogDisplay', () => {
  it('shows email when actor name is a role label', () => {
    expect(
      formatActivityLogActorLabel({ name: 'Super Admin', email: 'shah@mobiwhiz.com' }),
    ).toBe('shah@mobiwhiz.com');
    expect(formatActivityLogActorLabel({ name: 'Jane Smith', email: 'jane@example.com' })).toBe('Jane Smith');
  });

  it('extracts order id from metadata', () => {
    expect(getActivityLogOrderId({ source_order_id: 'HB126448' })).toBe('HB126448');
  });

  it('parses erp order status before and after', () => {
    const changes = getActivityLogChanges({
      action: 'erp_order.status_updated',
      entity_type: 'erp_order',
      entity_id: 12,
      metadata: {
        source_order_id: 'HB126448',
        from_current_statuses: { serialization: 'serialization_pending' },
        to_current_statuses: { serialization: 'serialization_in_progress' },
        changed_tracks: ['serialization'],
      },
    });

    expect(changes).toHaveLength(1);
    expect(changes[0].field).toContain('Serialization');
    expect(changes[0].old_value).toBe('serialization_pending');
    expect(changes[0].new_value).toBe('serialization_in_progress');
  });

  it('builds a readable status summary', () => {
    const summary = getActivityLogStatusSummary({
      action: 'erp_order.status_updated',
      entity_type: 'erp_order',
      entity_id: 12,
      metadata: {
        from_current_statuses: { serialization: 'serialization_pending' },
        to_current_statuses: { serialization: 'serialization_in_progress' },
        changed_tracks: ['serialization'],
      },
    });

    expect(summary).toMatch(/serialization/i);
    expect(summary).toMatch(/→/);
  });

  it('merges only recorded actions for the filter dropdown', () => {
    const options = mergeActivityLogActionOptions(
      ['erp_order.summary_table_updated'],
      ['erp_order.rough_summary_updated', 'erp_order.summary_table_updated'],
    );
    expect(options).toEqual(['erp_order.rough_summary_updated', 'erp_order.summary_table_updated']);
    expect(mergeActivityLogActionOptions()).toEqual([]);
  });

  it('formats erp order action labels', () => {
    expect(formatActivityLogAction('erp_order.pickup_details_updated')).toBe('Pickup Details Updated');
  });

  it('summarizes a chrome linux user agent', () => {
    const summary = summarizeUserAgent(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
    );
    expect(summary.browser).toMatch(/Chrome/);
    expect(summary.os).toBe('Linux');
    expect(summary.device).toBe('Desktop');
  });
});
