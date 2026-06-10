import QRCode from 'qrcode';
import {
  DP23_STICKER_SETUP_MESSAGE,
  getDtpWebApi,
  printBitmapViaDtpWeb,
  printOrderIdsViaDtpWeb,
  resolveLabelPrinter,
  resolveWorkingDtpWebApi,
} from '@/src/lib/summaryStickerDtpweb';

/**
 * Physical label size — LabelIT "Basic QR" / DP23 48×24 mm gap labels.
 * One rendered bitmap = one label feed through DTPWeb.
 */
export const SUMMARY_STICKER_WIDTH_MM = 48;
export const SUMMARY_STICKER_HEIGHT_MM = 24;

/** Typical thermal label resolution (203 dpi). */
const LABEL_DPI = 203;

function mmToPx(mm: number): number {
  return Math.round((mm / 25.4) * LABEL_DPI);
}

const STICKER_WIDTH_PX = mmToPx(SUMMARY_STICKER_WIDTH_MM);
const STICKER_HEIGHT_PX = mmToPx(SUMMARY_STICKER_HEIGHT_MM);
/** Matches LabelIT `printBasicQrLabel` QR box (12×12 mm at x=15, y=2). */
const QR_SIZE_PX = mmToPx(12);

export function collectSummaryStickerOrderIds(
  deviceEntries: Array<{ summaries: Array<{ order_id: string }> }>,
  simpleSummaryRows: Array<{ order_number: string }>,
): string[] {
  const raw =
    simpleSummaryRows.length > 0
      ? simpleSummaryRows.map((row) => String(row.order_number ?? '').trim())
      : deviceEntries.flatMap((entry) =>
          entry.summaries.map((summary) => String(summary.order_id ?? '').trim()),
        );
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const id of raw) {
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(id);
  }
  return ids;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('QR image failed to load'));
    img.src = src;
  });
}

/** DTPWeb bitmap payload (48 × 24 mm). */
export async function renderStickerBitmap(orderId: string): Promise<string> {
  const qrDataUrl = await QRCode.toDataURL(orderId, {
    errorCorrectionLevel: 'M',
    margin: 0,
    width: QR_SIZE_PX,
    color: { dark: '#000000', light: '#ffffff' },
  });
  const qrImg = await loadImage(qrDataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = STICKER_WIDTH_PX;
  canvas.height = STICKER_HEIGHT_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is not available for sticker printing.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, STICKER_WIDTH_PX, STICKER_HEIGHT_PX);

  const qrX = mmToPx(15);
  const qrY = mmToPx(2);
  ctx.drawImage(qrImg, qrX, qrY, QR_SIZE_PX, QR_SIZE_PX);

  const textY = mmToPx(15);
  const maxTextWidth = STICKER_WIDTH_PX - mmToPx(2);
  let fontSize = mmToPx(2.4);
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const setFont = (size: number) => {
    ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  };

  setFont(fontSize);
  while (fontSize > 7 && ctx.measureText(orderId).width > maxTextWidth) {
    fontSize -= 1;
    setFont(fontSize);
  }

  ctx.fillText(orderId, STICKER_WIDTH_PX / 2, textY, maxTextWidth);

  return canvas.toDataURL('image/png');
}

