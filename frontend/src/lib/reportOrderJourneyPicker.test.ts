import { describe, expect, it } from 'vitest';
import type { ReportRecord } from '@/src/features/reporting/reportingEngine';
import {
  buildJourneyOrderOptions,
  findJourneyOrderOption,
  filterJourneyOrderOptions,
  formatJourneyOrderOptionLabel,
  resolveJourneyOrderFromOptions,
} from './reportOrderJourneyPicker';

function record(overrides: Partial<ReportRecord>): ReportRecord {
  return {
    __key: 'row',
    __company_id: 1,
    __order_id: 1,
    source_order_id: 'HB000001',
    company_name: 'Acme',
    ...overrides,
  };
}

describe('reportOrderJourneyPicker', () => {
  it('builds deduped sorted journey order options', () => {
    const options = buildJourneyOrderOptions([
      record({ __order_id: 2, source_order_id: 'HB000010' }),
      record({ __order_id: 1, source_order_id: 'HB000002' }),
      record({ __order_id: 1, source_order_id: 'HB000002' }),
      record({ __order_id: 0, source_order_id: 'HB000099' }),
      record({ __order_id: 3, source_order_id: '' }),
    ]);

    expect(options).toEqual([
      { id: 1, label: 'HB000002', company: 'Acme', aliases: ['HB000002'] },
      { id: 2, label: 'HB000010', company: 'Acme', aliases: ['HB000010'] },
    ]);
  });

  it('filters options by label, aliases, company, and numeric id', () => {
    const options = [
      { id: 191, label: 'HB058061', company: 'Acme Corp', aliases: ['HB058061', 'HB058061-1', 'SER-191'] },
      { id: 192, label: 'HB058062', company: 'Beta LLC', aliases: ['HB058062'] },
    ];

    expect(filterJourneyOrderOptions(options, 'beta')).toEqual([options[1]]);
    expect(filterJourneyOrderOptions(options, '191')).toEqual([options[0]]);
    expect(filterJourneyOrderOptions(options, '#191')).toEqual([options[0]]);
    expect(filterJourneyOrderOptions(options, 'HB058061-1')).toEqual([options[0]]);
    expect(filterJourneyOrderOptions(options, '')).toEqual(options);
  });

  it('resolves exact source order id, device aliases, or numeric id from options', () => {
    const options = [
      { id: 191, label: 'HB058061', company: 'Acme Corp', aliases: ['HB058061', 'HB058061-1', 'SER-191'] },
      { id: 192, label: 'HB058062', company: 'Beta LLC', aliases: ['HB058062'] },
    ];

    expect(resolveJourneyOrderFromOptions('HB058061', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('hb058061', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('hb058061-1', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('ser-191', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('#191', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('191', options)).toBe(191);
    expect(resolveJourneyOrderFromOptions('HB999999', options)).toBeNull();
  });

  it('returns the matched option for alias lookups', () => {
    const option = { id: 191, label: 'HB058061', company: 'Acme Corp', aliases: ['HB058061', 'HB058061-1', 'SER-191'] };

    expect(findJourneyOrderOption('HB058061-1', [option])).toEqual(option);
    expect(findJourneyOrderOption('SER-191', [option])).toEqual(option);
  });

  it('formats option labels with company suffix', () => {
    expect(formatJourneyOrderOptionLabel({ id: 1, label: 'HB000001', company: 'Acme', aliases: ['HB000001'] })).toBe(
      'HB000001 · Acme',
    );
    expect(formatJourneyOrderOptionLabel({ id: 1, label: 'HB000001', company: '', aliases: ['HB000001'] })).toBe('HB000001');
  });
});
