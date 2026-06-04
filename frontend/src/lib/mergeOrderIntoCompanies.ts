import { type Company } from '@/src/data/companies';
import { hydrateCompany } from '@/src/lib/hydrateCompany';
import { sortCompaniesNewestFirst, sortOrdersNewestFirst } from '@/src/lib/sortByRecency';

function orderIdsMatch(left: unknown, right: unknown): boolean {
  const a = Number(left);
  const b = Number(right);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && a === b;
}

/** Merges a full order payload from GET /orders/{id} into the companies cache. */
export function mergeOrderIntoCompanies(
  companies: Company[],
  orderData: Record<string, unknown>,
  companyData: Record<string, unknown>,
): Company[] {
  const companyId = Number(orderData?.company_id ?? companyData?.id ?? 0);
  if (!Number.isFinite(companyId) || companyId <= 0) return companies;

  const hydratedCompany = hydrateCompany({
    ...companyData,
    id: companyId,
    orders: [orderData],
  });
  const hydratedOrder = hydratedCompany.orders[0];
  if (!hydratedOrder) return companies;

  const fullOrder = { ...hydratedOrder, list_summary_only: false as const };

  const companyIndex = companies.findIndex((company) => company.id === companyId);
  if (companyIndex < 0) {
    return sortCompaniesNewestFirst([
      ...companies,
      {
        ...hydratedCompany,
        orders: sortOrdersNewestFirst([fullOrder]),
      },
    ]);
  }

  const existingCompany = companies[companyIndex];
  const orderIndex = existingCompany.orders.findIndex((order) => orderIdsMatch(order.id, fullOrder.id));
  const nextOrders =
    orderIndex < 0
      ? [...existingCompany.orders, fullOrder]
      : existingCompany.orders.map((order, index) =>
          index === orderIndex ? { ...order, ...fullOrder, list_summary_only: false } : order,
        );

  return sortCompaniesNewestFirst(
    companies.map((company, index) =>
      index === companyIndex
        ? { ...company, ...hydratedCompany, orders: sortOrdersNewestFirst(nextOrders) }
        : company,
    ),
  );
}
