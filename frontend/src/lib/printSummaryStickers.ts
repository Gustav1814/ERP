import QRCode from 'qrcode';
import {
  getDtpWebApi,
  printBitmapViaDtpWeb,
  printOrderIdsViaDtpWeb,
  resolveLabelPrinter,
} from '@/src/lib/summaryStickerDtpweb';

/**
 * Physical label size — LabelIT "Basic QR" (48 × 24 mm).
 * One HTML page = one label feed when using browser print fallback.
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

function stickerPageCss(): string {
  return `
    @page {
      margin: 0;
      size: auto;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .label {
      display: block;
      overflow: hidden;
      background: #fff;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .label:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .label img {
      display: block;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
    @media print {
      .label {
        width: 100%;
        height: 100vh;
        margin: 0;
        padding: 0;
      }
      .label img {
        width: 100%;
        height: 100%;
      }
    }
    @media screen {
      body { padding: 8mm; background: #eee; }
      .label {
        width: ${SUMMARY_STICKER_WIDTH_MM}mm;
        height: ${SUMMARY_STICKER_HEIGHT_MM}mm;
        margin-bottom: 4mm;
        box-shadow: 0 0 0 1px #ccc;
      }
      .label img {
        width: ${SUMMARY_STICKER_WIDTH_MM}mm;
        height: ${SUMMARY_STICKER_HEIGHT_MM}mm;
      }
    }
  `;
}

function stickerPrintDocument(stickerImages: string[]): string {
  const pages = stickerImages
    .map((src) => `<section class="label" aria-hidden="true"><img src="${src}" alt="" /></section>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Summary stickers</title>
  <style>${stickerPageCss()}</style>
</head>
<body>
${pages}
</body>
</html>`;
}

function waitForDocumentImages(doc: Document): Promise<void> {
  const images = Array.from(doc.images);
  if (images.length === 0) {
    return Promise.resolve();
  }
  return Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }),
    ),
  ).then(() => undefined);
}

function waitForNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('QR image failed to load'));
    img.src = src;
  });
}

/** Browser / DTPWeb bitmap fallback (48 × 24 mm). */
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

type PrintTarget = {
  kind: 'window' | 'iframe';
  win: Window;
  doc: Document;
  cleanup: () => void;
};

function openPrintTarget(): PrintTarget | null {
  const popup = window.open('about:blank', '_blank');
  if (popup && !popup.closed) {
    const doc = popup.document;
    return {
      kind: 'window',
      win: popup,
      doc,
      cleanup: () => {
        popup.close();
      },
    };
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'Summary stickers print');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: `${STICKER_WIDTH_PX}px`,
    height: `${STICKER_HEIGHT_PX}px`,
    border: 'none',
    opacity: '0',
    pointerEvents: 'none',
    zIndex: '-1',
    overflow: 'hidden',
  });
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    return null;
  }

  return {
    kind: 'iframe',
    win,
    doc,
    cleanup: () => {
      iframe.remove();
    },
  };
}

function printStickerHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const target = openPrintTarget();
    if (!target) {
      window.alert('Could not open the print view. Allow pop-ups for this site and try again.');
      resolve();
      return;
    }

    const { win, doc, cleanup } = target;

    const finish = () => {
      window.clearTimeout(fallbackTimer);
      cleanup();
      resolve();
    };

    win.addEventListener('afterprint', finish, { once: true });
    const fallbackTimer = window.setTimeout(finish, 120_000);

    doc.open();
    doc.write(html);
    doc.close();

    const runPrint = async () => {
      try {
        if (doc.readyState !== 'complete') {
          await new Promise<void>((res) => {
            win.addEventListener('load', () => res(), { once: true });
          });
        }
        await waitForDocumentImages(doc);
        await waitForNextPaint();
        await new Promise((res) => window.setTimeout(res, 250));
        win.focus();
        win.print();
      } catch {
        finish();
        window.alert('Could not prepare stickers for printing. Try again.');
      }
    };

    void runPrint();
  });
}

async function printViaBrowser(orderIds: string[]): Promise<void> {
  const stickerImages = await Promise.all(orderIds.map((orderId) => renderStickerBitmap(orderId)));
  await printStickerHtml(stickerPrintDocument(stickerImages));
}

/**
 * Print the first summary-table order ID directly to the label printer (DTPWeb / Netum).
 * No browser preview or print dialog.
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

  // 1) LabelIT vector path (named printer → draw2DQRCode → commitJob).
  const vectorResult = await printOrderIdsViaDtpWeb(api, [orderId]);
  if (vectorResult.ok) {
    return;
  }

  // 2) DTPWeb bitmap path (printImage with printer name).
  if (vectorResult.error !== 'dtpweb_unavailable' && vectorResult.error !== 'no_printer_found') {
    try {
      const resolved = await resolveLabelPrinter(api);
      if (resolved.printer) {
        const bitmap = await renderStickerBitmap(orderId);
        if (await printBitmapViaDtpWeb(api, resolved.printer, bitmap)) {
          return;
        }
      }
    } catch {
      // fall through to error message
    }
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
      'DTPWeb print assistant is not responding. On Windows, reinstall/start the Netum label printer driver (it includes the print assistant). ' +
      'LabelIT uses the same assistant — if LabelIT prints, restart the assistant from the system tray and try again.'
    );
  }
  if (reason === 'no_printer_found') {
    return (
      'No label printer was detected. Connect the Netum printer, set it as the default printer in Windows, then try again.'
    );
  }
  if (reason.startsWith('label_failed')) {
    const id = reason.split(':')[1] ?? '';
    return `Could not print sticker${id ? ` for ${id}` : ''}. Confirm the label printer is on and set as default in Windows, then try again.`;
  }
  if (reason.startsWith('printer_open_failed')) {
    const name = reason.split(':')[1] ?? '';
    return `Could not open label printer${name ? ` "${name}"` : ''}. Check it is online and not busy, then try again.`;
  }
  return `Could not print sticker via the print assistant (${reason}).`;
}
