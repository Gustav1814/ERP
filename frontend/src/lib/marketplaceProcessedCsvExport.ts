import {
  downloadSummaryCsv,
  summaryFormToImportRow,
  summaryCsvRowsToErpCsv,
  type SummaryCsvExportSummary,
} from '@/src/lib/summaryCsvExport';

export type MarketplaceProcessedCsvRow = {
  inventoryType: string;
  summary: Record<string, unknown>;
};

function toExportSummary(summary: Record<string, unknown>): SummaryCsvExportSummary {
  return {
    order_id: String(summary.order_id ?? '').trim(),
    location: String(summary.location ?? '').trim(),
    part_number: String(summary.part_number ?? '').trim(),
    device_type: String(summary.device_type ?? '').trim(),
    serial_number: String(summary.serial_number ?? '').trim(),
    model_type: String(summary.model_type ?? '').trim(),
    processor: String(summary.processor ?? '').trim(),
    gpu: String(summary.gpu ?? '').trim(),
    ram: String(summary.ram ?? '').trim(),
    storage: String(summary.storage ?? '').trim(),
    os: String(summary.os ?? '').trim(),
    battery_health: String(summary.battery_health ?? '').trim(),
    display: String(summary.display ?? '').trim(),
    touch: String(summary.touch ?? '').trim(),
    cosmetic_condition_grade: String(summary.cosmetic_condition_grade ?? '').trim(),
    notes: String(summary.notes ?? '').trim(),
    data_wipe_enabled: Boolean(summary.data_wipe_enabled ?? false),
    data_wipe_calendar: String(summary.data_wipe_calendar ?? '').trim(),
    erasure_method_1: String(summary.erasure_method_1 ?? '').trim(),
    erasure_result_1: String(summary.erasure_result_1 ?? '').trim(),
    hdd_model: String(summary.hdd_model ?? '').trim(),
    hdd_serial_number: String(summary.hdd_serial_number ?? '').trim(),
    secondary_hdd_model: String(summary.secondary_hdd_model ?? '').trim(),
    secondary_hdd_serial_number: String(summary.secondary_hdd_serial_number ?? '').trim(),
    cmos_test_result: String(summary.cmos_test_result ?? '').trim(),
    speaker_test_result: String(summary.speaker_test_result ?? '').trim(),
    lcd_test_result: String(summary.lcd_test_result ?? '').trim(),
    keyboard_test_result: String(summary.keyboard_test_result ?? '').trim(),
    touchpad_test_result: String(summary.touchpad_test_result ?? '').trim(),
    wifi_test_result: String(summary.wifi_test_result ?? '').trim(),
    battery_test_result: String(summary.battery_test_result ?? '').trim(),
    webcam_test_result: String(summary.webcam_test_result ?? '').trim(),
    next_step: String(summary.next_step ?? '').trim(),
  };
}

export function marketplaceProcessedRowsToErpCsv(rows: MarketplaceProcessedCsvRow[]): string {
  const importRows = rows
    .map((row) => summaryFormToImportRow(row.inventoryType, toExportSummary(row.summary)))
    .filter((row): row is NonNullable<typeof row> => row != null);

  return summaryCsvRowsToErpCsv(importRows);
}

export function downloadMarketplaceProcessedCsv(
  rows: MarketplaceProcessedCsvRow[],
  stage: 'processed' | 'listed' = 'processed',
): void {
  if (rows.length === 0) {
    throw new Error(`No ${stage} rows to export.`);
  }

  const csv = marketplaceProcessedRowsToErpCsv(rows);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadSummaryCsv(csv, `marketplace-${stage}-${stamp}.csv`);
}
