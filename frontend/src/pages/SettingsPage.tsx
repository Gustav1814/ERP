import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { PageHeader, Card, Pill, Empty, ModalFrame, PageLoader, PaginationBar, StatusNotice } from '../components/ui';
import { useConfirmAction } from '@/src/components/ui/ConfirmActionProvider';
import { confirmUpdateRecord } from '@/src/lib/confirmAction';
import { useClientPagination } from '@/src/lib/pagination';
import { fetchWithFallback } from '../lib/api';
import { ACCENT_OPTIONS, normalizeAccentId } from '../theme';
import { useCrmSharedData, parseSettingsDataArray } from '@/src/context/CrmSharedDataContext';
import CompanyPortalSettingsSection from '@/src/components/settings/CompanyPortalSettingsSection';
import NotificationSettingsSection, {
  canManageNotificationSettings,
  canViewNotificationSettings,
} from '@/src/components/settings/NotificationSettingsSection';

const CRM_OPTIONAL_MODE = String(import.meta.env.VITE_ERP_CRM_OPTIONAL ?? 'true').toLowerCase() === 'true';

type SettingsTab = 'workspace' | 'companyPortal' | 'notifications';

function getSettingsHashRoute(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
}

function parseSettingsTab(route = getSettingsHashRoute()): SettingsTab {
  if (route === 'settings/company-portal') return 'companyPortal';
  if (route === 'settings/notifications') return 'notifications';
  return 'workspace';
}

function navigateSettingsTab(tab: SettingsTab) {
  if (typeof window === 'undefined') return;
  const next =
    tab === 'companyPortal'
      ? '#/settings/company-portal'
      : tab === 'notifications'
        ? '#/settings/notifications'
        : '#/settings';
  if (window.location.hash !== next) {
    window.location.hash = next;
  }
}

type InventoryDataClassification = 'data_bearing' | 'non_data_bearing';

type ServiceItem = {
  id: number;
  name: string;
  sort_order: number;
};

type InventoryTypeItem = {
  id: number;
  name: string;
  data_classification?: InventoryDataClassification | null;
  default_weight_lbs: number | null;
  default_length: number | null;
  default_width: number | null;
  default_height: number | null;
  sort_order: number;
};

const INVENTORY_DATA_CLASSIFICATION_OPTIONS: {
  value: InventoryDataClassification;
  label: string;
  tone: 'emerald' | 'cyan';
}[] = [
  { value: 'data_bearing', label: 'Data Bearing', tone: 'emerald' },
  { value: 'non_data_bearing', label: 'Non-Data Bearing', tone: 'cyan' },
];

function inventoryDataClassificationLabel(value: string | null | undefined): string {
  return INVENTORY_DATA_CLASSIFICATION_OPTIONS.find((option) => option.value === value)?.label ?? 'Non-Data Bearing';
}

function inventoryDataClassificationTone(value: string | null | undefined): 'emerald' | 'cyan' {
  return INVENTORY_DATA_CLASSIFICATION_OPTIONS.find((option) => option.value === value)?.tone ?? 'cyan';
}

type PickupByItem = {
  id: number;
  name: string;
  sort_order: number;
};

type NextStepItem = {
  id: number;
  name: string;
  sort_order: number;
};

type MarketplacePkStatusItem = {
  id: number;
  name: string;
  sort_order: number;
};

type MarketplaceListingStatusItem = {
  id: number;
  name: string;
  sort_order: number;
};

type MarketplaceListedTypeItem = {
  id: number;
  name: string;
  sort_order: number;
};

type IndustryTypeItem = {
  id: number;
  name: string;
  sort_order: number;
};

type AccountManagerItem = {
  id: number;
  name: string;
  sort_order: number;
};

type DeleteTarget =
  | { kind: 'service'; id: number; name: string }
  | { kind: 'inventory'; id: number; name: string }
  | { kind: 'pickupBy'; id: number; name: string }
  | { kind: 'nextStep'; id: number; name: string }
  | { kind: 'marketplacePkStatus'; id: number; name: string }
  | { kind: 'marketplaceListingStatus'; id: number; name: string }
  | { kind: 'marketplaceListedType'; id: number; name: string }
  | { kind: 'industryType'; id: number; name: string }
  | { kind: 'accountManager'; id: number; name: string };

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <ModalFrame onBackdropClick={onClose} panelClassName="max-w-lg p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-semibold text-fg">{title}</h3>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </ModalFrame>
  );
}

