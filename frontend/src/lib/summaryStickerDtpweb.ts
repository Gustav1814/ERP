import {
  DTPWeb,
  LPA_FontStyle,
  LPA_ItemAlignment,
  LPA_Result,
  type LPA_DeviceInfo,
  type PrintJobResults,
} from 'dtpweb';

/** LabelIT "Basic QR" single-line label (48 × 24 mm). */
const LABEL_WIDTH_MM = 48;
const LABEL_HEIGHT_MM = 24;
/** QR is square — only width is honoured by the SDK (height follows width). */
const QR_SIZE_MM = 16;
const QR_X_MM = (LABEL_WIDTH_MM - QR_SIZE_MM) / 2;
const QR_Y_MM = 1.5;
const TEXT_Y_MM = QR_Y_MM + QR_SIZE_MM + 0.5;
const TEXT_FONT_MM = 4;

export type DtpWebPrintResult = {
  ok: boolean;
  printed: number;
  /** Stable reason code; `dtpweb_unavailable` means the assistant is not installed. */
  error?: string;
};

export async function getDtpWebApi(): Promise<DTPWeb | null> {
  return new Promise((resolve) => {
    try {
      DTPWeb.checkServer((resp, api) => {
        if (resp?.statusCode === LPA_Result.OK && api) {
          resolve(api);
        } else {
          resolve(null);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

function getPrintersAsync(api: DTPWeb): Promise<LPA_DeviceInfo[]> {
  return new Promise((resolve) => {
    try {
      // Include non-DothanTech printers (Netum / DP23) and offline-but-installed ones.
      const list = api.getPrinters(
        { onlyLocal: true, onlyOnline: false, onlySupported: false },
        (devices) => resolve(Array.isArray(devices) ? devices : []),
      );
      // Some builds also return synchronously; resolve immediately if populated.
      if (Array.isArray(list) && list.length > 0) {
        resolve(list);
      }
    } catch {
      resolve([]);
    }
  });
}

function pickLabelPrinter(printers: LPA_DeviceInfo[]): LPA_DeviceInfo | null {
  if (printers.length === 0) return null;
  const named = printers.filter((p) => (p.name ?? p.printerName ?? '').trim() !== '');
  const pool = named.length > 0 ? named : printers;
  const online = pool.filter((p) => p.isOnline !== false);
  const candidates = online.length > 0 ? online : pool;
  const labelLike = candidates.find((p) => {
    const name = `${p.name ?? ''} ${p.printerName ?? ''} ${p.deviceName ?? ''} ${p.deviceFactory ?? ''}`.toLowerCase();
    return /netum|label|dp[\s-]?23|thermal|barcode|sticker|qr|zebra|gprinter|xprinter/.test(name);
  });
  return labelLike ?? candidates[0] ?? null;
}

function openPrinterByName(api: DTPWeb, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      api.openPrinter(name, (success: boolean) => resolve(Boolean(success)));
    } catch {
      resolve(false);
    }
  });
}

function commitJobAsync(api: DTPWeb): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      api.commitJob((result: PrintJobResults | undefined) => {
        resolve(Boolean(result));
      });
    } catch {
      resolve(false);
    }
  });
}

/** Match LabelIT "Basic QR" layout: centred square QR with the order ID beneath it. */
function drawBasicQrLabel(api: DTPWeb, orderId: string): boolean {
  const started = api.startJob({
    width: LABEL_WIDTH_MM,
    height: LABEL_HEIGHT_MM,
    margin: 0,
  });
  if (!started) return false;

  api.draw2DQRCode({
    text: orderId,
    x: QR_X_MM,
    y: QR_Y_MM,
    width: QR_SIZE_MM,
    horizontalAlignment: LPA_ItemAlignment.Center,
  });

  api.drawText({
    text: orderId,
    x: 0,
    y: TEXT_Y_MM,
    width: LABEL_WIDTH_MM,
    fontName: 'Arial',
    fontStyle: LPA_FontStyle.Bold,
    fontHeight: TEXT_FONT_MM,
    horizontalAlignment: LPA_ItemAlignment.Center,
  });

  return true;
}

/** Print summary stickers via the DTPWeb print assistant (LabelIT / Netum native path). */
export async function printOrderIdsViaDtpWeb(orderIds: string[]): Promise<DtpWebPrintResult> {
  if (orderIds.length === 0) {
    return { ok: false, printed: 0, error: 'no_order_ids' };
  }

  const api = await getDtpWebApi();
  if (!api) {
    return { ok: false, printed: 0, error: 'dtpweb_unavailable' };
  }

  const printers = await getPrintersAsync(api);
  const printer = pickLabelPrinter(printers);
  const printerName = (printer?.name ?? printer?.printerName ?? '').trim();
  if (!printerName) {
    return { ok: false, printed: 0, error: 'no_printer_found' };
  }

  const opened = await openPrinterByName(api, printerName);
  if (!opened) {
    return { ok: false, printed: 0, error: `printer_open_failed:${printerName}` };
  }

  let printed = 0;
  try {
    for (const orderId of orderIds) {
      if (!drawBasicQrLabel(api, orderId)) {
        return { ok: false, printed, error: `start_job_failed:${orderId}` };
      }
      const committed = await commitJobAsync(api);
      if (!committed) {
        return { ok: false, printed, error: `commit_failed:${orderId}` };
      }
      printed += 1;
    }
    return { ok: true, printed };
  } finally {
    try {
      api.closePrinter();
    } catch {
      // ignore close errors
    }
  }
}
