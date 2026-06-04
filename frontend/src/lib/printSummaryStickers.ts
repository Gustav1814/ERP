import QRCode from 'qrcode';

/** Physical label size (landscape): 48 mm wide × 25 mm tall. */
export const SUMMARY_STICKER_WIDTH_MM = 48;
export const SUMMARY_STICKER_HEIGHT_MM = 25;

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

function stickerPrintStyles(): string {
  const w = SUMMARY_STICKER_WIDTH_MM;
  const h = SUMMARY_STICKER_HEIGHT_MM;
  return `
    @page {
      size: ${w}mm ${h}mm;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sticker {
      width: ${w}mm;
      height: ${h}mm;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 1.2mm 1mm 0;
      background: #fff;
      page-break-after: always;
      break-after: page;
    }
    .sticker:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .sticker__qr {
      width: 13.5mm;
      height: 13.5mm;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .sticker__qr svg {
      width: 13.5mm;
      height: 13.5mm;
      display: block;
    }
    .sticker__id {
      margin: 0.6mm 0 0;
      padding: 0 0.5mm;
      font-family: Arial, Helvetica, sans-serif;
      font-weight: 700;
      font-size: 7.5pt;
      line-height: 1.05;
      text-align: center;
      color: #000;
      max-width: ${w - 2}mm;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    @media print {
      html, body {
        width: ${w}mm;
        margin: 0;
        padding: 0;
      }
      .sticker {
        width: ${w}mm !important;
        height: ${h}mm !important;
        margin: 0;
        box-shadow: none;
      }
    }
    @media screen {
      body { padding: 8mm; }
      .sticker {
        margin-bottom: 4mm;
        box-shadow: 0 0 0 0.2mm #ccc;
      }
    }
  `;
}

function stickerPrintDocument(stickers: Array<{ orderId: string; qrSvg: string }>): string {
  const pages = stickers
    .map(
      ({ orderId, qrSvg }) => `
    <section class="sticker" aria-label="Sticker ${escapeHtml(orderId)}">
      <div class="sticker__qr">${qrSvg}</div>
      <p class="sticker__id">${escapeHtml(orderId)}</p>
    </section>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Summary stickers</title>
  <style>${stickerPrintStyles()}</style>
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

function printStickerHtml(html: string, stickerCount: number): void {
  const w = SUMMARY_STICKER_WIDTH_MM;
  const h = SUMMARY_STICKER_HEIGHT_MM;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'Summary stickers print');
  iframe.setAttribute('aria-hidden', 'true');
  // Non-zero size so the layout engine paints content before print (0×0 iframes often print blank).
  Object.assign(iframe.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: `${w}mm`,
    height: `${h * Math.max(stickerCount, 1)}mm`,
    border: 'none',
    overflow: 'hidden',
  });
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!win || !doc) {
    iframe.remove();
    window.alert('Could not open the print view. Try again.');
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.clearTimeout(fallbackTimer);
    iframe.remove();
  };

  win.addEventListener('afterprint', cleanup, { once: true });
  const fallbackTimer = window.setTimeout(cleanup, 60_000);

  const runPrint = async () => {
    try {
      if (doc.readyState !== 'complete') {
        await new Promise<void>((resolve) => {
          win.addEventListener('load', () => resolve(), { once: true });
        });
      }
      await waitForDocumentImages(doc);
      await waitForNextPaint();
      win.focus();
      win.print();
    } catch {
      iframe.remove();
      window.alert('Could not prepare stickers for printing. Try again.');
    }
  };

  void runPrint();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function stickerQrSvg(orderId: string): Promise<string> {
  const raw = await QRCode.toString(orderId, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 0,
    color: { dark: '#000000', light: '#ffffff' },
  });
  return raw.replace(/<\?xml[^?]*\?>\s*/i, '').trim();
}

/** Opens the browser print dialog with one 48×25 mm sticker per order ID (QR + label text). Uses a hidden iframe so pop-up blockers do not interfere. */
export async function printSummaryTableStickers(
  deviceEntries: Array<{ summaries: Array<{ order_id: string }> }>,
  simpleSummaryRows: Array<{ order_number: string }>,
): Promise<void> {
  const ids = collectSummaryStickerOrderIds(deviceEntries, simpleSummaryRows);
  if (ids.length === 0) {
    window.alert('Add at least one order ID in the summary table before printing stickers.');
    return;
  }

  const stickers = await Promise.all(
    ids.map(async (orderId) => ({
      orderId,
      qrSvg: await stickerQrSvg(orderId),
    })),
  );

  printStickerHtml(stickerPrintDocument(stickers), stickers.length);
}
