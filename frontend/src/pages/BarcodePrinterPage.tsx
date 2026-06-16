import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';

type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function BarcodePrinterPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [value, setValue] = useState('HB10101-1');
  const [size, setSize] = useState(200);
  const [ecl, setEcl] = useState<ErrorCorrectionLevel>('M');
  const [margin, setMargin] = useState(2);
  const [darkColor, setDarkColor] = useState('#000000');
  const [lightColor, setLightColor] = useState('#ffffff');
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    void QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin,
      errorCorrectionLevel: ecl,
      color: { dark: darkColor, light: lightColor },
    })
      .then(() => setError(''))
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : 'Unable to generate QR code';
        setError(message);
      });
  }, [value, size, ecl, margin, darkColor, lightColor]);

  const printViaBrowser = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const imgData = canvas.toDataURL('image/png');
    const contentFontSize = Math.max(14, Math.min(20, Math.round(size * 0.22)));
    const contentHtml = value
      ? `<p class="print-content">${escapeHtml(value)}</p>`
      : '';
    const captionHtml = caption
      ? `<p class="print-caption">${escapeHtml(caption)}</p>`
      : '';
    const html = `<!DOCTYPE html><html><head>
      <meta charset="utf-8" />
      <title>QR print</title>
      <style>
        @media print {
          @page { margin: 4mm; size: auto; }
          html, body { margin: 0; padding: 0; }
          img {
            display: block;
            width: ${size}px !important;
            height: ${size}px !important;
            max-width: none !important;
            object-fit: contain;
          }
        }
        html, body { background: #fff; }
        body {
          display: flex;
          flex-direction: column;
          align-items: center;
          margin: 0;
          padding: 4mm;
        }
        .print-wrap { width: ${size}px; }
        img {
          display: block;
          width: ${size}px;
          height: ${size}px;
          max-width: none;
          object-fit: contain;
          image-rendering: pixelated;
          image-rendering: crisp-edges;
        }
        .print-text { width: ${size}px; }
        .print-content {
          font-family: Arial, Helvetica, sans-serif;
          font-size: ${contentFontSize}px;
          font-weight: 700;
          line-height: 1.25;
          text-align: center;
          word-break: break-word;
          margin: 8px 0 0;
          width: 100%;
        }
        .print-caption {
          font-family: Arial, Helvetica, sans-serif;
          font-size: 13px;
          font-weight: 400;
          text-align: center;
          word-break: break-word;
          margin: 6px 0 0;
        }
      </style>
    </head><body><div class="print-wrap"><img id="qr-print-image" src="${imgData}" width="${size}" height="${size}" alt="" /><div class="print-text">${contentHtml}${captionHtml}</div></div>
    <script>
      (function () {
        function doPrint() {
          window.focus();
          window.print();
        }
        function printWhenReady() {
          var img = document.getElementById('qr-print-image');
          if (img && !img.complete) {
            img.onload = function () { setTimeout(doPrint, 50); };
            img.onerror = doPrint;
            return;
          }
          setTimeout(doPrint, 50);
        }
        if (document.readyState === 'complete') {
          printWhenReady();
        } else {
          window.addEventListener('load', printWhenReady);
        }
        window.onafterprint = function () { window.close(); };
      })();
    </script>
    </body></html>`;
    const popupHeight = size + (value ? 80 : 40) + (caption ? 40 : 0);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const w = window.open(blobUrl, '_blank', `width=${size + 48},height=${popupHeight}`);
    if (!w) {
      URL.revokeObjectURL(blobUrl);
      return;
    }
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  };

  const downloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'qrcode.png';
    a.click();
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        title="QR Code Printer"
        description="Preview and print QR codes for the Netum G5 label printer."
      />

      <Card className="space-y-4">
        <div>
          <label className="label-mono mb-1 block" htmlFor="qr-content">
            Content (URL, text, product ID)
          </label>
          <input
            id="qr-content"
            className="input-surface w-full"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="qr-size">
            Size (px)
          </label>
          <input
            id="qr-size"
            type="number"
            className="input-surface w-full"
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          />
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="qr-ecl">
            Error correction
          </label>
          <select
            id="qr-ecl"
            className="input-surface w-full"
            value={ecl}
            onChange={(e) => setEcl(e.target.value as ErrorCorrectionLevel)}
          >
            <option value="L">L — 7%</option>
            <option value="M">M — 15%</option>
            <option value="Q">Q — 25%</option>
            <option value="H">H — 30%</option>
          </select>
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="qr-margin">
            Margin (cells)
          </label>
          <input
            id="qr-margin"
            type="number"
            className="input-surface w-full"
            value={margin}
            onChange={(e) => setMargin(Number(e.target.value))}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label-mono mb-1 block" htmlFor="qr-dark">
              Dark color
            </label>
            <input
              id="qr-dark"
              className="input-surface w-full"
              value={darkColor}
              onChange={(e) => setDarkColor(e.target.value)}
            />
          </div>
          <div>
            <label className="label-mono mb-1 block" htmlFor="qr-light">
              Light color
            </label>
            <input
              id="qr-light"
              className="input-surface w-full"
              value={lightColor}
              onChange={(e) => setLightColor(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="qr-caption">
            Caption (optional)
          </label>
          <input
            id="qr-caption"
            className="input-surface w-full"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="e.g. Scan to return device"
          />
        </div>

        {error ? <p className="text-sm text-rose-500">{error}</p> : null}

        <div className="flex flex-col items-center rounded-xl border border-divider bg-white p-4">
          <canvas ref={canvasRef} />
          {caption ? <p className="mt-2 text-center text-sm text-fg-secondary">{caption}</p> : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary flex items-center gap-1.5" onClick={printViaBrowser}>
            <Printer size={14} />
            Print
          </button>
          <button type="button" className="btn-secondary flex items-center gap-1.5" onClick={downloadPNG}>
            <Download size={14} />
            Save PNG
          </button>
        </div>
      </Card>
    </div>
  );
}
