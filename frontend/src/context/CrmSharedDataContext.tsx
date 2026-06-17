import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchJson } from '@/src/lib/api';
import {
  inventoryTypeProfilesFromApiResponse,
  inventoryTypeWeightsFromApiResponse,
  type InventoryTypeProfile,
} from '@/src/lib/orderInventoryVolume';

const CRM_OPTIONAL_MODE = String(import.meta.env.VITE_ERP_CRM_OPTIONAL ?? 'true').toLowerCase() === 'true';
const SETTINGS_CATALOG_CACHE_KEY = 'erp_crm_settings_catalog_v1';

type SettingsCatalogPayload = {
  inventory_types?: unknown[];
  services?: unknown[];
  industry_types?: unknown[];
  pickup_by?: unknown[];
  next_steps?: unknown[];
  marketplace_pk_statuses?: unknown[];
  marketplace_listing_statuses?: unknown[];
  marketplace_listed_types?: unknown[];
  account_managers?: unknown[];
};

function wrapCatalogRows(rows: unknown[] | undefined) {
  return { data: Array.isArray(rows) ? rows : [] };
}

function readSettingsCatalogCache(): SettingsCatalogPayload | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SETTINGS_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SettingsCatalogPayload;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeSettingsCatalogCache(catalog: SettingsCatalogPayload) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(SETTINGS_CATALOG_CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // ignore quota / private mode
  }
}

function applyCatalogToState(
  catalog: SettingsCatalogPayload,
  setters: {
    setInventoryTypesJson: (value: unknown) => void;
    setServicesJson: (value: unknown) => void;
    setIndustryJson: (value: unknown) => void;
    setPickupJson: (value: unknown) => void;
    setNextStepsJson: (value: unknown) => void;
    setMarketplacePkStatusesJson: (value: unknown) => void;
    setMarketplaceListingStatusesJson: (value: unknown) => void;
    setMarketplaceListedTypesJson: (value: unknown) => void;
    setAccountManagersJson: (value: unknown) => void;
  },
) {
  setters.setInventoryTypesJson(wrapCatalogRows(catalog.inventory_types));
  setters.setServicesJson(wrapCatalogRows(catalog.services));
  setters.setIndustryJson(wrapCatalogRows(catalog.industry_types));
  setters.setPickupJson(wrapCatalogRows(catalog.pickup_by));
  setters.setNextStepsJson(wrapCatalogRows(catalog.next_steps));
  setters.setMarketplacePkStatusesJson(wrapCatalogRows(catalog.marketplace_pk_statuses));
  setters.setMarketplaceListingStatusesJson(wrapCatalogRows(catalog.marketplace_listing_statuses));
  setters.setMarketplaceListedTypesJson(wrapCatalogRows(catalog.marketplace_listed_types));
  setters.setAccountManagersJson(wrapCatalogRows(catalog.account_managers));
}

