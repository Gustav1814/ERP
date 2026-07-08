import { WorkflowPresetPanel } from '@/src/components/reporting/WorkflowPresetPanel';
import { WORKFLOW_LANE_CONFIG } from '@/src/features/reporting/workflowReporting';

export function InboundAssetProcessingPanel() {
  return <WorkflowPresetPanel config={WORKFLOW_LANE_CONFIG.inbound} />;
}
