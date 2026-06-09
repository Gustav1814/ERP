import type { ReactNode } from 'react';

export type ConfirmActionOptions = {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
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
