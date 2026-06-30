import type { ReportRecord } from '@/src/features/reporting/reportingEngine';

export type JourneyOrderOption = {
  id: number;
  label: string;
  company: string;
  aliases: string[];
};

export function buildJourneyOrderOptions(records: ReportRecord[]): JourneyOrderOption[] {
  const options = new Map<number, JourneyOrderOption>();

  for (const record of records) {
    const id = Number(record.__order_id);
    const label = String(record.source_order_id || record.order_internal_id || '').trim();
    if (id <= 0 || label === '') continue;

    const aliases = [
      label,
      String(record.order_internal_id || '').trim(),
      String(record.device_order_id || '').trim(),
      String(record.serial_number || '').trim(),
    ].filter((value) => value !== '');

    const current = options.get(id);
    if (current) {
      current.aliases = [...new Set([...current.aliases, ...aliases])];
      continue;
    }

    options.set(id, {
      id,
      label,
      company: String(record.company_name || '').trim(),
      aliases: [...new Set(aliases)],
    });
  }

  return [...options.values()].sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true }));
}

function normalizeJourneyQuery(query: string): string {
  return query.trim().replace(/^#/, '');
}

function journeyOptionSearchText(option: JourneyOrderOption): string {
  return [option.label, option.company, String(option.id), `#${option.id}`, ...option.aliases].join(' ').toLowerCase();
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
  return findJourneyOrderOption(query, options)?.id ?? null;
}

export function findJourneyOrderOption(
  query: string,
  options: JourneyOrderOption[],
): JourneyOrderOption | null {
  const normalized = normalizeJourneyQuery(query);
  if (!normalized) return null;

  if (/^\d+$/.test(normalized)) {
    const numericId = Number(normalized);
    return options.find((option) => option.id === numericId) ?? null;
  }

  const lowered = normalized.toLowerCase();
  return options.find(
    (option) => option.label.toLowerCase() === lowered || option.aliases.some((alias) => alias.toLowerCase() === lowered),
  ) ?? null;
}

export function formatJourneyOrderOptionLabel(option: JourneyOrderOption): string {
  return option.company ? `${option.label} · ${option.company}` : option.label;
}
