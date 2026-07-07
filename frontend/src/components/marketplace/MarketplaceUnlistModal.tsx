import { useEffect } from 'react';
import { createPortal } from 'react-dom';

type MarketplaceUnlistModalProps = {
  orderIdDisplay: string;
  deviceLabel: string;
  reason: string;
  saving?: boolean;
  error?: string;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function MarketplaceUnlistModal({
  orderIdDisplay,
  deviceLabel,
  reason,
  saving = false,
  error = '',
  onReasonChange,
  onClose,
  onConfirm,
}: MarketplaceUnlistModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] isolate flex items-center justify-center p-4">
      <div
        className="modal-backdrop absolute inset-0"
        aria-hidden
        onClick={() => !saving && onClose()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="marketplace-unlist-title"
        className="modal-panel animate-modal-in relative z-10 w-full max-w-lg overflow-hidden rounded-2xl text-fg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="p-6">
          <div className="mb-5 border-b border-divider pb-4">
            <h2 id="marketplace-unlist-title" className="font-display text-lg font-semibold text-fg">
              Unlist item
            </h2>
            <p className="mt-1 text-sm text-muted">
              {orderIdDisplay}
              {deviceLabel ? ` · ${deviceLabel}` : ''}
            </p>
          </div>

          <div className="space-y-4">
            <p className="text-sm text-fg">
              This row will return to <span className="font-semibold">Pending Processing</span> and the
              order will be highlighted until it is processed again.
            </p>
            <div>
              <label htmlFor="marketplace-unlist-reason" className="mb-1.5 block text-sm font-medium text-fg">
                Reason <span className="text-rose">*</span>
              </label>
              <textarea
                id="marketplace-unlist-reason"
                value={reason}
                onChange={(event) => onReasonChange(event.target.value)}
                rows={4}
                disabled={saving}
                autoFocus
                placeholder="Why is this listing being removed?"
                className="w-full rounded-xl border border-divider bg-card px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>
            {error ? <p className="text-sm text-rose">{error}</p> : null}
          </div>

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-divider pt-4">
            <button type="button" className="btn-secondary px-4 py-2 text-sm" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary px-4 py-2 text-sm"
              disabled={saving || !reason.trim()}
              onClick={onConfirm}
            >
              {saving ? 'Unlisting…' : 'Unlist'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
