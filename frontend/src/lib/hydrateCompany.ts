import { type Company, type OrderDetailRow } from '@/src/data/companies';
import { normalizeErpOrderStatus, normalizeErpOrderStatuses } from '@/src/lib/erpOrderStatus';
import {
  filterCurrentStatusesBySelectedServices,
  flattenErpOrderCurrentStatuses,
  normalizeErpOrderCurrentStatuses,
} from '@/src/lib/erpOrderCurrentStatuses';
import { normalizeManualServices, stripEquipmentOnlyServiceLabel } from '@/src/lib/crmManualServices';
import { sortOrdersNewestFirst } from '@/src/lib/sortByRecency';

/** Normalize CRM API company payload into `Company` shape used by the ERP UI. */
export function hydrateCompany(company: any): Company {
  const c = company ?? {};
  const orders = Array.isArray(c?.orders) ? c.orders : [];
  const addresses = Array.isArray(c?.addresses) ? c.addresses : [];

  return {
    ...c,
    primary_contact_name: c?.primary_contact_name ?? '',
    project_manager: c?.project_manager ?? '',
    primary_email: c?.primary_email ?? '',
    primary_phone: c?.primary_phone ?? '',
    customer_type: c?.customer_type ?? '',
    lead_channel: c?.lead_channel ?? '',
    hear_about_us: c?.hear_about_us ?? '',
    created_at: c?.created_at ?? new Date().toISOString(),
    addresses,
    orders: sortOrdersNewestFirst(
      orders.map((order: any) => {
      const crm_payload_json = order?.crm_payload_json ?? null;
      const serviceLabels = stripEquipmentOnlyServiceLabel(
        normalizeManualServices(crm_payload_json),
        String(order?.type_of_equipment ?? ''),
      );
      const currentStatuses = filterCurrentStatusesBySelectedServices(
        normalizeErpOrderCurrentStatuses(order?.current_statuses, order?.statuses ?? order?.status),
        serviceLabels,
        crm_payload_json,
      );
      const statuses = flattenErpOrderCurrentStatuses(currentStatuses);

      return {
      ...order,
      crm_payload_json,
      source_order_id: order?.source_order_id ?? '',
      title: order?.title ?? '',
      type_of_equipment: order?.type_of_equipment ?? '',
      quantity: order?.quantity ?? '',
      estimate_value: Number(order?.estimate_value ?? 0),
      pickup_cost: Number(order?.pickup_cost ?? 0),
      pickup_cost_status: order?.pickup_cost_status ?? 'pending',
      current_statuses: currentStatuses,
      statuses,
      status: normalizeErpOrderStatus(statuses),
      qualify_status: order?.qualify_status ?? 'pending',
      start_date: order?.start_date ?? '',
      pickup_date: order?.pickup_date ?? '',
      pickup_inbound_source: order?.pickup_inbound_source ?? null,
      pickup_inbound_count:
        order?.pickup_inbound_count != null && order?.pickup_inbound_count !== ''
          ? Number(order.pickup_inbound_count)
          : null,
      pickup_total_weight_lbs:
        order?.pickup_total_weight_lbs != null && order?.pickup_total_weight_lbs !== ''
          ? Number(order.pickup_total_weight_lbs)
          : null,
      pickup_photos_json: Array.isArray(order?.pickup_photos_json) ? order.pickup_photos_json : [],
      lead_images_json: Array.isArray(order?.lead_images_json) ? order.lead_images_json : [],
      pickup_notes:
        order?.pickup_notes != null && String(order.pickup_notes).trim() !== ''
          ? String(order.pickup_notes).trim()
          : null,
      pickup_signature:
        order?.pickup_signature != null && String(order.pickup_signature).trim() !== ''
          ? String(order.pickup_signature).trim()
          : null,
      serialization_pending_at: order?.serialization_pending_at != null ? String(order.serialization_pending_at) : undefined,
      picked_up_at: order?.picked_up_at != null ? String(order.picked_up_at) : undefined,
      marketplace_pushed_at:
        order?.marketplace_pushed_at != null ? String(order.marketplace_pushed_at) : null,
      updated_at: order?.updated_at != null ? String(order.updated_at) : undefined,
      services: serviceLabels,
      attachments: order?.attachments_json ?? [],
      detail_rows: Array.isArray(order?.detail_rows)
        ? order.detail_rows
        : Array.isArray((order as { detailRows?: unknown })?.detailRows)
          ? (order as { detailRows: OrderDetailRow[] }).detailRows
          : [],
    };
      }),
    ),
  };
}
