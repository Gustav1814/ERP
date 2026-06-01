/** Timestamp (ms) for newest-first list ordering; falls back to numeric id when dates are missing. */
export function recordRecencyMs(
  record: { updated_at?: string | null; created_at?: string | null; id?: number | string | null },
  extraDates: Array<string | null | undefined> = [],
): number {
  for (const raw of [record.updated_at, record.created_at, ...extraDates]) {
    if (!raw) continue;
    const ms = new Date(String(raw)).getTime();
    if (Number.isFinite(ms)) return ms;
  }
  const id = Number(record.id ?? 0);
  return Number.isFinite(id) ? id : 0;
}

export function orderRecencyMs(order: {
  updated_at?: string | null;
  created_at?: string | null;
  pickup_date?: string | null;
  id?: number | string | null;
}): number {
  return recordRecencyMs(order, [order.pickup_date]);
}

export function companyRecencyMs(company: {
  updated_at?: string | null;
  created_at?: string | null;
  id?: number | string | null;
}): number {
  return recordRecencyMs(company);
}

export function compareOrdersNewestFirst<
  T extends {
    updated_at?: string | null;
    created_at?: string | null;
    pickup_date?: string | null;
    id?: number | string | null;
  },
>(a: T, b: T): number {
  return orderRecencyMs(b) - orderRecencyMs(a);
}

export function compareCompaniesNewestFirst<
  T extends { updated_at?: string | null; created_at?: string | null; id?: number | string | null },
>(a: T, b: T): number {
  return companyRecencyMs(b) - companyRecencyMs(a);
}

export function sortOrdersNewestFirst<T extends Parameters<typeof compareOrdersNewestFirst>[0]>(orders: T[]): T[] {
  return [...orders].sort(compareOrdersNewestFirst);
}

/** Parse pickup_date for list sorting; missing/invalid dates sort last. */
export function pickupDateSortKey(pickup_date?: string | null): number {
  const raw = String(pickup_date ?? '').trim();
  if (!raw) return Number.POSITIVE_INFINITY;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/** Soonest pickup first; orders without a pickup date appear at the end. */
export function compareOrdersByPickupDate<
  T extends {
    pickup_date?: string | null;
    updated_at?: string | null;
    created_at?: string | null;
    id?: number | string | null;
  },
>(a: T, b: T): number {
  const byPickup = pickupDateSortKey(a.pickup_date) - pickupDateSortKey(b.pickup_date);
  if (byPickup !== 0) return byPickup;
  return compareOrdersNewestFirst(a, b);
}

export function sortOrdersByPickupDate<T extends Parameters<typeof compareOrdersByPickupDate>[0]>(orders: T[]): T[] {
  return [...orders].sort(compareOrdersByPickupDate);
}

export function sortCompaniesNewestFirst<T extends Parameters<typeof compareCompaniesNewestFirst>[0]>(
  companies: T[],
): T[] {
  return [...companies].sort(compareCompaniesNewestFirst);
}

/** Newest-first for rows that expose ISO timestamps on named fields (admin / mock tables). */
export function compareByDateFieldsNewestFirst(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  dateFields: string[],
): number {
  const pickMs = (row: Record<string, unknown>): number => {
    for (const field of dateFields) {
      const raw = row[field];
      if (raw == null || raw === '') continue;
      const ms = new Date(String(raw)).getTime();
      if (Number.isFinite(ms)) return ms;
    }
    const id = Number(row.id ?? 0);
    return Number.isFinite(id) ? id : 0;
  };
  return pickMs(b) - pickMs(a);
}