async function fetchSettingsCatalog(): Promise<SettingsCatalogPayload | null> {
  try {
    const json = await fetchJson('/api/v1/crm/settings/catalog');
    const data = (json as { data?: SettingsCatalogPayload })?.data;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

async function fetchSettingsCatalogLegacy(): Promise<SettingsCatalogPayload> {
  const safeFetch = async (path: string) => {
    try {
      return await fetchJson(path);
    } catch {
      return null;
    }
  };

  const [
    inventory_types,
    services,
    industry_types,
    pickup_by,
    next_steps,
    marketplace_pk_statuses,
    marketplace_listing_statuses,
    marketplace_listed_types,
    account_managers,
  ] = await Promise.all([
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/inventory-types')
      : fetchJson('/api/v1/crm/settings/inventory-types'),
    CRM_OPTIONAL_MODE ? safeFetch('/api/v1/crm/settings/services') : fetchJson('/api/v1/crm/settings/services'),
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/industry-types')
      : fetchJson('/api/v1/crm/settings/industry-types'),
    CRM_OPTIONAL_MODE ? safeFetch('/api/v1/crm/settings/pickup-by') : fetchJson('/api/v1/crm/settings/pickup-by'),
    CRM_OPTIONAL_MODE ? safeFetch('/api/v1/crm/settings/next-steps') : fetchJson('/api/v1/crm/settings/next-steps'),
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/marketplace-pk-statuses')
      : fetchJson('/api/v1/crm/settings/marketplace-pk-statuses'),
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/marketplace-listing-statuses')
      : fetchJson('/api/v1/crm/settings/marketplace-listing-statuses'),
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/marketplace-listed-types')
      : fetchJson('/api/v1/crm/settings/marketplace-listed-types'),
    CRM_OPTIONAL_MODE
      ? safeFetch('/api/v1/crm/settings/account-managers')
      : fetchJson('/api/v1/crm/settings/account-managers'),
  ]);

  return {
    inventory_types: Array.isArray((inventory_types as { data?: unknown[] })?.data)
      ? (inventory_types as { data: unknown[] }).data
      : [],
    services: Array.isArray((services as { data?: unknown[] })?.data) ? (services as { data: unknown[] }).data : [],
    industry_types: Array.isArray((industry_types as { data?: unknown[] })?.data)
      ? (industry_types as { data: unknown[] }).data
      : [],
    pickup_by: Array.isArray((pickup_by as { data?: unknown[] })?.data) ? (pickup_by as { data: unknown[] }).data : [],
    next_steps: Array.isArray((next_steps as { data?: unknown[] })?.data) ? (next_steps as { data: unknown[] }).data : [],
    marketplace_pk_statuses: Array.isArray((marketplace_pk_statuses as { data?: unknown[] })?.data)
      ? (marketplace_pk_statuses as { data: unknown[] }).data
      : [],
    marketplace_listing_statuses: Array.isArray((marketplace_listing_statuses as { data?: unknown[] })?.data)
      ? (marketplace_listing_statuses as { data: unknown[] }).data
      : [],
    marketplace_listed_types: Array.isArray((marketplace_listed_types as { data?: unknown[] })?.data)
      ? (marketplace_listed_types as { data: unknown[] }).data
      : [],
    account_managers: Array.isArray((account_managers as { data?: unknown[] })?.data)
      ? (account_managers as { data: unknown[] }).data
      : [],
  };
}

function parseNameList(json: unknown): string[] {
  if (!json || typeof json !== 'object') return [];
  const data = (json as { data?: unknown }).data;
  const rows = Array.isArray(data) ? data : [];
  return rows.map((item: { name?: string }) => String(item?.name ?? '').trim()).filter(Boolean);
}

export function parseSettingsDataArray<T>(json: unknown): T[] {
  if (!json || typeof json !== 'object') return [];
  const data = (json as { data?: unknown }).data;
  return Array.isArray(data) ? (data as T[]) : [];
}

export type CrmSharedDataContextValue = {
  /** True after the first catalog prefetch attempt (success or failure). */
  loaded: boolean;
  /** Raw settings API responses (shared across CRM screens). */
  servicesJson: unknown | null;
  inventoryTypesJson: unknown | null;
  industryTypesJson: unknown | null;
  pickupByJson: unknown | null;
  nextStepsJson: unknown | null;
  marketplacePkStatusesJson: unknown | null;
  marketplaceListingStatusesJson: unknown | null;
  marketplaceListedTypesJson: unknown | null;
  accountManagersJson: unknown | null;
  inventoryWeightByType: Map<string, number>;
  inventoryProfiles: Map<string, InventoryTypeProfile>;
  serviceNames: string[];
  industryTypeNames: string[];
  pickupByNames: string[];
  nextStepNames: string[];
  marketplacePkStatusNames: string[];
  marketplaceListingStatusNames: string[];
  marketplaceListedTypeNames: string[];
  accountManagerNames: string[];
  refresh: () => Promise<void>;
};

const CrmSharedDataContext = createContext<CrmSharedDataContextValue | null>(null);

export function CrmSharedDataProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const cachedCatalog = readSettingsCatalogCache();
  const [inventoryTypesJson, setInventoryTypesJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.inventory_types) : null,
  );
  const [servicesJson, setServicesJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.services) : null,
  );
  const [industryJson, setIndustryJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.industry_types) : null,
  );
  const [pickupJson, setPickupJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.pickup_by) : null,
  );
  const [nextStepsJson, setNextStepsJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.next_steps) : null,
  );
  const [marketplacePkStatusesJson, setMarketplacePkStatusesJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.marketplace_pk_statuses) : null,
  );
  const [marketplaceListingStatusesJson, setMarketplaceListingStatusesJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.marketplace_listing_statuses) : null,
  );
  const [marketplaceListedTypesJson, setMarketplaceListedTypesJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.marketplace_listed_types) : null,
  );
  const [accountManagersJson, setAccountManagersJson] = useState<unknown | null>(
    cachedCatalog ? wrapCatalogRows(cachedCatalog.account_managers) : null,
  );
  const [loaded, setLoaded] = useState(Boolean(cachedCatalog));

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const setters = {
      setInventoryTypesJson,
      setServicesJson,
      setIndustryJson,
      setPickupJson,
      setNextStepsJson,
      setMarketplacePkStatusesJson,
      setMarketplaceListingStatusesJson,
      setMarketplaceListedTypesJson,
      setAccountManagersJson,
    };

    try {
      const catalog = (await fetchSettingsCatalog()) ?? (await fetchSettingsCatalogLegacy());
      applyCatalogToState(catalog, setters);
      writeSettingsCatalogCache(catalog);
    } catch {
      setInventoryTypesJson(null);
      setServicesJson(null);
      setIndustryJson(null);
      setPickupJson(null);
      setNextStepsJson(null);
      setMarketplacePkStatusesJson(null);
      setMarketplaceListingStatusesJson(null);
      setMarketplaceListedTypesJson(null);
      setAccountManagersJson(null);
    } finally {
      setLoaded(true);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const inventoryWeightByType = useMemo(
    () => inventoryTypeWeightsFromApiResponse(inventoryTypesJson),
    [inventoryTypesJson],
  );

  const inventoryProfiles = useMemo(
    () => inventoryTypeProfilesFromApiResponse(inventoryTypesJson),
    [inventoryTypesJson],
  );

  const serviceNames = useMemo(() => parseNameList(servicesJson), [servicesJson]);
  const industryTypeNames = useMemo(() => parseNameList(industryJson), [industryJson]);
  const pickupByNames = useMemo(() => parseNameList(pickupJson), [pickupJson]);
  const nextStepNames = useMemo(() => parseNameList(nextStepsJson), [nextStepsJson]);
  const marketplacePkStatusNames = useMemo(
    () => parseNameList(marketplacePkStatusesJson),
    [marketplacePkStatusesJson],
  );
  const marketplaceListingStatusNames = useMemo(
    () => parseNameList(marketplaceListingStatusesJson),
    [marketplaceListingStatusesJson],
  );
  const marketplaceListedTypeNames = useMemo(
    () => parseNameList(marketplaceListedTypesJson),
    [marketplaceListedTypesJson],
  );
  const accountManagerNames = useMemo(() => parseNameList(accountManagersJson), [accountManagersJson]);

  const value = useMemo(
    () =>
      ({
        loaded,
        servicesJson,
        inventoryTypesJson,
        industryTypesJson: industryJson,
        pickupByJson: pickupJson,
        nextStepsJson,
        marketplacePkStatusesJson,
        marketplaceListingStatusesJson,
        marketplaceListedTypesJson,
        accountManagersJson,
        inventoryWeightByType,
        inventoryProfiles,
        serviceNames,
        industryTypeNames,
        pickupByNames,
        nextStepNames,
        marketplacePkStatusNames,
        marketplaceListingStatusNames,
        marketplaceListedTypeNames,
        accountManagerNames,
        refresh,
      }) satisfies CrmSharedDataContextValue,
    [
      loaded,
      servicesJson,
      inventoryTypesJson,
      industryJson,
      pickupJson,
      nextStepsJson,
      marketplacePkStatusesJson,
      marketplaceListingStatusesJson,
      marketplaceListedTypesJson,
      accountManagersJson,
      inventoryWeightByType,
      inventoryProfiles,
      serviceNames,
      industryTypeNames,
      pickupByNames,
      nextStepNames,
      marketplacePkStatusNames,
      marketplaceListingStatusNames,
      marketplaceListedTypeNames,
      accountManagerNames,
      refresh,
    ],
  );

  return <CrmSharedDataContext.Provider value={value}>{children}</CrmSharedDataContext.Provider>;
}

export function useCrmSharedData(): CrmSharedDataContextValue {
  const ctx = useContext(CrmSharedDataContext);
  if (!ctx) {
    throw new Error('useCrmSharedData must be used within CrmSharedDataProvider');
  }
  return ctx;
}
