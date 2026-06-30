import { describe, expect, it } from 'vitest';
import { parseSummaryCsvImport } from './summaryCsvImport';
import { deviceEntriesToErpCsv } from './summaryCsvExport';

describe('summaryCsvExport', () => {
  it('exports ERP CSV that can be re-imported', () => {
    const csv = deviceEntriesToErpCsv([
      {
        inventory_type: 'Laptop',
        summaries: [
          {
            order_id: 'HB058029-1',
            location: 'Dock A',
            part_number: '5DD33UP#ABA',
            device_type: 'Laptop',
            serial_number: 'g2x8vv3',
            model_type: 'HP EliteBook',
            processor: 'i7-1165G7',
            gpu: 'Intel Iris Xe',
            ram: '16GB',
            storage: '512GB SSD',
            os: 'Windows 11',
            battery_health: '92%',
            display: '14" FHD',
            touch: 'No',
            cosmetic_condition_grade: 'A',
            notes: 'Minor scuffs',
            data_wipe_enabled: true,
            data_wipe_calendar: '2026-05-19',
            erasure_method_1: 'Zeros',
            erasure_result_1: 'Erased',
            hdd_model: 'Samsung PM9A1',
            hdd_serial_number: 'S4EWNF0M803234',
            secondary_hdd_model: '',
            secondary_hdd_serial_number: '',
            next_step: 'Marketplace',
          },
        ],
      },
    ]);

    const { format, rows } = parseSummaryCsvImport(csv, 'HB058029');
    expect(format).toBe('erp');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.order_id).toBe('HB058029-1');
    expect(rows[0]?.serial_number).toBe('g2x8vv3');
    expect(rows[0]?.location).toBe('Dock A');
    expect(rows[0]?.data_wipe_enabled).toBe(true);
    expect(rows[0]?.data_wipe_calendar).toBe('2026-05-19');
    expect(rows[0]?.erasure_method_1).toBe('Zeros');
    expect(rows[0]?.erasure_result_1).toBe('Erased');
    expect(rows[0]?.next_step).toBe('Marketplace');
  });
});
