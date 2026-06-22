import { describe, expect, it } from 'vitest';
import {
  duplicateSerialNumbersInSummaries,
  isSerializationTableSaveMessage,
} from './summaryTableValidation';

describe('summaryTableValidation', () => {
  it('detects duplicate serial numbers case-insensitively', () => {
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [{ serial_number: 'SN-100' }, { serial_number: 'sn-100' }],
      },
    ]);
    expect(duplicates).toEqual(['SN-100']);
  });

  it('ignores blank serial numbers', () => {
    const duplicates = duplicateSerialNumbersInSummaries([
      {
        summaries: [{ serial_number: '' }, { serial_number: '   ' }, { serial_number: 'ABC' }],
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
});
