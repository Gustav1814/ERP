export type PipelineChartRange = 'weekly' | 'monthly' | 'month';

export type PipelineChartPoint = {
  label: string;
  crm: number;
  validated: number;
  committed: number;
};

type OrderLike = { created_at?: string | null };

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function parseOrderDate(createdAt: string): Date | null {
  const d = new Date(createdAt);
  return Number.isFinite(d.getTime()) ? d : null;
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function incrementBucket(buckets: PipelineChartPoint[], index: Map<string, number>, key: string) {
  const idx = index.get(key);
  if (idx == null) return;
  buckets[idx].crm += 1;
  buckets[idx].validated += 1;
  buckets[idx].committed += 1;
}

export function currentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Years present in order data plus recent calendar years (newest first). */
export function pipelineYearOptions(orders: OrderLike[]): number[] {
  const years = new Set<number>();
  const now = new Date().getFullYear();
  for (let y = now; y >= now - 5; y -= 1) years.add(y);
  for (const order of orders) {
    const d = parseOrderDate(String(order?.created_at ?? ''));
    if (d) years.add(d.getFullYear());
  }
  return [...years].sort((a, b) => b - a);
}

export function pipelineChartSubtitle(range: PipelineChartRange, year: number, month: number): string {
  if (range === 'weekly') return 'Last 7 days — daily intake';
  if (range === 'monthly') return `${year} — orders by month`;
  return `${MONTH_NAMES[month - 1] ?? 'Month'} ${year} — daily intake`;
}

export function pipelineChartEmptyMessage(range: PipelineChartRange, year: number, month: number): string {
  if (range === 'weekly') return 'No order activity in the last 7 days.';
  if (range === 'monthly') return `No order activity in ${year}.`;
  return `No order activity in ${MONTH_NAMES[month - 1] ?? 'this month'} ${year}.`;
}

export function buildPipelineChartData(
  range: PipelineChartRange,
  year: number,
  month: number,
  orders: OrderLike[],
): PipelineChartPoint[] {
  if (range === 'weekly') {
    const buckets: PipelineChartPoint[] = [];
    const today = startOfDay(new Date());
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      buckets.push({
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        crm: 0,
        validated: 0,
        committed: 0,
      });
    }
    const index = new Map(
      Array.from({ length: 7 }, (_, idx) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (6 - idx));
        return [localDateKey(d), idx] as const;
      }),
    );
    for (const order of orders) {
      const d = parseOrderDate(String(order?.created_at ?? ''));
      if (!d) continue;
      incrementBucket(buckets, index, localDateKey(d));
    }
    return buckets;
  }

  if (range === 'monthly') {
    const buckets: PipelineChartPoint[] = Array.from({ length: 12 }, (_, m) => ({
      label: new Date(year, m, 1).toLocaleDateString('en-US', { month: 'short' }),
      crm: 0,
      validated: 0,
      committed: 0,
    }));
    const index = new Map(buckets.map((_, m) => [`${year}-${String(m + 1).padStart(2, '0')}`, m]));
    for (const order of orders) {
      const d = parseOrderDate(String(order?.created_at ?? ''));
      if (!d || d.getFullYear() !== year) continue;
      const key = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      incrementBucket(buckets, index, key);
    }
    return buckets;
  }

  const safeMonth = Math.min(12, Math.max(1, month));
  const daysInMonth = new Date(year, safeMonth, 0).getDate();
  const buckets: PipelineChartPoint[] = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, safeMonth - 1, day);
    return {
      label: String(day),
      crm: 0,
      validated: 0,
      committed: 0,
    };
  });
  const index = new Map(
    Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const d = new Date(year, safeMonth - 1, day);
      return [localDateKey(d), i] as const;
    }),
  );
  for (const order of orders) {
    const d = parseOrderDate(String(order?.created_at ?? ''));
    if (!d || d.getFullYear() !== year || d.getMonth() + 1 !== safeMonth) continue;
    incrementBucket(buckets, index, localDateKey(d));
  }
  return buckets;
}

export function pipelineMonthOptions(): { value: number; label: string }[] {
  return MONTH_NAMES.map((label, idx) => ({ value: idx + 1, label }));
}
