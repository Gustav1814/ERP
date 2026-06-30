import { useEffect, useState } from 'react';
import OrdersPage from './OrdersPage';
import type { MarketplaceStage } from './OrdersPage';

function marketplaceStageFromHash(): { stage: MarketplaceStage; listRoute: string } {
  if (typeof window === 'undefined') {
    return { stage: 'pending-processing', listRoute: 'marketplace/pending-processing' };
  }
  const route = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const parts = route.split('/').filter(Boolean);
  const maybeStage = parts[1];
  if (
    maybeStage === 'processed' ||
    maybeStage === 'listed' ||
    maybeStage === 'sold' ||
    maybeStage === 'returns' ||
    maybeStage === 'lost' ||
    maybeStage === 'pending-processing'
  ) {
    return { stage: maybeStage, listRoute: `marketplace/${maybeStage}` };
  }
  return { stage: 'pending-processing', listRoute: 'marketplace' };
}

/** Marketplace list + detail (read-only summary table). Routes use `#/marketplace/{stage}` and `#/marketplace/{stage}/{id}`. */
export default function MarketplacePage() {
  const [route, setRoute] = useState(() => marketplaceStageFromHash());

  useEffect(() => {
    const syncFromHash = () => setRoute(marketplaceStageFromHash());
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  return (
    <OrdersPage marketplaceMode marketplaceStage={route.stage} hashListRoute={route.listRoute} />
  );
}
