import QRCode from 'qrcode';
import {
  getDtpWebApi,
  printBitmapViaDtpWeb,
  printOrderIdsViaDtpWeb,
  resolveLabelPrinter,
} from '@/src/lib/summaryStickerDtpweb';

/**
 * Physical label size — LabelIT "Basic QR" (48 × 24 mm).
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
const QR_WIDTH_PX = mmToPx(18);
const QR_HEIGHT_PX = mmToPx(12);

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
    width: QR_WIDTH_PX,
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
  ctx.drawImage(qrImg, qrX, qrY, QR_WIDTH_PX, QR_HEIGHT_PX);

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

/**
 * Print the first summary-table order ID directly to the label printer (DTPWeb / Netum).
 * DTPWeb-only; no browser print dialog fallback.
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

  const orderId = ids[0];
  const api = getDtpWebApi();

  const resolved = await resolveLabelPrinter(api);
  if (!resolved.printer) {
    window.alert(stickerDtpErrorMessage({ printed: 0, error: resolved.error ?? 'no_printer_found' }, 1));
    return;
  }

  try {
    const bitmap = await renderStickerBitmap(orderId);
    if (await printBitmapViaDtpWeb(api, resolved.printer, bitmap)) {
      return;
    }
  } catch {
    // Try the vector path below before showing an error.
  }

  const vectorResult = await printOrderIdsViaDtpWeb(api, [orderId]);
  if (vectorResult.ok) {
    return;
  }

  window.alert(stickerDtpErrorMessage(vectorResult, 1));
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
    return (
      'DTPWeb print assistant is not responding on this laptop. Install/start the Netum/DTPWeb assistant on the same Windows laptop that is opening ERP; installing it on the ERP server does not expose printers to the browser.'
    );
  }
  if (reason === 'no_printer_found') {
    return (
      'DTPWeb did not return any printers. Connect the Netum printer, install/start the DTPWeb assistant, and set the printer as the Windows default printer.'
    );
  }
  if (reason.startsWith('label_failed')) {
    const id = reason.split(':')[1] ?? '';
    return `DTPWeb could not print sticker${id ? ` for ${id}` : ''}. Confirm the Netum printer is online and visible in the DTPWeb assistant.`;
  }
  if (reason.startsWith('printer_open_failed')) {
    const name = reason.split(':')[1] ?? '';
    return `DTPWeb could not open printer${name ? ` "${name}"` : ''}. Check it is online and not busy, then try again.`;
  }
  return `DTPWeb could not print sticker (${reason}).`;
}
