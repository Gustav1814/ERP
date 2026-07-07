import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy } from 'lucide-react';
import { Pill } from '@/src/components/ui';
import {
  formatOrderSummaryPreviewLine,
  ORDER_SUMMARY_LINE_TEXT_CLASS,
  orderSummaryLineTone,
  orderSummaryPreviewLines,
  orderSummaryPreviewText,
  type OrderSummaryPreviewLine,
} from '@/src/lib/orderSummaryTablePreview';

function summaryPreviewRows(
  crmPayload: Record<string, unknown> | null | undefined,
): OrderSummaryPreviewLine[] {
  return orderSummaryPreviewLines(crmPayload).filter((line) => formatOrderSummaryPreviewLine(line) !== '');
}

export function OrderSummaryTableCell({
  crmPayload,
}: {
  crmPayload: Record<string, unknown> | null | undefined;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const previewRows = summaryPreviewRows(crmPayload);
  const { lines, moreCount, fullText } = orderSummaryPreviewText(crmPayload);
  const canExpand = previewRows.length > 0;
  const copyText = fullText || lines.join('\n');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  if (previewRows.length === 0) {
    return <span className="text-[12px] text-muted">—</span>;
  }

  const copyFull = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const preview = (
    <div className="min-w-0 space-y-0.5" title={canExpand ? undefined : copyText}>
      {previewRows.slice(0, 2).map((row, index) => {
        const text = formatOrderSummaryPreviewLine(row);
        const tone = orderSummaryLineTone(row.device_type);
        return (
          <p
            key={`${index}-${text}`}
            className={`truncate text-[12px] font-medium leading-snug ${ORDER_SUMMARY_LINE_TEXT_CLASS[tone]}`}
          >
            {text}
          </p>
        );
      })}
      {moreCount > 0 ? (
        <p className="text-[11px] font-medium text-muted">+{moreCount} more</p>
      ) : null}
    </div>
  );

  return (
    <>
      {canExpand ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          title={copyText}
          aria-label="View full summary"
          className="w-full max-w-full rounded-md text-left outline-none transition-colors hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {preview}
        </button>
      ) : (
        preview
      )}
      {open && canExpand && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[10000] isolate flex items-center justify-center p-4">
              <div
                className="modal-backdrop absolute inset-0"
                aria-hidden
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                }}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="modal-panel animate-modal-in relative z-10 flex max-h-[min(85vh,40rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl text-fg"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-divider px-5 py-4">
                  <p id={titleId} className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Summary
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      onClick={() => void copyFull()}
                    >
                      {copied ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>
                      Close
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                  <div className="flex flex-wrap gap-2">
                    {previewRows.map((row, index) => {
                      const text = formatOrderSummaryPreviewLine(row);
                      const tone = orderSummaryLineTone(row.device_type);
                      return (
                        <span key={`${index}-${row.device_type}-${row.count}`}>
                          <Pill tone={tone} className="max-w-full whitespace-normal break-words leading-snug">
                            {text}
                          </Pill>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
