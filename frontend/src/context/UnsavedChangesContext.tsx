import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmLeaveUnsavedOrderTables } from '@/src/lib/confirmAction';
import {
  logOrderUnsavedChangesDiscarded,
  type OrderUnsavedSection,
} from '@/src/lib/logOrderUnsavedChangesDiscarded';

export type OrderTableUnsavedState = {
  summary: boolean;
  rough: boolean;
  orderId?: number | null;
  sourceOrderId?: string | null;
  companyId?: number | null;
};

type UnsavedChangesContextValue = {
  hasUnsavedOrderTables: boolean;
  setOrderTableUnsaved: (next: OrderTableUnsavedState) => void;
  confirmLeaveIfNeeded: (navigationTarget?: string) => Promise<boolean>;
  guardNavigation: (action: () => void, navigationTarget?: string) => void;
};

const UnsavedChangesContext = createContext<UnsavedChangesContextValue | null>(null);

const EMPTY_ORDER_TABLES: OrderTableUnsavedState = {
  summary: false,
  rough: false,
  orderId: null,
  sourceOrderId: null,
  companyId: null,
};

function unsavedSectionLabels(state: OrderTableUnsavedState): string[] {
  const sections: string[] = [];
  if (state.summary) sections.push('summary table');
  if (state.rough) sections.push('rough weight table');
  return sections;
}

function unsavedSectionsForApi(state: OrderTableUnsavedState): OrderUnsavedSection[] {
  const sections: OrderUnsavedSection[] = [];
  if (state.summary) sections.push('summary_table');
  if (state.rough) sections.push('rough_weight');
  return sections;
}

function normalizeNavigationTarget(target?: string): string | null {
  const trimmed = String(target ?? '').trim();
  if (!trimmed) return null;
  return trimmed.replace(/^#\/?/, '').toLowerCase();
}

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const confirmAction = useConfirmAction();
  const [orderTables, setOrderTables] = useState<OrderTableUnsavedState>(EMPTY_ORDER_TABLES);
  const orderTablesRef = useRef(orderTables);
  orderTablesRef.current = orderTables;
  const allowedHashRef = useRef(typeof window !== 'undefined' ? window.location.hash : '');

  const hasUnsavedOrderTables = orderTables.summary || orderTables.rough;

  const setOrderTableUnsaved = useCallback((next: OrderTableUnsavedState) => {
    setOrderTables(next);
  }, []);

  const recordDiscard = useCallback(async (navigationTarget?: string) => {
    const current = orderTablesRef.current;
    const orderId = current.orderId;
    const sections = unsavedSectionsForApi(current);
    if (!orderId || sections.length === 0) return;
    await logOrderUnsavedChangesDiscarded({
      orderId,
      unsavedSections: sections,
      navigationTarget: normalizeNavigationTarget(navigationTarget),
    });
  }, []);

  const confirmLeaveIfNeeded = useCallback(
    async (navigationTarget?: string): Promise<boolean> => {
      const current = orderTablesRef.current;
      if (!current.summary && !current.rough) return true;
      const confirmed = await confirmAction(confirmLeaveUnsavedOrderTables(unsavedSectionLabels(current)));
      if (confirmed) {
        void recordDiscard(navigationTarget);
      }
      return confirmed;
    },
    [confirmAction, recordDiscard],
  );

  const guardNavigation = useCallback(
    (action: () => void, navigationTarget?: string) => {
      void (async () => {
        const ok = await confirmLeaveIfNeeded(navigationTarget);
        if (!ok) return;
        setOrderTables(EMPTY_ORDER_TABLES);
        action();
      })();
    },
    [confirmLeaveIfNeeded],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    allowedHashRef.current = window.location.hash;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!hasUnsavedOrderTables) {
      allowedHashRef.current = window.location.hash;
      return undefined;
    }

    const onHashChange = () => {
      const nextHash = window.location.hash;
      const allowed = allowedHashRef.current;
      if (nextHash === allowed) return;

      const navigationTarget = normalizeNavigationTarget(nextHash);
      window.location.hash = allowed;
      void (async () => {
        const ok = await confirmLeaveIfNeeded(navigationTarget ?? undefined);
        if (!ok) return;
        setOrderTables(EMPTY_ORDER_TABLES);
        allowedHashRef.current = nextHash;
        window.location.hash = nextHash;
      })();
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [hasUnsavedOrderTables, confirmLeaveIfNeeded]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hasUnsavedOrderTables) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedOrderTables]);

  const value = useMemo(
    () => ({
      hasUnsavedOrderTables,
      setOrderTableUnsaved,
      confirmLeaveIfNeeded,
      guardNavigation,
    }),
    [hasUnsavedOrderTables, setOrderTableUnsaved, confirmLeaveIfNeeded, guardNavigation],
  );

  return <UnsavedChangesContext.Provider value={value}>{children}</UnsavedChangesContext.Provider>;
}

export function useUnsavedChanges(): UnsavedChangesContextValue {
  const ctx = useContext(UnsavedChangesContext);
  if (!ctx) {
    throw new Error('useUnsavedChanges must be used within UnsavedChangesProvider');
  }
  return ctx;
}
