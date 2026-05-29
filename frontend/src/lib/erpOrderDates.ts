export const HISTORY_MIN_DATE_ISO = '2000-01-01';
export const HISTORY_MIN_DATE_DISPLAY = '01/01/2000';
export const MAX_DATE_ISO = '2100-12-31';
export const MAX_DATE_DISPLAY = '12/31/2100';

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function todayIsoLocal(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Calendar year used as the minimum for all date pickers. */
export function minYear(): number {
  return new Date().getFullYear();
}

/** Earliest selectable date for scheduling pickers: January 1 of the current year. */
export function minDateIso(): string {
  return `${minYear()}-01-01`;
}

export function minDateDisplay(): string {
  return formatIsoAsMdy(minDateIso());
}

export function isoToLocalDate(iso: string): Date | null {
  if (!isIsoDate(iso)) return null;
  const [y, m, d] = iso.split('-').map((part) => Number.parseInt(part, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

export function dateToIsoLocal(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatIsoAsMdy(iso: string): string {
  if (!iso) return '';
  if (isIsoDate(iso)) {
    const [y, m, d] = iso.split('-');
    return `${m}/${d}/${y}`;
  }
  return iso;
}

export function isIsoWithinBounds(
  iso: string,
  minIso?: string | null,
  maxIso?: string | null,
): boolean {
  if (!isIsoDate(iso)) return false;
  if (minIso && isIsoDate(minIso) && iso < minIso) return false;
  if (maxIso && isIsoDate(maxIso) && iso > maxIso) return false;
  return isoToLocalDate(iso) !== null;
}

/** Pickup / scheduling: cannot be before today. */
export function orderSchedulingMinIso(): string {
  return minDateIso();
}

/** Log filters and historical fields (wipe date, etc.). */
export function historyMaxIso(): string {
  return todayIsoLocal();
}

/** `min` attribute for native `<input type="datetime-local">` (current year, local). */
export function minDateTimeLocalValue(): string {
  return `${minYear()}-01-01T00:00`;
}
