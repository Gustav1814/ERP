import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';

type Props = {
  open: boolean;
  src: string;
  alt?: string;
  title?: string;
  onClose: () => void;
  onDownload?: () => void;
  zClass?: string;
};

export function ImageLightbox({
  open,
  src,
  alt = '',
  title,
  onClose,
  onDownload,
  zClass = 'z-[200]',
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || !src || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zClass} flex flex-col`}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Image preview'}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default border-0 bg-black/88 p-0"
        aria-label="Close image preview"
        onClick={onClose}
      />
      <div className="relative z-10 flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
        {title ? (
          <p className="min-w-0 truncate text-sm font-medium text-white/90">{title}</p>
        ) : (
          <span aria-hidden />
        )}
        <div className="flex shrink-0 items-center gap-2">
          {onDownload ? (
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1.5 text-xs"
              onClick={onDownload}
            >
              <Download size={14} aria-hidden />
              Download
            </button>
          ) : null}
          <button type="button" className="btn-secondary p-2" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center p-4 pt-0">
        <img
          src={src}
          alt={alt}
          className="max-h-[calc(100vh-5.5rem)] max-w-[min(100%,96rem)] object-contain shadow-2xl"
        />
      </div>
    </div>,
    document.body,
  );
}
