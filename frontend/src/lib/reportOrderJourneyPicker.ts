import type { ReportRecord } from '@/src/features/reporting/reportingEngine';

export type JourneyOrderOption = {
  id: number;
  label: string;
  company: string;
};

export function buildJourneyOrderOptions(records: ReportRecord[]): JourneyOrderOption[] {
  const seen = new Set<number>();
  const options = records
    .map((record) => ({
      id: Number(record.__order_id),
      label: String(record.source_order_id || record.order_internal_id || record.__order_id || '').trim(),
      company: String(record.company_name || '').trim(),
    }))
    .filter((item) => item.id > 0 && item.label !== '' && !seen.has(item.id) && seen.add(item.id));

  return options.sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true }));
}

function normalizeJourneyQuery(query: string): string {
  return query.trim().replace(/^#/, '');
}

function journeyOptionSearchText(option: JourneyOrderOption): string {
  return [option.label, option.company, String(option.id), `#${option.id}`].join(' ').toLowerCase();
}

export function filterJourneyOrderOptions(
  options: JourneyOrderOption[],
  query: string,
  limit = 50,
): JourneyOrderOption[] {
  const normalized = normalizeJourneyQuery(query).toLowerCase();
  if (!normalized) return options.slice(0, limit);

  return options
    .filter((option) => journeyOptionSearchText(option).includes(normalized))
    .slice(0, limit);
}

export function resolveJourneyOrderFromOptions(
  query: string,
  options: JourneyOrderOption[],
): number | null {
  const normalized = normalizeJourneyQuery(query);
  if (!normalized) return null;

  if (/^\d+$/.test(normalized)) {
    const numericId = Number(normalized);
    return options.find((option) => option.id === numericId)?.id ?? null;
  }

  const exactLabel = options.find((option) => option.label.toLowerCase() === normalized.toLowerCase());
  return exactLabel?.id ?? null;
}

export function formatJourneyOrderOptionLabel(option: JourneyOrderOption): string {
  return option.company ? `${option.label} · ${option.company}` : option.label;
}
