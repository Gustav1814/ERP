export type ExecutiveReportPeriod = 'weekly' | 'monthly';

export type ExecutiveReportDateRange = {
  from: string;
  to: string;
};

function toInputDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Mirrors Laravel Carbon startOfWeek (Monday) through endOfWeek (Sunday). */
export function executiveDefaultDateRange(period: ExecutiveReportPeriod, reference = new Date()): ExecutiveReportDateRange {
  const now = new Date(reference);

  if (period === 'weekly') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekday = start.getDay();
    const diff = weekday === 0 ? -6 : 1 - weekday;
    start.setDate(start.getDate() + diff);

    const end = new Date(start);
    end.setDate(end.getDate() + 6);

    return { from: toInputDate(start), to: toInputDate(end) };
  }

  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  return { from: toInputDate(start), to: toInputDate(end) };
}

export function formatExecutiveReportRangeLabel(range: ExecutiveReportDateRange): string {
  if (!range.from && !range.to) {
    return 'Uses the selected period window on the server';
  }

  const format = (value: string) => {
    if (!value) return '…';
    const parsed = new Date(`${value}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (range.from && range.to) {
    return `${format(range.from)} – ${format(range.to)}`;
  }

  if (range.from) {
    return `From ${format(range.from)}`;
  }

  return `Through ${format(range.to)}`;
}

export function validateExecutiveReportDateRange(range: ExecutiveReportDateRange): string | null {
  if (range.from && range.to && range.from > range.to) {
    return 'Start date must be on or before end date.';
  }

  return null;
}

export function executiveDateRangesMatch(
  left: ExecutiveReportDateRange,
  right: ExecutiveReportDateRange,
): boolean {
  return left.from === right.from && left.to === right.to;
}
