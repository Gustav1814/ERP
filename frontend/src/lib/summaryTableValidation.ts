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
