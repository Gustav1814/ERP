/**
 * Summary table CSV import — ERP template + Aiken report bridge (auto-detected).
 */

import {
  emptySummaryTestResultFields,
  SUMMARY_TEST_RESULT_FIELDS,
  type SummaryTestResultFieldId,
} from '@/src/lib/summaryTestResultFields';

export type SummaryCsvImportRow = {
  inventory_type: string;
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

export type SummaryCsvImportFormat = 'erp' | 'aiken';

/** ERP template column order — must match Download CSV Template and round-trip export. */
export const SUMMARY_CSV_ERP_HEADERS = [
  'inventory_type',
  'inventory_number',
  'order_id',
  'location',
  'part_number',
  'serial_number',
  'model_type',
  'processor',
  'gpu',
  'ram',
  'storage',
  'os',
  'battery_health',
  'display',
  'touch',
  'cosmetic_condition_grade',
  'notes',
  'data_wipe_enabled',
  'data_wipe_calendar',
  'erasure_method_1',
  'erasure_result_1',
  'hdd_model',
  'hdd_serial_number',
  'secondary_hdd_model',
  'secondary_hdd_serial_number',
  'cmos_test_result',
  'speaker_test_result',
  'lcd_test_result',
  'keyboard_test_result',
  'touchpad_test_result',
  'wifi_test_result',
  'battery_test_result',
  'webcam_test_result',
  'next_step',
] as const;

export type SummaryCsvImportResult = {
  format: SummaryCsvImportFormat;
  rows: SummaryCsvImportRow[];
};

/** Parse one CSV line (quoted fields supported). */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      const next = line[i + 1];
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result.map((value) => value.replace(/^"|"$/g, '').trim());
}

export function normalizeCsvHeader(header: string): string {
  return header
    .trim()
    .replace(/^\ufeff/, '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ');
}

