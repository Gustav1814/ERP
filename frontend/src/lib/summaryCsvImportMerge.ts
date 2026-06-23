import {
  groupSummaryCsvRows,
  type SummaryCsvImportRow,
} from '@/src/lib/summaryCsvImport';

export type CsvImportConflictStrategy = 'replace' | 'merge-notes' | 'fill-empty-merge-notes' | 'skip';

export function isSummaryFieldEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'boolean') return false;
  return String(value).trim() === '';
}

/** Fill only blank ERP fields from import; always merge notes when import has notes. */
export function fillEmptySummaryFields<T extends Record<string, unknown>>(
  existing: T,
  imported: T,
  options?: { mergeNotes?: (existing: string, imported: string) => string },
): T {
  const mergeNotes = options?.mergeNotes ?? defaultMergeNotes;
  const next: Record<string, unknown> = { ...existing };

  for (const key of Object.keys(imported)) {
    if (key === 'order_id') continue;

    if (key === 'notes') {
      const importedNote = String(imported.notes ?? '').trim();
      if (importedNote) {
        next.notes = mergeNotes(String(existing.notes ?? ''), importedNote);
      }
      continue;
    }

    const importedVal = imported[key];
    if (!isSummaryFieldEmpty(existing[key]) || isSummaryFieldEmpty(importedVal)) {
      continue;
    }
    next[key] = importedVal;
  }

  return next as T;
}

/** Blank suffix placeholder (`HB047486-`) matches bare id; suffixed lines (`HB047486-1`) stay distinct. */
export function normalizeSummaryOrderIdKey(id: string): string {
  const t = String(id ?? '').trim().toLowerCase();
  if (!t) return '';
  return t.endsWith('-') ? t.slice(0, -1) : t;
}

export function collectCsvImportConflicts(
  existingOrderIds: Iterable<string>,
  importRows: SummaryCsvImportRow[],
): string[] {
  const existing = new Set<string>();
  for (const id of existingOrderIds) {
    const key = normalizeSummaryOrderIdKey(id);
    if (key) existing.add(key);
  }

  const conflicts: string[] = [];
  const seen = new Set<string>();
  for (const row of importRows) {
    const key = normalizeSummaryOrderIdKey(row.order_id);
    if (!key || seen.has(key)) continue;
    if (existing.has(key)) {
      seen.add(key);
      conflicts.push(String(row.order_id).trim());
    }
  }
  return conflicts;
}

/** Keep marketplace workflow + PK fields when CSV overwrites an existing summary row. */
export function preserveSummaryWorkflowOnCsvReplace<
  T extends {
    order_id: string;
    notes: string;
    created_at?: string;
    pk_status?: string;
    pk_date?: string;
    asin?: string;
    pk_team_notes?: string;
    pictures?: unknown;
    marketplace_pushed_at?: string;
    marketplace_pushed_by?: string;
    marketplace_processed_at?: string;
    marketplace_processed_by?: string;
    marketplace_shipment_id?: string;
    marketplace_shipment_date?: string;
    marketplace_listing_status?: string;
    marketplace_listed_at?: string;
    marketplace_adjustments?: unknown;
  },
>(existing: T, imported: T): T {
  return {
    ...imported,
    created_at: existing.created_at ?? imported.created_at,
    pk_status: existing.pk_status,
    pk_date: existing.pk_date,
    asin: existing.asin,
    pk_team_notes: existing.pk_team_notes,
    pictures: existing.pictures,
    marketplace_pushed_at: existing.marketplace_pushed_at,
    marketplace_pushed_by: existing.marketplace_pushed_by,
    marketplace_processed_at: existing.marketplace_processed_at,
    marketplace_processed_by: existing.marketplace_processed_by,
    marketplace_shipment_id: existing.marketplace_shipment_id,
    marketplace_shipment_date: existing.marketplace_shipment_date,
    marketplace_listing_status: existing.marketplace_listing_status,
    marketplace_listed_at: existing.marketplace_listed_at,
    marketplace_adjustments: existing.marketplace_adjustments,
  };
}

export function defaultMergeNotes(existing: string, imported: string): string {
  const a = existing.trim();
  const b = imported.trim();
  if (!a) return b;
  if (!b) return a;

  const segments = a.split(',').map((part) => part.trim()).filter(Boolean);
  const last = segments[segments.length - 1] ?? '';
  // Stack repeated imports (e.g. uploading the same CSV note twice → "HELL, HELL").
  if (last === b) {
    return `${a}, ${b}`;
  }
  if (segments.includes(b)) {
    return a;
  }
  return `${a}, ${b}`;
}

export type SummaryDeviceEntryLike<T> = {
  id: string;
  inventory_type: string;
  inventory_number: string;
  summaries: T[];
};

/**
 * Append CSV rows to the summary table. When order_id already exists, apply the chosen strategy.
 */
