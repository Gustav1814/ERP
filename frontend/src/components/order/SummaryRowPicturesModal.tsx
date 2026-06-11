import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ImageIcon, ImagePlus, X } from 'lucide-react';
import { ModalFrame } from '@/src/components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmRemoveRecord } from '@/src/lib/confirmAction';
import {
  extractApiErrorMessage,
  fetchWithFallback,
  postFormDataExpectJson,
  putBlobToPresignedUrl,
  type FormDataPostResult,
} from '@/src/lib/api';
import { orderPatchFromApiData } from '@/src/lib/orderPatchFromApi';
import { PickupPhotosInteractiveStrip, type PickupPhotoStripItem } from '@/src/components/order/PickupPhotosInteractiveStrip';
import {
  normalizeSummaryRowPhotos,
  summaryRowPhotoIdentityFromSummary,
  summaryRowPhotoQuery,
  type SummaryRowPhotoItem,
} from '@/src/lib/summaryRowPictures';

type Props = {
  open: boolean;
  onClose: () => void;
  orderId: number;
  rowLabel: string;
  serialNumber: string;
  orderIdRef: string;
  pictures: SummaryRowPhotoItem[];
  canEdit: boolean;
  onPicturesSaved: (pictures: SummaryRowPhotoItem[], orderPatch?: ReturnType<typeof orderPatchFromApiData>) => void;
};

