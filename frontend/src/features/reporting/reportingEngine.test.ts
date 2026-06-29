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
