import { describe, expect, it } from 'vitest';
import {
  collectCsvImportConflicts,
  mergeCsvImportIntoDeviceEntries,
  normalizeSummaryOrderIdKey,
} from './summaryCsvImportMerge';
import { resolveImportOrderId, type SummaryCsvImportRow } from './summaryCsvImport';

function row(orderId: string, inventoryType = 'Server'): SummaryCsvImportRow {
  return {
    inventory_type: inventoryType,
    order_id: orderId,
    location: '',
    part_number: '',
    device_type: inventoryType,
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
    hdd_model: '',
    hdd_serial_number: '',
    secondary_hdd_model: '',
    secondary_hdd_serial_number: '',
    next_step: '',
  };
}

describe('resolveImportOrderId', () => {
  it('appends inventory_number when order_id is bare source id', () => {
    expect(resolveImportOrderId('HB057942', '1', 'HB057942')).toBe('HB057942-1');
    expect(resolveImportOrderId('HB057942', '2', 'HB057942')).toBe('HB057942-2');
  });

  it('prefixes suffix-only values with source order id', () => {
    expect(resolveImportOrderId('-1', '1', 'HB057942')).toBe('HB057942-1');
    expect(resolveImportOrderId('2', '1', 'HB057942')).toBe('HB057942-2');
  });

  it('keeps explicit suffixed order ids', () => {
    expect(resolveImportOrderId('HBS1092-3', '1', 'HB057942')).toBe('HBS1092-3');
  });
});

describe('normalizeSummaryOrderIdKey', () => {
  it('treats blank suffix placeholder as bare id without matching numbered suffixes', () => {
    expect(normalizeSummaryOrderIdKey('HB057942')).toBe('hb057942');
    expect(normalizeSummaryOrderIdKey('HB057942-')).toBe('hb057942');
    expect(normalizeSummaryOrderIdKey('HB057942-1')).toBe('hb057942-1');
    expect(normalizeSummaryOrderIdKey('HB057942-2')).toBe('hb057942-2');
  });
});

describe('mergeCsvImportIntoDeviceEntries', () => {
  it('appends multiple suffixed rows instead of collapsing them', () => {
    const result = mergeCsvImportIntoDeviceEntries(
      [],
      [row('HB057942-1'), row('HB057942-2'), row('HB057942-3')],
      'skip',
      (importRow) => ({ order_id: importRow.order_id, notes: importRow.notes }),
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.summaries.map((s) => s.order_id)).toEqual([
      'HB057942-1',
      'HB057942-2',
      'HB057942-3',
    ]);
  });

  it('does not treat suffixed ids as conflicts with bare source id', () => {
    const conflicts = collectCsvImportConflicts(['HB057942'], [row('HB057942-1'), row('HB057942-2')]);
    expect(conflicts).toEqual([]);
  });
});