export default function SettingsPage({
  accentId,
  onAccentChange,
}: {
  accentId: string;
  onAccentChange: (id: string) => void;
}) {
  const confirmAction = useConfirmAction();
  const {
    loaded: sharedSettingsLoaded,
    refresh: refreshSharedCrmData,
    servicesJson,
    inventoryTypesJson,
    industryTypesJson,
    pickupByJson,
    nextStepsJson,
    marketplacePkStatusesJson,
    marketplaceListingStatusesJson,
    marketplaceListedTypesJson,
    accountManagersJson,
  } = useCrmSharedData();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [inventoryTypes, setInventoryTypes] = useState<InventoryTypeItem[]>([]);
  const [pickupByOptions, setPickupByOptions] = useState<PickupByItem[]>([]);
  const [nextStepOptions, setNextStepOptions] = useState<NextStepItem[]>([]);
  const [marketplacePkStatusOptions, setMarketplacePkStatusOptions] = useState<MarketplacePkStatusItem[]>([]);
  const [marketplaceListingStatusOptions, setMarketplaceListingStatusOptions] = useState<MarketplaceListingStatusItem[]>([]);
  const [marketplaceListedTypeOptions, setMarketplaceListedTypeOptions] = useState<MarketplaceListedTypeItem[]>([]);
  const [industryTypes, setIndustryTypes] = useState<IndustryTypeItem[]>([]);
  const [accountManagers, setAccountManagers] = useState<AccountManagerItem[]>([]);
  const [error, setError] = useState('');
  const [crmUnavailable, setCrmUnavailable] = useState(false);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [serviceEditing, setServiceEditing] = useState<ServiceItem | null>(null);
  const [serviceName, setServiceName] = useState('');
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false);
  const [inventoryEditing, setInventoryEditing] = useState<InventoryTypeItem | null>(null);
  const [inventoryName, setInventoryName] = useState('');
  const [inventoryDataClassification, setInventoryDataClassification] = useState<InventoryDataClassification>('data_bearing');
  const [inventoryWeight, setInventoryWeight] = useState('');
  const [inventoryLength, setInventoryLength] = useState('');
  const [inventoryWidth, setInventoryWidth] = useState('');
  const [inventoryHeight, setInventoryHeight] = useState('');
  const [pickupByModalOpen, setPickupByModalOpen] = useState(false);
  const [pickupByEditing, setPickupByEditing] = useState<PickupByItem | null>(null);
  const [pickupByName, setPickupByName] = useState('');
  const [nextStepModalOpen, setNextStepModalOpen] = useState(false);
  const [nextStepEditing, setNextStepEditing] = useState<NextStepItem | null>(null);
  const [nextStepName, setNextStepName] = useState('');
  const [marketplacePkStatusModalOpen, setMarketplacePkStatusModalOpen] = useState(false);
  const [marketplacePkStatusEditing, setMarketplacePkStatusEditing] = useState<MarketplacePkStatusItem | null>(null);
  const [marketplacePkStatusName, setMarketplacePkStatusName] = useState('');
  const [marketplaceListingStatusModalOpen, setMarketplaceListingStatusModalOpen] = useState(false);
  const [marketplaceListingStatusEditing, setMarketplaceListingStatusEditing] = useState<MarketplaceListingStatusItem | null>(null);
  const [marketplaceListingStatusName, setMarketplaceListingStatusName] = useState('');
  const [marketplaceListingStatusSortOrder, setMarketplaceListingStatusSortOrder] = useState('');
  const [marketplaceListedTypeModalOpen, setMarketplaceListedTypeModalOpen] = useState(false);
  const [marketplaceListedTypeEditing, setMarketplaceListedTypeEditing] = useState<MarketplaceListedTypeItem | null>(null);
  const [marketplaceListedTypeName, setMarketplaceListedTypeName] = useState('');
  const [marketplaceListedTypeSortOrder, setMarketplaceListedTypeSortOrder] = useState('');
  const [industryModalOpen, setIndustryModalOpen] = useState(false);
  const [industryEditing, setIndustryEditing] = useState<IndustryTypeItem | null>(null);
  const [industryName, setIndustryName] = useState('');
  const [accountManagerModalOpen, setAccountManagerModalOpen] = useState(false);
  const [accountManagerEditing, setAccountManagerEditing] = useState<AccountManagerItem | null>(null);
  const [accountManagerName, setAccountManagerName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const showNotificationsTab = canViewNotificationSettings();
  const canManageNotifications = canManageNotificationSettings();
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => parseSettingsTab());
  const [activeSection, setActiveSection] = useState<
    'services' | 'inventory' | 'pickupBy' | 'nextSteps' | 'marketplacePkStatuses' | 'marketplaceListingStatuses' | 'marketplaceListedTypes' | 'industry' | 'accountManagers'
  >('services');

  const sectionItems = useMemo(() => {
    if (activeSection === 'services') return services;
    if (activeSection === 'inventory') return inventoryTypes;
    if (activeSection === 'pickupBy') return pickupByOptions;
    if (activeSection === 'nextSteps') return nextStepOptions;
    if (activeSection === 'marketplacePkStatuses') return marketplacePkStatusOptions;
    if (activeSection === 'marketplaceListingStatuses') return marketplaceListingStatusOptions;
    if (activeSection === 'marketplaceListedTypes') return marketplaceListedTypeOptions;
    if (activeSection === 'industry') return industryTypes;
    return accountManagers;
  }, [
    activeSection,
    services,
    inventoryTypes,
    pickupByOptions,
    nextStepOptions,
    marketplacePkStatusOptions,
    marketplaceListingStatusOptions,
    marketplaceListedTypeOptions,
    industryTypes,
    accountManagers,
  ]);

  const {
    page: sectionPage,
    setPage: setSectionPage,
    pageSize: sectionPageSize,
    setPageSize: setSectionPageSize,
    totalItems: sectionTotal,
    pagedItems: pagedSectionItems,
  } = useClientPagination(sectionItems, [activeSection]);

  const listLoading = !sharedSettingsLoaded;

  useEffect(() => {
    const syncTab = () => setSettingsTab(parseSettingsTab());
    window.addEventListener('hashchange', syncTab);
    syncTab();
    return () => window.removeEventListener('hashchange', syncTab);
  }, []);

  useLayoutEffect(() => {
    if (!sharedSettingsLoaded) return;

    setServices(parseSettingsDataArray<ServiceItem>(servicesJson));
    setInventoryTypes(parseSettingsDataArray<InventoryTypeItem>(inventoryTypesJson));
    setPickupByOptions(parseSettingsDataArray<PickupByItem>(pickupByJson));
    setNextStepOptions(parseSettingsDataArray<NextStepItem>(nextStepsJson));
    setMarketplacePkStatusOptions(parseSettingsDataArray<MarketplacePkStatusItem>(marketplacePkStatusesJson));
    setMarketplaceListingStatusOptions(
      parseSettingsDataArray<MarketplaceListingStatusItem>(marketplaceListingStatusesJson),
    );
    setMarketplaceListedTypeOptions(parseSettingsDataArray<MarketplaceListedTypeItem>(marketplaceListedTypesJson));
    setIndustryTypes(parseSettingsDataArray<IndustryTypeItem>(industryTypesJson));
    setAccountManagers(parseSettingsDataArray<AccountManagerItem>(accountManagersJson));

    if (
      CRM_OPTIONAL_MODE &&
      !servicesJson &&
      !inventoryTypesJson &&
      !pickupByJson &&
      !nextStepsJson &&
      !marketplacePkStatusesJson &&
      !marketplaceListingStatusesJson &&
      !marketplaceListedTypesJson
    ) {
      setCrmUnavailable(true);
    } else {
      setCrmUnavailable(false);
    }
  }, [
    sharedSettingsLoaded,
    servicesJson,
    inventoryTypesJson,
    industryTypesJson,
    pickupByJson,
    nextStepsJson,
    marketplacePkStatusesJson,
    marketplaceListingStatusesJson,
    marketplaceListedTypesJson,
    accountManagersJson,
  ]);

  const reloadSettings = async () => {
    await refreshSharedCrmData();
  };

  const saveIndustryType = async () => {
    const trimmed = industryName.trim();
    if (!trimmed) return;
    if (industryEditing && !(await confirmAction(confirmUpdateRecord('this industry type')))) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetchWithFallback(
        industryEditing
          ? `/api/v1/crm/settings/industry-types/${industryEditing.id}`
          : '/api/v1/crm/settings/industry-types',
        {
          method: industryEditing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed, sort_order: industryEditing?.sort_order ?? 0 }),
        },
      );
      if (!res.ok) throw new Error('Unable to save industry type.');
      const json = await res.json().catch(() => ({}));
      const nextItem = json?.data ?? null;
      setIndustryTypes((prev) => {
        if (!nextItem) return prev;
        const exists = prev.some((p) => p.id === nextItem.id);
        const next = exists ? prev.map((p) => (p.id === nextItem.id ? nextItem : p)) : [nextItem, ...prev];
        return [...next].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
      });
      setIndustryModalOpen(false);
      setIndustryEditing(null);
      setIndustryName('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save industry type.');
    } finally {
      setSaving(false);
    }
  };

  const deleteIndustryType = async (target: { id: number; name: string }) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/settings/industry-types/${target.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Unable to delete industry type.');
      setIndustryTypes((prev) => prev.filter((p) => p.id !== target.id));
      setDeleteTarget(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to delete industry type.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (listLoading) return;
    if (sessionStorage.getItem('erp_settings_focus') !== 'inventory-types') return;
    sessionStorage.removeItem('erp_settings_focus');
    const el = document.getElementById('crm-settings-inventory-types');
    if (el) {
      requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [listLoading]);

  const serviceModalTitle = useMemo(
    () => (serviceEditing ? 'Edit Service' : 'Add Service'),
    [serviceEditing],
  );
  const inventoryModalTitle = useMemo(
    () => (inventoryEditing ? 'Edit Inventory Type' : 'Add Inventory Type'),
    [inventoryEditing],
  );
  const pickupByModalTitle = useMemo(
    () => (pickupByEditing ? 'Edit Pickup By' : 'Add Pickup By'),
    [pickupByEditing],
  );
  const nextStepModalTitle = useMemo(
    () => (nextStepEditing ? 'Edit Next Step' : 'Add Next Step'),
    [nextStepEditing],
  );
  const marketplacePkStatusModalTitle = useMemo(
    () => (marketplacePkStatusEditing ? 'Edit PK Status' : 'Add PK Status'),
    [marketplacePkStatusEditing],
  );
  const marketplaceListingStatusModalTitle = useMemo(
    () => (marketplaceListingStatusEditing ? 'Edit Listing Status' : 'Add Listing Status'),
    [marketplaceListingStatusEditing],
  );

  const marketplaceListedTypeModalTitle = useMemo(
    () => (marketplaceListedTypeEditing ? 'Edit Marketplace Listed Type' : 'Add Marketplace Listed Type'),
    [marketplaceListedTypeEditing],
  );

  const openServiceCreateModal = () => {
    setServiceEditing(null);
    setServiceName('');
    setServiceModalOpen(true);
  };

  const openServiceEditModal = (item: ServiceItem) => {
    setServiceEditing(item);
    setServiceName(item.name);
    setServiceModalOpen(true);
  };

  const closeServiceModal = () => {
    setServiceModalOpen(false);
    setServiceEditing(null);
    setServiceName('');
  };

  const submitService = async () => {
    const name = serviceName.trim();
    if (!name) return;
    if (serviceEditing && !(await confirmAction(confirmUpdateRecord('this service')))) return;
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      serviceEditing
        ? `/api/v1/crm/settings/services/${serviceEditing.id}`
        : '/api/v1/crm/settings/services',
      {
        method: serviceEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: serviceEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message || (serviceEditing ? 'Unable to update service.' : 'Unable to create service.'),
      );
      setSaving(false);
      return;
    }
    closeServiceModal();
    await reloadSettings();
    setSaving(false);
  };

  const openInventoryCreateModal = () => {
    setInventoryEditing(null);
    setInventoryName('');
    setInventoryDataClassification('data_bearing');
    setInventoryWeight('');
    setInventoryLength('');
    setInventoryWidth('');
    setInventoryHeight('');
    setInventoryModalOpen(true);
  };

  const openInventoryEditModal = (item: InventoryTypeItem) => {
    setInventoryEditing(item);
    setInventoryName(item.name);
    setInventoryDataClassification(item.data_classification === 'data_bearing' ? 'data_bearing' : 'non_data_bearing');
    setInventoryWeight(item.default_weight_lbs == null ? '' : String(item.default_weight_lbs));
    setInventoryLength(item.default_length == null ? '' : String(item.default_length));
    setInventoryWidth(item.default_width == null ? '' : String(item.default_width));
    setInventoryHeight(item.default_height == null ? '' : String(item.default_height));
    setInventoryModalOpen(true);
  };

  const closeInventoryModal = () => {
    setInventoryModalOpen(false);
    setInventoryEditing(null);
    setInventoryName('');
    setInventoryDataClassification('data_bearing');
    setInventoryWeight('');
    setInventoryLength('');
    setInventoryWidth('');
    setInventoryHeight('');
  };

  const openPickupByCreateModal = () => {
    setPickupByEditing(null);
    setPickupByName('');
    setPickupByModalOpen(true);
  };

  const openPickupByEditModal = (item: PickupByItem) => {
    setPickupByEditing(item);
    setPickupByName(item.name);
    setPickupByModalOpen(true);
  };

  const closePickupByModal = () => {
    setPickupByModalOpen(false);
    setPickupByEditing(null);
    setPickupByName('');
  };

  const openNextStepCreateModal = () => {
    setNextStepEditing(null);
    setNextStepName('');
    setNextStepModalOpen(true);
  };

  const openNextStepEditModal = (item: NextStepItem) => {
    setNextStepEditing(item);
    setNextStepName(item.name);
    setNextStepModalOpen(true);
  };

  const closeNextStepModal = () => {
    setNextStepModalOpen(false);
    setNextStepEditing(null);
    setNextStepName('');
  };

  const openMarketplacePkStatusCreateModal = () => {
    setMarketplacePkStatusEditing(null);
    setMarketplacePkStatusName('');
    setMarketplacePkStatusModalOpen(true);
  };

  const openMarketplacePkStatusEditModal = (item: MarketplacePkStatusItem) => {
    setMarketplacePkStatusEditing(item);
    setMarketplacePkStatusName(item.name);
    setMarketplacePkStatusModalOpen(true);
  };

  const closeMarketplacePkStatusModal = () => {
    setMarketplacePkStatusModalOpen(false);
    setMarketplacePkStatusEditing(null);
    setMarketplacePkStatusName('');
  };

  const openMarketplaceListingStatusCreateModal = () => {
    setMarketplaceListingStatusEditing(null);
    setMarketplaceListingStatusName('');
    setMarketplaceListingStatusSortOrder(String(marketplaceListingStatusOptions.length));
    setMarketplaceListingStatusModalOpen(true);
  };

  const openMarketplaceListingStatusEditModal = (item: MarketplaceListingStatusItem) => {
    setMarketplaceListingStatusEditing(item);
    setMarketplaceListingStatusName(item.name);
    setMarketplaceListingStatusSortOrder(String(item.sort_order ?? 0));
    setMarketplaceListingStatusModalOpen(true);
  };

  const closeMarketplaceListingStatusModal = () => {
    setMarketplaceListingStatusModalOpen(false);
    setMarketplaceListingStatusEditing(null);
    setMarketplaceListingStatusName('');
    setMarketplaceListingStatusSortOrder('');
  };

  const openMarketplaceListedTypeCreateModal = () => {
    setMarketplaceListedTypeEditing(null);
    setMarketplaceListedTypeName('');
    setMarketplaceListedTypeSortOrder(String(marketplaceListedTypeOptions.length));
    setMarketplaceListedTypeModalOpen(true);
  };

  const openMarketplaceListedTypeEditModal = (item: MarketplaceListedTypeItem) => {
    setMarketplaceListedTypeEditing(item);
    setMarketplaceListedTypeName(item.name);
    setMarketplaceListedTypeSortOrder(String(item.sort_order ?? 0));
    setMarketplaceListedTypeModalOpen(true);
  };

  const closeMarketplaceListedTypeModal = () => {
    setMarketplaceListedTypeModalOpen(false);
    setMarketplaceListedTypeEditing(null);
    setMarketplaceListedTypeName('');
    setMarketplaceListedTypeSortOrder('');
  };

  const openIndustryCreateModal = () => {
    setIndustryEditing(null);
    setIndustryName('');
    setIndustryModalOpen(true);
  };

  const openIndustryEditModal = (item: IndustryTypeItem) => {
    setIndustryEditing(item);
    setIndustryName(item.name);
    setIndustryModalOpen(true);
  };

  const closeIndustryModal = () => {
    setIndustryModalOpen(false);
    setIndustryEditing(null);
    setIndustryName('');
  };

  const openAccountManagerCreateModal = () => {
    setAccountManagerEditing(null);
    setAccountManagerName('');
    setAccountManagerModalOpen(true);
  };

  const openAccountManagerEditModal = (item: AccountManagerItem) => {
    setAccountManagerEditing(item);
    setAccountManagerName(item.name);
    setAccountManagerModalOpen(true);
  };

  const closeAccountManagerModal = () => {
    setAccountManagerModalOpen(false);
    setAccountManagerEditing(null);
    setAccountManagerName('');
  };

  const submitPickupBy = async () => {
    const name = pickupByName.trim();
    if (!name) return;
    if (pickupByEditing && !(await confirmAction(confirmUpdateRecord('this pickup by option')))) return;
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      pickupByEditing
        ? `/api/v1/crm/settings/pickup-by/${pickupByEditing.id}`
        : '/api/v1/crm/settings/pickup-by',
      {
        method: pickupByEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: pickupByEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (pickupByEditing ? 'Unable to update pickup by option.' : 'Unable to create pickup by option.'),
      );
      setSaving(false);
      return;
    }
    closePickupByModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitNextStep = async () => {
    const name = nextStepName.trim();
    if (!name) return;
    if (nextStepEditing && !(await confirmAction(confirmUpdateRecord('this next step option')))) return;
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      nextStepEditing
        ? `/api/v1/crm/settings/next-steps/${nextStepEditing.id}`
        : '/api/v1/crm/settings/next-steps',
      {
        method: nextStepEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: nextStepEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (nextStepEditing ? 'Unable to update next step option.' : 'Unable to create next step option.'),
      );
      setSaving(false);
      return;
    }
    closeNextStepModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitMarketplacePkStatus = async () => {
    const name = marketplacePkStatusName.trim();
    if (!name) return;
    if (
      marketplacePkStatusEditing &&
      !(await confirmAction(confirmUpdateRecord('this PK status option')))
    ) {
      return;
    }
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      marketplacePkStatusEditing
        ? `/api/v1/crm/settings/marketplace-pk-statuses/${marketplacePkStatusEditing.id}`
        : '/api/v1/crm/settings/marketplace-pk-statuses',
      {
        method: marketplacePkStatusEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: marketplacePkStatusEditing?.sort_order ?? marketplacePkStatusOptions.length,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (marketplacePkStatusEditing
            ? 'Unable to update PK status option.'
            : 'Unable to create PK status option.'),
      );
      setSaving(false);
      return;
    }
    closeMarketplacePkStatusModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitMarketplaceListingStatus = async () => {
    const name = marketplaceListingStatusName.trim();
    if (!name) return;
    const sortOrder = Number.parseInt(marketplaceListingStatusSortOrder.trim(), 10);
    if (
      marketplaceListingStatusEditing &&
      !(await confirmAction(confirmUpdateRecord('this listing status option')))
    ) {
      return;
    }
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      marketplaceListingStatusEditing
        ? `/api/v1/crm/settings/marketplace-listing-statuses/${marketplaceListingStatusEditing.id}`
        : '/api/v1/crm/settings/marketplace-listing-statuses',
      {
        method: marketplaceListingStatusEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: Number.isFinite(sortOrder)
            ? sortOrder
            : marketplaceListingStatusEditing?.sort_order ?? marketplaceListingStatusOptions.length,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (marketplaceListingStatusEditing
            ? 'Unable to update listing status option.'
            : 'Unable to create listing status option.'),
      );
      setSaving(false);
      return;
    }
    closeMarketplaceListingStatusModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitMarketplaceListedType = async () => {
    const name = marketplaceListedTypeName.trim();
    if (!name) return;
    const sortOrder = Number.parseInt(marketplaceListedTypeSortOrder.trim(), 10);
    if (
      marketplaceListedTypeEditing &&
      !(await confirmAction(confirmUpdateRecord('this marketplace listed type')))
    ) {
      return;
    }
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      marketplaceListedTypeEditing
        ? `/api/v1/crm/settings/marketplace-listed-types/${marketplaceListedTypeEditing.id}`
        : '/api/v1/crm/settings/marketplace-listed-types',
      {
        method: marketplaceListedTypeEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: Number.isFinite(sortOrder)
            ? sortOrder
            : marketplaceListedTypeEditing?.sort_order ?? marketplaceListedTypeOptions.length,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (marketplaceListedTypeEditing
            ? 'Unable to update marketplace listed type.'
            : 'Unable to create marketplace listed type.'),
      );
      setSaving(false);
      return;
    }
    closeMarketplaceListedTypeModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitIndustryType = async () => {
    const name = industryName.trim();
    if (!name) return;
    if (industryEditing && !(await confirmAction(confirmUpdateRecord('this industry type')))) return;
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      industryEditing
        ? `/api/v1/crm/settings/industry-types/${industryEditing.id}`
        : '/api/v1/crm/settings/industry-types',
      {
        method: industryEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: industryEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (industryEditing ? 'Unable to update industry type.' : 'Unable to create industry type.'),
      );
      setSaving(false);
      return;
    }
    closeIndustryModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitAccountManager = async () => {
    const name = accountManagerName.trim();
    if (!name) return;
    if (accountManagerEditing && !(await confirmAction(confirmUpdateRecord('this account manager')))) return;
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      accountManagerEditing
        ? `/api/v1/crm/settings/account-managers/${accountManagerEditing.id}`
        : '/api/v1/crm/settings/account-managers',
      {
        method: accountManagerEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          sort_order: accountManagerEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (accountManagerEditing ? 'Unable to update account manager.' : 'Unable to create account manager.'),
      );
      setSaving(false);
      return;
    }
    closeAccountManagerModal();
    await reloadSettings();
    setSaving(false);
  };

  const submitInventoryType = async () => {
    const name = inventoryName.trim();
    if (!name) return;
    if (inventoryEditing && !(await confirmAction(confirmUpdateRecord('this inventory type')))) return;
    const isDimensionsType = name.toLowerCase() === 'dimensions';
    const weight = inventoryWeight.trim();
    const length = inventoryLength.trim();
    const width = inventoryWidth.trim();
    const height = inventoryHeight.trim();
    setSaving(true);
    setError('');
    const res = await fetchWithFallback(
      inventoryEditing
        ? `/api/v1/crm/settings/inventory-types/${inventoryEditing.id}`
        : '/api/v1/crm/settings/inventory-types',
      {
        method: inventoryEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          data_classification: inventoryDataClassification,
          default_weight_lbs: isDimensionsType ? null : weight === '' ? null : Number(weight),
          default_length: length === '' ? null : Number(length),
          default_width: width === '' ? null : Number(width),
          default_height: height === '' ? null : Number(height),
          sort_order: inventoryEditing?.sort_order ?? 0,
        }),
      },
    );
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(
        json?.message ||
          (inventoryEditing ? 'Unable to update inventory type.' : 'Unable to create inventory type.'),
      );
      setSaving(false);
      return;
    }
    closeInventoryModal();
    await reloadSettings();
    setSaving(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError('');
    if (deleteTarget.kind === 'service') {
      const res = await fetchWithFallback(`/api/v1/crm/settings/services/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete service.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'inventory') {
      const res = await fetchWithFallback(`/api/v1/crm/settings/inventory-types/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete inventory type.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'pickupBy') {
      const res = await fetchWithFallback(`/api/v1/crm/settings/pickup-by/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete pickup by option.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'nextStep') {
      const res = await fetchWithFallback(`/api/v1/crm/settings/next-steps/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete next step option.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'marketplacePkStatus') {
      const res = await fetchWithFallback(
        `/api/v1/crm/settings/marketplace-pk-statuses/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete PK status option.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'marketplaceListingStatus') {
      const res = await fetchWithFallback(
        `/api/v1/crm/settings/marketplace-listing-statuses/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete listing status option.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'marketplaceListedType') {
      const res = await fetchWithFallback(
        `/api/v1/crm/settings/marketplace-listed-types/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete marketplace listed type.');
        setSaving(false);
        return;
      }
    } else if (deleteTarget.kind === 'industryType') {
      const res = await fetchWithFallback(`/api/v1/crm/settings/industry-types/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete industry type.');
        setSaving(false);
        return;
      }
    } else {
      const res = await fetchWithFallback(`/api/v1/crm/settings/account-managers/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.message || 'Unable to delete account manager.');
        setSaving(false);
        return;
      }
    }
    setDeleteTarget(null);
    await reloadSettings();
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
      />

      {error ? <StatusNotice tone="error" title="Settings update failed">{error}</StatusNotice> : null}

      <div className="flex items-center gap-0 border-b border-divider">
        <button
          type="button"
          onClick={() => {
            navigateSettingsTab('workspace');
            setSettingsTab('workspace');
          }}
          className={`relative px-5 py-2.5 text-[13px] font-semibold transition-colors ${
            settingsTab === 'workspace' ? 'text-accent' : 'text-muted hover:text-fg'
          }`}
        >
          Workspace
          {settingsTab === 'workspace' ? (
            <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-accent" />
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => {
            navigateSettingsTab('companyPortal');
            setSettingsTab('companyPortal');
          }}
          className={`relative px-5 py-2.5 text-[13px] font-semibold transition-colors ${
            settingsTab === 'companyPortal' ? 'text-accent' : 'text-muted hover:text-fg'
          }`}
        >
          Company Portal
          {settingsTab === 'companyPortal' ? (
            <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-accent" />
          ) : null}
        </button>
        {showNotificationsTab ? (
          <button
            type="button"
            onClick={() => {
              navigateSettingsTab('notifications');
              setSettingsTab('notifications');
            }}
            className={`relative px-5 py-2.5 text-[13px] font-semibold transition-colors ${
              settingsTab === 'notifications' ? 'text-accent' : 'text-muted hover:text-fg'
            }`}
          >
            Notifications
            {settingsTab === 'notifications' ? (
              <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-accent" />
            ) : null}
          </button>
        ) : null}
      </div>

      {settingsTab === 'companyPortal' ? (
        <CompanyPortalSettingsSection />
      ) : settingsTab === 'notifications' ? (
        <NotificationSettingsSection canManage={canManageNotifications} />
      ) : (
      <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,2.8fr)]">
        {/* Left rail: appearance + quick summary */}
        <div className="space-y-3">
          <Card className="px-4 py-4">
            <div className="flex flex-wrap items-center gap-3">
              {ACCENT_OPTIONS.map((opt) => {
                const selected = normalizeAccentId(accentId) === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onAccentChange(opt.id)}
                    title={`${opt.label} — ${opt.hint}`}
                    className={`group relative flex items-center justify-center rounded-full transition-all duration-200 ${
                      selected
                        ? 'scale-[1.08]'
                        : 'hover:scale-105 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span
                      className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${opt.swatch[0]} 0%, ${opt.swatch[1]} 50%, ${opt.swatch[2]} 100%)`,
                        boxShadow: selected
                          ? `0 4px 14px ${opt.swatch[1]}55, inset 0 1px 0 rgba(255,255,255,0.25)`
                          : 'inset 0 1px 0 rgba(255,255,255,0.2), 0 1px 3px rgba(0,0,0,0.1)',
                      }}
                    >
                      <span
                        className="absolute inset-0 rounded-full"
                        style={{
                          background: 'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, transparent 50%)',
                        }}
                      />
                    </span>
                    {selected && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/90 shadow-sm">
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5.5L4 7.5L8 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: opt.swatch[1] }} /></svg>
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="hidden md:block px-4 py-3">
            <h3 className="label-mono mb-2">CRM Settings Summary</h3>
            <div className="space-y-1 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Services</span>
                <span className="font-semibold text-fg">{services.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Inventory types</span>
                <span className="font-semibold text-fg">{inventoryTypes.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Pickup by options</span>
                <span className="font-semibold text-fg">{pickupByOptions.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Next steps</span>
                <span className="font-semibold text-fg">{nextStepOptions.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Marketplace PK status</span>
                <span className="font-semibold text-fg">{marketplacePkStatusOptions.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Account managers</span>
                <span className="font-semibold text-fg">{accountManagers.length}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Right: single tabbed card for CRUD */}
        <div id="crm-settings-inventory-types" className="scroll-mt-24">
        <div className="glass-card p-6 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-fg">Order & Company Options</h2>
              <p className="mt-1 text-xs text-muted">
                Manage the lists used across orders and company records.
              </p>
            </div>
            <div className="erp-ledger-label inline-flex items-center gap-1 px-2 py-1 text-[11px] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
              {crmUnavailable ? 'CRM APIs unavailable in this environment' : 'Live from CRM APIs'}
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="erp-segmented-control">
              <button
                type="button"
                onClick={() => setActiveSection('services')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'services'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Services
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('inventory')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'inventory'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Inventory types
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('pickupBy')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'pickupBy'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Pickup by
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('nextSteps')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'nextSteps'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Next steps
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('marketplacePkStatuses')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'marketplacePkStatuses'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                PK status
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('marketplaceListingStatuses')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'marketplaceListingStatuses'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Listing status
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('marketplaceListedTypes')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'marketplaceListedTypes'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Marketplace listed
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('industry')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'industry'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Industry types
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('accountManagers')}
                className={`erp-segmented-control__item px-3 py-1 text-xs font-semibold ${
                  activeSection === 'accountManagers'
                    ? 'bg-accent text-white shadow-sm'
                    : 'text-muted hover:text-fg'
                }`}
              >
                Account managers
              </button>
            </div>

            {activeSection === 'services' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openServiceCreateModal}
                disabled={crmUnavailable}
              >
                Add Service
              </button>
            ) : activeSection === 'inventory' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openInventoryCreateModal}
                disabled={crmUnavailable}
              >
                Add Inventory
              </button>
            ) : activeSection === 'pickupBy' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openPickupByCreateModal}
                disabled={crmUnavailable}
              >
                Add Pickup By
              </button>
            ) : activeSection === 'nextSteps' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openNextStepCreateModal}
                disabled={crmUnavailable}
              >
                Add Next Step
              </button>
            ) : activeSection === 'marketplacePkStatuses' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openMarketplacePkStatusCreateModal}
                disabled={crmUnavailable}
              >
                Add PK Status
              </button>
            ) : activeSection === 'marketplaceListingStatuses' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openMarketplaceListingStatusCreateModal}
                disabled={crmUnavailable}
              >
                Add Listing Status
              </button>
            ) : activeSection === 'marketplaceListedTypes' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openMarketplaceListedTypeCreateModal}
                disabled={crmUnavailable}
              >
                Add Marketplace Listed Type
              </button>
            ) : activeSection === 'industry' ? (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openIndustryCreateModal}
                disabled={crmUnavailable}
              >
                Add Industry Type
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                onClick={openAccountManagerCreateModal}
                disabled={crmUnavailable}
              >
                Add Account Manager
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {listLoading ? (
              <PageLoader label="Loading settings…" />
            ) : activeSection === 'services' ? (
              sectionTotal > 0 ? (
                pagedSectionItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                  >
                    <span className="text-sm text-fg">{item.name}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                        onClick={() => openServiceEditModal(item)}
                        disabled={crmUnavailable}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-xs text-rose hover:underline"
                        onClick={() =>
                          setDeleteTarget({ kind: 'service', id: item.id, name: item.name })
                        }
                        disabled={crmUnavailable}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <Empty label="No services found." />
              )
            ) : activeSection === 'inventory' ? (
              sectionTotal > 0 ? (
                pagedSectionItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                  >
                    <div className="text-sm text-fg">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{item.name}</span>
                        <Pill tone={inventoryDataClassificationTone(item.data_classification)} nowrap>
                          {inventoryDataClassificationLabel(item.data_classification)}
                        </Pill>
                      </div>
                      <div className="mt-1 text-xs text-muted">
                        {item.name.toLowerCase() !== 'dimensions' && item.default_weight_lbs != null
                          ? `${item.default_weight_lbs} lbs`
                          : ''}
                        {item.default_length != null &&
                        item.default_width != null &&
                        item.default_height != null
                          ? `${item.name.toLowerCase() !== 'dimensions' && item.default_weight_lbs != null ? ' · ' : ''}${item.default_length} x ${item.default_width} x ${item.default_height}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                        onClick={() => openInventoryEditModal(item)}
                        disabled={crmUnavailable}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-xs text-rose hover:underline"
                        onClick={() =>
                          setDeleteTarget({ kind: 'inventory', id: item.id, name: item.name })
                        }
                        disabled={crmUnavailable}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <Empty label="No inventory types found." />
              )
            ) : activeSection === 'pickupBy' ? (
              sectionTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                    Used in <span className="font-semibold text-fg">Orders</span> → order details →{' '}
                    <span className="font-semibold text-fg">Pickup By</span>.
                    <a href="#/orders" className="ml-2 font-semibold text-accent hover:underline">
                      Go to Orders
                    </a>
                  </div>
                  {pagedSectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                    >
                      <span className="text-sm text-fg">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => openPickupByEditModal(item)}
                          disabled={crmUnavailable}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setDeleteTarget({ kind: 'pickupBy', id: item.id, name: item.name })
                          }
                          disabled={crmUnavailable}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <Empty label="No pickup by options found." />
              )
            ) : activeSection === 'nextSteps' ? (
              sectionTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                    Used in <span className="font-semibold text-fg">Orders</span> → inventory detail →{' '}
                    <span className="font-semibold text-fg">Next Step</span> multi-select.
                    <a href="#/orders" className="ml-2 font-semibold text-accent hover:underline">
                      Go to Orders
                    </a>
                  </div>
                  {pagedSectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                    >
                      <span className="text-sm text-fg">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => openNextStepEditModal(item)}
                          disabled={crmUnavailable}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setDeleteTarget({ kind: 'nextStep', id: item.id, name: item.name })
                          }
                          disabled={crmUnavailable}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <Empty label="No next step options found." />
              )
            ) : activeSection === 'marketplacePkStatuses' ? (
              sectionTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                    Used in <span className="font-semibold text-fg">Marketplace</span> orders → summary table →{' '}
                    <span className="font-semibold text-fg">PK STATUS</span> dropdown.
                    <a href="#/marketplace" className="ml-2 font-semibold text-accent hover:underline">
                      Go to Marketplace
                    </a>
                  </div>
                  {pagedSectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                    >
                      <span className="text-sm text-fg">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => openMarketplacePkStatusEditModal(item)}
                          disabled={crmUnavailable}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setDeleteTarget({ kind: 'marketplacePkStatus', id: item.id, name: item.name })
                          }
                          disabled={crmUnavailable}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <Empty label="No PK status options found." />
              )
            ) : activeSection === 'marketplaceListingStatuses' ? (
              sectionTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                    Used in <span className="font-semibold text-fg">Marketplace</span> → Listed / Sold rows →{' '}
                    <span className="font-semibold text-fg">Status</span> dropdown.
                    <a href="#/marketplace/listed" className="ml-2 font-semibold text-accent hover:underline">
                      Go to Listed
                    </a>
                  </div>
                  {pagedSectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                    >
                      <span className="text-sm text-fg">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => openMarketplaceListingStatusEditModal(item)}
                          disabled={crmUnavailable}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setDeleteTarget({ kind: 'marketplaceListingStatus', id: item.id, name: item.name })
                          }
                          disabled={crmUnavailable}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <Empty label="No listing status options found." />
              )
            ) : activeSection === 'marketplaceListedTypes' ? (
              sectionTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                    Used in <span className="font-semibold text-fg">Marketplace</span> → Processed rows →{' '}
                    <span className="font-semibold text-fg">Marketplace Listed</span> dropdown. FBA requires Shipment ID
                    and Shipment Date; other types disable those fields.
                    <a href="#/marketplace/processed" className="ml-2 font-semibold text-accent hover:underline">
                      Go to Processed
                    </a>
                  </div>
                  {pagedSectionItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                    >
                      <span className="text-sm text-fg">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => openMarketplaceListedTypeEditModal(item)}
                          disabled={crmUnavailable}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setDeleteTarget({ kind: 'marketplaceListedType', id: item.id, name: item.name })
                          }
                          disabled={crmUnavailable}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <Empty label="No marketplace listed types found." />
              )
            ) : activeSection === 'industry' ? (
              sectionTotal > 0 ? (
              pagedSectionItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                >
                  <span className="text-sm text-fg">{item.name}</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => openIndustryEditModal(item)}
                      disabled={crmUnavailable}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-xs text-rose hover:underline"
                      onClick={() =>
                        setDeleteTarget({ kind: 'industryType', id: item.id, name: item.name })
                      }
                      disabled={crmUnavailable}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
              ) : (
                <Empty label="No industry types found." />
              )
            ) : sectionTotal > 0 ? (
              <>
                <div className="rounded-xl border border-divider bg-subtle/40 px-3 py-2 text-xs text-muted">
                  Used in <span className="font-semibold text-fg">Orders</span> → order details →{' '}
                  <span className="font-semibold text-fg">Account Manager</span>.
                  <a href="#/orders" className="ml-2 font-semibold text-accent hover:underline">
                    Go to Orders
                  </a>
                </div>
                {pagedSectionItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-divider px-3 py-2"
                  >
                    <span className="text-sm text-fg">{item.name}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="text-xs text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                        onClick={() => openAccountManagerEditModal(item)}
                        disabled={crmUnavailable}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-xs text-rose hover:underline"
                        onClick={() =>
                          setDeleteTarget({ kind: 'accountManager', id: item.id, name: item.name })
                        }
                        disabled={crmUnavailable}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <Empty label="No account managers found." />
            )}
            {!listLoading ? (
              <PaginationBar
                page={sectionPage}
                pageSize={sectionPageSize}
                totalItems={sectionTotal}
                onPageChange={setSectionPage}
                onPageSizeChange={setSectionPageSize}
              />
            ) : null}
          </div>
        </div>
        </div>
      </div>

      {serviceModalOpen ? (
        <ModalShell
          title={serviceModalTitle}
          subtitle="Manage service options used in orders."
          onClose={closeServiceModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Service Name</label>
              <input
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="e.g. Recycle"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeServiceModal}>
                Cancel
              </button>
              <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => void submitService()} disabled={saving}>
                {saving ? 'Saving...' : serviceEditing ? 'Update Service' : 'Create Service'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {inventoryModalOpen ? (
        <ModalShell
          title={inventoryModalTitle}
          subtitle="Manage inventory type options used in orders."
          onClose={closeInventoryModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Inventory Type</label>
              <input
                value={inventoryName}
                onChange={(e) => setInventoryName(e.target.value)}
                placeholder="e.g. Laptop"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div>
              <label className="label-mono">Data Classification</label>
              <select
                value={inventoryDataClassification}
                onChange={(e) => setInventoryDataClassification(e.target.value as InventoryDataClassification)}
                className="input-surface mt-1 w-full"
              >
                {INVENTORY_DATA_CLASSIFICATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {inventoryName.trim().toLowerCase() !== 'dimensions' ? (
              <div>
                <label className="label-mono">Default Weight (lbs)</label>
                <input
                  value={inventoryWeight}
                  onChange={(e) => setInventoryWeight(e.target.value)}
                  placeholder="Optional"
                  className="input-surface mt-1 w-full"
                />
              </div>
            ) : null}
            <div>
              <label className="label-mono">Dimensions (L x W x H)</label>
              <div className="mt-1 grid grid-cols-3 gap-2">
                <input
                  value={inventoryLength}
                  onChange={(e) => setInventoryLength(e.target.value)}
                  placeholder="Length"
                  className="input-surface w-full"
                />
                <input
                  value={inventoryWidth}
                  onChange={(e) => setInventoryWidth(e.target.value)}
                  placeholder="Width"
                  className="input-surface w-full"
                />
                <input
                  value={inventoryHeight}
                  onChange={(e) => setInventoryHeight(e.target.value)}
                  placeholder="Height"
                  className="input-surface w-full"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeInventoryModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitInventoryType()}
                disabled={saving}
              >
                {saving ? 'Saving...' : inventoryEditing ? 'Update Inventory Type' : 'Create Inventory Type'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {pickupByModalOpen ? (
        <ModalShell
          title={pickupByModalTitle}
          subtitle="Manage pickup assignee options used in inventory detail."
          onClose={closePickupByModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Pickup By Name</label>
              <input
                value={pickupByName}
                onChange={(e) => setPickupByName(e.target.value)}
                placeholder="e.g. HB Team"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closePickupByModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitPickupBy()}
                disabled={saving}
              >
                {saving ? 'Saving...' : pickupByEditing ? 'Update Pickup By' : 'Create Pickup By'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {marketplacePkStatusModalOpen ? (
        <ModalShell
          title={marketplacePkStatusModalTitle}
          subtitle="Manage PK STATUS options for the Marketplace summary table."
          onClose={closeMarketplacePkStatusModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">PK Status Name</label>
              <input
                value={marketplacePkStatusName}
                onChange={(e) => setMarketplacePkStatusName(e.target.value)}
                placeholder="e.g. FBA Listing Created"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={closeMarketplacePkStatusModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitMarketplacePkStatus()}
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : marketplacePkStatusEditing
                    ? 'Update PK Status'
                    : 'Create PK Status'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {marketplaceListingStatusModalOpen ? (
        <ModalShell
          title={marketplaceListingStatusModalTitle}
          subtitle="Manage Status options for Processed marketplace rows."
          onClose={closeMarketplaceListingStatusModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Listing Status Name</label>
              <input
                value={marketplaceListingStatusName}
                onChange={(e) => setMarketplaceListingStatusName(e.target.value)}
                placeholder="e.g. Active Listing"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div>
              <label className="label-mono">Sort Order</label>
              <input
                value={marketplaceListingStatusSortOrder}
                onChange={(e) => setMarketplaceListingStatusSortOrder(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="0"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={closeMarketplaceListingStatusModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitMarketplaceListingStatus()}
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : marketplaceListingStatusEditing
                    ? 'Update Listing Status'
                    : 'Create Listing Status'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {marketplaceListedTypeModalOpen ? (
        <ModalShell
          title={marketplaceListedTypeModalTitle}
          subtitle="Manage Marketplace Listed options for Processed rows (FBA requires shipment fields)."
          onClose={closeMarketplaceListedTypeModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Marketplace Listed Name</label>
              <input
                value={marketplaceListedTypeName}
                onChange={(e) => setMarketplaceListedTypeName(e.target.value)}
                placeholder="e.g. FBA"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div>
              <label className="label-mono">Sort Order</label>
              <input
                value={marketplaceListedTypeSortOrder}
                onChange={(e) => setMarketplaceListedTypeSortOrder(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="0"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-4 py-2 text-sm"
                onClick={closeMarketplaceListedTypeModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitMarketplaceListedType()}
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : marketplaceListedTypeEditing
                    ? 'Update Marketplace Listed Type'
                    : 'Create Marketplace Listed Type'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {nextStepModalOpen ? (
        <ModalShell
          title={nextStepModalTitle}
          subtitle="Manage Next Step options used in the inventory detail table."
          onClose={closeNextStepModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Next Step Name</label>
              <input
                value={nextStepName}
                onChange={(e) => setNextStepName(e.target.value)}
                placeholder="e.g. Clean"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeNextStepModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitNextStep()}
                disabled={saving}
              >
                {saving ? 'Saving...' : nextStepEditing ? 'Update Next Step' : 'Create Next Step'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {accountManagerModalOpen ? (
        <ModalShell
          title={accountManagerEditing ? 'Edit account manager' : 'Add account manager'}
          subtitle="Manage account managers used on order details."
          onClose={closeAccountManagerModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Account Manager</label>
              <input
                value={accountManagerName}
                onChange={(e) => setAccountManagerName(e.target.value)}
                placeholder="e.g. Jane Smith"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeAccountManagerModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitAccountManager()}
                disabled={saving}
              >
                {saving ? 'Saving...' : accountManagerEditing ? 'Update Account Manager' : 'Create Account Manager'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {industryModalOpen ? (
        <ModalShell
          title={industryEditing ? 'Edit industry type' : 'Add industry type'}
          subtitle="Manage industry types used on company records."
          onClose={closeIndustryModal}
        >
          <div className="space-y-4">
            <div>
              <label className="label-mono">Industry Type</label>
              <input
                value={industryName}
                onChange={(e) => setIndustryName(e.target.value)}
                placeholder="e.g. Technology"
                className="input-surface mt-1 w-full"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={closeIndustryModal}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-sm"
                onClick={() => void submitIndustryType()}
                disabled={saving}
              >
                {saving ? 'Saving...' : industryEditing ? 'Update Industry Type' : 'Create Industry Type'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {deleteTarget ? (
        <ModalShell
          title="Confirm Delete"
          subtitle="This will soft-delete the record and hide it from active lists."
          onClose={() => setDeleteTarget(null)}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-divider bg-subtle px-4 py-3 text-sm text-fg">
              Delete <span className="font-semibold">{deleteTarget.name}</span>?
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => void confirmDelete()} disabled={saving}>
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {crmUnavailable ? (
        <StatusNotice tone="warning" title="CRM services unavailable">
          CRM APIs are not deployed in this testing environment yet. Settings CRUD is temporarily disabled.
        </StatusNotice>
      ) : null}
      </>
      )}

    </div>
  );
}
