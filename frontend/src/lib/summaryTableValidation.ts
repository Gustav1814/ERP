export function isSerializationTableSaveMessage(message: string): boolean {
  const normalized = String(message ?? '').trim().toLowerCase();
  if (!normalized) return false;

  return (
    normalized.includes('duplicate serial number') ||
    normalized.includes('duplicate order id') ||
    normalized.includes('each line must be unique') ||
    normalized.startsWith('inventory number must be greater than 0') ||
    normalized.startsWith('each summary row needs') ||
    normalized.startsWith('count must be a whole number') ||
    normalized.startsWith('enter a total weight') ||
    normalized.startsWith('add at least one summary table row') ||
    normalized.startsWith('unable to save summary table')
  );
}

export function serialNumberDuplicateKey(serial: string): string {
  return String(serial ?? '').trim().toLowerCase();
}

const EXEMPT_SERIAL_NUMBERS = new Set(['n/a', 'missing']);

/** Placeholder serials (e.g. N/A, missing) are not subject to uniqueness checks. */
export function isExemptSerialNumber(serial: string): boolean {
  return EXEMPT_SERIAL_NUMBERS.has(serialNumberDuplicateKey(serial));
}

export type DuplicateSerialSummary = {
  serial: string;
  orderId: string;
};

export function formatSerialConflict(serial: string, orderId = ''): string {
  const trimmedSerial = String(serial ?? '').trim();
  const trimmedOrderId = String(orderId ?? '').trim();
  if (trimmedOrderId) {
    return `${trimmedSerial} (Order ID: ${trimmedOrderId})`;
  }
  return trimmedSerial;
}

const SERIAL_CONFLICT_DETAIL_RE = /^(.+?)\s*\(Order ID:\s*(.+?)\)\s*$/;

/** Parses serial conflict chips from serialization table save error messages. */
export function parseSerialConflictsFromSaveMessage(message: string): DuplicateSerialSummary[] {
  const normalized = String(message ?? '').trim();
  if (!normalized) return [];

  const colonIdx = normalized.indexOf(':');
  const detail = colonIdx >= 0 ? normalized.slice(colonIdx + 1).trim() : normalized;
  if (!detail) return [];

  return detail
    .split(',')
    .map((part) => {
      const trimmed = part.trim();
      const match = trimmed.match(SERIAL_CONFLICT_DETAIL_RE);
      if (match) {
        return { serial: match[1].trim(), orderId: match[2].trim() };
      }
      return { serial: trimmed, orderId: '' };
    })
    .filter((row) => row.serial);
}

export function duplicateSerialNumbersInSummaries(
  entries: Array<{ summaries: Array<{ serial_number?: string; order_id?: string }> }>,
): DuplicateSerialSummary[] {
  const list: Array<{ serial: string; orderId: string }> = [];
  for (const entry of entries) {
    for (const summary of entry.summaries) {
      const serial = String(summary.serial_number ?? '').trim();
      if (!serial || isExemptSerialNumber(serial)) continue;
      list.push({
        serial,
        orderId: String(summary.order_id ?? '').trim(),
      });
    }
  }

  const counts = new Map<string, number>();
  const firstOrderId = new Map<string, string>();
  for (const row of list) {
    const key = serialNumberDuplicateKey(row.serial);
    if (!key || isExemptSerialNumber(row.serial)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!firstOrderId.has(key) && row.orderId) {
      firstOrderId.set(key, row.orderId);
    }
  }

  const out: DuplicateSerialSummary[] = [];
  const added = new Set<string>();
  for (const row of list) {
    const key = serialNumberDuplicateKey(row.serial);
    if (!key || isExemptSerialNumber(row.serial)) continue;
    if ((counts.get(key) ?? 0) > 1 && !added.has(key)) {
      added.add(key);
      out.push({
        serial: row.serial,
        orderId: firstOrderId.get(key) ?? row.orderId,
      });
    }
  }

  return out;
}
