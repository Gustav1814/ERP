import OrdersPage from './OrdersPage';

/** Marketplace list + detail (laptop summary only). Routes use `#/marketplace` and `#/marketplace/{id}`. */
export default function MarketplacePage() {
  return <OrdersPage marketplaceMode hashListRoute="marketplace" />;
}
