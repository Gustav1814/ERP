import type { CSSProperties, ReactNode } from 'react';
import { Check, Circle, Sparkles } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { ErpOrderStatus } from '@/src/lib/erpOrderStatus';
import { serializationWorkflowStarted } from '@/src/lib/scheduledOrders';
import {
  INHOUSE_SERVICE_SUB_STAGES,
  inhouseServiceProgressIndex,
} from '@/src/lib/inhouseServiceStatus';
import type { InhouseStatusTrack } from '@/src/lib/inhouseServiceTracks';
import {
  itadSerializationProgressIndex,
  itadSerializationStageFromOrder,
  type ItadSerializationOrderRow,
} from '@/src/lib/itadSerializationWorkflow';
import { parseSummaryTableAudit } from '@/src/lib/summaryTableAudit';

export type StatusTimelineActivity = {
  track: string;
  trackLabel: string;
  status: ErpOrderStatus;
  updatedAt: string | null;
  updatedByName: string | null;
};

type StepPhase = 'completed' | 'in_progress' | 'pending';

type TimelineStep = {
  id: string;
  stepLabel: string;
  title: string;
  phase: StepPhase;
  sectionLabel?: string | null;
  date: string | null;
  who: string | null;
};

const COL_WIDTH_PX = 168;
const COL_WIDTH_MAX_PX = 220;
const SECTION_SLOT_H = 26;
const TRACK_H = 46;
const BODY_MIN_H = 118;

