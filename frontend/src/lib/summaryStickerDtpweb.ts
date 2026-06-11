import {
  DTPWeb,
  LPA_AutoReturnMode,
  LPA_FontStyle,
  LPA_GapType,
  LPA_ItemAlignment,
  LPA_ParamID,
  LPA_PrintActions,
  LPA_Result,
  type LPA_DeviceInfo,
} from 'dtpweb';

/** LabelIT "Basic QR" single-line label (48 × 24 mm). */
export const LABEL_WIDTH_MM = 48;
export const LABEL_HEIGHT_MM = 24;
const LABEL_GAP_LENGTH_MM = 3;

const LABEL_PRINTER_RE =
  /netum|detong|de[\s-]?tong|label|dp[\s-]?23|ylf23|thermal|barcode|sticker|qr|zebra|gprinter|xprinter|weida|wei da/i;

/** Shown when the browser cannot reach the local DTPWeb bridge (dtpweb.exe on this PC). */
export const DP23_STICKER_SETUP_MESSAGE =
  'The DP23 may be connected, but the browser could not reach the DTPWeb print assistant on this PC.\n\n' +
  'ERP prints through dtpweb.exe (local software), not through USB/Bluetooth directly.\n\n' +
  '1. Install DP23-PrnInst if missing (dtpweb.exe under C:\\Program Files (x86)\\DeTong\\DP23).\n' +
  '2. Start the DeTong / DTPWeb print assistant (check the Windows system tray).\n' +
  '3. Connect the DP23 by USB or Bluetooth and turn it on.\n' +
  '4. Load 48×24 mm gap labels and set the DP23 as the Windows default printer.\n' +
  '5. Hard-refresh ERP and click Print Sticker again.\n\n' +
  'If it still fails, open DevTools (F12) → Console and run: erpDtpPrinterCheck()';

export type DtpWebPrintResult = {
  ok: boolean;
  printed: number;
  error?: string;
};

export type DtpWebPrinterDiagnostic = {
  assistantAvailable: boolean;
  defaultPrinter: string | null;
  printers: Array<{
    name: string;
    type?: number;
    isOnline?: boolean;
    ip?: string;
    source: string;
  }>;
  selectedPrinter: string | null;
  error?: string;
};

declare global {
  interface Window {
    erpDtpPrinterCheck?: () => Promise<DtpWebPrinterDiagnostic>;
    erpDtpPrintTestLabel?: (orderId?: string) => Promise<DtpWebPrintResult>;
  }
}

export function getDtpWebApi(https = true): DTPWeb {
  return DTPWeb.getInstance({ https });
}

function probeDtpWebAssistantMode(https: boolean, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(false), timeoutMs);
    try {
      DTPWeb.checkServer({
        https,
        recheck: true,
        timeout: timeoutMs,
        callback: (resp) => {
          window.clearTimeout(timer);
          resolve(resp?.statusCode === LPA_Result.OK);
        },
      });
    } catch {
      window.clearTimeout(timer);
      resolve(false);
    }
  });
}

export function probeDtpWebAssistant(timeoutMs = 8000): Promise<boolean> {
  return probeDtpWebAssistantMode(true, timeoutMs).then((ok) => ok || probeDtpWebAssistantMode(false, timeoutMs));
}

/** Prefer HTTPS DTPWeb; fall back to HTTP (some DP23 driver installs). */
export async function resolveWorkingDtpWebApi(timeoutMs = 5000): Promise<DTPWeb | null> {
  if (await probeDtpWebAssistantMode(true, timeoutMs)) {
    return getDtpWebApi(true);
  }
  if (await probeDtpWebAssistantMode(false, timeoutMs)) {
    return getDtpWebApi(false);
  }
  return null;
}

function printerLabel(device: LPA_DeviceInfo): string {
  return String(device.name ?? device.printerName ?? device.deviceName ?? '').trim();
}

type PrinterCandidate = {
  printer: LPA_DeviceInfo;
  source: string;
};

function candidate(printer: LPA_DeviceInfo, source: string): PrinterCandidate {
  return { printer, source };
}

function candidates(printers: LPA_DeviceInfo[], source: string): PrinterCandidate[] {
  return printers.map((printer) => candidate(printer, source));
}

