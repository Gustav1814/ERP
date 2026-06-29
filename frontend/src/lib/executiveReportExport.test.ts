import { describe, expect, it } from 'vitest';
import {
  executiveDateRangesMatch,
  executiveDefaultDateRange,
  formatExecutiveReportRangeLabel,
  validateExecutiveReportDateRange,
} from '@/src/lib/executiveReportExport';

describe('executiveReportExport', () => {
  it('builds monthly range for a reference date', () => {
    const range = executiveDefaultDateRange('monthly', new Date('2026-06-15T12:00:00'));
    expect(range).toEqual({ from: '2026-06-01', to: '2026-06-30' });
  });

  it('builds weekly range starting on Monday', () => {
    const range = executiveDefaultDateRange('weekly', new Date('2026-06-18T12:00:00'));
    expect(range).toEqual({ from: '2026-06-16', to: '2026-06-22' });
  });

  it('formats a readable reporting window label', () => {
    expect(formatExecutiveReportRangeLabel({ from: '2026-06-01', to: '2026-06-30' })).toContain('Jun');
  });

  it('validates inverted ranges', () => {
    expect(validateExecutiveReportDateRange({ from: '2026-06-10', to: '2026-06-01' })).toMatch(/before/i);
    expect(validateExecutiveReportDateRange({ from: '2026-06-01', to: '2026-06-10' })).toBeNull();
  });

  it('compares date ranges', () => {
    expect(executiveDateRangesMatch({ from: '2026-06-01', to: '2026-06-30' }, { from: '2026-06-01', to: '2026-06-30' })).toBe(true);
    expect(executiveDateRangesMatch({ from: '2026-06-01', to: '2026-06-30' }, { from: '2026-06-02', to: '2026-06-30' })).toBe(false);
  });
});
