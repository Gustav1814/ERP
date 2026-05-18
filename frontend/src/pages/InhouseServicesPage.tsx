import { useEffect, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import OrdersPage from '@/src/pages/OrdersPage';
import {
  inhouseHashPrefix,
  inhousePageDescription,
  inhousePageTitle,
  inhouseQueueConfigFromNavId,
  inhouseQueueConfigFromRoute,
  isInhouseHashRoute,
  parseInhouseServiceFromRoute,
  parseInhouseStageFromRoute,
  type InhouseService,
  type InhouseStage,
} from '@/src/lib/inhouseNav';

function getHashRoute(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
}

type InhouseServicesPageProps = {
  queueNavId?: string;
};

export default function InhouseServicesPage({ queueNavId: queueNavIdProp }: InhouseServicesPageProps = {}) {
  const fromNav = inhouseQueueConfigFromNavId(queueNavIdProp);
  const [service, setService] = useState<InhouseService>(
    () => fromNav?.service ?? parseInhouseServiceFromRoute(getHashRoute()),
  );
  const [stage, setStage] = useState<InhouseStage>(
    () => fromNav?.stage ?? parseInhouseStageFromRoute(getHashRoute()),
  );

  useEffect(() => {
    const sync = () => {
      const hash = getHashRoute();
      const cfg =
        inhouseQueueConfigFromRoute(hash) ??
        inhouseQueueConfigFromNavId(queueNavIdProp);
      if (cfg) {
        setService(cfg.service);
        setStage(cfg.stage);
        return;
      }
      if (!isInhouseHashRoute(hash)) return;
      setService(parseInhouseServiceFromRoute(hash));
      setStage(parseInhouseStageFromRoute(hash));
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [queueNavIdProp]);

  const queueNavId = queueNavIdProp ?? fromNav?.navId ?? inhouseQueueConfigFromRoute(getHashRoute())?.navId;
  const hashListRoute = inhouseHashPrefix(service, stage);

  return (
    <div className="space-y-8">
      <PageHeader title={inhousePageTitle(service, stage)} description={inhousePageDescription(service, stage)} />
      <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} />
    </div>
  );
}

