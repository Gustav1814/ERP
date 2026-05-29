import { useEffect, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import ScheduledPage from '@/src/pages/ScheduledPage';
import OrdersPage from '@/src/pages/OrdersPage';
import {
  parseSerializationStageFromRoute,
  queuePageDescriptionForNav,
  queuePageTitle,
  serializationHashPrefixForStage,
  type SerializationAppStage,
  serializationQueueNavIdForStage,
} from '@/src/lib/queueNav';

function getHashRoute(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
}

export default function SerializationPage() {
  const [stage, setStage] = useState<SerializationAppStage>(() => parseSerializationStageFromRoute(getHashRoute()));

  useEffect(() => {
    const on = () => setStage(parseSerializationStageFromRoute(getHashRoute()));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const queueNavId = serializationQueueNavIdForStage(stage);
  const hashListRoute = serializationHashPrefixForStage(stage);

  return (
    <div className="space-y-6">
      <PageHeader
        title={queuePageTitle(queueNavId)}
        description={queuePageDescriptionForNav(queueNavId)}
      />

      {stage === 'scheduled' ? (
        <ScheduledPage embedded hashListRoute={serializationHashPrefixForStage('scheduled')} />
      ) : (
        <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} />
      )}
    </div>
  );
}
