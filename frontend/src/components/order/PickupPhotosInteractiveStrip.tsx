import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Image as ImageIcon, Mountain, Tent, Trash2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { fetchWithFallback } from '@/src/lib/api';

/**
 * Pickup photos are stored on S3 (object key in `path`). When `path` is set, do not use `url` as an image
 * source — it is cleared on the server for `orders/...` keys or may be a stale presign; previews use short-lived
 * presigned GETs from `/pickup-photos/{index}/link` only. Only the active strip tile and its neighbors decode images.
 */
const PREVIEW_NEIGHBOR_RADIUS = 1;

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
  onOpenInNewTab: (index: number) => void;
  removingIndex: number | null;
  /** Disables strip clicks and action buttons (e.g. while uploading elsewhere). */
  busy?: boolean;
  onError?: (message: string) => void;
};

function indexInPreviewWindow(index: number, activeIndex: number, photoCount: number): boolean {
  if (photoCount === 0) return false;
  return Math.abs(index - activeIndex) <= PREVIEW_NEIGHBOR_RADIUS;
}

/** Presigned GET from `/link` state, or legacy URL only when there is no S3 `path`. */
function tileImageSrc(
  row: PickupPhotoStripItem,
  index: number,
  previewUrls: Record<number, string>,
  showImage: boolean,
): string {
  if (!showImage) return '';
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
  onOpenInNewTab,
  removingIndex,
  busy = false,
  onError,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [animated, setAnimated] = useState<number[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<number, string>>({});
  const [stripInView, setStripInView] = useState(() => typeof IntersectionObserver === 'undefined');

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
    const timers: ReturnType<typeof setTimeout>[] = [];
    setAnimated([]);
    photos.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          setAnimated((prev) => (prev.includes(i) ? prev : [...prev, i]));
        }, 120 * i),
      );
    });
    return () => timers.forEach((t) => clearTimeout(t));
  }, [photosSig, photos.length]);

  useEffect(() => {
    setPreviewUrls({});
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

  useEffect(() => {
    if (photos.length === 0 || !stripInView) return;
    let cancelled = false;

    const loadPathPreview = async (index: number) => {
      const row = photos[index];
      if (!row?.path) return;

      try {
        const res = await fetchWithFallback(
          `/api/v1/crm/orders/${orderId}/pickup-photos/${index}/link`,
          { headers: { Accept: 'application/json' } },
        );
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (cancelled) return;
        if (!res.ok) {
          onError?.(extractApiErrorMessage(json, 'Unable to load photo preview.'));
          return;
        }
        const url = String((json?.data as Record<string, unknown> | undefined)?.url ?? '').trim();
        if (url) {
          setPreviewUrls((prev) => (prev[index] ? prev : { ...prev, [index]: url }));
        }
      } catch {
        if (!cancelled) onError?.('Unable to load photo preview.');
      }
    };

    const want = new Set<number>();
    for (let d = -PREVIEW_NEIGHBOR_RADIUS; d <= PREVIEW_NEIGHBOR_RADIUS; d++) {
      const i = activeIndex + d;
      if (i >= 0 && i < photos.length) want.add(i);
    }
    want.forEach((i) => {
      const row = photos[i];
      if (row?.path) {
        void loadPathPreview(i);
      } else {
        const u = String(row?.url ?? '').trim();
        if (u) {
          setPreviewUrls((prev) => (prev[i] ? prev : { ...prev, [i]: u }));
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderId, photos, photosSig, activeIndex, onError, stripInView]);

  if (photos.length === 0) {
    return null;
  }

  return (
    <div ref={rootRef} className="mt-3 w-full overflow-x-auto pb-1">
      <div
        className="flex min-h-[280px] w-full min-w-[min(100%,520px)] max-w-full items-stretch overflow-hidden rounded-xl border border-divider bg-subtle/30 md:min-h-[360px]"
        role="list"
        aria-label="Pickup photos"
      >
        {photos.map((option, index) => {
          const isActive = activeIndex === index;
          const Icon = STRIP_ICONS[index % STRIP_ICONS.length]!;
          const showImage = indexInPreviewWindow(index, activeIndex, photos.length);
          const imageSrc = tileImageSrc(option, index, previewUrls, showImage);
          const revealed = animated.includes(index);
          const isRemoving = removingIndex === index;

          return (
            <button
              key={`strip-${index}-${String(option.path ?? '')}-${String(option.url ?? '')}`}
              type="button"
              role="listitem"
              aria-expanded={isActive}
              aria-label={`Pickup photo ${index + 1}`}
              disabled={busy || isRemoving}
              onClick={() => {
                if (busy || isRemoving) return;
                if (index !== activeIndex) {
                  setActiveIndex(index);
                } else {
                  onOpenInNewTab(index);
                }
              }}
              className={cn(
                'group relative flex min-h-[200px] flex-1 flex-col justify-end overflow-hidden text-left transition-[flex-grow,box-shadow,filter] duration-700 ease-in-out outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-subtle',
                isActive ? 'min-w-[100px] shadow-lg' : 'min-w-[48px] hover:brightness-110',
              )}
              style={{
                flex: isActive ? '6 1 0%' : '1 1 0%',
                zIndex: isActive ? 10 : 1,
                borderRightWidth: index < photos.length - 1 ? 1 : 0,
                borderColor: 'var(--color-divider, #e5e5e5)',
                backgroundColor: 'var(--color-subtle, #f4f4f5)',
                opacity: revealed ? 1 : 0,
                transform: revealed ? 'translateX(0)' : 'translateX(-24px)',
                transitionProperty: 'flex-grow, opacity, transform, box-shadow, filter',
              }}
            >
              {imageSrc ? (
                <img
                  src={imageSrc}
                  alt=""
                  loading={isActive ? 'eager' : 'lazy'}
                  fetchPriority={isActive ? 'high' : 'low'}
                  decoding="async"
                  sizes={isActive ? '(max-width: 768px) 90vw, min(560px, 45vw)' : '80px'}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              ) : null}

              <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                style={{
                  background: isActive
                    ? 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.35) 45%, transparent 100%)'
                    : 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 65%)',
                }}
              />

              <div className="relative z-[2] flex w-full flex-col gap-2 px-3 pb-4 pt-8">
                <div className="flex items-end gap-3">
                  <div
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white/25 bg-black/45 text-white shadow-md backdrop-blur-md transition-transform duration-300',
                      isActive && 'scale-105',
                    )}
                  >
                    <Icon size={22} strokeWidth={1.75} aria-hidden />
                  </div>
                </div>

                {isActive ? (
                  <div
                    className="pointer-events-auto flex flex-wrap items-center gap-2 border-t border-white/15 pt-3"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                      disabled={busy || isRemoving || (!option.path && !String(option.url ?? '').trim())}
                      onClick={() => onOpenInNewTab(index)}
                    >
                      Open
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
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose/40 bg-rose/15 px-2.5 py-1 text-[11px] font-semibold text-rose hover:bg-rose/25 disabled:opacity-50"
                      disabled={busy || isRemoving}
                      onClick={() => onRemove(index)}
                    >
                      <Trash2 size={12} aria-hidden />
                      {isRemoving ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
