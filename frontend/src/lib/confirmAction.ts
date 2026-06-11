import { createElement, type ReactNode } from 'react';
import { MarketplacePushConfirmContent } from '@/src/components/marketplace/MarketplacePushConfirmContent';

export type MarketplacePushConfirmRow = {
  key: string;
  deviceType: string;
  orderId: string;
  serialNumber: string;
};

export type ConfirmActionOptions = {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** Wider/taller panel; message area scrolls while title and buttons stay fixed. */
  scrollableBody?: boolean;
  panelClassName?: string;
};

export function confirmUpdateRecord(label: string): ConfirmActionOptions {
  return {
    title: 'Save changes?',
    message: `Are you sure you want to update ${label}?`,
    confirmLabel: 'Save',
  };
}

export function confirmDeleteRecord(label: string, detail?: string): ConfirmActionOptions {
  return {
    title: `Delete ${label}?`,
    message: detail ?? `Are you sure you want to delete ${label}?`,
    confirmLabel: 'Delete',
    destructive: true,
  };
}

export function confirmRemoveRecord(label: string, detail?: string): ConfirmActionOptions {
  return {
    title: `Remove ${label}?`,
    message: detail ?? `Are you sure you want to remove ${label}?`,
    confirmLabel: 'Remove',
    destructive: true,
  };
}

export function confirmClearRecord(label: string): ConfirmActionOptions {
  return {
    title: `Clear ${label}?`,
    message: `Are you sure you want to clear ${label}?`,
    confirmLabel: 'Clear',
    destructive: true,
  };
}

export function confirmPushRowsToMarketplace(
  rows: MarketplacePushConfirmRow[],
): ConfirmActionOptions {
  return {
    title: 'Push to Marketplace?',
    message: createElement(MarketplacePushConfirmContent, { rows }),
    confirmLabel: 'Continue',
    cancelLabel: 'Cancel',
    scrollableBody: true,
    panelClassName: 'max-w-2xl !overflow-hidden',
  };
}

export function confirmLeaveUnsavedOrderTables(sections: string[]): ConfirmActionOptions {
  const label =
    sections.length >= 2
      ? `${sections[0]} and ${sections[1]}`
      : sections[0] ?? 'order table';
  return {
    title: 'Unsaved changes',
    message: `You have unsaved changes in the ${label}. Use Save Table to keep your work, or leave without saving to discard those changes.`,
    confirmLabel: 'Leave without saving',
    cancelLabel: 'Stay on page',
    destructive: true,
  };
}
