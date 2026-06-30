import {
  emptySummaryTestResultFields,
  SUMMARY_TEST_RESULT_FIELD_IDS,
  type SummaryTestResultFieldId,
} from '@/src/lib/summaryTestResultFields';
import {
  normalizeWipeCalendarValue,
  SUMMARY_CSV_ERP_HEADERS,
  type SummaryCsvImportRow,
} from '@/src/lib/summaryCsvImport';

export type SummaryCsvExportSummary = {
  order_id: string;
  location: string;
  part_number: string;
  device_type: string;
  serial_number: string;
  model_type: string;
  processor: string;
  gpu: string;
  ram: string;
  storage: string;
  os: string;
  battery_health: string;
  display: string;
  touch: string;
  cosmetic_condition_grade: string;
  notes: string;
  data_wipe_enabled: boolean;
  data_wipe_calendar: string;
  erasure_method_1: string;
  erasure_result_1: string;
  hdd_model: string;
  hdd_serial_number: string;
  secondary_hdd_model: string;
  secondary_hdd_serial_number: string;
  cmos_test_result: string;
  speaker_test_result: string;
  lcd_test_result: string;
  keyboard_test_result: string;
  touchpad_test_result: string;
  wifi_test_result: string;
  battery_test_result: string;
  webcam_test_result: string;
  next_step: string;
};

export type SummaryCsvExportDeviceEntry = {
  inventory_type: string;
  summaries: SummaryCsvExportSummary[];
};

function csvEscapeCell(value: string): string {
  const normalized = String(value ?? '');
  const protectedValue = /^[=+\-@]/.test(normalized) ? `'${normalized}` : normalized;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}

function formatBooleanForCsv(enabled: boolean): string {
  return enabled ? 'Yes' : 'No';
}

export function summaryFormToImportRow(
  inventoryType: string,
  summary: SummaryCsvExportSummary,
): SummaryCsvImportRow | null {
  const type = String(inventoryType || summary.device_type || '').trim();
  if (!type) return null;

  return {
    inventory_type: type,
    order_id: String(summary.order_id ?? '').trim(),
    location: String(summary.location ?? '').trim(),
    part_number: String(summary.part_number ?? '').trim(),
    device_type: String(summary.device_type || type).trim() || type,
    serial_number: String(summary.serial_number ?? '').trim(),
    model_type: String(summary.model_type ?? '').trim(),
    processor: String(summary.processor ?? '').trim(),
    gpu: String(summary.gpu ?? '').trim(),
    ram: String(summary.ram ?? '').trim(),
    storage: String(summary.storage ?? '').trim(),
    os: String(summary.os ?? '').trim(),
    battery_health: String(summary.battery_health ?? '').trim(),
    display: String(summary.display ?? '').trim(),
    touch: String(summary.touch ?? 'No').trim() || 'No',
    cosmetic_condition_grade: String(summary.cosmetic_condition_grade ?? '').trim(),
    notes: String(summary.notes ?? '').trim(),
    data_wipe_enabled: Boolean(summary.data_wipe_enabled),
    data_wipe_calendar: normalizeWipeCalendarValue(String(summary.data_wipe_calendar ?? '')),
    erasure_method_1: String(summary.erasure_method_1 ?? '').trim(),
    erasure_result_1: String(summary.erasure_result_1 ?? '').trim(),
    hdd_model: String(summary.hdd_model ?? '').trim(),
    hdd_serial_number: String(summary.hdd_serial_number ?? '').trim(),
    secondary_hdd_model: String(summary.secondary_hdd_model ?? '').trim(),
    secondary_hdd_serial_number: String(summary.secondary_hdd_serial_number ?? '').trim(),
    ...SUMMARY_TEST_RESULT_FIELD_IDS.reduce(
      (acc, fieldId) => {
        acc[fieldId] = String(summary[fieldId] ?? '').trim();
        return acc;
      },
      {} as Record<SummaryTestResultFieldId, string>,
    ),
    next_step: String(summary.next_step ?? '').trim(),
  };
}

export function deviceEntriesToSummaryCsvRows(entries: SummaryCsvExportDeviceEntry[]): SummaryCsvImportRow[] {
  const rows: SummaryCsvImportRow[] = [];
  for (const entry of entries) {
    const type = String(entry.inventory_type ?? '').trim();
    for (const summary of entry.summaries) {
      const mapped = summaryFormToImportRow(type, summary);
      if (mapped) rows.push(mapped);
    }
  }
  return rows;
}

export function summaryCsvImportRowToErpCells(row: SummaryCsvImportRow, inventoryNumber = '1'): string[] {
  return [
    row.inventory_type,
    inventoryNumber,
    row.order_id,
    row.location,
    row.part_number,
    row.serial_number,
    row.model_type,
    row.processor,
    row.gpu,
    row.ram,
    row.storage,
    row.os,
    row.battery_health,
    row.display,
    row.touch || 'No',
    row.cosmetic_condition_grade,
    row.notes,
    formatBooleanForCsv(row.data_wipe_enabled),
    row.data_wipe_calendar,
    row.erasure_method_1,
    row.erasure_result_1,
    row.hdd_model,
    row.hdd_serial_number,
    row.secondary_hdd_model,
    row.secondary_hdd_serial_number,
    row.cmos_test_result,
    row.speaker_test_result,
    row.lcd_test_result,
    row.keyboard_test_result,
    row.touchpad_test_result,
    row.wifi_test_result,
    row.battery_test_result,
    row.webcam_test_result,
    row.next_step,
  ];
}

export function summaryCsvRowsToErpCsv(rows: SummaryCsvImportRow[]): string {
  if (rows.length === 0) {
    throw new Error('No summary rows to export.');
  }

  const lines = [
    [...SUMMARY_CSV_ERP_HEADERS].map(csvEscapeCell).join(','),
    ...rows.map((row, index) =>
      summaryCsvImportRowToErpCells(row, String(index + 1)).map(csvEscapeCell).join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function deviceEntriesToErpCsv(entries: SummaryCsvExportDeviceEntry[]): string {
  return summaryCsvRowsToErpCsv(deviceEntriesToSummaryCsvRows(entries));
}

export function downloadSummaryCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
