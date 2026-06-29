import { describe, expect, it } from 'vitest';
import { applyReportFilters, buildReportRecords, measureById } from './reportingEngine';

describe('reportingEngine measures', () => {
  it('counts uninspected laptop units from detailed devices only', () => {
    const companies = [
      {
        id: 1,
        name: 'Acme',
        addresses: [],
        orders: [
          {
            id: 10,
            crm_payload_json: {
              inventory_detail: {
                devices: [
                  { summary: { device_type: 'Laptop', next_step: '' } },
                  { summary: { device_type: ' Laptop ', next_step: 'Repair' } },
                  { summary: { device_type: 'Desktop', next_step: '' } },
                  { inventory_type: 'Laptop', summary: { device_type: '', next_step: '   ' } },
                ],
              },
            },
          },
        ],
      },
    ] as any;

    const records = buildReportRecords(companies, 'devices');
    const measure = measureById('uninspected_units');

    expect(measure?.calculate(records)).toBe(2);
  });
});

describe('reportingEngine filters', () => {
  it('applies inclusive date ranges', () => {
    const companies = [
      {
        id: 1,
        name: 'Acme',
        addresses: [],
        orders: [
          { id: 10, source_order_id: 'A', pickup_date: '2026-06-01' },
          { id: 11, source_order_id: 'B', pickup_date: '2026-06-15' },
          { id: 12, source_order_id: 'C', pickup_date: '2026-06-30' },
          { id: 13, source_order_id: 'D', pickup_date: '2026-07-01' },
        ],
      },
    ] as any;

    const records = buildReportRecords(companies, 'orders');
    const filtered = applyReportFilters(records, [
      { id: 'from', fieldId: 'pickup_date', operator: 'on_or_after', value: '2026-06-15' },
      { id: 'to', fieldId: 'pickup_date', operator: 'on_or_before', value: '2026-06-30' },
    ]);

    expect(filtered.map((record) => record.source_order_id)).toEqual(['B', 'C']);
  });

  it('applies text any-of filters', () => {
    const companies = [
      {
        id: 1,
        name: 'Acme',
        addresses: [],
        orders: [
          { id: 10, source_order_id: 'A', current_statuses: { data_wipe: 'data_wipe_scheduled' } },
          { id: 11, source_order_id: 'B', current_statuses: { data_wipe: 'data_wipe_pending' } },
          { id: 12, source_order_id: 'C', current_statuses: { data_wipe: 'data_wipe_completed' } },
        ],
      },
    ] as any;

    const records = buildReportRecords(companies, 'orders');
    const filtered = applyReportFilters(records, [
      {
        id: 'stage',
        fieldId: 'data_wipe_status',
        operator: 'one_of',
        value: 'data wipe scheduled|data wipe pending',
      },
    ]);

    expect(filtered.map((record) => record.source_order_id)).toEqual(['A', 'B']);
  });
});

describe('reportingEngine workflow event records', () => {
  it('reports workflow activity date and worker instead of only current status', () => {
    const companies = [
      {
        id: 1,
        name: 'Acme',
        addresses: [],
        orders: [
          {
            id: 10,
            source_order_id: 'A-100',
            crm_payload_json: {
              current_status_activity: {
                serialization: {
                  status: 'serialization_completed',
                  updated_at: '2026-06-12T14:25:00Z',
                  updated_by: { name: 'Doc Staff User', email: 'doc@example.com' },
                },
              },
            },
          },
        ],
      },
    ] as any;

    const records = buildReportRecords(companies, 'workflow_events');
    const completed = applyReportFilters(records, [
      { id: 'track', fieldId: 'workflow_track', operator: 'equals', value: 'serialization' },
      { id: 'status', fieldId: 'workflow_status', operator: 'equals', value: 'serialization completed' },
      { id: 'date', fieldId: 'workflow_activity_date', operator: 'equals', value: '2026-06-12' },
    ]);

    expect(completed).toHaveLength(1);
    expect(completed[0].workflow_actor).toBe('Doc Staff User');
    expect(completed[0].source_order_id).toBe('A-100');
  });
});

describe('reportingEngine marketplace row workflow', () => {
  it('reports marketplace stages per row so partially processed orders are visible', () => {
    const companies = [
      {
        id: 1,
        name: 'Acme',
        addresses: [],
        orders: [
          {
            id: 10,
            source_order_id: 'A-100',
            crm_payload_json: {
              inventory_detail: {
                devices: [
                  {
                    summary: {
                      device_type: 'Laptop',
                      serial_number: 'PENDING-1',
                      marketplace_pushed_at: '2026-06-01T10:00:00Z',
                      marketplace_pushed_by: 'Marketplace User',
                      pk_status: 'eBay with Issues',
                    },
                  },
                  {
                    summary: {
                      device_type: 'Laptop',
                      serial_number: 'LISTED-1',
                      marketplace_processed_at: '2026-06-02T10:00:00Z',
                      marketplace_processed_by: 'Lister User',
                      marketplace_listing_status: 'Active Listing',
                      marketplace_listed_at: '2026-06-03T10:00:00Z',
                    },
                  },
                ],
              },
            },
          },
        ],
      },
    ] as any;

    const records = buildReportRecords(companies, 'devices');
    const pending = applyReportFilters(records, [
      { id: 'pending', fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Pending Processing' },
    ]);
    const listed = applyReportFilters(records, [
      { id: 'listed', fieldId: 'marketplace_workflow_stage', operator: 'equals', value: 'Listed' },
    ]);

    expect(pending.map((record) => record.serial_number)).toEqual(['PENDING-1']);
    expect(listed.map((record) => record.serial_number)).toEqual(['LISTED-1']);
    expect(listed[0].marketplace_activity_date).toBe('2026-06-03');
  });
});