export function SummaryRowPicturesModal({
  open,
  onClose,
  orderId,
  rowLabel,
  serialNumber,
  orderIdRef,
  pictures: picturesProp,
  canEdit,
  onPicturesSaved,
}: Props) {
  const confirmAction = useConfirmAction();
  const [photos, setPhotos] = useState<SummaryRowPhotoItem[]>(() => normalizeSummaryRowPhotos(picturesProp));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [removingIndex, setRemovingIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const identity = useMemo(
    () => summaryRowPhotoIdentityFromSummary({ serial_number: serialNumber, order_id: orderIdRef }),
    [serialNumber, orderIdRef],
  );
  const rowQs = useMemo(() => summaryRowPhotoQuery(identity), [identity]);

  useEffect(() => {
    if (!open) return;
    setPhotos(normalizeSummaryRowPhotos(picturesProp));
    setError('');
  }, [open, picturesProp]);

  const stripPhotos: PickupPhotoStripItem[] = useMemo(
    () => photos.map((p) => ({ name: p.name, path: p.path, url: p.url })),
    [photos],
  );

  const applyMergedFromServer = useCallback(
    (merged: unknown, orderData: unknown) => {
      const normalized = normalizeSummaryRowPhotos(merged);
      setPhotos(normalized);
      const patch = orderData ? orderPatchFromApiData(orderData) : {};
      onPicturesSaved(normalized, patch);
    },
    [onPicturesSaved],
  );

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from<File>(event.target.files ?? []);
    event.target.value = '';
    if (!files.length || !canEdit) return;

    if (!identity.serial_number && !identity.order_id) {
      setError('Add a serial number or order ID on this row before uploading photos.');
      return;
    }

    setUploading(true);
    setError('');
    try {
      const presignPath = `/api/v1/crm/orders/${orderId}/summary-row-photos/presign`;
      const presignRes = await fetchWithFallback(presignPath, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          ...identity,
          files: files.map((file) => ({ name: file.name, size: file.size })),
        }),
      });
      const presignJson = (await presignRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!presignRes.ok && presignRes.status !== 409) {
        throw new Error(extractApiErrorMessage(presignJson, 'Unable to prepare photo upload.'));
      }

      let result: FormDataPostResult | null = null;

      if (presignRes.ok) {
        const uploadsUnknown = (presignJson?.data as Record<string, unknown> | undefined)?.uploads;
        const uploads = Array.isArray(uploadsUnknown) ? uploadsUnknown : [];
        const slotsOk =
          uploads.length === files.length &&
          uploads.every(
            (u) =>
              u &&
              typeof u === 'object' &&
              typeof (u as { url?: string }).url === 'string' &&
              typeof (u as { path?: string }).path === 'string',
          );

        if (slotsOk) {
          const slots = uploads as Array<{ path: string; url: string; headers?: Record<string, string> }>;
          try {
            await Promise.all(
              slots.map((slot, i) => putBlobToPresignedUrl(slot.url, files[i], slot.headers ?? {})),
            );
            const registerRes = await fetchWithFallback(
              `/api/v1/crm/orders/${orderId}/summary-row-photos/register`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Accept: 'application/json',
                  'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                  ...identity,
                  rows: slots.map((slot, i) => ({ path: slot.path, name: files[i].name })),
                }),
              },
            );
            const registerJson = (await registerRes.json().catch(() => ({}))) as Record<string, unknown>;
            if (registerRes.ok) {
              result = { ok: true, status: registerRes.status, json: registerJson };
            }
          } catch {
            result = null;
          }
        }
      }

      if (!result) {
        const formData = new FormData();
        for (const file of files) {
          formData.append('summary_photos[]', file);
        }
        if (identity.serial_number) {
          formData.append('serial_number', identity.serial_number);
        }
        if (identity.order_id) {
          formData.append('order_id', identity.order_id);
        }
        result = await postFormDataExpectJson(
          `/api/v1/crm/orders/${orderId}/summary-row-photos`,
          formData,
        );
      }

      if (!result.ok) {
        throw new Error(extractApiErrorMessage(result.json, 'Unable to upload photos.'));
      }
      applyMergedFromServer(result.json?.data, result.json?.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photos.');
    } finally {
      setUploading(false);
    }
  };

  const previewLinkPath = useCallback(
    (photoIndex: number) => {
      const base = `/api/v1/crm/orders/${orderId}/summary-row-photos/${photoIndex}/link${rowQs}`;
      return base;
    },
    [orderId, rowQs],
  );

  const openPhotoLink = async (photoIndex: number, download: boolean) => {
    const apiPath = previewLinkPath(photoIndex);
    const withDownload =
      download && !apiPath.includes('download=')
        ? `${apiPath}${apiPath.includes('?') ? '&' : '?'}download=1`
        : apiPath;
    setError('');
    try {
      const res = await fetchWithFallback(withDownload, { headers: { Accept: 'application/json' } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractApiErrorMessage(json, 'Unable to load photo.'));
        return;
      }
      const url = String((json?.data as { url?: string } | undefined)?.url ?? '').trim();
      if (!url) {
        setError('No file link returned.');
        return;
      }
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = photos[photoIndex]?.name ?? 'photo.jpg';
        a.rel = 'noopener';
        a.click();
        return;
      }
      const popup = window.open(url, '_blank', 'noopener,noreferrer');
      if (!popup) {
        setError('Popup blocked. Allow pop-ups or use Download.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open photo.');
    }
  };

  const removePhotoAt = async (photoIndex: number) => {
    if (!canEdit) return;
    if (!(await confirmAction(confirmRemoveRecord('this device photo')))) return;
    setError('');
    setRemovingIndex(photoIndex);
    try {
      const res = await fetchWithFallback(
        `/api/v1/crm/orders/${orderId}/summary-row-photos/${photoIndex}${rowQs}`,
        { method: 'DELETE', headers: { Accept: 'application/json' } },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(extractApiErrorMessage(json, 'Unable to remove photo.'));
        return;
      }
      applyMergedFromServer(json?.data, json?.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove photo.');
    } finally {
      setRemovingIndex(null);
    }
  };

  if (!open) return null;

  const hasPhotos = photos.length > 0;

  return (
    <ModalFrame onBackdropClick={onClose} panelClassName="max-w-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label-mono">Device pictures</p>
          <h3 className="font-display mt-1 text-lg font-semibold text-fg">{rowLabel || 'Summary row'}</h3>
          <p className="mt-1 text-xs text-muted">
            {hasPhotos
              ? `${photos.length} photo${photos.length === 1 ? '' : 's'} on this line`
              : 'No photos uploaded yet'}
          </p>
        </div>
        <button type="button" className="btn-secondary px-2 py-2" onClick={onClose} aria-label="Close">
          <X size={16} aria-hidden />
        </button>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-sm text-rose">{error}</p>
      ) : null}

      <div className="mt-4">
        {hasPhotos ? (
          <PickupPhotosInteractiveStrip
            orderId={orderId}
            photos={stripPhotos}
            previewLinkPath={previewLinkPath}
            onRemove={removePhotoAt}
            onDownload={(index) => void openPhotoLink(index, true)}
            onOpenInNewTab={(index) => void openPhotoLink(index, false)}
            removingIndex={removingIndex}
            busy={uploading}
            allowRemove={canEdit}
            onError={setError}
          />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-divider bg-subtle/40 px-6 py-10 text-center">
            <ImageIcon size={32} className="text-muted" aria-hidden />
            <p className="mt-2 text-sm text-muted">No pictures for this device yet.</p>
          </div>
        )}
      </div>

      {canEdit ? (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
            multiple
            className="sr-only"
            onChange={(e) => void handleUpload(e)}
          />
          <button
            type="button"
            className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={14} aria-hidden />
            {uploading ? 'Uploading…' : hasPhotos ? 'Add photos' : 'Upload photos'}
          </button>
        </div>
      ) : null}
    </ModalFrame>
  );
}