function uniquePrinterCandidates(candidatesList: PrinterCandidate[]): PrinterCandidate[] {
  const seen = new Set<string>();
  return candidatesList.filter(({ printer }) => {
    const label = printerLabel(printer);
    const key = `${label}|${printer.ip ?? ''}|${printer.httpPort ?? ''}|${printer.type ?? ''}`;
    if (!label || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getDeviceCacheList(api: DTPWeb): LPA_DeviceInfo[] {
  try {
    return api.getDeviceCacheList?.() ?? [];
  } catch {
    return [];
  }
}

function getDefaultPrinterDevice(api: DTPWeb): LPA_DeviceInfo | null {
  try {
    const printerName = api.getDefaultPrinter()?.printerName?.trim();
    return printerName ? { name: printerName, printerName } : null;
  } catch {
    return null;
  }
}

function discoverPrinters(api: DTPWeb): void {
  try {
    api.discoveryPrinters();
  } catch {
    // Discovery is best-effort; cached/local devices may still be available.
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getPrintersAsync(api: DTPWeb, options: Parameters<DTPWeb['getPrinters']>[0]): Promise<LPA_DeviceInfo[]> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (printers: LPA_DeviceInfo[]) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(Array.isArray(printers) ? printers : []);
    };
    const timer = window.setTimeout(() => finish([]), 8000);

    try {
      const immediate = api.getPrinters(
        options,
        (devices) => {
          finish(devices);
        },
      );
      if (Array.isArray(immediate) && immediate.length > 0) {
        finish(immediate);
      }
    } catch {
      finish([]);
    }
  });
}

function requestPrinters(api: DTPWeb, options: Parameters<DTPWeb['requestPrinters']>[0]): LPA_DeviceInfo[] {
  try {
    const response = api.requestPrinters(options);
    return Array.isArray(response?.resultInfo) ? response.resultInfo : [];
  } catch {
    return [];
  }
}

async function getAvailablePrinterCandidates(api: DTPWeb): Promise<PrinterCandidate[]> {
  const defaultPrinter = getDefaultPrinterDevice(api);
  const cachedBeforeDiscovery = getDeviceCacheList(api);
  const requestedLocalPrinters = requestPrinters(api, {
    onlyLocal: true,
    onlyOnline: false,
    onlySupported: false,
    withBluetooth: true,
  });
  const requestedAllPrinters = requestPrinters(api, {
    onlyLocal: false,
    onlyOnline: false,
    onlySupported: false,
    withBluetooth: true,
    refreshInfo: true,
  });
  const localPrinters = await getPrintersAsync(api, {
    onlyLocal: true,
    onlyOnline: false,
    onlySupported: false,
    withBluetooth: true,
  });
  const allKnownPrinters = await getPrintersAsync(api, {
    onlyLocal: false,
    onlyOnline: false,
    onlySupported: false,
    withBluetooth: true,
  });

  discoverPrinters(api);
  await delay(2200);

  const discoveredPrinters = await getPrintersAsync(api, {
    onlyLocal: false,
    onlyOnline: false,
    onlySupported: false,
    refreshInfo: true,
    withBluetooth: true,
  });
  const cachedAfterDiscovery = getDeviceCacheList(api);

  return uniquePrinterCandidates([
    ...candidates(requestedLocalPrinters, 'requestPrinters:local'),
    ...candidates(requestedAllPrinters, 'requestPrinters:all'),
    ...candidates(localPrinters, 'getPrinters:local'),
    ...candidates(allKnownPrinters, 'getPrinters:all'),
    ...candidates(discoveredPrinters, 'getPrinters:discovered'),
    ...candidates(cachedBeforeDiscovery, 'cache:beforeDiscovery'),
    ...candidates(cachedAfterDiscovery, 'cache:afterDiscovery'),
    ...(defaultPrinter ? [candidate(defaultPrinter, 'windows:defaultPrinter')] : []),
  ]);
}

function diagnosticPrinter(candidateEntry: PrinterCandidate): DtpWebPrinterDiagnostic['printers'][number] {
  const { printer, source } = candidateEntry;
  return {
    name: printerLabel(printer),
    type: printer.type,
    isOnline: printer.isOnline,
    ip: printer.ip,
    source,
  };
}

function logPrinterDiagnostic(diagnostic: DtpWebPrinterDiagnostic): void {
  try {
    console.groupCollapsed('[ERP DTPWeb] printer discovery');
    console.info('Assistant available:', diagnostic.assistantAvailable);
    console.info('Windows default printer:', diagnostic.defaultPrinter ?? '(none)');
    console.info('Selected printer:', diagnostic.selectedPrinter ?? '(none)');
    if (diagnostic.error) {
      console.warn('Error:', diagnostic.error);
    }
    console.table(diagnostic.printers);
    console.groupEnd();
  } catch {
    // Console diagnostics are best-effort only.
  }
}

function registerSupportedPrinters(api: DTPWeb, printers: LPA_DeviceInfo[]): void {
  const names = printers.map(printerLabel).filter(Boolean);
  if (names.length === 0) return;
  try {
    api.setSupportedPrinters(names.join(','));
  } catch {
    // Non-fatal — supported list is best-effort for third-party drivers (Netum, etc.).
  }
}

function pickLabelPrinter(api: DTPWeb, printers: LPA_DeviceInfo[]): LPA_DeviceInfo | null {
  if (printers.length === 0) return null;

  const defaultName = api.getDefaultPrinter()?.printerName?.trim();
  if (defaultName) {
    const match = printers.find((p) => printerLabel(p) === defaultName);
    if (match) return match;
  }

  const online = printers.filter((p) => p.isOnline !== false);
  const pool = online.length > 0 ? online : printers;
  const labelLike = pool.find((p) => LABEL_PRINTER_RE.test(printerLabel(p)));
  return labelLike ?? pool[0] ?? null;
}

function openPrinterAsync(api: DTPWeb, printer: LPA_DeviceInfo): Promise<boolean> {
  return new Promise((resolve) => {
    const name = printerLabel(printer);
    if (!name) {
      resolve(false);
      return;
    }
    let settled = false;
    const finish = (success: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(success);
    };
    const timer = window.setTimeout(() => finish(false), 8000);

    try {
      const accepted = api.openPrinter({
        ...printer,
        name,
        printerName: name,
        async: true,
        callback: (success: boolean) => finish(Boolean(success)),
      });
      if (accepted === false) {
        finish(false);
      }
    } catch {
      finish(false);
    }
  });
}

function applyGapLabelSettings(api: DTPWeb): void {
  try {
    api.setGapType(LPA_GapType.Gap);
  } catch {
    // Non-fatal; the JSON job payload also carries the gap-paper setting.
  }
  try {
    api.setParam({ id: LPA_ParamID.GapType, value: LPA_GapType.Gap });
  } catch {
    // Non-fatal; some Windows drivers only allow this setting during print commit.
  }
  try {
    api.setParam({ id: LPA_ParamID.ImageAlignment, value: LPA_ItemAlignment.Stretch });
  } catch {
    // Non-fatal; individual image items also set stretch alignment.
  }
}

function printerInfo(printer: LPA_DeviceInfo): LPA_DeviceInfo {
  const name = printerLabel(printer);
  return {
    ...printer,
    name,
    printerName: name,
  };
}

function labelJobInfo() {
  return {
    jobWidth: LABEL_WIDTH_MM,
    jobHeight: LABEL_HEIGHT_MM,
    orientation: 0,
    grayThreshold: 192,
    horizontalOffset: 0,
    verticalOffset: 0,
    leftMargin: 0,
    topMargin: 0,
    rightMargin: 0,
    bottomMargin: 0,
    gapType: LPA_GapType.Gap,
    gapLength: LABEL_GAP_LENGTH_MM,
    copies: 1,
    autoPage: false,
  };
}

function printJsonLabelViaDtpWeb(
  api: DTPWeb,
  printer: LPA_DeviceInfo,
  jobPage: Array<Record<string, unknown>>,
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (success: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(success);
    };
    const timer = window.setTimeout(() => finish(false), 60_000);

    try {
      const response = api.print({
        action: LPA_PrintActions.Print,
        async: true,
        timeout: 60_000,
        printerInfo: printerInfo(printer),
        jobInfo: labelJobInfo(),
        jobPages: [jobPage as never],
        callback: (result) => {
          finish(result?.statusCode === LPA_Result.OK);
        },
      });

      if (response?.statusCode === LPA_Result.OK) {
        finish(true);
      } else if (response && response.statusCode !== LPA_Result.WAIT_FOR_ASYNC) {
        finish(false);
      }
    } catch {
      finish(false);
    }
  });
}

