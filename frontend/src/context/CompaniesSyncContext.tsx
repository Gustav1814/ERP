import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { fetchAllPaginated } from '@/src/lib/pagination';
import { hydrateCompany } from '@/src/lib/hydrateCompany';
import { type Company } from '@/src/data/companies';
import { sortCompaniesNewestFirst } from '@/src/lib/sortByRecency';

const CRM_OPTIONAL_MODE = String(import.meta.env.VITE_ERP_CRM_OPTIONAL ?? 'true').toLowerCase() === 'true';

type RefreshOpts = {
  /** When true, no loading reset and errors do not clear the current list. */
  silent?: boolean;
  /** Load complete order payloads for reporting; normal ERP pages use compact list summaries. */
  full?: boolean;
  /** Ultra-lightweight mode: only services, statuses, device counts, marketplace metrics. */
  list?: boolean;
};

type CompaniesSyncContextValue = {
  companies: Company[];
  companiesLoaded: boolean;
  setCompanies: Dispatch<SetStateAction<Company[]>>;
  refreshCompanies: (opts?: RefreshOpts) => Promise<void>;
};

const CompaniesSyncContext = createContext<CompaniesSyncContextValue | null>(null);

export function CompaniesSyncProvider({
  children,
  enabled,
  autoLoad = enabled,
  listMode = true,
}: {
  children: ReactNode;
  enabled: boolean;
  autoLoad?: boolean;
  listMode?: boolean;
}) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const refreshRequestRef = useRef(0);

  const refreshCompanies = useCallback(async (opts?: RefreshOpts) => {
    const requestId = ++refreshRequestRef.current;
    const silent = !!opts?.silent;
    if (!silent) {
      setCompaniesLoaded(false);
    }
    try {
      const path = opts?.full
        ? '/api/v1/crm/companies?all=1'
        : opts?.list
          ? '/api/v1/crm/companies?all=1&summary=1&mode=list'
          : '/api/v1/crm/companies?all=1&summary=1';
      const rawCompanies = await fetchAllPaginated<Record<string, unknown>>(path);
      if (requestId === refreshRequestRef.current) {
        setCompanies(sortCompaniesNewestFirst(rawCompanies.map((row) => hydrateCompany(row))));
      }
    } catch {
      if (requestId === refreshRequestRef.current && !silent && !CRM_OPTIONAL_MODE) {
        setCompanies([]);
      }
    } finally {
      if (requestId === refreshRequestRef.current) {
        setCompaniesLoaded(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled || !autoLoad) {
      return;
    }
    void refreshCompanies({ silent: false, list: listMode });
  }, [enabled, autoLoad, listMode, refreshCompanies]);

  const value = useMemo(
    () => ({
      companies,
      companiesLoaded,
      setCompanies,
      refreshCompanies,
    }),
    [companies, companiesLoaded, refreshCompanies],
  );

  return <CompaniesSyncContext.Provider value={value}>{children}</CompaniesSyncContext.Provider>;
}

export function useCompaniesSync(): CompaniesSyncContextValue {
  const ctx = useContext(CompaniesSyncContext);
  if (!ctx) {
    throw new Error('useCompaniesSync must be used within CompaniesSyncProvider');
  }
  return ctx;
}
