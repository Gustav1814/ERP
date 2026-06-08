import {
  DTPWeb,
  LPA_AutoReturnMode,
  LPA_FontStyle,
  LPA_ItemAlignment,
  LPA_Result,
  type PrintJobResults,
} from 'dtpweb';

/** LabelIT "Basic QR" single-line label (48 × 24 mm). */
const LABEL_WIDTH_MM = 48;
const LABEL_HEIGHT_MM = 24;
const QR_WIDTH_MM = 18;
const QR_HEIGHT_MM = 12;
const QR_X_MM = (LABEL_WIDTH_MM - QR_WIDTH_MM) / 2;

export type DtpWebPrintResult = {
  ok: boolean;
  printed: number;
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

function openPrinterAsync(api: DTPWeb): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      api.openPrinter((success: boolean) => resolve(Boolean(success)));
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

/** Match LabelIT printBasicQrLabel (single order ID). */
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
    y: 2,
    width: QR_WIDTH_MM,
    height: QR_HEIGHT_MM,
    horizontalAlignment: LPA_ItemAlignment.Center,
    verticalAlignment: LPA_ItemAlignment.Center,
  });

  api.drawText({
    text: orderId,
    fontStyle: LPA_FontStyle.Bold,
    fontName: 'Arial',
    width: LABEL_WIDTH_MM,
    y: 15,
    x: 0,
    autoReturn: LPA_AutoReturnMode.None,
    fontHeight: api.pound2Mm(18),
    horizontalAlignment: LPA_ItemAlignment.Center,
  });

  return true;
}

/** Print summary stickers via DTPWeb print assistant (Netum / DP23 native path). */
export async function printOrderIdsViaDtpWeb(orderIds: string[]): Promise<DtpWebPrintResult> {
  if (orderIds.length === 0) {
    return { ok: false, printed: 0, error: 'no_order_ids' };
  }

  const api = await getDtpWebApi();
  if (!api) {
    return { ok: false, printed: 0, error: 'dtpweb_unavailable' };
  }

  const opened = await openPrinterAsync(api);
  if (!opened) {
    return { ok: false, printed: 0, error: 'printer_open_failed' };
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
