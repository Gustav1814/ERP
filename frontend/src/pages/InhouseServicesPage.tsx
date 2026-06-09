import { useEffect, useState } from 'react';
import { PageHeader } from '@/src/components/ui';
import OrdersPage from '@/src/pages/OrdersPage';
import {
  inhousePageDescription,
  inhouseQueueConfigFromRoute,
  inhouseQueueNavId,
  INHOUSE_SERVICES,
  isInhouseHashRoute,
  parseInhouseServiceFromRoute,
  parseInhouseStageFromRoute,
  inhouseHashPrefix,
  inhouseStageLabel,
  inhouseTabStagesForService,
  type InhouseService,
  type InhouseTabStage,
} from '@/src/lib/inhouseNav';

function getHashRoute(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
}

function navigateHash(route: string) {
  window.location.hash = `#/${route}`;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem('erp_itad_last_route', route);
    } catch { /* ignore */ }
  }
}

export default function InhouseServicesPage() {
  const [service, setService] = useState<InhouseService>(() => {
    const hash = getHashRoute();
    if (isInhouseHashRoute(hash)) return parseInhouseServiceFromRoute(hash);
    return 'itad_serialization';
  });

  const [stage, setStage] = useState<InhouseTabStage>(() => {
    const hash = getHashRoute();
    if (isInhouseHashRoute(hash)) return parseInhouseStageFromRoute(hash);
    return 'scheduled';
  });

  useEffect(() => {
    const sync = () => {
      const hash = getHashRoute();
      if (!isInhouseHashRoute(hash)) return;
      setService(parseInhouseServiceFromRoute(hash));
      const cfg = inhouseQueueConfigFromRoute(hash);
      setStage(cfg?.stage ?? parseInhouseStageFromRoute(hash));
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const serviceLabel = INHOUSE_SERVICES.find((s) => s.id === service)?.label ?? service;
  const queueNavId = inhouseQueueNavId(service, stage);
  const hashListRoute = inhouseHashPrefix(service, stage);
  const stages = inhouseTabStagesForService(service);

  return (
    <div className="space-y-6">
      <PageHeader
        title={serviceLabel}
        description={inhousePageDescription(service, stage)}
      />

      {/* ── Stage tabs ── */}
      <div className="flex items-center gap-0 border-b border-divider">
        {stages.map((s) => {
          const active = s === stage;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStage(s);
                navigateHash(inhouseHashPrefix(service, s));
              }}
              className={`relative px-5 py-2.5 text-[13px] font-semibold transition-colors ${
                active
                  ? 'text-accent'
                  : 'text-muted hover:text-fg'
              }`}
            >
              {inhouseStageLabel(s)}
              {active && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-accent" />
              )}
            </button>
          );
        })}
      </div>

      <OrdersPage embedded queueNavId={queueNavId} hashListRoute={hashListRoute} />
    </div>
  );
}
