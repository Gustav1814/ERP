import { describe, expect, it } from 'vitest';
import {
  buildSummaryRowBaselinesFromDevices,
  summaryRowContentFingerprint,
  summaryRowMergeKey,
} from './summaryTableConcurrency';

describe('summaryTableConcurrency', () => {
  it('builds stable merge keys and fingerprints', () => {
    const summary = {
      order_id: 'HB058029-1',
      serial_number: 'ABC123',
      location: 'Dock A',
      notes: '',
      data_wipe_enabled: false,
      data_wipe_calendar: '',
    };
    expect(summaryRowMergeKey(summary)).toBe('order:hb058029-1');
    const fp1 = summaryRowContentFingerprint(summary);
    const fp2 = summaryRowContentFingerprint({ ...summary, location: 'Dock B' });
    expect(fp1).not.toBe(fp2);
  });

  it('maps device rows to baselines', () => {
    const baselines = buildSummaryRowBaselinesFromDevices([
      { summary: { order_id: 'HB058029-1', serial_number: 'S1' } },
      { summary: { order_id: 'HB058029-2', serial_number: 'S2' } },
    ]);
    expect(Object.keys(baselines)).toEqual(['order:hb058029-1', 'order:hb058029-2']);
  });

  it('includes idx merge keys for rows without order id or serial', () => {
    const baselines = buildSummaryRowBaselinesFromDevices([
      { summary: { next_step: 'Clean', device_type: 'Laptop' } },
    ]);
    expect(Object.keys(baselines)).toEqual(['idx:0']);
  });
});
