import type { LucideIcon } from 'lucide-react';
import { Cpu, Shield, ShoppingCart, SlidersHorizontal, Truck } from 'lucide-react';

export type WorkflowLaneId = 'inbound' | 'itad' | 'marketplace' | 'devices' | 'custom';

export type InboundPresetId =
  | 'inbound_all'
  | 'inbound_dock_received'
  | 'inbound_pending_processing'
  | 'inbound_sorting_in_progress'
  | 'inbound_sorting_complete';

export type ItadPresetId =
  | 'itad_all'
  | 'itad_serialization'
  | 'itad_data_wipe'
  | 'itad_physical_destruction'
  | 'itad_buyback';

export type MarketplacePresetId =
  | 'marketplace_all'
  | 'marketplace_pending_processing'
  | 'marketplace_processed'
  | 'marketplace_listed'
  | 'marketplace_sold'
  | 'marketplace_returns';

export type DevicesPresetId = 'devices_all' | 'devices_uninspected' | 'devices_marketplace';

export type WorkflowPresetId = InboundPresetId | ItadPresetId | MarketplacePresetId | DevicesPresetId;

export type WorkflowReportingView = 'activity' | 'devices';

export type WorkflowDateMode = 'pickup' | 'activity' | 'created';

export type WorkflowDevicePresetStrategy = 'workflow_suffix' | 'same_preset' | 'devices_only';

export type WorkflowLane = {
  id: WorkflowLaneId;
  label: string;
  detail: string;
  icon: LucideIcon;
  enabled: boolean;
};

export type WorkflowPreset = {
  id: string;
  label: string;
  detail: string;
};

export type WorkflowLanePanelConfig = {
  id: Exclude<WorkflowLaneId, 'custom'>;
  title: string;
  description: string;
  icon: LucideIcon;
  presets: WorkflowPreset[];
  views: 'activity' | 'devices' | 'both';
  dateMode: WorkflowDateMode;
  showItadStage?: boolean;
  devicePresetStrategy: WorkflowDevicePresetStrategy;
};

export const INBOUND_WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'inbound_all',
    label: 'Full Inbound Workflow',
    detail: 'Dock and inbound sorting activity across all inbound stages.',
  },
  {
    id: 'inbound_dock_received',
    label: 'Dock Received',
    detail: 'Orders received at the dock.',
  },
  {
    id: 'inbound_pending_processing',
    label: 'Pending Processing',
    detail: 'Orders waiting for inbound sorting.',
  },
  {
    id: 'inbound_sorting_in_progress',
    label: 'Sorting In Progress',
    detail: 'Orders actively being sorted.',
  },
  {
    id: 'inbound_sorting_complete',
    label: 'Sorting Complete',
    detail: 'Orders that finished inbound sorting.',
  },
];

export const ITAD_WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'itad_all',
    label: 'Full ITAD Workflow',
    detail: 'Serialization, data wipe, destruction, and buyback activity.',
  },
  {
    id: 'itad_serialization',
    label: 'Serialization',
    detail: 'ITAD serialization workflow activity.',
  },
  {
    id: 'itad_data_wipe',
    label: 'Data Wipe',
    detail: 'Data wipe workflow activity.',
  },
  {
    id: 'itad_physical_destruction',
    label: 'Physical Destruction',
    detail: 'Physical destruction workflow activity.',
  },
  {
    id: 'itad_buyback',
    label: 'Buyback',
    detail: 'Buyback workflow activity.',
  },
];

export const MARKETPLACE_WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'marketplace_all',
    label: 'Full Marketplace',
    detail: 'All marketplace row activity across processing stages.',
  },
  {
    id: 'marketplace_pending_processing',
    label: 'Pending Processing',
    detail: 'Devices pushed to marketplace and awaiting processing.',
  },
  {
    id: 'marketplace_processed',
    label: 'Processed',
    detail: 'Devices processed but not yet listed or sold.',
  },
  {
    id: 'marketplace_listed',
    label: 'Listed',
    detail: 'Devices with active marketplace listings.',
  },
  {
    id: 'marketplace_sold',
    label: 'Sold',
    detail: 'Devices marked sold on the marketplace.',
  },
  {
    id: 'marketplace_returns',
    label: 'Returns',
    detail: 'Marketplace devices marked as returned.',
  },
];

export const DEVICES_WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'devices_all',
    label: 'All Devices',
    detail: 'Device-level inventory rows across all orders.',
  },
  {
    id: 'devices_uninspected',
    label: 'Uninspected Laptops',
    detail: 'Laptop rows with no next step assigned.',
  },
  {
    id: 'devices_marketplace',
    label: 'Marketplace Devices',
    detail: 'Device rows filtered by marketplace PK date.',
  },
];

