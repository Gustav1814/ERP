import QRCode from 'qrcode';

/** Physical label size (landscape): 48 mm wide × 25 mm tall. */
export const SUMMARY_STICKER_WIDTH_MM = 48;
export const SUMMARY_STICKER_HEIGHT_MM = 25;

/** Typical thermal label resolution (58 mm / Netum-class printers). */
const LABEL_DPI = 203;

function mmToPx(mm: number): number {
  return Math.round((mm / 25.4) * LABEL_DPI);
}

const STICKER_WIDTH_PX = mmToPx(SUMMARY_STICKER_WIDTH_MM);
const STICKER_HEIGHT_PX = mmToPx(SUMMARY_STICKER_HEIGHT_MM);
const QR_SIZE_PX = mmToPx(13.5);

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

function stickerStripPageCss(labelCount: number): string {
  const pageHeightMm = SUMMARY_STICKER_HEIGHT_MM * labelCount;
  const pageHeightPx = STICKER_HEIGHT_PX * labelCount;
  const wIn = (SUMMARY_STICKER_WIDTH_MM / 25.4).toFixed(4);
  const hIn = (pageHeightMm / 25.4).toFixed(4);
  const wMm = SUMMARY_STICKER_WIDTH_MM;
  return `
    @page {
      size: ${wIn}in ${hIn}in;
      size: ${wMm}mm ${pageHeightMm}mm;
      margin: 0;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      width: ${STICKER_WIDTH_PX}px;
      height: ${pageHeightPx}px;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .label-strip {
      width: ${STICKER_WIDTH_PX}px;
      height: ${pageHeightPx}px;
      overflow: hidden;
    }
    .label-strip img {
      width: ${STICKER_WIDTH_PX}px;
      height: ${STICKER_HEIGHT_PX}px;
      display: block;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
    @media print {
      html, body {
        width: ${STICKER_WIDTH_PX}px !important;
        height: ${pageHeightPx}px !important;
        margin: 0;
        padding: 0;
      }
      .label-strip {
        width: ${STICKER_WIDTH_PX}px !important;
        height: ${pageHeightPx}px !important;
      }
      .label-strip img {
        width: ${STICKER_WIDTH_PX}px !important;
        height: ${STICKER_HEIGHT_PX}px !important;
      }
    }
    @media screen {
      body { padding: 8mm; background: #eee; }
      .label-strip {
        box-shadow: 0 0 0 1px #ccc;
      }
    }
  `;
}

function stickerPrintDocument(stickerImages: string[]): string {
  const imgs = stickerImages.map((src) => `<img src="${src}" alt="" />`).join('\n');
  const labelCount = Math.max(stickerImages.length, 1);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Summary stickers</title>
  <style>${stickerStripPageCss(labelCount)}</style>
</head>
<body>
  <div class="label-strip">${imgs}</div>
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

/** Rasterize one sticker as PNG so thermal drivers (e.g. Netum G5) receive a single bitmap, not SVG/flex layout. */
async function renderStickerBitmap(orderId: string): Promise<string> {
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

  const qrX = Math.round((STICKER_WIDTH_PX - QR_SIZE_PX) / 2);
  const qrY = mmToPx(1.2);
  ctx.drawImage(qrImg, qrX, qrY, QR_SIZE_PX, QR_SIZE_PX);

  const textY = qrY + QR_SIZE_PX + mmToPx(0.8);
  const maxTextWidth = STICKER_WIDTH_PX - mmToPx(2);
  let fontSize = mmToPx(2.6);
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const setFont = (size: number) => {
    ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  };

  setFont(fontSize);
  while (fontSize > 8 && ctx.measureText(orderId).width > maxTextWidth) {
    fontSize -= 1;
    setFont(fontSize);
  }

  const textX = STICKER_WIDTH_PX / 2;
  const textMaxY = STICKER_HEIGHT_PX - mmToPx(0.5);
  if (textY < textMaxY) {
    ctx.fillText(orderId, textX, textY, maxTextWidth);
  }

  return canvas.toDataURL('image/png');
}

function printStickerHtml(html: string, totalLabelCount: number): Promise<void> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'Summary stickers print');
    iframe.setAttribute('aria-hidden', 'true');
    Object.assign(iframe.style, {
      position: 'fixed',
      left: '-10000px',
      top: '0',
      width: `${STICKER_WIDTH_PX}px`,
      height: `${STICKER_HEIGHT_PX * Math.max(totalLabelCount, 1)}px`,
      border: 'none',
      overflow: 'hidden',
    });
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      iframe.remove();
      window.alert('Could not open the print view. Try again.');
      resolve();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      window.clearTimeout(fallbackTimer);
      iframe.remove();
      resolve();
    };

    win.addEventListener('afterprint', cleanup, { once: true });
    const fallbackTimer = window.setTimeout(cleanup, 120_000);

    const runPrint = async () => {
      try {
        if (doc.readyState !== 'complete') {
          await new Promise<void>((res) => {
            win.addEventListener('load', () => res(), { once: true });
          });
        }
        await waitForDocumentImages(doc);
        await waitForNextPaint();
        await new Promise((res) => window.setTimeout(res, 200));
        win.focus();
        win.print();
      } catch {
        iframe.remove();
        window.alert('Could not prepare stickers for printing. Try again.');
        resolve();
      }
    };

    void runPrint();
  });
}

/** Opens the browser print dialog with 48×25 mm stickers on one continuous strip (one sheet) for thermal printers. */
export async function printSummaryTableStickers(
  deviceEntries: Array<{ summaries: Array<{ order_id: string }> }>,
  simpleSummaryRows: Array<{ order_number: string }>,
): Promise<void> {
  const ids = collectSummaryStickerOrderIds(deviceEntries, simpleSummaryRows);
  if (ids.length === 0) {
    window.alert('Add at least one order ID in the summary table before printing stickers.');
    return;
  }

  const stickerImages = await Promise.all(ids.map((orderId) => renderStickerBitmap(orderId)));

  await printStickerHtml(stickerPrintDocument(stickerImages), stickerImages.length);
}
