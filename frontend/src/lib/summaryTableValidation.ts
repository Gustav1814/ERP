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

export function duplicateSerialNumbersInSummaries(
  entries: Array<{ summaries: Array<{ serial_number?: string }> }>,
): string[] {
  const list: string[] = [];
  for (const entry of entries) {
    for (const summary of entry.summaries) {
      const serial = String(summary.serial_number ?? '').trim();
      if (serial) list.push(serial);
    }
  }

  const counts = new Map<string, number>();
  for (const serial of list) {
    const key = serialNumberDuplicateKey(serial);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const out: string[] = [];
  const added = new Set<string>();
  for (const serial of list) {
    const key = serialNumberDuplicateKey(serial);
    if (!key) continue;
    if ((counts.get(key) ?? 0) > 1 && !added.has(key)) {
      added.add(key);
      out.push(serial);
    }
  }

  return out;
}
