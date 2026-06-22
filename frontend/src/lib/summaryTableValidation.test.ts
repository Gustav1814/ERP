import { describe, expect, it } from 'vitest';
import { duplicateSerialNumbersInSummaries } from './summaryTableValidation';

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
});
