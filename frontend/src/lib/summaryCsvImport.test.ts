import { describe, expect, it } from 'vitest';
import {
  collectCsvImportOrderIdMismatches,
  csvImportOrderIdMatchesSource,
  parseSummaryCsvImport,
  validateCsvImportOrderIds,
  type SummaryCsvImportRow,
} from './summaryCsvImport';
import { emptySummaryTestResultFields } from './summaryTestResultFields';

function row(orderId: string): SummaryCsvImportRow {
  return {
    inventory_type: 'Laptop',
    order_id: orderId,
    location: '',
    part_number: '',
    device_type: 'Laptop',
    serial_number: '',
    model_type: '',
    processor: '',
    gpu: '',
    ram: '',
    storage: '',
    os: '',
    battery_health: '',
    display: '',
    touch: 'No',
    cosmetic_condition_grade: '',
    notes: '',
    data_wipe_enabled: false,
    data_wipe_calendar: '',
    erasure_method_1: '',
    erasure_result_1: '',
    hdd_model: '',
    hdd_serial_number: '',
    secondary_hdd_model: '',
    secondary_hdd_serial_number: '',
    ...emptySummaryTestResultFields(),
    next_step: '',
  };
}

describe('summaryCsvImport order id validation', () => {
  it('accepts sub-order ids for the current order', () => {
    expect(csvImportOrderIdMatchesSource('HB058041-1', 'HB058041')).toBe(true);
    expect(csvImportOrderIdMatchesSource('HB058041', 'HB058041')).toBe(true);
  });

  it('rejects ids for a different order', () => {
    expect(csvImportOrderIdMatchesSource('HB057966-2', 'HB058041')).toBe(false);
    expect(collectCsvImportOrderIdMismatches([row('HB057966-2'), row('HB057966-3')], 'HB058041')).toEqual([
      'HB057966-2',
      'HB057966-3',
    ]);
  });

  it('throws a readable error when validation fails', () => {
    expect(() => validateCsvImportOrderIds([row('HB057966-1')], 'HB058041')).toThrow(/HB057966-1/);
    expect(() => validateCsvImportOrderIds([row('HB057966-1')], 'HB058041')).toThrow(/HB058041/);
  });
});
