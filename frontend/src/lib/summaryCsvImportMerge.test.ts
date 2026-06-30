import { describe, expect, it } from 'vitest';
import {
  collectCsvImportConflicts,
  defaultMergeNotes,
  fillEmptySummaryFields,
  mergeCsvImportIntoDeviceEntries,
  normalizeSummaryOrderIdKey,
  preserveSummaryWorkflowOnCsvReplace,
} from './summaryCsvImportMerge';
import { resolveImportOrderId, type SummaryCsvImportRow } from './summaryCsvImport';
import { emptySummaryTestResultFields } from './summaryTestResultFields';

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

describe('defaultMergeNotes', () => {
  it('stacks identical notes on repeated import', () => {
    expect(defaultMergeNotes('HELL', 'HELL')).toBe('HELL, HELL');
    expect(defaultMergeNotes('HELL, HELL', 'HELL')).toBe('HELL, HELL, HELL');
  });

  it('joins distinct notes and skips duplicate segments already present earlier', () => {
    expect(defaultMergeNotes('existing note', 'new note')).toBe('existing note, new note');
    expect(defaultMergeNotes('foo, bar', 'foo')).toBe('foo, bar');
  });
});

describe('fillEmptySummaryFields', () => {
  it('does not overwrite populated fields', () => {
    const result = fillEmptySummaryFields(
      { order_id: 'HB1-1', serial_number: 'ABC', model_type: '', notes: 'old' },
      { order_id: 'HB1-1', serial_number: 'XYZ', model_type: 'Laptop', notes: 'new' },
    );
    expect(result.serial_number).toBe('ABC');
    expect(result.model_type).toBe('Laptop');
    expect(result.notes).toBe('old, new');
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

  it('overwrites all fields and merges notes for merge-notes strategy', () => {
    const existing = {
      order_id: 'HB057942-1',
      notes: 'existing note',
      serial_number: 'OLD-SERIAL',
    };
    const importRow = row('HB057942-1');
    importRow.notes = 'new note';
    importRow.serial_number = 'NEW-SERIAL';

    const result = mergeCsvImportIntoDeviceEntries(
      [{ id: 'd1', inventory_type: 'Server', inventory_number: '1', summaries: [existing] }],
      [importRow],
      'merge-notes',
      (r) => ({
        order_id: r.order_id,
        notes: r.notes,
        serial_number: r.serial_number,
      }),
    );

    const updated = result[0]?.summaries[0];
    expect(updated?.serial_number).toBe('NEW-SERIAL');
    expect(updated?.notes).toBe('existing note, new note');
  });

  it('overwrites all fields including notes for replace strategy', () => {
    const existing = {
      order_id: 'HB057942-1',
      notes: 'existing note',
      serial_number: 'OLD-SERIAL',
    };
    const importRow = row('HB057942-1');
    importRow.notes = 'new note';
    importRow.serial_number = 'NEW-SERIAL';

    const result = mergeCsvImportIntoDeviceEntries(
      [{ id: 'd1', inventory_type: 'Server', inventory_number: '1', summaries: [existing] }],
      [importRow],
      'replace',
      (r) => ({
        order_id: r.order_id,
        notes: r.notes,
        serial_number: r.serial_number,
      }),
    );

    const updated = result[0]?.summaries[0];
    expect(updated?.serial_number).toBe('NEW-SERIAL');
    expect(updated?.notes).toBe('new note');
  });

  it('fills only empty fields and merges notes for fill-empty-merge-notes strategy', () => {
    const existing = {
      order_id: 'HB057942-1',
      notes: 'existing note',
      serial_number: 'KEEP-SERIAL',
      model_type: '',
      processor: '',
    };
    const importRow = row('HB057942-1');
    importRow.notes = 'new note';
    importRow.serial_number = 'NEW-SERIAL';
    importRow.model_type = 'Latitude 7420';
    importRow.processor = 'i7';

    const result = mergeCsvImportIntoDeviceEntries(
      [{ id: 'd1', inventory_type: 'Server', inventory_number: '1', summaries: [existing] }],
      [importRow],
      'fill-empty-merge-notes',
      (r) => ({
        order_id: r.order_id,
        notes: r.notes,
        serial_number: r.serial_number,
        model_type: r.model_type,
        processor: r.processor,
      }),
    );

    const updated = result[0]?.summaries[0];
    expect(updated?.serial_number).toBe('KEEP-SERIAL');
    expect(updated?.model_type).toBe('Latitude 7420');
    expect(updated?.processor).toBe('i7');
    expect(updated?.notes).toBe('existing note, new note');
  });

  it('stacks identical notes when re-importing the same CSV row', () => {
    const importRow = row('HB057819-3');
    importRow.notes = 'HELL';

    const afterFirst = mergeCsvImportIntoDeviceEntries(
      [],
      [importRow],
      'skip',
      (r) => ({ order_id: r.order_id, notes: r.notes }),
    );
    const afterSecond = mergeCsvImportIntoDeviceEntries(
      afterFirst,
      [importRow],
      'merge-notes',
      (r) => ({ order_id: r.order_id, notes: r.notes }),
    );

    expect(afterSecond[0]?.summaries.find((s) => s.order_id === 'HB057819-3')?.notes).toBe('HELL, HELL');
  });

  it('preserves marketplace push status when CSV replaces an existing row', () => {
    const existing = {
      order_id: 'HB068157-22',
      notes: '',
      serial_number: 'OLD',
      marketplace_pushed_at: '2026-06-23T01:15:00.000Z',
      marketplace_pushed_by: 'Dock User',
      marketplace_processed_at: '',
    };
    const importRow = row('HB068157-22');
    importRow.serial_number = 'NEW-SERIAL';

    const result = mergeCsvImportIntoDeviceEntries(
      [{ id: 'd1', inventory_type: 'Laptop', inventory_number: '1', summaries: [existing] }],
      [importRow],
      'replace',
      (r) => ({
        order_id: r.order_id,
        notes: r.notes,
        serial_number: r.serial_number,
      }),
      {
        onReplace: preserveSummaryWorkflowOnCsvReplace,
      },
    );

    const updated = result[0]?.summaries[0];
    expect(updated?.serial_number).toBe('NEW-SERIAL');
    expect(updated?.marketplace_pushed_at).toBe('2026-06-23T01:15:00.000Z');
    expect(updated?.marketplace_pushed_by).toBe('Dock User');
  });
});
