import { describe, expect, it } from 'vitest';
import {
  duplicateSerialNumbersInSummaries,
  formatSerialConflict,
  isExemptSerialNumber,
  isSerializationTableSaveMessage,
  parseSerialConflictsFromSaveMessage,
} from './summaryTableValidation';

describe('summaryTableValidation', () => {
  it('detects duplicate serial numbers case-insensitively', () => {
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [{ serial_number: 'SN-100' }, { serial_number: 'sn-100' }],
      },
    ]);
    expect(duplicates).toEqual([{ serial: 'SN-100', orderId: '' }]);
  });

  it('includes order id in duplicate serial summary', () => {
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [
          { serial_number: 'SN-100', order_id: 'HB068130-1' },
          { serial_number: 'sn-100', order_id: 'HB068130-2' },
        ],
      },
    ]);
    expect(duplicates).toEqual([{ serial: 'SN-100', orderId: 'HB068130-1' }]);
    expect(formatSerialConflict('SN-100', 'HB068130-1')).toBe('SN-100 (Order ID: HB068130-1)');
  });

  it('ignores blank serial numbers', () => {
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [{ serial_number: '' }, { serial_number: '   ' }, { serial_number: 'ABC' }],
      },
    ]);
    expect(duplicates).toEqual([]);
  });

  it('allows multiple N/A placeholder serials in any casing', () => {
    expect(isExemptSerialNumber('N/A')).toBe(true);
    expect(isExemptSerialNumber('n/A')).toBe(true);
    expect(isExemptSerialNumber('n/a')).toBe(true);
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [{ serial_number: 'N/A' }, { serial_number: 'n/A' }, { serial_number: 'n/a' }],
      },
    ]);
    expect(duplicates).toEqual([]);
  });

  it('allows multiple missing placeholder serials in any casing', () => {
    expect(isExemptSerialNumber('missing')).toBe(true);
    expect(isExemptSerialNumber('Missing')).toBe(true);
    expect(isExemptSerialNumber('MISSING')).toBe(true);
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [
          { serial_number: 'missing' },
          { serial_number: 'Missing' },
          { serial_number: 'MISSING' },
        ],
      },
    ]);
    expect(duplicates).toEqual([]);
  });

  it('classifies serialization table save validation messages', () => {
    expect(
      isSerializationTableSaveMessage('Duplicate serial number(s), each line must be unique: 4R6CDV2'),
    ).toBe(true);
    expect(isSerializationTableSaveMessage('Unable to upload certificates.')).toBe(false);
  });

  it('parses serial conflicts from save error messages', () => {
    expect(
      parseSerialConflictsFromSaveMessage(
        'Duplicate serial number(s), each line must be unique: C02GQ07EQ05Q (Order ID: HB068222-16)',
      ),
    ).toEqual([{ serial: 'C02GQ07EQ05Q', orderId: 'HB068222-16' }]);
    expect(
      parseSerialConflictsFromSaveMessage(
        'Serial number already exists on another row: SN-1 (Order ID: HB068130-2), SN-2 (Order ID: HB068130-3)',
      ),
    ).toEqual([
      { serial: 'SN-1', orderId: 'HB068130-2' },
      { serial: 'SN-2', orderId: 'HB068130-3' },
    ]);
  });
});