export function mergeCsvImportIntoDeviceEntries<T extends { order_id: string; notes: string }>(
  entries: SummaryDeviceEntryLike<T>[],
  importRows: SummaryCsvImportRow[],
  strategy: CsvImportConflictStrategy,
  mapRow: (row: SummaryCsvImportRow) => T,
  options?: {
    mergeNotes?: (existing: string, imported: string) => string;
    onReplace?: (existing: T, imported: T) => T;
    sortSummaries?: (rows: T[]) => T[];
    createDeviceId?: () => string;
  },
): SummaryDeviceEntryLike<T>[] {
  const mergeNotes = options?.mergeNotes ?? defaultMergeNotes;
  const onReplace = options?.onReplace ?? ((_, imported) => imported);
  const sortSummaries = options?.sortSummaries ?? ((rows) => rows);
  const createDeviceId =
    options?.createDeviceId ??
    (() => `device-csv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const next = entries.map((entry) => ({
    ...entry,
    summaries: [...entry.summaries],
  }));

  const indexByKey = new Map<string, { deviceIdx: number; summaryIdx: number }>();
  next.forEach((entry, deviceIdx) => {
    entry.summaries.forEach((summary, summaryIdx) => {
      const key = normalizeSummaryOrderIdKey(summary.order_id);
      if (key && !indexByKey.has(key)) {
        indexByKey.set(key, { deviceIdx, summaryIdx });
      }
    });
  });

  const dedupedImport = new Map<string, SummaryCsvImportRow>();
  for (const row of importRows) {
    const key = normalizeSummaryOrderIdKey(row.order_id);
    if (key) {
      dedupedImport.set(key, row);
    }
  }
  const rowsWithoutKey = importRows.filter((row) => !normalizeSummaryOrderIdKey(row.order_id));

  const toAppend: SummaryCsvImportRow[] = [...rowsWithoutKey];

  for (const row of dedupedImport.values()) {
    const key = normalizeSummaryOrderIdKey(row.order_id);
    if (!key) continue;
    const loc = indexByKey.get(key);
    if (!loc) {
      toAppend.push(row);
      continue;
    }
    const { deviceIdx, summaryIdx } = loc;
    if (strategy === 'skip') {
      continue;
    }
    if (strategy === 'merge-notes') {
      const existing = next[deviceIdx]!.summaries[summaryIdx]!;
      const imported = mapRow(row);
      next[deviceIdx]!.summaries[summaryIdx] = onReplace(existing, {
        ...imported,
        notes: mergeNotes(String(existing.notes ?? ''), String(imported.notes ?? '')),
      });
      continue;
    }
    if (strategy === 'fill-empty-merge-notes') {
      const existing = next[deviceIdx]!.summaries[summaryIdx]!;
      const imported = mapRow(row);
      const filled = fillEmptySummaryFields(
        existing as Record<string, unknown>,
        imported as Record<string, unknown>,
        { mergeNotes },
      ) as T;
      next[deviceIdx]!.summaries[summaryIdx] = onReplace(existing, filled);
      continue;
    }
    const existing = next[deviceIdx]!.summaries[summaryIdx]!;
    next[deviceIdx]!.summaries[summaryIdx] = onReplace(existing, mapRow(row));
  }

  const groups = groupSummaryCsvRows(toAppend);
  for (const group of groups) {
    const idx = next.findIndex(
      (entry) => entry.inventory_type.toLowerCase() === group.inventory_type.toLowerCase(),
    );
    const newSummaries = group.summaries.map(mapRow);
    if (idx >= 0) {
      const merged = sortSummaries([...next[idx]!.summaries, ...newSummaries]);
      next[idx] = {
        ...next[idx]!,
        summaries: merged,
        inventory_number: String(merged.length),
      };
    } else {
      const sorted = sortSummaries(newSummaries);
      next.push({
        id: createDeviceId(),
        inventory_type: group.inventory_type,
        inventory_number: String(sorted.length),
        summaries: sorted,
      });
    }
  }

  return next;
}

export function summarizeCsvImportApply(
  importRows: SummaryCsvImportRow[],
  conflictingOrderIds: string[],
  strategy: CsvImportConflictStrategy,
): { replacedOrMerged: number; appended: number; skipped: number } {
  const conflictKeys = new Set(conflictingOrderIds.map(normalizeSummaryOrderIdKey));
  const deduped = new Map<string, SummaryCsvImportRow>();
  for (const row of importRows) {
    const key = normalizeSummaryOrderIdKey(row.order_id);
    if (key) deduped.set(key, row);
  }

  let replacedOrMerged = 0;
  let appended = 0;
  let skipped = 0;

  for (const row of deduped.values()) {
    const key = normalizeSummaryOrderIdKey(row.order_id);
    if (!conflictKeys.has(key)) {
      appended += 1;
      continue;
    }
    if (strategy === 'skip') {
      skipped += 1;
    } else {
      replacedOrMerged += 1;
    }
  }

  appended += importRows.filter((row) => !normalizeSummaryOrderIdKey(row.order_id)).length;

  return { replacedOrMerged, appended, skipped };
}
