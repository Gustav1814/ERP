import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Camera, Download, Image as ImageIcon, Mountain, Tent, Trash2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { fetchWithFallback } from '@/src/lib/api';
import { ImageLightbox } from '@/src/components/ui/ImageLightbox';

/**
 * Pickup photos are stored on S3 (object key in `path`). When `path` is set, do not use `url` as an image
 * source — it is cleared on the server for `orders/...` keys or may be a stale presign; previews use short-lived
 * presigned GETs from `/pickup-photos/{index}/link` only.
 */
const PREVIEW_FETCH_CONCURRENCY = 4;

export type PickupPhotoStripItem = {
  name: string;
  path?: string | null;
  url?: string | null;
};

function extractApiErrorMessage(errorData: unknown, fallback: string): string {
  const o = errorData as Record<string, unknown> | null | undefined;
  const message = typeof o?.message === 'string' ? o.message : '';
  const errors = o?.errors && typeof o.errors === 'object' ? (o.errors as Record<string, unknown>) : null;
  if (!errors) {
    return message || fallback;
  }
  const firstFieldErrors = Object.values(errors).find(
    (value) => Array.isArray(value) && (value as unknown[]).length > 0,
  ) as string[] | undefined;
  const firstDetail = firstFieldErrors?.[0];
  if (typeof firstDetail === 'string' && firstDetail.trim()) {
    return firstDetail;
  }
  return message || fallback;
}

const STRIP_ICONS = [Tent, ImageIcon, Camera, Mountain, ImageIcon] as const;

type Props = {
  orderId: number;
  photos: PickupPhotoStripItem[];
  onRemove: (index: number) => void;
  onDownload: (index: number) => void;
  removingIndex: number | null;
  /** Disables strip clicks and action buttons (e.g. while uploading elsewhere). */
  busy?: boolean;
  /** When false, hide delete controls (view-only pickup photos). */
  allowRemove?: boolean;
  /** Override presigned preview URL path (e.g. summary-row photos with row query string). */
  previewLinkPath?: (photoIndex: number) => string;
  onError?: (message: string) => void;
};

/** Presigned GET from `/link` state, or legacy URL only when there is no S3 `path`. */
function tileImageSrc(
  row: PickupPhotoStripItem,
  index: number,
  previewUrls: Record<number, string>,
): string {
  const signed = String(previewUrls[index] ?? '').trim();
  if (signed) return signed;
  if (String(row.path ?? '').trim()) return '';
  return String(row.url ?? '').trim();
}

