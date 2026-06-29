/**
 * Fields from `PATCH /api/v1/crm/orders/:id` response `data` that parent lists should merge
 * so `pickup_address_id` / `pickup_date` stay in sync (not only `crm_payload_json`).
 */
import type { ErpOrderStatus } from '@/src/lib/erpOrderStatus';
import type { ErpOrderCurrentStatuses } from '@/src/lib/erpOrderCurrentStatuses';

export type OrderSavedPatch = {
  crm_payload_json?: Record<string, unknown> | null;
  status?: ErpOrderStatus;
  statuses?: ErpOrderStatus[];
  current_statuses?: ErpOrderCurrentStatuses;
  pickup_address_id?: number | null;
  pickup_date?: string | null;
  pickup_inbound_source?: 'pallets' | 'bins' | null;
  pickup_inbound_count?: number | null;
  pickup_total_weight_lbs?: number | null;
  pickup_photos_json?: unknown[] | null;
  pickup_notes?: string | null;
  pickup_signature?: string | null;
  marketplace_pushed_at?: string | null;
  message?: string | null;
  lead_images_json?: unknown[] | null;
};

export function orderPatchFromApiData(data: unknown): OrderSavedPatch {
  if (!data || typeof data !== 'object') return {};
  const o = data as Record<string, unknown>;
  const patch: OrderSavedPatch = {};

  if ('crm_payload_json' in o) {
    patch.crm_payload_json =
      o.crm_payload_json === undefined ? undefined : ((o.crm_payload_json as Record<string, unknown>) ?? null);
  }
  if ('status' in o) {
    patch.status = String(o.status ?? 'scheduled') as ErpOrderStatus;
  }
  if ('statuses' in o && Array.isArray(o.statuses)) {
    patch.statuses = o.statuses.map((status) => String(status) as ErpOrderStatus);
  }
  if ('current_statuses' in o && o.current_statuses && typeof o.current_statuses === 'object') {
    patch.current_statuses = o.current_statuses as ErpOrderCurrentStatuses;
  }
  if ('pickup_address_id' in o) {
    const v = o.pickup_address_id;
    if (v === null || v === undefined || v === '') {
      patch.pickup_address_id = null;
    } else {
      const n = Number(v);
      patch.pickup_address_id = Number.isFinite(n) && n > 0 ? n : null;
    }
  }
  if ('pickup_date' in o) {
    const d = o.pickup_date;
    if (d === null || d === undefined || d === '') {
      patch.pickup_date = null;
    } else {
      patch.pickup_date = String(d).slice(0, 10);
    }
  }
  if ('pickup_inbound_source' in o) {
    const s = o.pickup_inbound_source;
    if (s === null || s === undefined || s === '') {
      patch.pickup_inbound_source = null;
    } else {
      const t = String(s).trim();
      patch.pickup_inbound_source = t === 'pallets' || t === 'bins' ? t : null;
    }
  }
  if ('pickup_inbound_count' in o) {
    const n = o.pickup_inbound_count;
    if (n === null || n === undefined || n === '') {
      patch.pickup_inbound_count = null;
    } else {
      const v = Number(n);
      patch.pickup_inbound_count = Number.isFinite(v) ? v : null;
    }
  }
  if ('pickup_total_weight_lbs' in o) {
    const w = o.pickup_total_weight_lbs;
    if (w === null || w === undefined || w === '') {
      patch.pickup_total_weight_lbs = null;
    } else {
      const v = Number(w);
      patch.pickup_total_weight_lbs = Number.isFinite(v) ? v : null;
    }
  }
  if ('pickup_photos_json' in o) {
    const p = o.pickup_photos_json;
    if (p === null || p === undefined) {
      patch.pickup_photos_json = null;
    } else if (Array.isArray(p)) {
      patch.pickup_photos_json = p;
    }
  }
  if ('pickup_notes' in o) {
    const n = o.pickup_notes;
    patch.pickup_notes = n === null || n === undefined || n === '' ? null : String(n);
  }
  if ('pickup_signature' in o) {
    const s = o.pickup_signature;
    patch.pickup_signature = s === null || s === undefined || s === '' ? null : String(s);
  }
  if ('marketplace_pushed_at' in o) {
    const pushed = o.marketplace_pushed_at;
    patch.marketplace_pushed_at =
      pushed === null || pushed === undefined || pushed === '' ? null : String(pushed);
  }
  if ('message' in o) {
    const message = o.message;
    patch.message = message === null || message === undefined ? null : String(message);
  }
  if ('lead_images_json' in o) {
    const images = o.lead_images_json;
    if (images === null || images === undefined) {
      patch.lead_images_json = null;
    } else if (Array.isArray(images)) {
      patch.lead_images_json = images;
    }
  }

  return patch;
}
