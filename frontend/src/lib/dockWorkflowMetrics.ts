import type { LucideIcon } from 'lucide-react';
import { CalendarDays, CalendarRange, Package, Truck } from 'lucide-react';
import type { SerializationWorkflowKpiVariant } from './queueNav';

/** Minimal row shape for pickup-based KPI math */
export type DockWorkflowMetricRow = {
  pickup_date: string;
};

export type DockWorkflowKpiCardConfig = {
  label: string;
  value: number;
  tone: 'accent' | 'emerald' | 'amber' | 'sky';
  icon: LucideIcon;
  points: Array<{ y: number }>;
};

export function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

export function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

export function isSameMonth(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
}

export function dateKeyLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function pickupDateKey(value: string): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (isoPrefix) return isoPrefix[1];
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return dateKeyLocal(date);
}

export function isPickupInMonth(pickupDate: string, month: Date): boolean {
  const key = pickupDateKey(pickupDate);
  if (!key) return false;
  const [year, monthValue] = key.split('-').map(Number);
  return year === month.getFullYear() && monthValue === month.getMonth() + 1;
}

function startOfWeek(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function endOfWeekExclusive(date: Date): Date {
  const end = startOfWeek(date);
  end.setDate(end.getDate() + 7);
  return end;
}

function buildSparkline(values: number[]): Array<{ y: number }> {
  if (values.length === 0) {
    return [{ y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }, { y: 0 }];
  }
  return values.map((value) => ({ y: value }));
}

export function buildDockWorkflowMetricsCards<T extends DockWorkflowMetricRow>(
  sourceRows: T[],
  options: { monthFocus?: Date; totalLabel?: string } = {},
): DockWorkflowKpiCardConfig[] {
  const monthFocus = options.monthFocus;
  const totalLabel = options.totalLabel ?? 'Scheduled orders';
  const today = startOfDay(new Date());
  const viewingCurrentMonth = monthFocus != null && isSameMonth(today, monthFocus);
  const weekStart = startOfWeek(today);
  const weekEnd = endOfWeekExclusive(today);

  const rowsInMonth =
    monthFocus == null ? sourceRows : sourceRows.filter((row) => isPickupInMonth(row.pickup_date, monthFocus));

  const last7Days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (6 - index));
    return dateKeyLocal(date);
  });

  const pickupsByDay = new Map<string, number>(last7Days.map((key) => [key, 0]));
  let pickupsToday = 0;
  let pickupsThisWeek = 0;

  sourceRows.forEach((row) => {
    const key = pickupDateKey(row.pickup_date);
    if (!key) return;

    const pickupDate = startOfDay(new Date(key));
    if (monthFocus == null) {
      if (isSameDay(pickupDate, today)) pickupsToday += 1;
      const rollingWeekEnd = new Date(today);
      rollingWeekEnd.setDate(rollingWeekEnd.getDate() + 7);
      if (pickupDate >= today && pickupDate < rollingWeekEnd) pickupsThisWeek += 1;
      if (pickupsByDay.has(key)) {
        pickupsByDay.set(key, (pickupsByDay.get(key) ?? 0) + 1);
      }
      return;
    }

    if (!isPickupInMonth(row.pickup_date, monthFocus)) return;

    if (viewingCurrentMonth && isSameDay(pickupDate, today)) pickupsToday += 1;
    if (viewingCurrentMonth && pickupDate >= weekStart && pickupDate < weekEnd) pickupsThisWeek += 1;
  });

  let pickupSeries: number[];
  let totalSeries: number[];

  if (monthFocus == null) {
    pickupSeries = last7Days.map((key) => pickupsByDay.get(key) ?? 0);
    totalSeries = last7Days.map((_, index) => Math.max(1, Math.round(sourceRows.length * (0.72 + index * 0.04))));
  } else {
    const daysInMonth = new Date(monthFocus.getFullYear(), monthFocus.getMonth() + 1, 0).getDate();
    const monthCounts = Array.from({ length: daysInMonth }, (_, index) => {
      const key = dateKeyLocal(new Date(monthFocus.getFullYear(), monthFocus.getMonth(), index + 1));
      return rowsInMonth.filter((row) => pickupDateKey(row.pickup_date) === key).length;
    });
    pickupSeries = monthCounts.slice(-7);
    totalSeries =
      monthCounts.length > 7
        ? monthCounts.slice(0, 7)
        : monthCounts.length > 0
          ? monthCounts
          : [0];
  }

  const queueCount = monthFocus == null ? sourceRows.length : rowsInMonth.length;

  return [
    {
      label: totalLabel,
      value: queueCount,
      tone: 'accent',
      icon: Truck,
      points: buildSparkline(totalSeries),
    },
    {
      label: 'Pickups this week',
      value: pickupsThisWeek,
      tone: 'sky',
      icon: CalendarRange,
      points: buildSparkline(pickupSeries),
    },
    {
      label: 'Pickups today',
      value: pickupsToday,
      tone: 'emerald',
      icon: CalendarDays,
      points: buildSparkline(pickupSeries.slice(-4)),
    },
  ];
}

