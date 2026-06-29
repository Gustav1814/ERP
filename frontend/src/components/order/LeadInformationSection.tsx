import { useEffect, useState } from 'react';
import { fetchJson } from '@/src/lib/api';
import { ImageLightbox } from '@/src/components/ui/ImageLightbox';
import { Empty, StatusNotice } from '@/src/components/ui';

type LeadInformationData = {
  found: boolean;
  lead_message?: string;
  gallery_images?: string[];
  message?: string;
};

type Props = {
  orderId: number;
};

export function LeadInformationSection({ orderId }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lead, setLead] = useState<LeadInformationData | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const json = await fetchJson(`/api/v1/crm/orders/${orderId}/lead-information`);
        if (cancelled) return;
        const data = (json?.data ?? null) as LeadInformationData | null;
        setLead(data);
      } catch (err) {
        if (cancelled) return;
        setLead(null);
        setError(err instanceof Error ? err.message : 'Unable to load lead information.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="glass-card p-6">
        <p className="label-mono">Lead information</p>
        <p className="mt-3 text-sm text-muted">Loading client submission…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card p-6">
        <p className="label-mono">Lead information</p>
        <StatusNotice tone="error" compact className="mt-3" title="Could not load lead information">
          {error}
        </StatusNotice>
      </div>
    );
  }

  if (!lead?.found) {
    return null;
  }

  const message = String(lead.lead_message ?? '').trim();
  const galleryImages = Array.isArray(lead.gallery_images)
    ? lead.gallery_images.map((url) => String(url ?? '').trim()).filter(Boolean)
    : [];

  if (!message && galleryImages.length === 0) {
    return null;
  }

  const activeImage = lightboxIndex != null ? galleryImages[lightboxIndex] ?? '' : '';

  return (
    <div className="glass-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label-mono">Lead information</p>
          <p className="mt-1 text-sm text-muted">Message and photos submitted by the client in CRM.</p>
        </div>
      </div>

      {message ? (
        <div className="mt-4 rounded-xl border border-divider bg-subtle px-4 py-3">
          <p className="label-mono">Client message</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg">{message}</p>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        <p className="label-mono">Client photos</p>
        {galleryImages.length === 0 ? (
          <Empty label="No client photos for this lead." />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {galleryImages.map((url, index) => (
              <button
                key={`${url}-${index}`}
                type="button"
                className="group relative aspect-square overflow-hidden rounded-xl border border-divider bg-subtle transition-[border-color,box-shadow] hover:border-accent/35 hover:shadow-sm"
                onClick={() => setLightboxIndex(index)}
                aria-label={`View client photo ${index + 1}`}
              >
                <img
                  src={url}
                  alt={`Client photo ${index + 1}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <ImageLightbox
        open={lightboxIndex != null && activeImage !== ''}
        src={activeImage}
        alt={lightboxIndex != null ? `Client photo ${lightboxIndex + 1}` : ''}
        title={lightboxIndex != null ? `Client photo ${lightboxIndex + 1}` : undefined}
        onClose={() => setLightboxIndex(null)}
        onDownload={() => {
          if (!activeImage) return;
          window.open(activeImage, '_blank', 'noopener,noreferrer');
        }}
      />
    </div>
  );
}
