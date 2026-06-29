import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import {
  extractApiErrorMessage,
  fetchJson,
  fetchWithFallback,
  postFormDataExpectJson,
  putBlobToPresignedUrl,
  type FormDataPostResult,
} from '@/src/lib/api';
import { orderPatchFromApiData, type OrderSavedPatch } from '@/src/lib/orderPatchFromApi';
import { PickupPhotosInteractiveStrip, type PickupPhotoStripItem } from '@/src/components/order/PickupPhotosInteractiveStrip';
import { Empty, StatusNotice } from '@/src/components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmRemoveRecord } from '@/src/lib/confirmAction';

type Props = {
  orderId: number;
  message?: string | null;
  images?: unknown[] | null;
  canEdit: boolean;
  onSaved?: (patch: OrderSavedPatch, apiData?: unknown) => void;
};

function normalizeLeadImages(items: unknown[]): PickupPhotoStripItem[] {
  const map = new Map<string, PickupPhotoStripItem>();

  items.forEach((item, idx) => {
    let next: PickupPhotoStripItem | null = null;
    if (typeof item === 'string') {
      const name = item.trim();
      if (!name) return;
      next = { name };
    } else if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      const name = String(row.name ?? '').trim();
      const url = String(row.url ?? '').trim();
      const path = String(row.path ?? '').trim();
      if (!name && !url && !path) return;
      next = {
        name: name || (path ? path.split('/').pop() || 'photo.jpg' : 'photo.jpg'),
        url: url || undefined,
        path: path || null,
      };
    }
    if (!next) return;

    const pathKey = String(next.path ?? '').trim();
    const urlKey = String(next.url ?? '').trim();
    const dedupeKey = pathKey
      ? `path:${pathKey}`
      : urlKey
        ? `url:${urlKey}`
        : `legacy:${idx}:${next.name.trim().toLowerCase()}`;
    if (!map.has(dedupeKey)) {
      map.set(dedupeKey, next);
    }
  });

  return Array.from(map.values());
}

