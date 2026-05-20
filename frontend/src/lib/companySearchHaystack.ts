import { type Company } from '@/src/data/companies';

/** Lowercase text blob used to match company list search (includes HB order ids). */
export function companySearchHaystack(company: Company): string {
  const orderHaystack = (company.orders ?? [])
    .flatMap((order) => [order.source_order_id, order.title, String(order.id)])
    .filter(Boolean)
    .join(' ');
  return [
    company.name,
    company.primary_email,
    company.primary_phone,
    company.primary_contact_name,
    company.project_manager,
    company.customer_type,
    company.lead_channel,
    orderHaystack,
  ]
    .join(' ')
    .toLowerCase();
}
