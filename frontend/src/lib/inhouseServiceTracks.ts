import type { InhouseService } from './inhouseNav';

/** CRM-backed inhouse workflow tracks (excludes ITAD serialization queue UI). */
export type InhouseStatusTrack = Exclude<InhouseService, 'itad_serialization'>;

/**
 * Map a CRM service label to an inhouse workflow track.
 * Recycle is intentionally not mapped to Physical Destruction — only explicit
 * destruction / hardkill / shred labels use that track.
 */
export function trackForServiceLabel(label: string): InhouseStatusTrack | null {
  const n = String(label ?? '').trim().toLowerCase();
  if (!n) return null;
  if (n.includes('data wipe') || n.includes('datawipe') || n.includes('data_wipe') || n === 'wipe') {
    return 'data_wipe';
  }
  if (n.includes('buyback') || n.includes('buy back') || n.includes('buy-back')) {
    return 'buyback';
  }
  if (
    n.includes('physical') ||
    n.includes('destruction') ||
    n.includes('destroy') ||
    n.includes('hardkill') ||
    n.includes('hard kill') ||
    n.includes('shred')
  ) {
    return 'physical_destruction';
  }
  return null;
}

export function tracksForServices(services: string[]): Set<InhouseStatusTrack> {
  const out = new Set<InhouseStatusTrack>();
  for (const service of services) {
    const track = trackForServiceLabel(service);
    if (track) out.add(track);
  }
  return out;
}
