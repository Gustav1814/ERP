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
          panelClassName="max-w-md p-6 shadow-xl"
        >
          <div role="alertdialog" aria-labelledby="confirm-action-title" aria-describedby="confirm-action-desc">
            <p id="confirm-action-title" className="text-base font-semibold text-primary">
              {pending.title}
            </p>
            {pending.message ? (
              <div id="confirm-action-desc" className="mt-2 text-sm text-secondary">
                {pending.message}
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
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
