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

function stickerPrintDocument(stickers: Array<{ orderId: string; qrDataUrl: string }>): string {
  const w = SUMMARY_STICKER_WIDTH_MM;
  const h = SUMMARY_STICKER_HEIGHT_MM;
  const pages = stickers
    .map(
      ({ orderId, qrDataUrl }) => `
    <section class="sticker" aria-label="Sticker ${escapeHtml(orderId)}">
      <img class="sticker__qr" src="${qrDataUrl}" alt="" />
      <p class="sticker__id">${escapeHtml(orderId)}</p>
    </section>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Summary stickers</title>
  <style>
    @page {
      size: ${w}mm ${h}mm;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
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
      object-fit: contain;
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
    @media screen {
      body { padding: 8mm; }
      .sticker {
        margin-bottom: 4mm;
        box-shadow: 0 0 0 0.2mm #ccc;
      }
    }
  </style>
</head>
<body>
${pages}
<script>
  window.addEventListener('load', function () {
    setTimeout(function () {
      window.focus();
      window.print();
    }, 120);
  });
  window.addEventListener('afterprint', function () {
    window.close();
  });
</script>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Opens the browser print dialog with one 48×25 mm sticker per order ID (QR + label text). */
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
      qrDataUrl: await QRCode.toDataURL(orderId, {
        errorCorrectionLevel: 'M',
        margin: 0,
        width: 280,
        color: { dark: '#000000', light: '#ffffff' },
      }),
    })),
  );

  const html = stickerPrintDocument(stickers);
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    window.alert('Allow pop-ups for this site to print stickers.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
