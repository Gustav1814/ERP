import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import { SerializationStagePills } from '@/src/components/dock/SerializationStagePills';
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

function navigateSerializationStage(stage: SerializationAppStage) {
  const path = serializationHashPrefixForStage(stage);
  const next = `#/${path}`;
  if (typeof window !== 'undefined' && window.location.hash !== next) {
    window.location.hash = next;
  }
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

  const stagePills = useMemo(
    () => <SerializationStagePills activeStage={stage} onSelect={navigateSerializationStage} />,
    [stage],
  );

  return (
    <div className="space-y-8">
      <PageHeader title={queuePageTitle(queueNavId)} description={queuePageDescriptionForNav(queueNavId)} />

      {stage === 'scheduled' ? (
        <ScheduledPage
          embedded
          hashListRoute={serializationHashPrefixForStage('scheduled')}
          afterDockMetrics={stagePills}
        />
      ) : (
        <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} afterDockMetrics={stagePills} />
      )}
    </div>
  );
}