/** Exact LabelIT `printBasicQrLabel` layout for one order ID. */
async function printBasicQrLabelLabelIt(
  api: DTPWeb,
  printer: LPA_DeviceInfo,
  orderId: string,
): Promise<boolean> {
  const opened = await openPrinterAsync(api, printer);
  if (!opened) return false;
  applyGapLabelSettings(api);
  try {
    return await printJsonLabelViaDtpWeb(api, printer, [
      {
        type: 'qrcode',
        text: orderId,
        x: 15,
        y: 2,
        width: 12,
        height: 12,
      },
      {
        type: 'text',
        text: orderId,
        x: 0,
        y: 15,
        width: LABEL_WIDTH_MM,
        height: 5,
        fontName: 'Arial',
        fontStyle: LPA_FontStyle.Bold,
        fontHeight: api.pound2Mm(18),
        autoReturn: LPA_AutoReturnMode.None,
        horizontalAlignment: LPA_ItemAlignment.Center,
        verticalAlignment: LPA_ItemAlignment.Start,
      },
    ]);
  } finally {
    try {
      api.closePrinter();
    } catch {
      // ignore
    }
  }
}

export async function printBitmapViaDtpWeb(
  api: DTPWeb,
  printer: LPA_DeviceInfo,
  bitmapDataUrl: string,
): Promise<boolean> {
  const opened = await openPrinterAsync(api, printer);
  if (!opened) return false;
  applyGapLabelSettings(api);

  try {
    return await printJsonLabelViaDtpWeb(api, printer, [
      {
        type: 'image',
        imageFile: bitmapDataUrl,
        x: 0,
        y: 0,
        width: LABEL_WIDTH_MM,
        height: LABEL_HEIGHT_MM,
        imageAlignment: LPA_ItemAlignment.Stretch,
        threshold: 192,
      },
    ]);
  } finally {
    try {
      api.closePrinter();
    } catch {
      // ignore
    }
  }
}

