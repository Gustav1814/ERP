import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import { WorkflowStageTabs } from '@/src/components/ui/WorkflowStageTabs';
import ScheduledPage from '@/src/pages/ScheduledPage';
import OrdersPage from '@/src/pages/OrdersPage';
import {
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS,
  parseSerializationStageFromRoute,
  serializationAppStageForQueueNavId,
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

const SERIALIZATION_STAGE_TABS = DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.filter((item) => !item.hidden)
  .map((item) => {
    const stage = serializationAppStageForQueueNavId(item.id);
    return stage ? { id: stage, label: item.label } : null;
  })
  .filter((tab): tab is { id: SerializationAppStage; label: string } => tab != null);

export default function SerializationPage() {
  const [stage, setStage] = useState<SerializationAppStage>(() => parseSerializationStageFromRoute(getHashRoute()));

  useEffect(() => {
    const on = () => setStage(parseSerializationStageFromRoute(getHashRoute()));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const queueNavId = serializationQueueNavIdForStage(stage);
  const hashListRoute = serializationHashPrefixForStage(stage);

  const stageTabs = useMemo(
    () => (
      <WorkflowStageTabs
        tabs={SERIALIZATION_STAGE_TABS}
        activeId={stage}
        onSelect={(id) => navigateSerializationStage(id as SerializationAppStage)}
        ariaLabel="Inbound asset processing stages"
      />
    ),
    [stage],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inbound Asset Processing"
        description="Manage scheduled pickups and processing queues. Use the tabs below to switch stages."
      />

      {stageTabs}

      <div className="pt-2">
        {stage === 'scheduled' ? (
          <ScheduledPage embedded hashListRoute={serializationHashPrefixForStage('scheduled')} />
        ) : (
          <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} />
        )}
      </div>
    </div>
  );
}
