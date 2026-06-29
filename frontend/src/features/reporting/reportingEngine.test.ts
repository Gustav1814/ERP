import { describe, expect, it } from 'vitest';
import { buildReportRecords, measureById } from './reportingEngine';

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