/** Browser print preview when DP23 / DTPWeb is unavailable (layout test only). */
export async function printSummaryStickersViaBrowser(orderIds: string[]): Promise<void> {
  const bitmaps = await Promise.all(orderIds.map((id) => renderStickerBitmap(id)));
  const w = SUMMARY_STICKER_WIDTH_MM;
  const h = SUMMARY_STICKER_HEIGHT_MM;
  const pages = bitmaps
    .map(
      (src) =>
        `<section class="label-page"><img src="${src}" alt="" width="${STICKER_WIDTH_PX}" height="${STICKER_HEIGHT_PX}" /></section>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>ERP stickers</title>
<style>
  @page { size: ${w}mm ${h}mm; margin: 0; }
  html, body { margin: 0; padding: 0; }
  .label-page {
    width: ${w}mm;
    height: ${h}mm;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .label-page:last-child { page-break-after: auto; break-after: auto; }
  img { display: block; width: ${w}mm; height: ${h}mm; }
</style></head><body>${pages}</body></html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    throw new Error('Unable to open print preview.');
  }

  doc.open();
  doc.write(html);
  doc.close();

  await new Promise<void>((resolve) => {
    const done = () => resolve();
    iframe.onload = done;
    window.setTimeout(done, 400);
  });

  win.focus();
  win.print();
  window.setTimeout(() => iframe.remove(), 60_000);
}

function stickerDtpErrorMessage(
  result: { printed: number; error?: string },
  total: number,
): string {
  const reason = result.error ?? 'unknown error';
  if (result.printed > 0) {
    return `Printed ${result.printed} of ${total} sticker(s), then stopped (${reason}).`;
  }
  if (reason === 'dtpweb_unavailable') {
    return DP23_STICKER_SETUP_MESSAGE;
  }
  if (reason === 'no_printer_found') {
    return (
      'DTPWeb is running on this PC but did not find the DP23 printer.\n\n' +
      'Confirm the printer is on, connected by USB or Bluetooth, and set as the Windows default printer.\n\n' +
      'Open DevTools (F12) → Console and run: erpDtpPrinterCheck()'
    );
  }
  if (reason.startsWith('label_failed')) {
    const id = reason.split(':')[1] ?? '';
    return `DTPWeb could not print sticker${id ? ` for ${id}` : ''}. Confirm 48×24 mm gap labels are loaded and the DP23 is online.`;
  }
  if (reason.startsWith('printer_open_failed')) {
    const name = reason.split(':')[1] ?? '';
    return `DTPWeb could not open printer${name ? ` "${name}"` : ''}. Check it is online and not busy, then try again.`;
  }
  return `DTPWeb could not print sticker (${reason}).`;
}

async function printViaDtpWebBitmapFallback(
  api: ReturnType<typeof getDtpWebApi>,
  orderIds: string[],
): Promise<{ ok: boolean; printed: number; error?: string }> {
  const resolved = await resolveLabelPrinter(api, { assistantVerified: true });
  if (!resolved.printer) {
    return { ok: false, printed: 0, error: resolved.error ?? 'no_printer_found' };
  }

  let printed = 0;
  for (const orderId of orderIds) {
    try {
      const bitmap = await renderStickerBitmap(orderId);
      if (!(await printBitmapViaDtpWeb(api, resolved.printer, bitmap))) {
        return { ok: false, printed, error: `label_failed:${orderId}` };
      }
      printed += 1;
    } catch {
      return { ok: false, printed, error: `label_failed:${orderId}` };
    }
  }

  return { ok: true, printed };
}

/**
 * Print the first summary-table order ID to the DP23 via DTPWeb (from DP23-PrnInst / dtpweb.exe).
 * Printing runs on the Windows laptop that opens ERP — not on the ERP server.
 */
export async function printSummaryTableStickers(
  deviceEntries: Array<{ summaries: Array<{ order_id: string }> }>,
  simpleSummaryRows: Array<{ order_number: string }>,
): Promise<void> {
  const ids = collectSummaryStickerOrderIds(deviceEntries, simpleSummaryRows);
  if (ids.length === 0) {
    window.alert('Add at least one order ID in the summary table before printing stickers.');
    return;
  }

  const orderId = ids[0]!;

  const api = await resolveWorkingDtpWebApi();
  if (!api) {
    const preview = window.confirm(
      'The browser could not reach DTPWeb (dtpweb.exe) on this PC.\n\n' +
        'The DP23 USB/Bluetooth connection alone is not enough — install or start the DP23-PrnInst print assistant, then try again.\n\n' +
        'Open a browser print preview now to check label layout? (Does not send to the DP23.)',
    );
    if (preview) {
      try {
        await printSummaryStickersViaBrowser([orderId]);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Unable to open print preview.');
      }
    } else {
      window.alert(DP23_STICKER_SETUP_MESSAGE);
    }
    return;
  }

  const vectorResult = await printOrderIdsViaDtpWeb(api, [orderId], { assistantVerified: true });
  if (vectorResult.ok) {
    return;
  }

  const bitmapResult = await printViaDtpWebBitmapFallback(api, [orderId]);
  if (bitmapResult.ok) {
    return;
  }

  window.alert(stickerDtpErrorMessage(bitmapResult.error ? bitmapResult : vectorResult, 1));
}