/** Strip Excel/CSV cell noise before parsing dates. */
function cleanDateCell(value: string): string {
  return String(value ?? '')
    .trim()
    .replace(/^\ufeff/, '')
    .replace(/\u00a0/g, ' ')
    .replace(/^["']|["']$/g, '')
    .trim();
}

/** Build YYYY-MM-DD with valid month/day; repair swapped YYYY-DD-MM from bad imports. */
function toIsoDateParts(year: number, partA: number, partB: number): string {
  if (year < 1980 || year > 2100) return '';
  let month: number;
  let day: number;
  if (partA > 12 && partB >= 1 && partB <= 12) {
    day = partA;
    month = partB;
  } else if (partB > 12 && partA >= 1 && partA <= 12) {
    month = partA;
    day = partB;
  } else {
    month = partA;
    day = partB;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function repairIsoDateString(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return '';
  return toIsoDateParts(Number.parseInt(m[1], 10), Number.parseInt(m[2], 10), Number.parseInt(m[3], 10));
}

function buildHeaderIndex(headerCells: string[]): Map<string, number> {
  const index = new Map<string, number>();
  headerCells.forEach((raw, idx) => {
    const key = normalizeCsvHeader(raw);
    if (key && !index.has(key)) {
      index.set(key, idx);
    }
  });
  return index;
}

function getCell(columns: string[], headerIndex: Map<string, number>, aliases: string[]): string {
  for (const alias of aliases) {
    const idx = headerIndex.get(normalizeCsvHeader(alias));
    if (idx != null) {
      return String(columns[idx] ?? '').trim();
    }
  }
  return '';
}

function joinParts(parts: string[], separator: string): string {
  return parts.map((p) => p.trim()).filter((p) => p !== '').join(separator);
}

function parseBooleanLike(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return false;
  if (v === '0' || v === 'false' || v === 'no' || v === 'n' || v === 'not erased' || v === 'failed') {
    return false;
  }
  return (
    v === '1' ||
    v === 'true' ||
    v === 'yes' ||
    v === 'y' ||
    v === 'erased' ||
    v === 'pass' ||
    v === 'passed' ||
    v === 'success' ||
    v === 'successful'
  );
}

/** Excel serial (days since 1899-12-30) → YYYY-MM-DD. Only values ≥ 30000 are treated as serials (~1982+). */
export function excelSerialToIsoDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 30000) {
    return '';
  }
  const utcMs = Math.round((n - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return '';
  const iso = d.toISOString().slice(0, 10);
  if (iso.startsWith('1900-')) return '';
  return iso;
}

/** Normalize wipe / erasure dates from CSV, Excel exports, or stored JSON. */
export function normalizeWipeCalendarValue(value: string): string {
  const trimmed = cleanDateCell(value);
  if (!trimmed) return '';

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const repaired = repairIsoDateString(trimmed);
    if (repaired) return repaired;
  }

  // M/D/YYYY, D/M/YYYY, or M-D-YYYY with optional time (Excel CSV: "5/19/2026 10:21")
  const slash = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?/i.exec(
    trimmed,
  );
  if (slash) {
    let year = Number.parseInt(slash[3], 10);
    if (year < 100) {
      year += year < 50 ? 2000 : 1900;
    }
    const iso = toIsoDateParts(year, Number.parseInt(slash[1], 10), Number.parseInt(slash[2], 10));
    if (iso) return iso;
  }

  const serial = Number.parseFloat(trimmed);
  if (Number.isFinite(serial) && serial >= 30000) {
    const fromSerial = excelSerialToIsoDate(trimmed);
    if (fromSerial) return fromSerial;
  }

  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    const d = new Date(parsed);
    const y = d.getFullYear();
    if (y >= 1980 && y <= 2100) {
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${month}-${day}`;
    }
  }

  return '';
}

/** Display wipe date in summary table (locale-friendly). */
export function formatSummaryWipeDate(value: string): string {
  const normalized = normalizeWipeCalendarValue(value);
  if (!normalized) return '—';
  const d = new Date(`${normalized}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
}

function titleCaseInventoryType(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (t.toLowerCase() === 'laptop') return 'Laptop';
  if (t.toLowerCase() === 'tablet pc' || t.toLowerCase() === 'tablet') return 'Tablet';
  return t
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function detectSummaryCsvFormat(headerIndex: Map<string, number>): SummaryCsvImportFormat | null {
  const has = (aliases: string[]) => aliases.some((a) => headerIndex.has(normalizeCsvHeader(a)));

  if (has(['assettag', 'asset tag']) || (has(['producttype', 'product type']) && has(['serialnumber', 'serial number']))) {
    return 'aiken';
  }
  if (has(['inventory_type', 'inventory type', 'type', 'device_type', 'device type', 'inventory'])) {
    return 'erp';
  }
  return null;
}

function mapTestResultFields(
  columns: string[],
  headerIndex: Map<string, number>,
): Record<SummaryTestResultFieldId, string> {
  const out = emptySummaryTestResultFields();
  for (const field of SUMMARY_TEST_RESULT_FIELDS) {
    out[field.id] = getCell(columns, headerIndex, [...field.csvAliases]);
  }
  return out;
}

function mapAikenRow(
  columns: string[],
  headerIndex: Map<string, number>,
  fallbackOrderId: string,
): SummaryCsvImportRow | null {
  const productType = getCell(columns, headerIndex, ['producttype', 'product type']);
  if (!productType) return null;

  /** Aiken AssetTag → summary Order # (`order_id`); ERP template uses `order_id` / `inventory_number` for the same value. */
  const assetTag = getCell(columns, headerIndex, ['assettag', 'asset tag']);
  const manufacturer = getCell(columns, headerIndex, ['manufacturer']);
  const model = getCell(columns, headerIndex, ['model']);
  const processorBase = getCell(columns, headerIndex, ['processor']);
  const procSpeed = getCell(columns, headerIndex, ['procspeed', 'proc speed']);
  const procGen = getCell(columns, headerIndex, ['procgen', 'proc gen']);
  const resolution = getCell(columns, headerIndex, ['resolution']);
  const displaySize = getCell(columns, headerIndex, ['displaysize', 'display size']);

  const storageType1 = getCell(columns, headerIndex, [
    'storage type 1',
    'storage1type',
    'storage 1 type',
    'storage type',
  ]);
  const storageSize1 = getCell(columns, headerIndex, [
    'storage size 1',
    'storage1size',
    'storage 1 size',
    'storage size',
  ]);
  const storageSerial1 = getCell(columns, headerIndex, [
    'storage serial 1',
    'storage1serial',
    'storage 1 serial',
    'storage serial 1',
  ]);
  const storageType2 = getCell(columns, headerIndex, [
    'storage type 2',
    'storage2type',
    'storage 2 type',
  ]);
  const storageSize2 = getCell(columns, headerIndex, [
    'storage size 2',
    'storage2size',
    'storage 2 size',
  ]);
  const storageSerial2 = getCell(columns, headerIndex, [
    'storage serial 2',
    'storage2serial',
    'storage 2 serial',
    'storage serial 2',
  ]);

  const processorParts: string[] = [processorBase];
  if (procSpeed) {
    processorParts.push(`@ ${procSpeed}`);
  }
  if (procGen) {
    processorParts.push(`- (${procGen})`);
  }

  const displayParts: string[] = [];
  if (resolution) displayParts.push(resolution);
  if (displaySize) {
    displayParts.push(displaySize.startsWith('(') ? displaySize : `(${displaySize})`);
  }

  const hddModel = joinParts(
    [storageType1, storageSize1 ? `(${storageSize1})` : ''].filter(Boolean),
    ' ',
  );
  const secondaryHddModel = joinParts(
    [storageType2, storageSize2 ? `(${storageSize2})` : ''].filter(Boolean),
    ' ',
  );

  const inventoryType = titleCaseInventoryType(productType);
  const erasureMethod = getCell(columns, headerIndex, ['erasure method 1', 'erasure method', 'erasure_method_1']);
  const erasureResult = getCell(columns, headerIndex, ['erasure result 1', 'erasure result', 'erasure_result_1']);
  const erasureTimestamp = getCell(columns, headerIndex, [
    'erasure timestamp 1',
    'erasure timestamp',
    'erasuretimestamp1',
    'erasure date 1',
    'wipe date',
  ]);

  return {
    inventory_type: inventoryType,
    order_id: assetTag || fallbackOrderId,
    location: getCell(columns, headerIndex, [
      'warehlocation',
      'wareh location',
      'warehouse location',
      'warehouse_location',
      'warehouselocation',
      'location',
    ]),
    part_number: getCell(columns, headerIndex, ['partnumber', 'part number', 'part_number']),
    device_type: inventoryType,
    serial_number: getCell(columns, headerIndex, ['serialnumber', 'serial number']),
    model_type: joinParts([manufacturer, model], ' '),
    processor: processorParts.join(' ').trim(),
    gpu: getCell(columns, headerIndex, ['videocard', 'video card', 'gpu']),
    ram: getCell(columns, headerIndex, ['ram']),
    storage: joinParts([storageType1, storageSize1], ' '),
    os: getCell(columns, headerIndex, ['coa']),
    battery_health: getCell(columns, headerIndex, [
      'batterysize',
      'battery size',
      'battery',
      'battery_health',
      'battery health',
    ]),
    display: displayParts.join(' ').trim(),
    touch: 'No',
    cosmetic_condition_grade: getCell(columns, headerIndex, ['grade', 'cosmetic_condition_grade']),
    notes: getCell(columns, headerIndex, ['observnotes', 'observ notes', 'observation notes', 'notes']),
    data_wipe_enabled:
      parseBooleanLike(erasureResult) || Boolean(normalizeWipeCalendarValue(erasureTimestamp)),
    data_wipe_calendar: normalizeWipeCalendarValue(erasureTimestamp),
    erasure_method_1: erasureMethod,
    erasure_result_1: erasureResult,
    hdd_model: hddModel,
    hdd_serial_number: storageSerial1,
    secondary_hdd_model: secondaryHddModel,
    secondary_hdd_serial_number: storageSerial2,
    ...mapTestResultFields(columns, headerIndex),
    next_step: getCell(columns, headerIndex, ['next step', 'next_step', 'nextstep']),
  };
}

function mapErpRow(
  columns: string[],
  headerIndex: Map<string, number>,
  fallbackOrderId: string,
): SummaryCsvImportRow | null {
  const inventoryType = getCell(columns, headerIndex, [
    'inventory_type',
    'inventory type',
    'type',
    'device_type',
    'device type',
    'inventory',
  ]);
  if (!inventoryType) return null;

  const orderIdFromSheet = getCell(columns, headerIndex, [
    'order_id',
    'order id',
    'order #',
    'order#',
    'assettag',
    'asset tag',
  ]);
  const invNumCol = getCell(columns, headerIndex, ['inventory_number', 'inventory number']);
  let orderId = orderIdFromSheet;
  if (!orderId && invNumCol && !/^\d+$/.test(invNumCol)) {
    orderId = invNumCol;
  }
  orderId = resolveImportOrderId(orderId, invNumCol, fallbackOrderId);

  return {
    inventory_type: inventoryType,
    order_id: orderId,
    location: getCell(columns, headerIndex, [
      'location',
      'warehlocation',
      'wareh location',
      'warehouse location',
      'warehouse_location',
      'warehouselocation',
    ]),
    part_number: getCell(columns, headerIndex, ['part_number', 'part number', 'partnumber']),
    device_type: inventoryType,
    serial_number: getCell(columns, headerIndex, ['serial_number', 'serial number', 'serial']),
    model_type: getCell(columns, headerIndex, ['model_type', 'model type', 'model']),
    processor: getCell(columns, headerIndex, ['processor', 'cpu']),
    gpu: getCell(columns, headerIndex, ['gpu', 'videocard', 'video card']),
    ram: getCell(columns, headerIndex, ['ram']),
    storage: getCell(columns, headerIndex, ['storage']),
    os: getCell(columns, headerIndex, ['os', 'coa']),
    battery_health: getCell(columns, headerIndex, [
      'battery_health',
      'battery health',
      'batterysize',
      'battery size',
      'battery',
    ]),
    display: getCell(columns, headerIndex, ['display']),
    touch: getCell(columns, headerIndex, ['touch']) || 'No',
    cosmetic_condition_grade: getCell(columns, headerIndex, [
      'cosmetic_condition_grade',
      'cosmetic grade',
      'grade',
    ]),
    notes: getCell(columns, headerIndex, ['notes', 'observnotes', 'observ notes']),
    data_wipe_enabled: parseBooleanLike(
      getCell(columns, headerIndex, [
        'data_wipe_enabled',
        'data wipe',
        'erasure result 1',
        'erasure result',
        'erasure_result_1',
      ]),
    ),
    data_wipe_calendar: normalizeWipeCalendarValue(
      getCell(columns, headerIndex, [
        'data_wipe_calendar',
        'data wipe date',
        'wipe date',
        'erasure timestamp 1',
        'erasure timestamp',
      ]),
    ),
    erasure_method_1: getCell(columns, headerIndex, [
      'erasure_method_1',
      'erasure method 1',
      'erasure method',
    ]),
    erasure_result_1: getCell(columns, headerIndex, [
      'erasure_result_1',
      'erasure result 1',
      'erasure result',
    ]),
    hdd_model: getCell(columns, headerIndex, ['hdd_model', 'hdd model', 'storage type 1']),
    hdd_serial_number: getCell(columns, headerIndex, [
      'hdd_serial_number',
      'hdd serial',
      'storage serial 1',
    ]),
    secondary_hdd_model: getCell(columns, headerIndex, [
      'secondary_hdd_model',
      'secondary hdd model',
      'storage type 2',
    ]),
    secondary_hdd_serial_number: getCell(columns, headerIndex, [
      'secondary_hdd_serial_number',
      'secondary hdd serial',
      'storage serial 2',
    ]),
    ...mapTestResultFields(columns, headerIndex),
    next_step: getCell(columns, headerIndex, ['next_step', 'next step']),
  };
}

/**
 * Parse CSV text into normalized summary rows. Throws on empty/unknown format.
 */
export function parseSummaryCsvImport(text: string, fallbackOrderId: string): SummaryCsvImportResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');

  if (lines.length < 2) {
    throw new Error('CSV is empty. Use the ERP template or an Aiken export (save as CSV).');
  }

  const headerCells = parseCsvLine(lines[0]);
  const headerIndex = buildHeaderIndex(headerCells);
  const format = detectSummaryCsvFormat(headerIndex);

  if (!format) {
    throw new Error(
      'Unrecognized CSV headers. Use the ERP inventory template (inventory_type, …) or an Aiken report export (AssetTag, ProductType, …).',
    );
  }

  const rows: SummaryCsvImportRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const columns = parseCsvLine(lines[i]);
    if (columns.every((c) => c.trim() === '')) continue;
    const mapped =
      format === 'aiken'
        ? mapAikenRow(columns, headerIndex, fallbackOrderId)
        : mapErpRow(columns, headerIndex, fallbackOrderId);
    if (mapped) rows.push(mapped);
  }

  if (rows.length === 0) {
    throw new Error('No valid inventory rows found in CSV.');
  }

  validateCsvImportOrderIds(rows, fallbackOrderId);

  return { format, rows };
}

/** Base order id prefix for a summary line (e.g. HB058041-3 → HB058041). */
/**
 * Stable order_id for CSV import rows. Bare source IDs and suffix-only values (-1, 2)
 * become HBxxxx-N so multiple lines do not collapse to one row on import.
 */
export function resolveImportOrderId(
  rawOrderId: string,
  inventoryNumber: string,
  sourceOrderId: string,
): string {
  const src = String(sourceOrderId ?? '').trim();
  const invNum = String(inventoryNumber ?? '').trim();
  let orderId = String(rawOrderId ?? '').trim();

  if (!orderId && invNum && /^\d+$/.test(invNum) && src) {
    return `${src}-${invNum}`;
  }
  if (!orderId) {
    return src;
  }

  if (src) {
    const orderLower = orderId.toLowerCase();
    const srcLower = src.toLowerCase();
    if (orderLower === srcLower && invNum && /^\d+$/.test(invNum)) {
      return `${src}-${invNum}`;
    }
    if (/^-?\d+$/.test(orderId)) {
      const suffix = orderId.replace(/\D/g, '');
      if (suffix) {
        return `${src}-${suffix}`;
      }
    }
  }

  return orderId;
}

export function extractSummaryOrderIdPrefix(orderId: string, sourceOrderId: string): string {
  const raw = String(orderId ?? '').trim();
  const src = String(sourceOrderId ?? '').trim();
  if (!raw) return src;
  const dash = raw.indexOf('-');
  if (dash >= 0) {
    return raw.slice(0, dash);
  }
  if (src) {
    if (raw.toLowerCase() === src.toLowerCase()) {
      return src;
    }
    if (raw.toLowerCase().startsWith(src.toLowerCase())) {
      return src;
    }
  }
  return raw;
}

export function csvImportOrderIdMatchesSource(orderId: string, sourceOrderId: string): boolean {
  const src = String(sourceOrderId ?? '').trim();
  if (!src) return true;
  const id = String(orderId ?? '').trim();
  if (!id) return true;
  const prefix = extractSummaryOrderIdPrefix(id, src);
  return prefix.toLowerCase() === src.toLowerCase();
}

export function collectCsvImportOrderIdMismatches(
  rows: SummaryCsvImportRow[],
  sourceOrderId: string,
): string[] {
  const src = String(sourceOrderId ?? '').trim();
  if (!src) return [];
  const mismatches: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const id = String(row.order_id ?? '').trim();
    if (!id || csvImportOrderIdMatchesSource(id, src)) continue;
    const key = id.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      mismatches.push(id);
    }
  }
  return mismatches;
}

export function validateCsvImportOrderIds(rows: SummaryCsvImportRow[], sourceOrderId: string): void {
  const expected = String(sourceOrderId ?? '').trim();
  if (!expected) return;
  const mismatches = collectCsvImportOrderIdMismatches(rows, expected);
  if (mismatches.length === 0) return;
  const preview = mismatches.slice(0, 8).join(', ');
  const suffix = mismatches.length > 8 ? ` (+${mismatches.length - 8} more)` : '';
  throw new Error(
    `CSV order ID(s) do not match this order (${expected}): ${preview}${suffix}. Use order IDs for ${expected} or open the correct order.`,
  );
}

export type SummaryCsvDeviceGroup = {
  inventory_type: string;
  summaries: SummaryCsvImportRow[];
};

/** Group import rows by inventory type (one device entry per type). */
export function groupSummaryCsvRows(rows: SummaryCsvImportRow[]): SummaryCsvDeviceGroup[] {
  const grouped = new Map<string, SummaryCsvImportRow[]>();
  for (const row of rows) {
    const key = row.inventory_type.toLowerCase();
    const list = grouped.get(key);
    if (list) {
      list.push(row);
    } else {
      grouped.set(key, [row]);
    }
  }
  return Array.from(grouped.values()).map((summaries) => ({
    inventory_type: summaries[0]?.inventory_type ?? '',
    summaries,
  }));
}