export type SerializationPendingMetricRow = DockWorkflowMetricRow & {
  serialization_pending_at?: string | null;
  /** Used when `serialization_pending_at` is missing (legacy rows). */
  updated_at?: string | null;
};

function instantToLocalDayKey(iso: string | null | undefined): string | null {
  if (iso == null) return null;
  const s = String(iso).trim();
  if (s === '') return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return dateKeyLocal(startOfDay(d));
}

/** KPI cards for Dock → serialization workflow queues (pending / in progress / completed). */
export function buildSerializationWorkflowQueueMetricsCards<T extends SerializationPendingMetricRow>(
  sourceRows: T[],
  options: { monthFocus?: Date; totalLabel: string; variant: SerializationWorkflowKpiVariant },
): DockWorkflowKpiCardConfig[] {
  const { monthFocus, totalLabel, variant } = options;
  const today = startOfDay(new Date());
  const weekStart = startOfWeek(today);
  const weekEnd = endOfWeekExclusive(today);
  const todayKey = dateKeyLocal(today);

  const rowsInMonth =
    monthFocus == null ? sourceRows : sourceRows.filter((row) => isPickupInMonth(row.pickup_date, monthFocus));

  const pendingThisWeek = sourceRows.filter((row) => {
    const key = pickupDateKey(row.pickup_date);
    if (!key) return false;
    const d = startOfDay(new Date(`${key}T12:00:00`));
    return d.getTime() >= weekStart.getTime() && d.getTime() < weekEnd.getTime();
  }).length;

  const thirdCardToday = (row: SerializationPendingMetricRow): boolean => {
    if (variant === 'serialization_pending') {
      const raw = row.serialization_pending_at;
      if (raw != null && String(raw).trim() !== '') {
        return instantToLocalDayKey(raw) === todayKey;
      }
      return instantToLocalDayKey(row.updated_at) === todayKey;
    }
    return instantToLocalDayKey(row.updated_at) === todayKey;
  };

  const thirdTodayCount = sourceRows.filter((row) => thirdCardToday(row)).length;

  const last7Days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (6 - index));
    return dateKeyLocal(date);
  });

  const enteredByDay = new Map<string, number>(last7Days.map((k) => [k, 0]));
  sourceRows.forEach((row) => {
    let dk: string | null = null;
    if (variant === 'serialization_pending') {
      const raw = row.serialization_pending_at;
      dk =
        raw != null && String(raw).trim() !== ''
          ? instantToLocalDayKey(raw)
          : instantToLocalDayKey(row.updated_at);
    } else {
      dk = instantToLocalDayKey(row.updated_at);
    }
    if (dk && enteredByDay.has(dk)) {
      enteredByDay.set(dk, (enteredByDay.get(dk) ?? 0) + 1);
    }
  });
  const enteredSeries = last7Days.map((k) => enteredByDay.get(k) ?? 0);

  const queueCount = monthFocus == null ? sourceRows.length : rowsInMonth.length;

  const totalSeries =
    monthFocus == null
      ? last7Days.map((_, index) => Math.max(1, Math.round(sourceRows.length * (0.72 + index * 0.04))))
      : (() => {
          const daysInMonth = new Date(monthFocus.getFullYear(), monthFocus.getMonth() + 1, 0).getDate();
          const monthCounts = Array.from({ length: daysInMonth }, (_, index) => {
            const key = dateKeyLocal(new Date(monthFocus.getFullYear(), monthFocus.getMonth(), index + 1));
            return rowsInMonth.filter((row) => pickupDateKey(row.pickup_date) === key).length;
          });
          return monthCounts.length > 7 ? monthCounts.slice(-7) : monthCounts.length > 0 ? monthCounts : [0];
        })();

  const weekSpark = last7Days.map((_, i) =>
    Math.max(0, Math.round(pendingThisWeek * (0.25 + (i / 6) * 0.75))),
  );

  const thirdLabel =
    variant === 'serialization_pending' ? 'Moved to pending today' : 'Updated today';

  return [
    {
      label: totalLabel,
      value: queueCount,
      tone: 'accent',
      icon: Package,
      points: buildSparkline(totalSeries),
    },
    {
      label: 'Pending · pickup this week',
      value: pendingThisWeek,
      tone: 'sky',
      icon: CalendarRange,
      points: buildSparkline(weekSpark),
    },
    {
      label: thirdLabel,
      value: thirdTodayCount,
      tone: 'emerald',
      icon: CalendarDays,
      points: buildSparkline(enteredSeries),
    },
  ];
}