export const WORKFLOW_LANE_CONFIG: Record<Exclude<WorkflowLaneId, 'custom'>, WorkflowLanePanelConfig> = {
  inbound: {
    id: 'inbound',
    title: 'Inbound Asset Processing',
    description: 'Workflow activity logs and detailed device rows scoped to dock receipt and inbound sorting.',
    icon: Truck,
    presets: INBOUND_WORKFLOW_PRESETS,
    views: 'both',
    dateMode: 'pickup',
    devicePresetStrategy: 'workflow_suffix',
  },
  itad: {
    id: 'itad',
    title: 'ITAD Processing Center',
    description: 'Serialization, data wipe, destruction, and buyback activity with device-level detail.',
    icon: Shield,
    presets: ITAD_WORKFLOW_PRESETS,
    views: 'both',
    dateMode: 'activity',
    showItadStage: true,
    devicePresetStrategy: 'workflow_suffix',
  },
  marketplace: {
    id: 'marketplace',
    title: 'Marketplace',
    description: 'Marketplace queue movement, listing activity, and device row detail.',
    icon: ShoppingCart,
    presets: MARKETPLACE_WORKFLOW_PRESETS,
    views: 'both',
    dateMode: 'activity',
    devicePresetStrategy: 'same_preset',
  },
  devices: {
    id: 'devices',
    title: 'Detailed Devices',
    description: 'Device-level inventory reporting filtered by order created date.',
    icon: Cpu,
    presets: DEVICES_WORKFLOW_PRESETS,
    views: 'devices',
    dateMode: 'created',
    devicePresetStrategy: 'devices_only',
  },
};

export const WORKFLOW_LANES: WorkflowLane[] = [
  ...Object.values(WORKFLOW_LANE_CONFIG).map((config) => ({
    id: config.id,
    label: config.title,
    detail: config.description,
    icon: config.icon,
    enabled: true,
  })),
  {
    id: 'custom',
    label: 'Custom Builder',
    detail: 'Build ad-hoc reports with dimensions, measures, filters, and visualizations.',
    icon: SlidersHorizontal,
    enabled: true,
  },
];

export function workflowDevicePresetId(presetId: string): string {
  return `${presetId}_devices`;
}

/** @deprecated Use workflowDevicePresetId */
export function inboundDevicePresetId(presetId: InboundPresetId): string {
  return workflowDevicePresetId(presetId);
}

export function isPresetWorkflowLane(laneId: WorkflowLaneId): laneId is Exclude<WorkflowLaneId, 'custom'> {
  return laneId !== 'custom';
}

export function cellText(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

type DateRange = {
  from: string;
  to: string;
};

function formatDateLabel(value: string): string {
  if (!value) return '…';
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateRangeLabel(range: DateRange, prefix: string, emptyLabel: string): string {
  if (!range.from && !range.to) {
    return emptyLabel;
  }

  if (range.from && range.to) {
    return `${prefix} ${formatDateLabel(range.from)} – ${formatDateLabel(range.to)}`;
  }

  if (range.from) {
    return `${prefix} on or after ${formatDateLabel(range.from)}`;
  }

  return `${prefix} on or before ${formatDateLabel(range.to)}`;
}

export function formatPickupDateRangeLabel(range: DateRange): string {
  return formatDateRangeLabel(range, 'Pickup', 'All pickup dates');
}

export function formatActivityDateRangeLabel(range: DateRange): string {
  return formatDateRangeLabel(range, 'Activity', 'All activity dates');
}

export function formatCreatedDateRangeLabel(range: DateRange): string {
  return formatDateRangeLabel(range, 'Created', 'All created dates');
}

export function formatWorkflowDateRangeLabel(range: DateRange, mode: WorkflowDateMode): string {
  switch (mode) {
    case 'pickup':
      return formatPickupDateRangeLabel(range);
    case 'activity':
      return formatActivityDateRangeLabel(range);
    case 'created':
      return formatCreatedDateRangeLabel(range);
    default:
      return formatPickupDateRangeLabel(range);
  }
}

export function workflowDateFieldLabels(mode: WorkflowDateMode): { section: string; from: string; to: string } {
  switch (mode) {
    case 'pickup':
      return { section: 'Pickup date range', from: 'Pickup from', to: 'Pickup to' };
    case 'activity':
      return { section: 'Activity date range', from: 'Activity from', to: 'Activity to' };
    case 'created':
      return { section: 'Order created date range', from: 'Created from', to: 'Created to' };
    default:
      return { section: 'Date range', from: 'From', to: 'To' };
  }
}

export function formatPickupDate(value: unknown): string {
  return formatShortDate(value);
}

export function formatCreatedDate(value: unknown): string {
  return formatShortDate(value);
}

function formatShortDate(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  const parsed = new Date(`${text}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return text;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatActivityTimestamp(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
