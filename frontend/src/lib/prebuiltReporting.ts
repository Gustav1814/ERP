import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import type { ReportRecord } from '@/src/features/reporting/reportingEngine';

export type ReportOrderJourneyEvent = {
  stage: string;
  workflow: string;
  status: string;
  occurred_at: string;
  occurred_date: string;
  actor: string;
};

export type ReportOrderJourneyDevice = {
  summary_row_id: number;
  parent_order_id: number;
  parent_source_order_id: string;
  parent_order_title: string;
  device_label: string;
  inventory_type: string;
  inventory_number: string;
  device_order_id: string;
  serial_number: string;
  part_number: string;
  location: string;
  next_step: string;
  pk_status: string;
  marketplace_listing_status: string;
  marketplace_listed_type: string;
  current_stage: string;
  last_activity_at: string;
  last_activity_date: string;
  last_activity_stage: string;
  last_activity_status: string;
  last_activity_actor: string;
  movements: ReportOrderJourneyEvent[];
};

export type ReportOrderJourney = {
  order: {
    id: number;
    source_order_id: string;
    title: string;
    company_id: number;
    company_name: string;
  } | null;
  events: ReportOrderJourneyEvent[];
  devices: ReportOrderJourneyDevice[];
};

type PrebuiltReportResponse = {
  data?: {
    generated_at?: string;
    records?: unknown;
  };
};

type OrderJourneyResponse = {
  data?: ReportOrderJourney;
};

export type ReportOrderResolve = {
  id: number;
  source_order_id: string;
  company_name: string;
};

type OrderResolveResponse = {
  data?: ReportOrderResolve | null;
};

export async function fetchPrebuiltReportRecords(params: {
  preset: string;
  from?: string;
  to?: string;
  itadStage?: string;
}): Promise<ReportRecord[]> {
  const query = new URLSearchParams({ preset: params.preset });
  if (params.from?.trim()) query.set('from', params.from.trim());
  if (params.to?.trim()) query.set('to', params.to.trim());
  if (params.itadStage?.trim()) query.set('itad_stage', params.itadStage.trim());

  const payload = (await fetchJson(`/api/v1/crm/reports/prebuilt?${query.toString()}`)) as PrebuiltReportResponse;
  const records = payload.data?.records;
  return Array.isArray(records) ? (records as ReportRecord[]) : [];
}

export async function fetchReportOrderJourney(orderId: number): Promise<ReportOrderJourney> {
  const payload = (await fetchJson(`/api/v1/crm/reports/orders/${orderId}/journey`)) as OrderJourneyResponse;
  return payload.data ?? { order: null, events: [], devices: [] };
}

export async function fetchReportOrderResolve(query: string): Promise<ReportOrderResolve | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const params = new URLSearchParams({ q: trimmed });
  const payload = (await fetchJson(`/api/v1/crm/reports/orders/resolve?${params.toString()}`)) as OrderResolveResponse;
  const data = payload.data;
  if (!data || Number(data.id) <= 0) return null;

  return {
    id: Number(data.id),
    source_order_id: String(data.source_order_id ?? ''),
    company_name: String(data.company_name ?? ''),
  };
}

export async function downloadExecutiveReport(params: {
  period: 'weekly' | 'monthly';
  from?: string;
  to?: string;
  format?: 'pdf' | 'docx';
}): Promise<void> {
  const query = new URLSearchParams({ period: params.period, format: params.format ?? 'pdf' });
  if (params.from?.trim()) query.set('from', params.from.trim());
  if (params.to?.trim()) query.set('to', params.to.trim());

  const response = await fetchWithFallback(`/api/v1/crm/reports/erp-document?${query.toString()}`);
  if (!response.ok) {
    throw new Error(`Executive report download failed: ${response.status}`);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const fallbackExt = params.format === 'docx' ? 'docx' : 'pdf';
  const filename = match?.[1] ?? `erp-executive-${params.period}-report.${fallbackExt}`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** @deprecated Use downloadExecutiveReport */
export async function downloadErpDocumentReport(params: {
  period: 'weekly' | 'monthly';
  from?: string;
  to?: string;
}): Promise<void> {
  await downloadExecutiveReport({ ...params, format: 'pdf' });
}
