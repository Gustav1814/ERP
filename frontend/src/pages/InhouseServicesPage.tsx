import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import { WorkflowStageTabs } from '@/src/components/ui/WorkflowStageTabs';
import OrdersPage from '@/src/pages/OrdersPage';
import {
  inhouseHashPrefix,
  inhousePageDescription,
  inhouseQueueConfigFromNavId,
  inhouseQueueConfigFromRoute,
  INHOUSE_SERVICES,
  isInhouseHashRoute,
  inhouseStageLabel,
  parseInhouseServiceFromRoute,
  parseInhouseServiceFromServiceNavId,
  parseInhouseStageFromRoute,
  stagesForService,
  type InhouseService,
  type InhouseStage,
} from '@/src/lib/inhouseNav';

function getHashRoute(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
}

function navigateInhouseStage(service: InhouseService, stage: InhouseStage) {
  const path = inhouseHashPrefix(service, stage);
  const next = `#/${path}`;
  if (typeof window !== 'undefined' && window.location.hash !== next) {
    window.location.hash = next;
  }
}

type InhouseServicesPageProps = {
  serviceNavId?: string;
  queueNavId?: string;
};

function resolveService(
  serviceNavId: string | undefined,
  queueNavId: string | undefined,
  hash: string,
): InhouseService {
  const fromServiceNav = serviceNavId ? parseInhouseServiceFromServiceNavId(serviceNavId) : null;
  if (fromServiceNav) return fromServiceNav;
  const fromQueue = inhouseQueueConfigFromNavId(queueNavId);
  if (fromQueue) return fromQueue.service;
  const fromRoute = inhouseQueueConfigFromRoute(hash);
  if (fromRoute) return fromRoute.service;
  if (isInhouseHashRoute(hash)) return parseInhouseServiceFromRoute(hash);
  return 'data_wipe';
}

export default function InhouseServicesPage({
  serviceNavId: serviceNavIdProp,
  queueNavId: queueNavIdProp,
}: InhouseServicesPageProps = {}) {
  const [service, setService] = useState<InhouseService>(() =>
    resolveService(serviceNavIdProp, queueNavIdProp, getHashRoute()),
  );
  const [stage, setStage] = useState<InhouseStage>(() => {
    const fromQueue = inhouseQueueConfigFromNavId(queueNavIdProp);
    return fromQueue?.stage ?? parseInhouseStageFromRoute(getHashRoute());
  });

  useEffect(() => {
    const sync = () => {
      const hash = getHashRoute();
      setService(resolveService(serviceNavIdProp, queueNavIdProp, hash));
      const cfg =
        inhouseQueueConfigFromRoute(hash) ?? inhouseQueueConfigFromNavId(queueNavIdProp);
      if (cfg) {
        setStage(cfg.stage);
        return;
      }
      if (!isInhouseHashRoute(hash)) return;
      setStage(parseInhouseStageFromRoute(hash));
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [serviceNavIdProp, queueNavIdProp]);

  const serviceLabel = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  const stageTabs = useMemo(
    () =>
      stagesForService(service).map((s) => ({
        id: s,
        label: inhouseStageLabel(s),
      })),
    [service],
  );

  const queueNavId =
    queueNavIdProp ??
    inhouseQueueConfigFromRoute(getHashRoute())?.navId ??
    inhouseQueueConfigFromNavId(queueNavIdProp)?.navId;
  const hashListRoute = inhouseHashPrefix(service, stage);

  const stageTabsUi = (
    <WorkflowStageTabs
      tabs={stageTabs}
      activeId={stage}
      onSelect={(id) => navigateInhouseStage(service, id as InhouseStage)}
      ariaLabel={`${serviceLabel} stages`}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader title={serviceLabel} description={inhousePageDescription(service, stage)} />

      {stageTabsUi}

      <div className="pt-2">
        <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} />
      </div>
    </div>
  );
}
