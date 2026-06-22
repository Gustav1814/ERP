const US_OPERATION_TIME_ZONE = 'America/New_York';
const HOUR_MS = 60 * 60 * 1000;

const localDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: US_OPERATION_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
});

type LocalDateParts = {
  key: string;
  year: number;
  month: number;
  day: number;
  weekday: string;
};

function localDateParts(date: Date): LocalDateParts {
  const parts = localDateFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const year = Number(value('year'));
  const month = Number(value('month'));
  const day = Number(value('day'));

  return {
    key: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    weekday: value('weekday'),
  };
}

function dateKeyUtc(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function nthWeekdayOfMonth(year: number, month: number, weekday: number, occurrence: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return dateKeyUtc(year, month, 1 + offset + (occurrence - 1) * 7);
}

function lastWeekdayOfMonth(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return dateKeyUtc(year, month, last.getUTCDate() - offset);
}

function observedFixedHoliday(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() - 1);
  if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() + 1);
  return dateKeyUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function usFederalHolidayKeys(year: number): Set<string> {
  return new Set([
    observedFixedHoliday(year, 1, 1),
    nthWeekdayOfMonth(year, 1, 1, 3),
    nthWeekdayOfMonth(year, 2, 1, 3),
    lastWeekdayOfMonth(year, 5, 1),
    observedFixedHoliday(year, 6, 19),
    observedFixedHoliday(year, 7, 4),
    nthWeekdayOfMonth(year, 9, 1, 1),
    nthWeekdayOfMonth(year, 10, 1, 2),
    observedFixedHoliday(year, 11, 11),
    nthWeekdayOfMonth(year, 11, 4, 4),
    observedFixedHoliday(year, 12, 25),
  ]);
}

const holidayCache = new Map<number, Set<string>>();

function isUsBusinessDate(date: Date): boolean {
  const local = localDateParts(date);
  if (local.weekday === 'Sat' || local.weekday === 'Sun') return false;

  for (const year of [local.year - 1, local.year, local.year + 1]) {
    let yearHolidays = holidayCache.get(year);
    if (!yearHolidays) {
      yearHolidays = usFederalHolidayKeys(year);
      holidayCache.set(year, yearHolidays);
    }
    if (yearHolidays.has(local.key)) return false;
  }
  return true;
}

export function usBusinessHoursBetween(
  startValue: string | number | Date,
  endValue: string | number | Date = new Date(),
  capHours = 240,
): number {
  const startMs = new Date(startValue).getTime();
  const endMs = new Date(endValue).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;

  let cursor = startMs;
  let businessMs = 0;
  const capMs = Math.max(1, capHours) * HOUR_MS;
  while (cursor < endMs && businessMs < capMs) {
    const next = Math.min(cursor + HOUR_MS, endMs);
    const midpoint = new Date(cursor + (next - cursor) / 2);
    if (isUsBusinessDate(midpoint)) {
      businessMs += next - cursor;
    }
    cursor = next;
  }

  return businessMs / HOUR_MS;
}

export function isObservedUsFederalHoliday(value: string | number | Date): boolean {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const local = localDateParts(date);
  for (const year of [local.year - 1, local.year, local.year + 1]) {
    let holidays = holidayCache.get(year);
    if (!holidays) {
      holidays = usFederalHolidayKeys(year);
      holidayCache.set(year, holidays);
    }
    if (holidays.has(local.key)) return true;
  }
  return false;
}

export const DOCK_STALLED_BUSINESS_HOURS = 24;