function formatTimelineDate(input: string | null): string | null {
  if (!input) return null;
  try {
    const d = new Date(input);
    if (!Number.isFinite(d.getTime())) return null;
    return d.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

function inboundProgressIndex(
  serialization: ErpOrderStatus | undefined,
  statuses: ErpOrderStatus[] | undefined,
): number {
  if (!serializationWorkflowStarted(serialization, statuses)) return 0;
  switch (serialization) {
    case 'serialization_pending':
      return 1;
    case 'serialization_in_progress':
      return 2;
    case 'serialization_completed':
      return 4;
    default:
      return 1;
  }
}

function phaseForIndex(stepIndex: number, activeIndex: number): StepPhase {
  if (stepIndex < activeIndex) return 'completed';
  if (stepIndex === activeIndex) return 'in_progress';
  return 'pending';
}

function activityForTrack(
  activity: StatusTimelineActivity[],
  track: string,
): StatusTimelineActivity | null {
  return activity.find((row) => row.track === track) ?? null;
}

function phaseBadgeLabel(phase: StepPhase): string {
  if (phase === 'completed') return 'Completed';
  if (phase === 'in_progress') return 'In progress';
  return 'Pending';
}

function inventoryDetailFromOrder(row: ItadSerializationOrderRow): Record<string, unknown> | undefined {
  const payload = row.crm_payload_json;
  if (!payload || typeof payload !== 'object') return undefined;
  const detail = payload.inventory_detail;
  return detail && typeof detail === 'object' ? (detail as Record<string, unknown>) : undefined;
}

function buildTimelineSteps(
  currentStatuses: Record<string, ErpOrderStatus | undefined> | undefined,
  flatStatuses: ErpOrderStatus[] | undefined,
  activity: StatusTimelineActivity[],
  activeInhouseTracks: Set<InhouseStatusTrack>,
  showItadSerializationWorkflow: boolean,
  itadWorkflowOrder: ItadSerializationOrderRow | null,
): TimelineStep[] {
  const serialization = currentStatuses?.serialization;
  const activeInbound = inboundProgressIndex(serialization, flatStatuses);
  const sortingComplete = activeInbound >= 3;
  const scheduledActivity = activityForTrack(activity, 'scheduled');
  const serializationActivity = activityForTrack(activity, 'serialization');

  const inboundDefs: Array<{ id: string; title: string; track: string; index: number }> = [
    { id: 'dock', title: 'Dock Received', track: 'scheduled', index: 0 },
    { id: 'pending', title: 'Pending Processing', track: 'serialization', index: 1 },
    { id: 'sorting', title: 'Sorting In Progress', track: 'serialization', index: 2 },
    { id: 'sorting-done', title: 'Sorting Complete', track: 'serialization', index: 3 },
  ];

  const steps: TimelineStep[] = inboundDefs.map((def, idx) => {
    const phase = phaseForIndex(def.index, activeInbound);
    const act = def.track === 'scheduled' ? scheduledActivity : serializationActivity;
    const showMeta = phase === 'completed' || phase === 'in_progress';
    return {
      id: def.id,
      stepLabel: `Step ${idx + 1}`,
      title: def.title,
      phase,
      sectionLabel: idx === 0 ? 'Inbound asset processing' : null,
      date: showMeta ? formatTimelineDate(act?.updatedAt ?? null) : null,
      who: showMeta ? act?.updatedByName?.trim() || null : null,
    };
  });

  if (showItadSerializationWorkflow && itadWorkflowOrder) {
    const itadStage = itadSerializationStageFromOrder(itadWorkflowOrder);
    const activeItad = itadSerializationProgressIndex(itadStage, sortingComplete);
    const summaryAudit = parseSummaryTableAudit(inventoryDetailFromOrder(itadWorkflowOrder));
    const itadSerializationActivity = activityForTrack(activity, 'itad_serialization');
    const explicitItadStatus = currentStatuses?.itad_serialization;
    const useExplicitItadActivity = !!explicitItadStatus;

    let stepNum = steps.length;
    INHOUSE_SERVICE_SUB_STAGES.forEach((subTitle, subIndex) => {
      const phase = activeItad < 0 ? 'pending' : phaseForIndex(subIndex, activeItad);
      const showMeta = phase === 'completed' || phase === 'in_progress';
      stepNum += 1;
      const useSummaryLockMeta =
        phase === 'completed' && summaryAudit.lockedAt && !useExplicitItadActivity;
      steps.push({
        id: `itad-serialization-${subIndex}`,
        stepLabel: `Step ${stepNum}`,
        title: subTitle,
        phase,
        sectionLabel: subIndex === 0 ? 'ITAD Serialization' : null,
        date: showMeta
          ? formatTimelineDate(
              useExplicitItadActivity && itadSerializationActivity?.updatedAt
                ? itadSerializationActivity.updatedAt
                : useSummaryLockMeta
                  ? summaryAudit.lockedAt
                  : serializationActivity?.updatedAt ?? null,
            )
          : null,
        who: showMeta
          ? useExplicitItadActivity && itadSerializationActivity?.updatedByName
            ? itadSerializationActivity.updatedByName.trim() || null
            : useSummaryLockMeta
              ? summaryAudit.lockedByName?.trim() || null
              : serializationActivity?.updatedByName?.trim() || null
          : null,
      });
    });
  }

  const inhouseDefs: Array<{ key: InhouseStatusTrack; title: string }> = [
    { key: 'data_wipe', title: 'Data Wipe' },
    { key: 'physical_destruction', title: 'Physical Destruction' },
    { key: 'buyback', title: 'Buyback' },
  ];

  let stepNum = steps.length;
  for (const { key, title } of inhouseDefs) {
    if (!activeInhouseTracks.has(key)) continue;
    const status = currentStatuses?.[key] ?? null;
    const activeService = sortingComplete ? inhouseServiceProgressIndex(status) : -1;
    const act = activityForTrack(activity, key);

    INHOUSE_SERVICE_SUB_STAGES.forEach((subTitle, subIndex) => {
      const phase = activeService < 0 ? 'pending' : phaseForIndex(subIndex, activeService);
      const showMeta = phase === 'completed' || phase === 'in_progress';
      stepNum += 1;
      steps.push({
        id: `${key}-${subIndex}`,
        stepLabel: `Step ${stepNum}`,
        title: subTitle,
        phase,
        sectionLabel: subIndex === 0 ? title : null,
        date: showMeta ? formatTimelineDate(act?.updatedAt ?? null) : null,
        who: showMeta ? act?.updatedByName?.trim() || null : null,
      });
    });
  }

  return steps;
}

function StepNode({ phase }: { phase: StepPhase }) {
  if (phase === 'completed') {
    return (
      <span
        className="order-status-stepper__node order-status-stepper__node--completed flex shrink-0 items-center justify-center rounded-full"
        aria-hidden
      >
        <Check className="h-4 w-4 text-fg" strokeWidth={2.5} />
      </span>
    );
  }
  if (phase === 'in_progress') {
    return (
      <span
        className="order-status-stepper__node order-status-stepper__node--active flex shrink-0 items-center justify-center rounded-full"
        aria-hidden
      >
        <Sparkles className="h-4 w-4 text-fg" strokeWidth={2.25} />
      </span>
    );
  }
  return (
    <span
      className="order-status-stepper__node order-status-stepper__node--pending flex shrink-0 items-center justify-center rounded-full"
      aria-hidden
    >
      <Circle className="h-3 w-3 text-muted/50" strokeWidth={2} />
    </span>
  );
}

function Connector({ leftPhase }: { leftPhase: StepPhase }) {
  return (
    <span
      className={cn(
        'order-status-stepper__connector min-w-[1.75rem] flex-1',
        leftPhase === 'completed' && 'order-status-stepper__connector--completed',
        leftPhase === 'in_progress' && 'order-status-stepper__connector--active',
        leftPhase === 'pending' && 'order-status-stepper__connector--pending',
      )}
      aria-hidden
    />
  );
}

export function OrderStatusTimeline({
  currentStatuses,
  statuses,
  activity,
  activeInhouseTracks,
  showItadSerializationWorkflow = false,
  itadWorkflowOrder = null,
  footer,
}: {
  currentStatuses?: Record<string, ErpOrderStatus | undefined>;
  statuses?: ErpOrderStatus[];
  activity: StatusTimelineActivity[];
  activeInhouseTracks: Set<InhouseStatusTrack>;
  showItadSerializationWorkflow?: boolean;
  itadWorkflowOrder?: ItadSerializationOrderRow | null;
  footer?: ReactNode;
}) {
  const steps = buildTimelineSteps(
    currentStatuses,
    statuses,
    activity,
    activeInhouseTracks,
    showItadSerializationWorkflow,
    itadWorkflowOrder,
  );
  const completedSteps = steps.filter((step) => step.phase === 'completed').length;
  const activeStep = steps.find((step) => step.phase === 'in_progress');
  const progressPercent = steps.length > 0
    ? Math.round(((completedSteps + (activeStep ? 0.5 : 0)) / steps.length) * 100)
    : 0;

  if (steps.length === 0) {
    return (
      <div className="order-status-stepper-shell order-status-stepper-shell--empty rounded-2xl px-4 py-3 text-[12px] text-muted">
        No status activity yet.
      </div>
    );
  }

  return (
    <div className="order-status-stepper-shell glass-card rounded-[22px] p-5 sm:p-6">
      <div className="order-status-stepper__header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="order-status-stepper__eyebrow">
            <Sparkles size={12} strokeWidth={2} aria-hidden />
            Order workflow
          </p>
          <p className="order-status-stepper__title mt-2">Fulfillment pipeline</p>
          <p className="order-status-stepper__subtitle mt-1.5 text-[12px] leading-relaxed">
            {showItadSerializationWorkflow
              ? 'Inbound sorting, ITAD serialization, and each selected ITAD service'
              : 'Inbound sorting and each selected ITAD service'}
          </p>
        </div>
        <div className="order-status-stepper__header-aside">
          <div className="order-status-stepper__progress-summary">
            <div>
              <span className="order-status-stepper__progress-value">{progressPercent}%</span>
              <span className="order-status-stepper__progress-label">complete</span>
            </div>
            <div
              className="order-status-stepper__progress-track"
              role="progressbar"
              aria-label="Order workflow progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
          <ul className="order-status-stepper__legend-list" aria-label="Step status legend">
            <li className="order-status-stepper__legend order-status-stepper__legend--completed">
              <span className="order-status-stepper__legend-dot" aria-hidden />
              Completed
            </li>
            <li className="order-status-stepper__legend order-status-stepper__legend--active">
              <span className="order-status-stepper__legend-dot" aria-hidden />
              In progress
            </li>
            <li className="order-status-stepper__legend order-status-stepper__legend--pending">
              <span className="order-status-stepper__legend-dot" aria-hidden />
              Pending
            </li>
          </ul>
        </div>
      </div>

      <div className="order-status-stepper-scroll -mx-1 overflow-x-auto px-1 pb-2">
        <div
          className="order-status-stepper__rail flex w-full min-w-max"
          style={
            {
              '--stepper-col-w': `${COL_WIDTH_PX}px`,
              '--stepper-col-max-w': `${COL_WIDTH_MAX_PX}px`,
            } as CSSProperties
          }
        >
          {steps.map((step, idx) => {
            const badge = phaseBadgeLabel(step.phase);
            const isLast = idx === steps.length - 1;
            const showMeta = step.phase === 'completed' || step.phase === 'in_progress';

            return (
              <div
                key={step.id}
                data-phase={step.phase}
                className={cn(
                  'order-status-stepper__col',
                  step.sectionLabel && 'order-status-stepper__col--section-head',
                )}
                style={{ animationDelay: `${Math.min(idx * 45, 720)}ms` }}
              >
                <div
                  className="order-status-stepper__section-slot"
                  style={{ height: SECTION_SLOT_H }}
                >
                  {step.sectionLabel ? (
                    <p className="order-status-stepper__section-label" title={step.sectionLabel}>
                      {step.sectionLabel}
                    </p>
                  ) : null}
                </div>

                <div
                  className="order-status-stepper__track flex items-center"
                  style={{ height: TRACK_H }}
                >
                  <StepNode phase={step.phase} />
                  {!isLast ? <Connector leftPhase={step.phase} /> : null}
                </div>

                <div
                  className="order-status-stepper__body flex flex-col"
                  style={{ minHeight: BODY_MIN_H }}
                >
                  <p className="order-status-stepper__step-index font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                    {step.stepLabel}
                  </p>
                  <p
                    className="order-status-stepper__step-title mt-1 font-display text-[13px] font-semibold leading-snug text-fg"
                    title={step.title}
                  >
                    {step.title}
                  </p>
                  <p className="order-status-stepper__meta mt-2 text-[11px] tabular-nums leading-none text-muted">
                    {showMeta && step.date ? step.date : '—'}
                  </p>
                  <p
                    className="order-status-stepper__meta mt-1 truncate text-[11px] leading-tight text-muted"
                    title={step.who ?? undefined}
                  >
                    {showMeta && step.who ? step.who : '\u00A0'}
                  </p>
                  <p
                    className={cn(
                      'order-status-stepper__status mt-auto',
                      step.phase === 'completed' && 'order-status-stepper__status--completed',
                      step.phase === 'in_progress' && 'order-status-stepper__status--active',
                      step.phase === 'pending' && 'order-status-stepper__status--pending',
                    )}
                  >
                    <span className="order-status-stepper__status-dot" aria-hidden />
                    {badge}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {footer ? (
        <div className="order-status-stepper__footer">{footer}</div>
      ) : null}
    </div>
  );
}