export async function resolveLabelPrinter(
  api: DTPWeb,
  options?: { assistantVerified?: boolean },
): Promise<{ printer: LPA_DeviceInfo | null; error?: string }> {
  const { diagnostic, printerCandidates } = await buildDtpWebPrinterDiagnostic(api, {
    assistantAvailable: options?.assistantVerified,
  });
  logPrinterDiagnostic(diagnostic);

  const printers = printerCandidates.map(({ printer }) => printer);
  if (printers.length === 0) {
    return {
      printer: null,
      error: diagnostic.error ?? (diagnostic.assistantAvailable ? 'no_printer_found' : 'dtpweb_unavailable'),
    };
  }

  registerSupportedPrinters(api, printers);
  const printer = pickLabelPrinter(api, printers);
  if (!printer) {
    return { printer: null, error: 'no_printer_found' };
  }

  return { printer };
}

async function buildDtpWebPrinterDiagnostic(
  api = getDtpWebApi(),
  options?: { assistantAvailable?: boolean },
): Promise<{ diagnostic: DtpWebPrinterDiagnostic; printerCandidates: PrinterCandidate[] }> {
  const assistantAvailable =
    options?.assistantAvailable ?? (await probeDtpWebAssistant(8000));
  const defaultPrinter = getDefaultPrinterDevice(api);
  const printerCandidates = assistantAvailable ? await getAvailablePrinterCandidates(api) : [];
  const printers = printerCandidates.map(diagnosticPrinter);
  const availablePrinters = printerCandidates.map(({ printer }) => printer);
  const selectedPrinter = pickLabelPrinter(api, availablePrinters);
  const diagnostic: DtpWebPrinterDiagnostic = {
    assistantAvailable,
    defaultPrinter: defaultPrinter ? printerLabel(defaultPrinter) : null,
    printers,
    selectedPrinter: selectedPrinter ? printerLabel(selectedPrinter) : null,
    error: !assistantAvailable ? 'dtpweb_unavailable' : printers.length === 0 ? 'no_printer_found' : undefined,
  };

  return { diagnostic, printerCandidates };
}

export async function getDtpWebPrinterDiagnostic(api?: DTPWeb): Promise<DtpWebPrinterDiagnostic> {
  const resolvedApi = api ?? (await resolveWorkingDtpWebApi()) ?? getDtpWebApi();
  return (await buildDtpWebPrinterDiagnostic(resolvedApi)).diagnostic;
}

if (typeof window !== 'undefined') {
  window.erpDtpPrinterCheck = async () => {
    const diagnostic = await getDtpWebPrinterDiagnostic();
    logPrinterDiagnostic(diagnostic);
    return diagnostic;
  };
  window.erpDtpPrintTestLabel = async (orderId = 'ERP-TEST') => {
    const api = (await resolveWorkingDtpWebApi()) ?? getDtpWebApi();
    return printOrderIdsViaDtpWeb(api, [orderId]);
  };
}

export async function printOrderIdsViaDtpWeb(
  api: DTPWeb,
  orderIds: string[],
  options?: { assistantVerified?: boolean },
): Promise<DtpWebPrintResult> {
  if (orderIds.length === 0) {
    return { ok: false, printed: 0, error: 'no_order_ids' };
  }

  const resolved = await resolveLabelPrinter(api, options);
  if (!resolved.printer) {
    return { ok: false, printed: 0, error: resolved.error ?? 'no_printer_found' };
  }
  const printer = resolved.printer;

  let printed = 0;
  for (const orderId of orderIds) {
    const ok = await printBasicQrLabelLabelIt(api, printer, orderId);
    if (!ok) {
      return { ok: false, printed, error: `label_failed:${orderId}` };
    }
    printed += 1;
  }

  try {
    api.closePrinter();
  } catch {
    // ignore
  }

  return { ok: true, printed };
}
