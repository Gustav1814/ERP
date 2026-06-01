import OrdersPage from './OrdersPage';

/** Marketplace list + detail (read-only summary table). Routes use `#/marketplace` and `#/marketplace/{id}`. */
export default function MarketplacePage() {
  return <OrdersPage marketplaceMode hashListRoute="marketplace" />;
}
