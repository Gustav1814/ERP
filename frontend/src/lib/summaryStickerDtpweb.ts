import {
  DTPWeb,
  LPA_AutoReturnMode,
  LPA_FontStyle,
  LPA_ItemAlignment,
  LPA_Result,
  type LPA_DeviceInfo,
} from 'dtpweb';

/** LabelIT "Basic QR" single-line label (48 × 24 mm). */
export const LABEL_WIDTH_MM = 48;
export const LABEL_HEIGHT_MM = 24;

const LABEL_PRINTER_RE =
  /netum|label|dp[\s-]?23|thermal|barcode|sticker|qr|zebra|gprinter|xprinter|weida|wei da/i;

export type DtpWebPrintResult = {
  ok: boolean;
  printed: number;
  error?: string;
};

export function getDtpWebApi(): DTPWeb {
  return DTPWeb.getInstance();
}

export function probeDtpWebAssistant(timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(false), timeoutMs);
    try {
      DTPWeb.checkServer((resp) => {
        window.clearTimeout(timer);
        resolve(resp?.statusCode === LPA_Result.OK);
      });
    } catch {
      window.clearTimeout(timer);
      resolve(false);
    }
  });
}

function printerLabel(device: LPA_DeviceInfo): string {
  return String(device.name ?? device.printerName ?? device.deviceName ?? '').trim();
}

function getPrintersAsync(api: DTPWeb): Promise<LPA_DeviceInfo[]> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve([]), 8000);
    try {
      api.getPrinters(
        { onlyLocal: true, onlyOnline: false, onlySupported: false },
        (devices) => {
          window.clearTimeout(timer);
          resolve(Array.isArray(devices) ? devices : []);
        },
      );
    } catch {
      window.clearTimeout(timer);
      resolve([]);
    }
  });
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
    try {
      api.openPrinter({
        ...printer,
        name,
        printerName: name,
        async: true,
        callback: (success: boolean) => resolve(Boolean(success)),
      });
    } catch {
      resolve(false);
    }
  });
}

function commitJobAsync(api: DTPWeb): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      api.commitJob((result) => {
        resolve(result != null);
      });
    } catch {
      resolve(false);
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

  const started = api.startJob({
    width: LABEL_WIDTH_MM,
    height: LABEL_HEIGHT_MM,
    margin: 0,
    printer,
    printerName: printerLabel(printer),
  });
  if (!started) return false;

  api.draw2DQRCode({
    text: orderId,
    width: LABEL_WIDTH_MM,
    height: 12,
    y: 2,
    x: 15,
  });

  api.drawText({
    text: orderId,
    fontStyle: LPA_FontStyle.Bold,
    width: LABEL_WIDTH_MM,
    y: 15,
    x: 0,
    autoReturn: LPA_AutoReturnMode.None,
    fontName: 'Arial',
    height: api.pound2Mm(18),
    horizontalAlignment: LPA_ItemAlignment.Center,
  });

  return commitJobAsync(api);
}

export async function printBitmapViaDtpWeb(
  api: DTPWeb,
  printer: LPA_DeviceInfo,
  bitmapDataUrl: string,
): Promise<boolean> {
  const opened = await openPrinterAsync(api, printer);
  if (!opened) return false;

  try {
    return api.printImage({
      data: bitmapDataUrl,
      printerName: printerLabel(printer),
      printWidth: LABEL_WIDTH_MM,
      printHeight: LABEL_HEIGHT_MM,
      threshold: 192,
    });
  } catch {
    return false;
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
): Promise<{ printer: LPA_DeviceInfo | null; error?: string }> {
  const printers = await getPrintersAsync(api);
  if (printers.length === 0) {
    const assistantUp = await probeDtpWebAssistant();
    return {
      printer: null,
      error: assistantUp ? 'no_printer_found' : 'dtpweb_unavailable',
    };
  }

  registerSupportedPrinters(api, printers);
  const printer = pickLabelPrinter(api, printers);
  if (!printer) {
    return { printer: null, error: 'no_printer_found' };
  }

  return { printer };
}

export async function printOrderIdsViaDtpWeb(
  api: DTPWeb,
  orderIds: string[],
): Promise<DtpWebPrintResult> {
  if (orderIds.length === 0) {
    return { ok: false, printed: 0, error: 'no_order_ids' };
  }

  const resolved = await resolveLabelPrinter(api);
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