export function PickupPhotosInteractiveStrip({
  orderId,
  photos,
  onRemove,
  onDownload,
  removingIndex,
  busy = false,
  allowRemove = true,
  previewLinkPath,
  onError,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewUrls, setPreviewUrls] = useState<Record<number, string>>({});
  const [stripInView, setStripInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const [stripEntered, setStripEntered] = useState(false);
  const [lightbox, setLightbox] = useState<{ index: number; src: string } | null>(null);
  const [openingIndex, setOpeningIndex] = useState<number | null>(null);
  const loadingRef = useRef<Set<number>>(new Set());

  const photosSig = useMemo(
    () =>
      photos
        .map((p, i) => `${i}:${String(p.path ?? '')}:${String(p.name ?? '')}`)
        .join('|'),
    [photos],
  );

  useEffect(() => {
    setActiveIndex((prev) => {
      if (photos.length === 0) return 0;
      return Math.min(prev, photos.length - 1);
    });
  }, [photos.length]);

  useEffect(() => {
    setPreviewUrls({});
    loadingRef.current = new Set();
    setStripEntered(false);
    const id = requestAnimationFrame(() => setStripEntered(true));
    return () => cancelAnimationFrame(id);
  }, [photosSig]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setStripInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStripInView(true);
        }
      },
      { root: null, rootMargin: '120px 0px', threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const fetchPreviewUrl = useCallback(
    async (index: number): Promise<string | null> => {
      const row = photos[index];
      if (!row) return null;

      const legacy = String(row.url ?? '').trim();
      if (!String(row.path ?? '').trim()) {
        return legacy || null;
      }

      try {
        const apiPath =
          previewLinkPath?.(index) ?? `/api/v1/crm/orders/${orderId}/pickup-photos/${index}/link`;
        const res = await fetchWithFallback(apiPath, { headers: { Accept: 'application/json' } });
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          onError?.(extractApiErrorMessage(json, 'Unable to load photo preview.'));
          return null;
        }
        return String((json?.data as Record<string, unknown> | undefined)?.url ?? '').trim() || null;
      } catch {
        onError?.('Unable to load photo preview.');
        return null;
      }
    },
    [orderId, photos, previewLinkPath, onError],
  );

  const openLightbox = useCallback(
    async (index: number) => {
      const row = photos[index];
      if (!row) return;

      let url = tileImageSrc(row, index, previewUrls);
      if (!url) {
        setOpeningIndex(index);
        const fetched = await fetchPreviewUrl(index);
        setOpeningIndex(null);
        if (!fetched) return;
        url = fetched;
        setPreviewUrls((prev) => (prev[index] === fetched ? prev : { ...prev, [index]: fetched }));
      }

      setLightbox({ index, src: url });
    },
    [photos, previewUrls, fetchPreviewUrl],
  );

  /** Load every tile preview once the strip is visible (bounded concurrency). */
  useEffect(() => {
    if (!stripInView || photos.length === 0) return;

    let cancelled = false;
    const queue = photos.map((_, i) => i);

    const worker = async () => {
      while (!cancelled && queue.length > 0) {
        const index = queue.shift();
        if (index === undefined) break;

        if (loadingRef.current.has(index)) continue;
        loadingRef.current.add(index);

        const url = await fetchPreviewUrl(index);
        loadingRef.current.delete(index);

        if (cancelled || !url) continue;

        setPreviewUrls((prev) => (prev[index] === url ? prev : { ...prev, [index]: url }));
      }
    };

    const workers = Array.from(
      { length: Math.min(PREVIEW_FETCH_CONCURRENCY, photos.length) },
      () => worker(),
    );

    void Promise.all(workers);

    return () => {
      cancelled = true;
    };
  }, [stripInView, photosSig, photos, fetchPreviewUrl]);

  if (photos.length === 0) {
    return null;
  }

  return (
    <div ref={rootRef} className="mt-3 w-full pb-1">
      <div
        className="pickup-strip grid min-h-[280px] w-full min-w-0 max-w-full items-stretch overflow-hidden rounded-xl border border-divider bg-subtle/30 md:min-h-[360px]"
        role="list"
        aria-label="Pickup photos"
        style={{
          gridTemplateColumns: photos
            .map((_, index) => (index === activeIndex ? 'minmax(0, 5fr)' : 'minmax(0, 1fr)'))
            .join(' '),
        }}
      >
        {photos.map((option, index) => {
          const isActive = activeIndex === index;
          const Icon = STRIP_ICONS[index % STRIP_ICONS.length]!;
          const imageSrc = tileImageSrc(option, index, previewUrls);
          const isRemoving = removingIndex === index;

          return (
            <div
              key={`strip-${index}-${String(option.path ?? '')}-${String(option.url ?? '')}`}
              role="listitem"
              aria-expanded={isActive}
              aria-label={`Pickup photo ${index + 1}${option.name ? `: ${option.name}` : ''}`}
              aria-disabled={busy || isRemoving}
              tabIndex={busy || isRemoving ? -1 : 0}
              onClick={() => {
                if (busy || isRemoving) return;
                setActiveIndex(index);
                void openLightbox(index);
              }}
              onKeyDown={(event) => {
                if (busy || isRemoving || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                setActiveIndex(index);
                void openLightbox(index);
              }}
              className={cn(
                'pickup-strip__tile group relative flex min-h-[200px] min-w-0 cursor-zoom-in flex-col justify-end overflow-hidden border-divider text-left outline-none',
                'focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-subtle',
                index < photos.length - 1 && 'border-r',
                isActive ? 'pickup-strip__tile--active z-10' : 'z-[1]',
                (busy || isRemoving) && 'cursor-wait',
                stripEntered && 'pickup-strip__tile--in',
              )}
              style={{
                ['--tile-i']: index,
              } as CSSProperties}
            >
              {imageSrc ? (
                <img
                  src={imageSrc}
                  alt=""
                  loading={isActive ? 'eager' : 'lazy'}
                  fetchPriority={isActive ? 'high' : 'low'}
                  decoding="async"
                  sizes={
                    isActive
                      ? '(max-width: 768px) 92vw, min(560px, 50vw)'
                      : '(max-width: 768px) 18vw, 72px'
                  }
                  className={cn(
                    'pointer-events-none absolute inset-0 h-full w-full object-cover',
                    isActive && 'pickup-strip__image--active',
                  )}
                />
              ) : (
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-subtle via-subtle-strong/40 to-subtle"
                  aria-hidden
                />
              )}

              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out"
                style={{
                  background: isActive
                    ? 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.38) 42%, transparent 100%)'
                    : 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.12) 55%, transparent 100%)',
                }}
              />

              <div className="relative z-[2] flex w-full flex-col gap-2 px-2 pb-3 pt-6 sm:px-3 sm:pb-4 sm:pt-8">
                <div className="flex items-end gap-2">
                  <div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white/25 bg-black/45 text-white shadow-md backdrop-blur-md transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-11 sm:w-11',
                      isActive && 'scale-105',
                    )}
                  >
                    <Icon size={isActive ? 22 : 18} strokeWidth={1.75} aria-hidden />
                  </div>
                </div>

                <div
                  className={cn(
                    'pointer-events-auto grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    isActive ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                  )}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-3">
                      <button
                        type="button"
                        className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                        disabled={
                          busy ||
                          isRemoving ||
                          openingIndex === index ||
                          (!option.path && !String(option.url ?? '').trim())
                        }
                        onClick={() => void openLightbox(index)}
                      >
                        {openingIndex === index ? 'Opening…' : 'Open'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                        disabled={busy || isRemoving || (!option.path && !String(option.url ?? '').trim())}
                        onClick={() => onDownload(index)}
                      >
                        <Download size={12} aria-hidden />
                        Download
                      </button>
                      {allowRemove ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose/40 bg-rose/15 px-2.5 py-1 text-[11px] font-semibold text-rose hover:bg-rose/25 disabled:opacity-50"
                        disabled={busy || isRemoving}
                        onClick={() => onRemove(index)}
                      >
                        <Trash2 size={12} aria-hidden />
                        {isRemoving ? 'Removing…' : 'Remove'}
                      </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ImageLightbox
        open={lightbox !== null}
        src={lightbox?.src ?? ''}
        alt={lightbox !== null ? photos[lightbox.index]?.name ?? 'Pickup photo' : ''}
        title={
          lightbox !== null
            ? photos[lightbox.index]?.name?.trim() || `Photo ${lightbox.index + 1}`
            : undefined
        }
        onClose={() => setLightbox(null)}
        onDownload={lightbox !== null ? () => onDownload(lightbox.index) : undefined}
      />
    </div>
  );
}
