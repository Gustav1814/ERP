import { describe, expect, it } from 'vitest';
import type { ReportRecord } from '@/src/features/reporting/reportingEngine';
import {
  buildPresetVisualizationData,
  countRecordsByDateField,
  countRecordsByField,
  resolvePresetVisualizationSpec,
} from './presetReportVisualization';

function record(overrides: Partial<ReportRecord>): ReportRecord {
  return {
    __key: 'row',
    __company_id: 1,
    __order_id: 1,
    ...overrides,
  };
}

describe('presetReportVisualization', () => {
  it('counts records by field and sorts by volume', () => {
    const slices = countRecordsByField(
      [
        record({ workflow_track_label: 'Data wipe' }),
        record({ workflow_track_label: 'Data wipe' }),
        record({ workflow_track_label: 'ITAD serialization' }),
      ],
      'workflow_track_label',
    );

    expect(slices).toEqual([
      { label: 'Data wipe', value: 2 },
      { label: 'ITAD serialization', value: 1 },
    ]);
  });

  it('builds chronological trend slices', () => {
    const trend = countRecordsByDateField(
      [
        record({ workflow_activity_date: '2026-06-18' }),
        record({ workflow_activity_date: '2026-06-17' }),
        record({ workflow_activity_date: '2026-06-18' }),
      ],
      'workflow_activity_date',
    );

    expect(trend).toEqual([
      { label: '2026-06-17', value: 1 },
      { label: '2026-06-18', value: 2 },
    ]);
  });

  it('selects marketplace and workflow visualization specs', () => {
    expect(resolvePresetVisualizationSpec('marketplace_ready_to_push', 'devices').distributionField).toBe(
      'marketplace_workflow_stage',
    );
    expect(resolvePresetVisualizationSpec('itad_data_wipe', 'workflow_events').distributionField).toBe(
      'workflow_track_label',
    );
    expect(buildPresetVisualizationData([], 'itad_data_wipe', 'workflow_events').total).toBe(0);
  });
});
