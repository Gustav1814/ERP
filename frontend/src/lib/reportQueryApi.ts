import { fetchJson } from '@/src/lib/api';
import type { ReportDatasetId, ReportFilter } from '@/src/features/reporting/reportingEngine';

export type ReportQueryResponse = {
  data?: {
    records?: unknown[];
    total?: number;
    generated_at?: string;
  };
};

export type ReportFilterOptionsResponse = {
  data?: {
    options?: string[];
  };
};

export type ReportQueryView = 'order' | 'equipment_type';

export async function fetchReportQueryRecords(params: {
  dataset: ReportDatasetId;
  view?: ReportQueryView;
  filters?: ReportFilter[];
}): Promise<{ records: Record<string, unknown>[]; total: number }> {
  const payload = (await fetchJson('/api/v1/crm/reports/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataset: params.dataset,
      view: params.view ?? 'equipment_type',
      filters: (params.filters ?? []).map((filter) => ({
        fieldId: filter.fieldId,
        operator: filter.operator,
        value: filter.value,
      })),
    }),
  })) as ReportQueryResponse;

  const records = Array.isArray(payload.data?.records) ? payload.data.records : [];

  return {
    records: records as Record<string, unknown>[],
    total: Number(payload.data?.total ?? records.length),
  };
}

export async function fetchReportFilterOptions(params: {
  dataset: ReportDatasetId;
  view?: ReportQueryView;
  fieldId: string;
  filters?: ReportFilter[];
  limit?: number;
}): Promise<string[]> {
  const payload = (await fetchJson('/api/v1/crm/reports/filter-options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataset: params.dataset,
      view: params.view ?? 'equipment_type',
      fieldId: params.fieldId,
      filters: (params.filters ?? []).map((filter) => ({
        fieldId: filter.fieldId,
        operator: filter.operator,
        value: filter.value,
      })),
      limit: params.limit ?? 200,
    }),
  })) as ReportFilterOptionsResponse;

  return Array.isArray(payload.data?.options) ? payload.data.options : [];
}
