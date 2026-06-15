import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Cable, Printer } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';

type BarcodeFormat = 'CODE128' | 'EAN13' | 'EAN8' | 'UPC' | 'CODE39';

export default function BarcodePrinterPage() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [value, setValue] = useState('1234567890');
  const [format, setFormat] = useState<BarcodeFormat>('CODE128');
  const [height, setHeight] = useState(80);
  const [showText, setShowText] = useState(true);
  const [error, setError] = useState('');
  const [serialPort, setSerialPort] = useState<SerialPort | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format,
        height,
        displayValue: showText,
        lineColor: '#000',
        background: '#fff',
        margin: 10,
      });
      setError('');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Invalid value for this format';
      setError(message);
    }
  }, [value, format, height, showText]);

  const printViaBrowser = () => {
    if (!svgRef.current) return;
    const svgStr = new XMLSerializer().serializeToString(svgRef.current);
    const html = `<!DOCTYPE html><html><head>
      <style>
        @media print {
          @page { margin: 4mm; size: 58mm auto; }
          body { margin: 0; }
        }
        body { display:flex; align-items:center; justify-content:center; }
      </style>
    </head><body>${svgStr}</body></html>`;
    const w = window.open('', '_blank', 'width=300,height=300');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => {
      w.print();
      w.close();
    }, 400);
  };

  const connectSerial = async () => {
    if (!('serial' in navigator)) {
      alert('Web Serial API not supported. Use Chrome or Edge.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600 });
      setSerialPort(port);
    } catch (e) {
      console.error('Serial connect failed:', e);
    }
  };

  const printViaSerial = async () => {
    if (!serialPort) return;
    const ESC = 0x1b;
    const GS = 0x1d;
    const writer = serialPort.writable.getWriter();
    const enc = new TextEncoder();
    try {
      await writer.write(new Uint8Array([ESC, 0x40]));
      await writer.write(
        new Uint8Array([
          GS,
          0x68,
          0x50,
          GS,
          0x77,
          0x02,
          GS,
          0x48,
          0x02,
          GS,
          0x6b,
          0x49,
          value.length,
          ...enc.encode(value),
        ]),
      );
      await writer.write(new Uint8Array([0x0a, 0x0a, 0x0a]));
      await writer.write(new Uint8Array([GS, 0x56, 0x41, 0x00]));
    } finally {
      writer.releaseLock();
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        title="Barcode Printer"
        description="Preview and print barcodes for the Netum G5 label printer."
      />

      <Card className="space-y-4">
        <div>
          <label className="label-mono mb-1 block" htmlFor="barcode-value">
            Value
          </label>
          <input
            id="barcode-value"
            className="input-surface w-full"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="barcode-format">
            Format
          </label>
          <select
            id="barcode-format"
            className="input-surface w-full"
            value={format}
            onChange={(e) => setFormat(e.target.value as BarcodeFormat)}
          >
            <option value="CODE128">CODE128</option>
            <option value="EAN13">EAN-13</option>
            <option value="EAN8">EAN-8</option>
            <option value="UPC">UPC-A</option>
            <option value="CODE39">CODE39</option>
          </select>
        </div>

        <div>
          <label className="label-mono mb-1 block" htmlFor="barcode-height">
            Height (px)
          </label>
          <input
            id="barcode-height"
            type="number"
            className="input-surface w-full"
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-fg-secondary">
          <input
            type="checkbox"
            checked={showText}
            onChange={(e) => setShowText(e.target.checked)}
          />
          Show text below barcode
        </label>

        {error ? <p className="text-sm text-rose-500">{error}</p> : null}

        <div className="flex justify-center rounded-xl border border-divider bg-white p-4">
          <svg ref={svgRef} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary flex items-center gap-1.5" onClick={printViaBrowser}>
            <Printer size={14} />
            Print (browser)
          </button>
          {!serialPort ? (
            <button type="button" className="btn-secondary flex items-center gap-1.5" onClick={() => void connectSerial()}>
              <Cable size={14} />
              Connect USB
            </button>
          ) : (
            <button type="button" className="btn-secondary flex items-center gap-1.5" onClick={() => void printViaSerial()}>
              <Printer size={14} />
              Print (USB direct)
            </button>
          )}
        </div>
      </Card>
    </div>
  );
}
