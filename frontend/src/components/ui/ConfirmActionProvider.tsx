import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ModalFrameSplit } from '@/src/components/ui';
import type { ConfirmActionOptions } from '@/src/lib/confirmAction';
import { cn } from '@/src/lib/utils';

type PendingConfirm = ConfirmActionOptions & {
  resolve: (confirmed: boolean) => void;
};

const ConfirmActionContext = createContext<((options: ConfirmActionOptions) => Promise<boolean>) | null>(
  null,
);

export function ConfirmActionProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirmAction = useCallback((options: ConfirmActionOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setPending({ ...options, resolve });
    });
  }, []);

  const close = useCallback((confirmed: boolean) => {
    setPending((current) => {
      current?.resolve(confirmed);
      return null;
    });
  }, []);

  const value = useMemo(() => confirmAction, [confirmAction]);

  return (
    <ConfirmActionContext.Provider value={value}>
      {children}
      {pending ? (
        <ModalFrameSplit
          backdropZClass="z-[70]"
          shellZClass="z-[71]"
          panelClassName={cn(
            'shadow-xl',
            pending.scrollableBody
              ? cn('flex max-h-[min(88vh,720px)] flex-col overflow-hidden p-0', pending.panelClassName ?? 'max-w-lg')
              : cn('max-w-md p-6', pending.panelClassName),
          )}
        >
          <div
            role="alertdialog"
            aria-labelledby="confirm-action-title"
            aria-describedby={pending.message ? 'confirm-action-desc' : undefined}
            className={pending.scrollableBody ? 'flex min-h-0 flex-1 flex-col' : undefined}
          >
            <div
              className={cn(
                pending.scrollableBody &&
                  'shrink-0 bg-gradient-to-b from-bg-card to-transparent px-6 pb-4 pt-6 shadow-[0_12px_24px_color-mix(in_srgb,var(--card-shadow)_22%,transparent)]',
              )}
            >
              <p id="confirm-action-title" className="text-base font-semibold text-primary">
                {pending.title}
              </p>
              {!pending.scrollableBody && pending.message ? (
                <div id="confirm-action-desc" className="mt-2 text-sm text-secondary">
                  {pending.message}
                </div>
              ) : null}
            </div>
            {pending.scrollableBody && pending.message ? (
              <div
                id="confirm-action-desc"
                className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 py-4"
              >
                {pending.message}
              </div>
            ) : null}
            <div
              className={cn(
                'flex flex-wrap justify-end gap-2',
                pending.scrollableBody
                  ? 'shrink-0 bg-gradient-to-b from-bg-card to-subtle px-6 py-4 shadow-[0_-12px_28px_color-mix(in_srgb,var(--card-shadow)_35%,transparent)]'
                  : 'mt-6',
              )}
            >
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={() => close(false)}
              >
                {pending.cancelLabel ?? 'Cancel'}
              </button>
              <button
                type="button"
                className={`px-4 py-2 text-sm ${pending.destructive ? 'btn-primary text-rose' : 'btn-primary'}`}
                onClick={() => close(true)}
              >
                {pending.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        </ModalFrameSplit>
      ) : null}
    </ConfirmActionContext.Provider>
  );
}

export function useConfirmAction(): (options: ConfirmActionOptions) => Promise<boolean> {
  const confirmAction = useContext(ConfirmActionContext);
  if (!confirmAction) {
    throw new Error('useConfirmAction must be used within ConfirmActionProvider');
  }
  return confirmAction;
}