export function LeadInformationSection({ orderId, message, images, canEdit, onSaved }: Props) {
  const confirmAction = useConfirmAction();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const persistedMessage = String(message ?? '');
  const [draftMessage, setDraftMessage] = useState(persistedMessage);
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [isSavingMessage, setIsSavingMessage] = useState(false);
  const [messageError, setMessageError] = useState('');

  const [leadImages, setLeadImages] = useState<PickupPhotoStripItem[]>(() =>
    normalizeLeadImages(Array.isArray(images) ? images : []),
  );
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [removingImageIndex, setRemovingImageIndex] = useState<number | null>(null);
  const [imageError, setImageError] = useState('');

  const imagesSig = useMemo(
    () =>
      (Array.isArray(images) ? images : [])
        .map((item, index) => {
          if (typeof item === 'string') return `${index}:${item}`;
          if (item && typeof item === 'object') {
            const row = item as Record<string, unknown>;
            return `${index}:${String(row.path ?? '')}:${String(row.url ?? '')}:${String(row.name ?? '')}`;
          }
          return `${index}:`;
        })
        .join('|'),
    [images],
  );

  useEffect(() => {
    if (!isEditingMessage) {
      setDraftMessage(persistedMessage);
    }
  }, [persistedMessage, isEditingMessage]);

  useEffect(() => {
    const normalized = normalizeLeadImages(Array.isArray(images) ? images : []);
    if (normalized.length > 0) {
      setLeadImages(normalized);
    }
  }, [imagesSig, orderId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const json = await fetchJson(`/api/v1/crm/orders/${orderId}`);
        if (cancelled) return;
        const data = json?.data as Record<string, unknown> | undefined;
        if (!data) return;
        const fromApi = normalizeLeadImages(
          Array.isArray(data.lead_images_json) ? data.lead_images_json : [],
        );
        if (fromApi.length > 0) {
          setLeadImages(fromApi);
        }
      } catch {
        // Order detail may be unavailable; parent props remain the fallback.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const applyOrderPatch = (order: unknown) => {
    const patch = orderPatchFromApiData(order);
    if (onSaved && Object.keys(patch).length > 0) {
      onSaved(patch, order);
    }
    if (patch.lead_images_json !== undefined) {
      setLeadImages(normalizeLeadImages(patch.lead_images_json ?? []));
    }
  };

  const saveMessage = async () => {
    setIsSavingMessage(true);
    setMessageError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ message: draftMessage }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to save client message.'));
      }
      applyOrderPatch(json?.data);
      setIsEditingMessage(false);
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : 'Unable to save client message.');
    } finally {
      setIsSavingMessage(false);
    }
  };

  const cancelMessageEdit = () => {
    setDraftMessage(persistedMessage);
    setMessageError('');
    setIsEditingMessage(false);
  };

  const handleImagesUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const list = input.files;
    if (!list?.length) return;

    const seen = new Set<string>();
    const files: File[] = [];
    for (const file of Array.from(list) as File[]) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (seen.has(key)) continue;
      seen.add(key);
      files.push(file);
    }
    if (!files.length) return;

    setIsUploadingImages(true);
    setImageError('');
    try {
      const presignRes = await fetchWithFallback(`/api/v1/crm/orders/${orderId}/lead-images/presign`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          files: files.map((f) => ({ name: f.name, size: f.size })),
        }),
      });

      const presignJson = (await presignRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!presignRes.ok && presignRes.status !== 409) {
        throw new Error(extractApiErrorMessage(presignJson, 'Unable to prepare client photo upload.'));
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
            const registerRes = await fetchWithFallback(`/api/v1/crm/orders/${orderId}/lead-images/register`, {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: JSON.stringify({
                rows: slots.map((slot, i) => ({ path: slot.path, name: files[i].name })),
              }),
            });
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
          formData.append('lead_images[]', file);
        }
        result = await postFormDataExpectJson(`/api/v1/crm/orders/${orderId}/lead-images`, formData);
      }

      if (!result.ok) {
        throw new Error(extractApiErrorMessage(result.json, 'Unable to upload client photos.'));
      }

      const json = result.json;
      const mergedFromServer = Array.isArray(json?.data) ? json.data : [];
      const normalized = normalizeLeadImages(mergedFromServer);
      if (normalized.length === 0) {
        setImageError(
          String(json?.message ?? '').trim() ||
            'Upload finished but no photo list was returned. Check API response and storage permissions.',
        );
        return;
      }

      setLeadImages(normalized);
      applyOrderPatch(json?.order);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload client photos.');
    } finally {
      setIsUploadingImages(false);
      input.value = '';
    }
  };

  const removeImageAt = async (imageIndex: number) => {
    if (!(await confirmAction(confirmRemoveRecord('this client photo')))) return;
    setImageError('');
    setRemovingImageIndex(imageIndex);
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${orderId}/lead-images/${imageIndex}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to remove client photo.'));
      }

      const mergedFromServer = Array.isArray(json?.data) ? json.data : [];
      setLeadImages(normalizeLeadImages(mergedFromServer));
      applyOrderPatch(json?.order);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to remove client photo.');
    } finally {
      setRemovingImageIndex(null);
    }
  };

  const openImageDownload = async (imageIndex: number) => {
    setImageError('');
    try {
      const res = await fetchWithFallback(
        `/api/v1/crm/orders/${orderId}/lead-images/${imageIndex}/link?download=1`,
        { headers: { Accept: 'application/json' } },
      );
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, 'Unable to get client photo link.'));
      }
      const url = String((json?.data as Record<string, unknown> | undefined)?.url ?? '').trim();
      if (!url) {
        setImageError('No file link returned.');
        return;
      }
      const safeName = String(leadImages[imageIndex]?.name ?? '').trim() || 'photo.jpg';
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      a.rel = 'noopener';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not download client photo.');
    }
  };

  const hasMessage = persistedMessage.trim() !== '';
  const hasImages = leadImages.length > 0;
  if (!hasMessage && !hasImages && !canEdit) {
    return null;
  }

  return (
    <div className="glass-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label-mono">Lead information</p>
          <p className="mt-1 text-sm text-muted">Client message and photos from CRM.</p>
        </div>
        {canEdit ? (
          isEditingMessage ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={cancelMessageEdit}
                disabled={isSavingMessage}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void saveMessage()}
                disabled={isSavingMessage}
              >
                {isSavingMessage ? 'Saving…' : 'Save'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs"
              onClick={() => setIsEditingMessage(true)}
            >
              Edit message
            </button>
          )
        ) : null}
      </div>

      {messageError ? (
        <StatusNotice tone="error" compact className="mt-3" title="Could not save client message">
          {messageError}
        </StatusNotice>
      ) : null}

      <div className="mt-4 rounded-xl border border-divider bg-subtle px-4 py-3">
        <p className="label-mono">Client message</p>
        {isEditingMessage ? (
          <textarea
            value={draftMessage}
            onChange={(e) => setDraftMessage(e.target.value)}
            rows={8}
            placeholder="Enter client message"
            className="mt-2 w-full resize-y rounded-lg border border-divider bg-card px-3 py-2 text-sm leading-relaxed text-fg outline-none focus:border-accent/50"
          />
        ) : persistedMessage.trim() ? (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg">{persistedMessage}</p>
        ) : (
          <p className="mt-2 text-sm text-muted">No client message yet.</p>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="label-mono">Client photos</p>
          {canEdit ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif,.heic,.heif"
                className="sr-only"
                tabIndex={-1}
                disabled={isUploadingImages || removingImageIndex !== null}
                onChange={(e) => void handleImagesUpload(e)}
              />
              <button
                type="button"
                aria-label="Upload client photos"
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isUploadingImages || removingImageIndex !== null}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={14} />
                {isUploadingImages ? 'Uploading…' : 'Upload photos'}
              </button>
            </>
          ) : null}
        </div>

        {imageError ? (
          <StatusNotice tone="error" compact title="Client photos">
            {imageError}
          </StatusNotice>
        ) : null}

        {leadImages.length === 0 ? (
          <Empty label="No client photos for this lead." />
        ) : (
          <PickupPhotosInteractiveStrip
            orderId={orderId}
            photos={leadImages}
            onRemove={(idx) => void removeImageAt(idx)}
            onDownload={(idx) => void openImageDownload(idx)}
            removingIndex={removingImageIndex}
            busy={isUploadingImages}
            allowRemove={canEdit}
            previewLinkPath={(index) => `/api/v1/crm/orders/${orderId}/lead-images/${index}/link`}
            onError={(m) => setImageError(m)}
          />
        )}
      </div>
    </div>
  );
}
