import type { ReportDatasetId, ReportRecord } from '@/src/features/reporting/reportingEngine';

export type PresetVizSlice = {
  label: string;
  value: number;
};

export type PresetVisualizationSpec = {
  distributionField: string;
  distributionTitle: string;
  breakdownField: string;
  breakdownTitle: string;
  trendField: string;
  trendTitle: string;
};

export function countRecordsByField(
  records: ReportRecord[],
  fieldId: string,
  options: { limit?: number; emptyLabel?: string } = {},
): PresetVizSlice[] {
  const limit = options.limit ?? 8;
  const emptyLabel = options.emptyLabel ?? 'Unspecified';
  const counts = new Map<string, number>();

  for (const record of records) {
    const raw = String(record[fieldId] ?? '').trim();
    const label = raw || emptyLabel;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
    .slice(0, limit);
}

export function countRecordsByDateField(
  records: ReportRecord[],
  fieldId: string,
  limit = 21,
): PresetVizSlice[] {
  const counts = new Map<string, number>();

  for (const record of records) {
    const label = String(record[fieldId] ?? '').trim();
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => left.label.localeCompare(right.label))
    .slice(-limit);
}

export function resolvePresetVisualizationSpec(
  presetId: string,
  dataset: ReportDatasetId,
): PresetVisualizationSpec {
  if (presetId.startsWith('marketplace_')) {
    return {
      distributionField: 'marketplace_workflow_stage',
      distributionTitle: 'Pipeline stage mix',
      breakdownField: 'device_type',
      breakdownTitle: 'Top device types',
      trendField: 'marketplace_activity_date',
      trendTitle: 'Marketplace activity',
    };
  }

  if (dataset === 'devices') {
    return {
      distributionField: 'device_type',
      distributionTitle: 'Device type mix',
      breakdownField: 'next_step',
      breakdownTitle: 'Next step mix',
      trendField: presetId === 'devices_marketplace' ? 'pk_date' : 'created_date',
      trendTitle: 'Volume over time',
    };
  }

  return {
    distributionField: 'workflow_track_label',
    distributionTitle: 'Workflow mix',
    breakdownField: 'workflow_status',
    breakdownTitle: 'Status breakdown',
    trendField: 'workflow_activity_date',
    trendTitle: 'Daily activity',
  };
}

export function buildPresetVisualizationData(
  records: ReportRecord[],
  presetId: string,
  dataset: ReportDatasetId,
): {
  spec: PresetVisualizationSpec;
  distribution: PresetVizSlice[];
  breakdown: PresetVizSlice[];
  trend: PresetVizSlice[];
  total: number;
} {
  const spec = resolvePresetVisualizationSpec(presetId, dataset);
  return {
    spec,
    distribution: countRecordsByField(records, spec.distributionField, { limit: 6 }),
    breakdown: countRecordsByField(records, spec.breakdownField, { limit: 6 }),
    trend: countRecordsByDateField(records, spec.trendField),
    total: records.length,
  };
}
