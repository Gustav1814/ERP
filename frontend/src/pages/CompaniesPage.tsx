import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
  Search,
  User2,
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import { type Company, type CompanyAddress, type ErpOrder } from '@/src/data/companies';
import { Pill } from '@/src/components/ui';

const emptyAddress = () => ({
  line1: '',
  line2: '',
  city: '',
  state: '',
  zip: '',
  country: 'US',
});

export default function CompaniesPage() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  useEffect(() => {
    const syncFromHash = () => {
      if (typeof window === 'undefined') return;
      const raw = window.location.hash.replace(/^#\/?/, '').trim();
      const parts = raw.split('/').filter(Boolean);
      if (parts[0] !== 'companies') return;
      const companyId = Number(parts[1] ?? 0);
      const orderId = parts[2] === 'order' ? Number(parts[3] ?? 0) : 0;
      setSelectedId(Number.isFinite(companyId) && companyId > 0 ? companyId : null);
      setSelectedOrderId(Number.isFinite(orderId) && orderId > 0 ? orderId : null);
    };
    window.addEventListener('hashchange', syncFromHash);
    syncFromHash();
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const navigateCompaniesRoute = (companyId: number | null, orderId: number | null = null) => {
    if (typeof window === 'undefined') return;
    const next = companyId
      ? orderId
        ? `#/companies/${companyId}/order/${orderId}`
        : `#/companies/${companyId}`
      : '#/companies';
    if (window.location.hash !== next) {
      window.location.hash = next;
      return;
    }
    setSelectedId(companyId);
    setSelectedOrderId(orderId);
  };

  const [query, setQuery] = useState('');
  const [companiesData, setCompaniesData] = useState<Company[]>([]);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [addressPreview, setAddressPreview] = useState<{
    companyName: string;
    address: CompanyAddress | null;
  } | null>(null);

  useEffect(() => {
    const run = async () => {
      setCompaniesLoaded(false);
      try {
        const json = await fetchJson('/api/v1/crm/companies?per_page=100');
        const rawCompanies = Array.isArray(json?.data) ? json.data : [];
        setCompaniesData(rawCompanies.map(hydrateCompany));
      } catch {
        setCompaniesData([]);
      } finally {
        setCompaniesLoaded(true);
      }
    };
    void run();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return companiesData;
    return companiesData.filter((c) =>
      [
        c.name,
        c.primary_email,
        c.primary_phone,
        c.primary_contact_name,
        c.project_manager,
        c.customer_type,
        c.lead_channel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [query, companiesData]);

  const selected = useMemo(
    () => (selectedId != null ? companiesData.find((c) => c.id === selectedId) ?? null : null),
    [selectedId, companiesData],
  );
  const selectedOrder = useMemo(
    () =>
      selected && selectedOrderId != null
        ? selected.orders.find((order) => order.id === selectedOrderId) ?? null
        : null,
    [selected, selectedOrderId],
  );

  const handleCompanyUpdated = (updatedCompany: Company) => {
    setCompaniesData((prev) =>
      prev.map((company) => (company.id === updatedCompany.id ? updatedCompany : company)),
    );
  };

  useEffect(() => {
    if (!companiesLoaded) return;
    if (selectedId != null && !selected) {
      navigateCompaniesRoute(null, null);
      return;
    }
    if (selected && selectedOrderId != null && !selectedOrder) {
      navigateCompaniesRoute(selected.id, null);
    }
  }, [companiesLoaded, selectedId, selected, selectedOrderId, selectedOrder]);

  if (selected && selectedOrder) {
    return (
      <CompanyOrderDetail
        company={selected}
        order={selectedOrder}
        onBack={() => navigateCompaniesRoute(selected.id, null)}
      />
    );
  }

  if (selected && selectedOrderId != null && !selectedOrder) {
    return (
      <div className="glass-card p-6">
        <p className="text-sm text-muted">Unable to load order detail.</p>
        <button
          type="button"
          onClick={() => navigateCompaniesRoute(selected.id, null)}
          className="btn-secondary mt-3 text-sm"
        >
          Back
        </button>
      </div>
    );
  }

  if (selected) {
    return (
      <CompanyDetail
        company={selected}
        onBack={() => navigateCompaniesRoute(null, null)}
        onCompanyUpdated={handleCompanyUpdated}
        onOpenOrder={(orderId) => navigateCompaniesRoute(selected.id, orderId)}
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-mono">Account Management</p>
          <h1 className="font-display mt-2 text-4xl font-bold leading-tight tracking-tight text-fg">
            Companies
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            All ingested companies from CRM handoff. Open any record to view contact details, project manager,
            billing and pickup addresses, and the full order history.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-divider bg-subtle px-3.5 py-2.5">
          <Search size={16} className="text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, email, phone, PM..."
            className="w-[280px] bg-transparent text-sm text-fg outline-none placeholder:text-muted"
          />
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-sm">
            <colgroup>
              <col style={{ width: '18%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '13%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-divider bg-subtle/60">
                <Th>Company</Th>
                <Th>Primary Contact</Th>
                <Th>Industry Type</Th>
                <Th>Pickups</Th>
                <Th>Latest Pickup</Th>
                <Th>Volume (lbs)</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center text-sm text-muted">
                    No companies match the current search.
                  </td>
                </tr>
              ) : (
                filtered.map((company, idx) => {
                  const billingAddress = company.addresses.find((address) => address.kind === 'billing') ?? null;
                  const pickupCount = company.orders.length;
                  const latestPickup = getLatestPickupDate(company.orders);
                  const latestPickupOrder = getLatestOrder(company.orders);
                  const overallVolume = getOverallVolumeLbs(company.orders);
                  return (
                    <tr
                      key={company.id}
                      onClick={() => navigateCompaniesRoute(company.id, null)}
                      className={cn(
                        'group cursor-pointer transition-colors duration-150 hover:bg-accent/[0.04]',
                        idx !== 0 && 'border-t border-divider',
                      )}
                    >
                      <Td>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent transition-colors group-hover:bg-accent/20">
                            <Building2 size={16} strokeWidth={2} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold leading-snug text-fg">{company.name}</p>
                            <button
                              type="button"
                              className="mt-0.5 block max-w-[180px] truncate text-left text-xs leading-snug text-muted underline-offset-2 transition hover:text-accent hover:underline"
                              onClick={(event) => {
                                event.stopPropagation();
                                setAddressPreview({
                                  companyName: company.name,
                                  address: billingAddress,
                                });
                              }}
                            >
                              {formatAddressInline(billingAddress)}
                            </button>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-[13px] font-medium leading-snug text-fg">{company.primary_contact_name || '—'}</p>
                          <p className="truncate text-xs leading-snug text-muted">{company.primary_email || '—'}</p>
                          <p className="truncate text-xs leading-snug text-muted">{formatPhone(company.primary_phone || '—')}</p>
                        </div>
                      </Td>
                      <Td>
                        <IndustryTypeBadge value={company.customer_type} />
                      </Td>
                      <Td>
                        <span className="text-[13px] font-semibold tabular-nums text-fg">{pickupCount}</span>
                      </Td>
                      <Td>
                        <div className="space-y-0.5">
                          <p className="whitespace-nowrap text-[13px] leading-snug text-fg">{latestPickup}</p>
                          <p className="truncate text-xs leading-snug text-muted">
                            {latestPickupOrder?.source_order_id || `#${latestPickupOrder?.id ?? '—'}`}
                          </p>
                        </div>
                      </Td>
                      <Td>
                        <span className="text-[13px] font-semibold tabular-nums text-fg">{overallVolume}</span>
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-muted">
                          {formatDate(company.created_at)}
                          <ChevronRight size={14} className="text-muted/60 transition-colors group-hover:text-accent" />
                        </span>
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {addressPreview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="glass-card w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="label-mono">Primary Address</p>
                <h3 className="mt-1 text-lg font-semibold text-fg">{addressPreview.companyName}</h3>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setAddressPreview(null)}
              >
                Close
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-divider bg-subtle p-4">
              {addressPreview.address ? (
                <div className="space-y-1 text-sm text-fg">
                  <p>{addressPreview.address.line1}</p>
                  {addressPreview.address.line2 ? <p>{addressPreview.address.line2}</p> : null}
                  <p>
                    {addressPreview.address.city}, {addressPreview.address.state} {addressPreview.address.zip}
                  </p>
                  <p>{addressPreview.address.country}</p>
                </div>
              ) : (
                <p className="text-sm text-muted">No primary address recorded.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}

function CompanyDetail({
  company,
  onBack,
  onCompanyUpdated,
  onOpenOrder,
}: {
  company: Company;
  onBack: () => void;
  onCompanyUpdated: (company: Company) => void;
  onOpenOrder: (orderId: number) => void;
}) {
  const billingAddress = company.addresses.find((address) => address.kind === 'billing') ?? null;
  const billingAddresses = billingAddress ? [billingAddress] : [];
  const pickupAddresses = company.addresses.filter((address) => address.kind === 'pickup');
  const companyUsers = getCompanyUsersForSelection(company);
  const latestOrder = getLatestOrder(company.orders);
  const matchedPickupAddress = latestOrder
    ? company.addresses.find((address) => address.id === latestOrder.pickup_address_id) ?? null
    : null;
  const lastPickupAddress =
    matchedPickupAddress ?? (company.orders.length === 1 && billingAddress ? billingAddress : null);
  const lastPickupAddresses = lastPickupAddress ? [lastPickupAddress] : [];
  const allOrderPickupAddresses = getPickupAddressesFromOrders(company);
  const [isPickupAddressesModalOpen, setIsPickupAddressesModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isEditingAttributes, setIsEditingAttributes] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingAttributes, setIsSavingAttributes] = useState(false);
  const [isEditingBillingAddress, setIsEditingBillingAddress] = useState(false);
  const [isEditingPickupAddresses, setIsEditingPickupAddresses] = useState(false);
  const [isSavingBillingAddress, setIsSavingBillingAddress] = useState(false);
  const [isSavingPickupAddresses, setIsSavingPickupAddresses] = useState(false);
  const [editError, setEditError] = useState('');
  const [attributesEditError, setAttributesEditError] = useState('');
  const [billingEditError, setBillingEditError] = useState('');
  const [pickupEditError, setPickupEditError] = useState('');
  const [editForm, setEditForm] = useState({
    name: company.name ?? '',
    primary_contact_user_id: resolvePrimaryContactUserId(companyUsers, company),
    primary_contact_name: company.primary_contact_name ?? '',
    project_manager: company.project_manager ?? '',
    primary_email: company.primary_email ?? '',
    primary_phone: company.primary_phone ?? '',
    customer_type: company.customer_type ?? 'commercial',
    is_new: getCompanyType(company) === 'New',
    lead_channel: company.lead_channel ?? '',
    hear_about_us: company.hear_about_us ?? '',
    billing: {
      line1: billingAddress?.line1 ?? '',
      line2: billingAddress?.line2 ?? '',
      city: billingAddress?.city ?? '',
      state: billingAddress?.state ?? '',
      zip: billingAddress?.zip ?? '',
      country: billingAddress?.country ?? 'US',
    },
    pickups: pickupAddresses.length
      ? pickupAddresses.map((address) => ({
          line1: address.line1 ?? '',
          line2: address.line2 ?? '',
          city: address.city ?? '',
          state: address.state ?? '',
          zip: address.zip ?? '',
          country: address.country ?? 'US',
        }))
      : [emptyAddress()],
  });
  const [billingForm, setBillingForm] = useState({
    line1: billingAddress?.line1 ?? '',
    line2: billingAddress?.line2 ?? '',
    city: billingAddress?.city ?? '',
    state: billingAddress?.state ?? '',
    zip: billingAddress?.zip ?? '',
    country: billingAddress?.country ?? 'US',
  });
  const [pickupForm, setPickupForm] = useState(
    pickupAddresses.length
      ? pickupAddresses.map((address) => ({
          line1: address.line1 ?? '',
          line2: address.line2 ?? '',
          city: address.city ?? '',
          state: address.state ?? '',
          zip: address.zip ?? '',
          country: address.country ?? 'US',
        }))
      : [emptyAddress()],
  );
  const latestPickupDate = getLatestPickupDate(company.orders);
  const overallVolumeLbs = getOverallVolumeLbs(company.orders);
  const industryOptions = getIndustryOptions(company.customer_type);

  useEffect(() => {
    setEditForm({
      name: company.name ?? '',
      primary_contact_user_id: resolvePrimaryContactUserId(companyUsers, company),
      primary_contact_name: company.primary_contact_name ?? '',
      project_manager: company.project_manager ?? '',
      primary_email: company.primary_email ?? '',
      primary_phone: company.primary_phone ?? '',
      customer_type: company.customer_type ?? 'commercial',
      is_new: getCompanyType(company) === 'New',
      lead_channel: company.lead_channel ?? '',
      hear_about_us: company.hear_about_us ?? '',
      billing: {
        line1: billingAddress?.line1 ?? '',
        line2: billingAddress?.line2 ?? '',
        city: billingAddress?.city ?? '',
        state: billingAddress?.state ?? '',
        zip: billingAddress?.zip ?? '',
        country: billingAddress?.country ?? 'US',
      },
      pickups: pickupAddresses.length
        ? pickupAddresses.map((address) => ({
            line1: address.line1 ?? '',
            line2: address.line2 ?? '',
            city: address.city ?? '',
            state: address.state ?? '',
            zip: address.zip ?? '',
            country: address.country ?? 'US',
          }))
        : [emptyAddress()],
    });
    setBillingForm({
      line1: billingAddress?.line1 ?? '',
      line2: billingAddress?.line2 ?? '',
      city: billingAddress?.city ?? '',
      state: billingAddress?.state ?? '',
      zip: billingAddress?.zip ?? '',
      country: billingAddress?.country ?? 'US',
    });
    setPickupForm(
      pickupAddresses.length
        ? pickupAddresses.map((address) => ({
            line1: address.line1 ?? '',
            line2: address.line2 ?? '',
            city: address.city ?? '',
            state: address.state ?? '',
            zip: address.zip ?? '',
            country: address.country ?? 'US',
          }))
        : [emptyAddress()],
    );
  }, [company]);

  useEffect(() => {
    setIsPickupAddressesModalOpen(false);
  }, [company.id]);

  const handleEditSave = async () => {
    setIsSaving(true);
    setEditError('');
    try {
      const payload = {
        name: editForm.name,
        primary_contact_user_id: editForm.primary_contact_user_id
          ? Number(editForm.primary_contact_user_id)
          : null,
        primary_contact_name: toNullableString(editForm.primary_contact_name),
        project_manager: editForm.project_manager,
        primary_email: toNullableEmail(editForm.primary_email),
        primary_phone: toNullableString(editForm.primary_phone),
        customer_type: toNullableString(editForm.customer_type),
        is_new: editForm.is_new,
        lead_channel: toNullableString(editForm.lead_channel),
        hear_about_us: toNullableString(editForm.hear_about_us),
        addresses: {
          billing: {
            ...editForm.billing,
            country: normalizeCountryCode(editForm.billing.country),
          },
          pickups: editForm.pickups
            .filter((pickup) => pickup.line1.trim() !== '')
            .map((pickup) => ({
              ...pickup,
              country: normalizeCountryCode(pickup.country),
            })),
        },
      };
      const body = JSON.stringify(payload);
      const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(errorData, 'Unable to save company changes.'));
      }
      const json = await res.json();
      const updated = hydrateCompany(json?.data ?? json);
      onCompanyUpdated(updated);
      setIsEditing(false);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Unable to save company changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAttributesSave = async () => {
    setIsSavingAttributes(true);
    setAttributesEditError('');
    try {
      const payload = {
        name: toNullableString(company.name) ?? toNullableString(editForm.name) ?? 'Unknown Company',
        primary_contact_name: toNullableString(company.primary_contact_name),
        primary_email: toNullableEmail(company.primary_email),
        primary_phone: toNullableString(company.primary_phone),
        customer_type: toNullableString(editForm.customer_type) ?? company.customer_type ?? 'commercial',
        lead_channel: toNullableString(company.lead_channel),
        hear_about_us: toNullableString(company.hear_about_us),
      };
      const body = JSON.stringify(payload);
      const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(errorData, 'Unable to save account attributes.'));
      }
      const json = await res.json();
      const updated = hydrateCompany(json?.data ?? json);
      onCompanyUpdated(updated);
      setIsEditingAttributes(false);
    } catch (error) {
      setAttributesEditError(error instanceof Error ? error.message : 'Unable to save account attributes.');
    } finally {
      setIsSavingAttributes(false);
    }
  };

  const handleBillingAddressSave = async () => {
    setIsSavingBillingAddress(true);
    setBillingEditError('');
    try {
      const payload = {
        name: toNullableString(company.name) ?? toNullableString(editForm.name) ?? 'Unknown Company',
        primary_contact_name: toNullableString(company.primary_contact_name),
        primary_email: toNullableEmail(company.primary_email),
        primary_phone: toNullableString(company.primary_phone),
        customer_type: toNullableString(company.customer_type) ?? 'commercial',
        lead_channel: toNullableString(company.lead_channel),
        hear_about_us: toNullableString(company.hear_about_us),
        addresses: {
          billing: {
            line1: billingForm.line1,
            line2: billingForm.line2,
            city: billingForm.city,
            state: billingForm.state,
            zip: billingForm.zip,
            country: normalizeCountryCode(billingForm.country),
          },
        },
      };

      const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(errorData, 'Unable to save billing address.'));
      }

      const json = await res.json();
      const updated = hydrateCompany(json?.data ?? json);
      onCompanyUpdated(updated);
      setIsEditingBillingAddress(false);
    } catch (error) {
      setBillingEditError(error instanceof Error ? error.message : 'Unable to save billing address.');
    } finally {
      setIsSavingBillingAddress(false);
    }
  };

  const handlePickupAddressesSave = async () => {
    setIsSavingPickupAddresses(true);
    setPickupEditError('');
    try {
      const payload = {
        name: toNullableString(company.name) ?? toNullableString(editForm.name) ?? 'Unknown Company',
        primary_contact_name: toNullableString(company.primary_contact_name),
        primary_email: toNullableEmail(company.primary_email),
        primary_phone: toNullableString(company.primary_phone),
        customer_type: toNullableString(company.customer_type) ?? 'commercial',
        lead_channel: toNullableString(company.lead_channel),
        hear_about_us: toNullableString(company.hear_about_us),
        addresses: {
          pickups: pickupForm
            .filter((pickup) => pickup.line1.trim() !== '')
            .map((pickup) => ({
              line1: pickup.line1,
              line2: pickup.line2,
              city: pickup.city,
              state: pickup.state,
              zip: pickup.zip,
              country: normalizeCountryCode(pickup.country),
            })),
        },
      };

      const res = await fetchWithFallback(`/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(errorData, 'Unable to save pickup addresses.'));
      }

      const json = await res.json();
      const updated = hydrateCompany(json?.data ?? json);
      onCompanyUpdated(updated);
      setIsEditingPickupAddresses(false);
    } catch (error) {
      setPickupEditError(error instanceof Error ? error.message : 'Unable to save pickup addresses.');
    } finally {
      setIsSavingPickupAddresses(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-divider bg-subtle text-muted hover:text-fg"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <p className="label-mono">Company #{company.id}</p>
            <h1 className="font-display mt-1 text-3xl font-bold leading-tight tracking-tight text-fg">
              {company.name}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {company.primary_email} · {company.primary_phone}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Pill tone={getCompanyType(company) === 'New' ? 'amber' : 'emerald'}>{getCompanyType(company)}</Pill>
          <button
            className="btn-secondary px-4 py-2 text-sm"
            onClick={() => {
              setIsEditing((prev) => !prev);
              setEditError('');
            }}
          >
            {isEditing ? 'Close Company Edit' : 'Edit Company'}
          </button>
        </div>
      </div>

      {isEditing ? (
        <div className="glass-card p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="label-mono">Edit Company</p>
              <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-fg">Update company details</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-3 py-1.5 text-xs"
                onClick={() => void handleEditSave()}
                disabled={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
          {editError ? <p className="mt-3 text-xs text-rose">{editError}</p> : null}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <EditableField label="Company Name" value={editForm.name} onChange={(value) => setEditForm((prev) => ({ ...prev, name: value }))} />
            {companyUsers.length > 0 ? (
              <EditableSelectField
                label="Primary Contact User"
                value={editForm.primary_contact_user_id}
                options={companyUsers.map((user) => String(user.id))}
                getOptionLabel={(value) => {
                  const user = companyUsers.find((item) => String(item.id) === value);
                  if (!user) return value;
                  return user.name;
                }}
                onChange={(value) =>
                  setEditForm((prev) => applyPrimaryContactUser(prev, companyUsers, Number(value)))
                }
              />
            ) : null}
            <EditableField
              label="Primary Contact"
              value={editForm.primary_contact_name}
              disabled={companyUsers.length > 0}
              onChange={(value) => setEditForm((prev) => ({ ...prev, primary_contact_name: value }))}
            />
            <EditableField
              label="Email"
              value={editForm.primary_email}
              disabled={companyUsers.length > 0}
              onChange={(value) => setEditForm((prev) => ({ ...prev, primary_email: value }))}
            />
            <EditableField
              label="Phone"
              value={editForm.primary_phone}
              disabled={companyUsers.length > 0}
              onChange={(value) => setEditForm((prev) => ({ ...prev, primary_phone: value }))}
            />
            <EditableSelectField
              label="Industry Type"
              value={editForm.customer_type}
              options={industryOptions}
              onChange={(value) => setEditForm((prev) => ({ ...prev, customer_type: value }))}
            />
            <EditableField label="Hear About Us" value={editForm.hear_about_us} onChange={(value) => setEditForm((prev) => ({ ...prev, hear_about_us: value }))} />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <p className="label-mono">Billing Address</p>
              <div className="mt-3 grid grid-cols-1 gap-3">
                <EditableField label="Line 1" value={editForm.billing.line1} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, line1: value } }))} />
                <EditableField label="Line 2" value={editForm.billing.line2 || ''} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, line2: value } }))} />
                <EditableField label="City" value={editForm.billing.city} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, city: value } }))} />
                <EditableField label="State" value={editForm.billing.state} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, state: value } }))} />
                <EditableField label="ZIP" value={editForm.billing.zip} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, zip: value } }))} />
                <EditableField label="Country" value={editForm.billing.country} onChange={(value) => setEditForm((prev) => ({ ...prev, billing: { ...prev.billing, country: value } }))} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="label-mono">Pickup Addresses</p>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() =>
                    setEditForm((prev) => ({
                      ...prev,
                      pickups: [...prev.pickups, emptyAddress()],
                    }))
                  }
                >
                  Add pickup
                </button>
              </div>
              <div className="mt-3 space-y-4">
                {editForm.pickups.map((pickup, index) => (
                  <div key={`pickup-${index}`} className="rounded-xl border border-divider p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="label-mono">Pickup #{index + 1}</p>
                      {editForm.pickups.length > 1 ? (
                        <button
                          type="button"
                          className="text-xs text-rose hover:underline"
                          onClick={() =>
                            setEditForm((prev) => ({
                              ...prev,
                              pickups: prev.pickups.filter((_, i) => i !== index),
                            }))
                          }
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      <EditableField label="Line 1" value={pickup.line1} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, line1: value } : item)) }))} />
                      <EditableField label="Line 2" value={pickup.line2 || ''} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, line2: value } : item)) }))} />
                      <EditableField label="City" value={pickup.city} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, city: value } : item)) }))} />
                      <EditableField label="State" value={pickup.state} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, state: value } : item)) }))} />
                      <EditableField label="ZIP" value={pickup.zip} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, zip: value } : item)) }))} />
                      <EditableField label="Country" value={pickup.country} onChange={(value) => setEditForm((prev) => ({ ...prev, pickups: prev.pickups.map((item, i) => (i === index ? { ...item, country: value } : item)) }))} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="glass-card p-6 xl:col-span-5">
          <div className="flex items-center gap-2">
            <User2 size={14} className="text-accent" />
            <p className="label-mono">Primary Contact</p>
          </div>
          <h3 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg">
            {company.primary_contact_name}
          </h3>

          <div className="mt-5 grid grid-cols-1 gap-3">
            <InfoRow icon={Mail} label="Email" value={company.primary_email} />
            <InfoRow icon={Phone} label="Phone" value={formatPhone(company.primary_phone)} />
            <InfoRow icon={Calendar} label="Created" value={formatDate(company.created_at)} />
          </div>
        </div>

        <div className="glass-card p-6 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 size={14} className="text-accent" />
              <p className="label-mono">Account Attributes</p>
            </div>
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs"
              onClick={() => {
                setIsEditingAttributes(true);
                setAttributesEditError('');
              }}
            >
              Edit Account Attributes
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <AttrTile label="Industry Type" value={company.customer_type || '—'} />
            <AttrTile label="Number of Pickups" value={String(company.orders.length)} />
            <AttrTile label="Latest Pickup" value={latestPickupDate} />
            <AttrTile label="Overall Volume" value={`${overallVolumeLbs} lbs`} />
            <AttrTile label="Total Orders" value={String(company.orders.length)} />
          </div>
        </div>
      </div>

      {isEditingAttributes ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card w-full max-w-2xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-mono">Edit Account Attributes</p>
                <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-fg">
                  Update company account attributes
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => setIsEditingAttributes(false)}
                  disabled={isSavingAttributes}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs"
                  onClick={() => void handleAttributesSave()}
                  disabled={isSavingAttributes}
                >
                  {isSavingAttributes ? 'Saving...' : 'Save Attributes'}
                </button>
              </div>
            </div>
            {attributesEditError ? <p className="mt-3 text-xs text-rose">{attributesEditError}</p> : null}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <EditableSelectField
                label="Industry Type"
                value={editForm.customer_type}
                options={industryOptions}
                onChange={(value) => setEditForm((prev) => ({ ...prev, customer_type: value }))}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AddressCard
          title="Billing Address"
          addresses={billingAddresses}
          onEdit={() => {
            setBillingEditError('');
            setIsEditingBillingAddress(true);
          }}
        />
        <LastPickupAddressCard
          addresses={lastPickupAddresses}
          onView={() => setIsPickupAddressesModalOpen(true)}
          onEdit={() => {
            setPickupEditError('');
            setIsEditingPickupAddresses(true);
          }}
        />
      </div>

      {isEditingBillingAddress ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card w-full max-w-2xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-mono">Edit Billing Address</p>
                <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-fg">
                  Update billing address
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => setIsEditingBillingAddress(false)}
                  disabled={isSavingBillingAddress}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs"
                  onClick={() => void handleBillingAddressSave()}
                  disabled={isSavingBillingAddress}
                >
                  {isSavingBillingAddress ? 'Saving...' : 'Save Address'}
                </button>
              </div>
            </div>
            {billingEditError ? <p className="mt-3 text-xs text-rose">{billingEditError}</p> : null}
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <EditableField label="Line 1" value={billingForm.line1} onChange={(value) => setBillingForm((prev) => ({ ...prev, line1: value }))} />
              <EditableField label="Line 2" value={billingForm.line2 || ''} onChange={(value) => setBillingForm((prev) => ({ ...prev, line2: value }))} />
              <EditableField label="City" value={billingForm.city} onChange={(value) => setBillingForm((prev) => ({ ...prev, city: value }))} />
              <EditableField label="State" value={billingForm.state} onChange={(value) => setBillingForm((prev) => ({ ...prev, state: value }))} />
              <EditableField label="ZIP" value={billingForm.zip} onChange={(value) => setBillingForm((prev) => ({ ...prev, zip: value }))} />
              <EditableField label="Country" value={billingForm.country} onChange={(value) => setBillingForm((prev) => ({ ...prev, country: value }))} />
            </div>
          </div>
        </div>
      ) : null}

      {isEditingPickupAddresses ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card w-full max-w-3xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-mono">Edit Pickup Addresses</p>
                <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-fg">
                  Add or update pickup addresses
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => setIsEditingPickupAddresses(false)}
                  disabled={isSavingPickupAddresses}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs"
                  onClick={() => void handlePickupAddressesSave()}
                  disabled={isSavingPickupAddresses}
                >
                  {isSavingPickupAddresses ? 'Saving...' : 'Save Pickup Addresses'}
                </button>
              </div>
            </div>
            {pickupEditError ? <p className="mt-3 text-xs text-rose">{pickupEditError}</p> : null}
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setPickupForm((prev) => [...prev, emptyAddress()])}
              >
                Add Pickup
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {pickupForm.map((pickup, index) => (
                <div key={`pickup-edit-${index}`} className="rounded-xl border border-divider p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="label-mono">Pickup #{index + 1}</p>
                    {pickupForm.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-rose hover:underline"
                        onClick={() =>
                          setPickupForm((prev) => prev.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <EditableField label="Line 1" value={pickup.line1} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, line1: value } : item)))} />
                    <EditableField label="Line 2" value={pickup.line2 || ''} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, line2: value } : item)))} />
                    <EditableField label="City" value={pickup.city} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, city: value } : item)))} />
                    <EditableField label="State" value={pickup.state} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, state: value } : item)))} />
                    <EditableField label="ZIP" value={pickup.zip} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, zip: value } : item)))} />
                    <EditableField label="Country" value={pickup.country} onChange={(value) => setPickupForm((prev) => prev.map((item, i) => (i === index ? { ...item, country: value } : item)))} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {isPickupAddressesModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card w-full max-w-2xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-mono">Pickup Addresses</p>
                <p className="mt-1 text-xs text-muted">Sorted latest to oldest.</p>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setIsPickupAddressesModalOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {allOrderPickupAddresses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-divider bg-subtle p-4 text-sm text-muted">
                  None recorded.
                </div>
              ) : (
                allOrderPickupAddresses.map((address) => (
                  <div key={address.id} className="rounded-2xl border border-divider bg-subtle p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted">Address #{address.id}</p>
                      <Pill tone="neutral">{address.kind}</Pill>
                    </div>
                    <p className="mt-2 text-sm font-medium leading-relaxed text-fg">
                      {address.line1}
                      {address.line2 ? <>, {address.line2}</> : null}
                    </p>
                    <p className="text-sm text-muted">
                      {address.city}, {address.state} {address.zip} · {address.country}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-2 px-6 pt-5">
          <Building2 size={14} className="text-accent" />
          <p className="label-mono">List of Orders</p>
        </div>
        <div className="mt-4 overflow-x-auto pb-2">
          <table className="w-full min-w-[1300px] table-fixed border-collapse text-sm">
            <thead className="bg-subtle/60">
              <tr>
                <Th className="w-[10%]">Order ID</Th>
                <Th className="w-[14%]">User</Th>
                <Th className="w-[18%]">User Email</Th>
                <Th className="w-[12%]">User Phone</Th>
                <Th className="w-[16%]">Pickup Address</Th>
                <Th className="w-[10%]">Pickup Date</Th>
                <Th className="w-[10%]">Pickup Summary</Th>
                <Th className="w-[10%]">Inventory Details</Th>
              </tr>
            </thead>
            <tbody>
              {company.orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-muted">
                    No orders found for this company.
                  </td>
                </tr>
              ) : (
                company.orders.map((order) => {
                  const user = getOrderCompanyUser(company, order);
                  return (
                    <tr key={order.id} className="border-t border-divider hover:bg-subtle">
                      <Td className="align-middle">
                        <div className="truncate font-semibold text-fg" title={order.source_order_id || '—'}>
                          {order.source_order_id || '—'}
                        </div>
                      </Td>
                      <Td className="align-middle">
                        <div className="truncate" title={user.name}>
                          {user.name}
                        </div>
                      </Td>
                      <Td className="align-middle">
                        <div className="truncate" title={user.email}>
                          {user.email}
                        </div>
                      </Td>
                      <Td className="align-middle whitespace-nowrap">{formatPhone(user.phone)}</Td>
                      <Td className="align-middle">{getAddressLabelById(company, order.pickup_address_id)}</Td>
                      <Td className="align-middle whitespace-nowrap">{order.pickup_date ? formatDate(order.pickup_date) : '—'}</Td>
                      <Td className="align-middle">{getPickupSummary(order)}</Td>
                      <Td className="align-middle">
                        <button
                          type="button"
                          className="text-xs font-semibold text-accent hover:underline"
                          onClick={() => onOpenOrder(order.id)}
                        >
                          View inventory details
                        </button>
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}

function getCompanyType(company: Company): 'New' | 'Existing' {
  const companyWithFlags = company as Company & { is_new?: boolean | number | null };
  const isNew = companyWithFlags.is_new === true || companyWithFlags.is_new === 1;
  return isNew ? 'New' : 'Existing';
}

function hydrateCompany(company: any): Company {
  const orders = Array.isArray(company?.orders) ? company.orders : [];
  const addresses = Array.isArray(company?.addresses) ? company.addresses : [];

  return {
    ...company,
    primary_contact_name: company?.primary_contact_name ?? '',
    project_manager: company?.project_manager ?? '',
    primary_email: company?.primary_email ?? '',
    primary_phone: company?.primary_phone ?? '',
    customer_type: company?.customer_type ?? '',
    lead_channel: company?.lead_channel ?? '',
    hear_about_us: company?.hear_about_us ?? '',
    created_at: company?.created_at ?? new Date().toISOString(),
    addresses,
    orders: orders.map((order: any) => ({
      ...order,
      source_order_id: order?.source_order_id ?? '',
      title: order?.title ?? '',
      type_of_equipment: order?.type_of_equipment ?? '',
      quantity: order?.quantity ?? '',
      estimate_value: Number(order?.estimate_value ?? 0),
      pickup_cost: Number(order?.pickup_cost ?? 0),
      pickup_cost_status: order?.pickup_cost_status ?? 'pending',
      status: order?.status ?? 'new',
      qualify_status: order?.qualify_status ?? 'pending',
      start_date: order?.start_date ?? '',
      pickup_date: order?.pickup_date ?? '',
      services: order?.type_of_equipment ? [order.type_of_equipment] : [],
      attachments: order?.attachments_json ?? [],
      detail_rows: Array.isArray(order?.detail_rows) ? order.detail_rows : [],
    })),
  };
}

function renderOrderRow(order: ErpOrder, onViewDetails: () => void) {
  const pickupTone =
    order.pickup_cost_status === 'approved'
      ? 'emerald'
      : order.pickup_cost_status === 'rejected'
        ? 'rose'
        : 'amber';
  const qualifyTone =
    order.qualify_status === 'qualified'
      ? 'emerald'
      : order.qualify_status === 'pending'
        ? 'amber'
        : 'rose';
  const statusTone = orderStatusTone(order.status);

  return (
    <tr key={order.id} className="border-t border-divider hover:bg-subtle">
      <Td>
        <div className="font-semibold text-fg">#{order.id}</div>
        <div className="text-xs text-muted">{order.source_order_id}</div>
      </Td>
      <Td>
        <div className="text-xs text-muted">lead</div>
        <div className="font-medium text-fg">{order.source_lead_id}</div>
      </Td>
      <Td>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {order.services.map((service) => (
            <Pill key={service} tone="indigo">
              {service}
            </Pill>
          ))}
        </div>
        <div className="mt-2 text-xs text-muted">{order.type_of_equipment}</div>
      </Td>
      <Td>{formatMoney(order.estimate_value)}</Td>
      <Td>
        <div className="font-medium text-fg">{formatMoney(order.pickup_cost)}</div>
        <Pill tone={pickupTone} className="mt-1">
          {order.pickup_cost_status}
        </Pill>
      </Td>
      <Td>
        <Pill tone={qualifyTone}>{order.qualify_status}</Pill>
      </Td>
      <Td>
        <Pill tone={statusTone}>{order.status.replace('_', ' ')}</Pill>
      </Td>
      <Td>
        <div className="text-xs text-muted">start</div>
        <div className="font-medium text-fg">{order.start_date ? formatDate(order.start_date) : '—'}</div>
        <div className="mt-1 text-xs text-muted">pickup {order.pickup_date ? formatDate(order.pickup_date) : '—'}</div>
      </Td>
      <Td>
        <button
          type="button"
          className="text-xs font-semibold text-accent hover:underline"
          onClick={onViewDetails}
        >
          View details
        </button>
      </Td>
    </tr>
  );
}

function CompanyOrderDetail({
  company,
  order,
  onBack,
}: {
  company: Company;
  order: ErpOrder;
  onBack: () => void;
}) {
  const cosmeticGradeOptions = [
    'A+',
    'A',
    'A-',
  ];
  const csvTemplateHeaders = [
    'inventory_type',
    'inventory_number',
    'order_id',
    'location',
    'serial_number',
    'model_type',
    'processor',
    'gpu',
    'ram',
    'storage',
    'os',
    'battery_health',
    'display',
    'touch',
    'cosmetic_condition_grade',
    'notes',
    'data_wipe_enabled',
    'data_wipe_calendar',
    'hdd_model',
    'hdd_serial_number',
    'next_step',
  ];
  const payload = ((order as ErpOrder & { crm_payload_json?: any }).crm_payload_json ?? {}) as Record<string, any>;
  const inventoryDetail = (payload.inventory_detail ?? {}) as Record<string, any>;
  const manual = (payload.manual ?? {}) as Record<string, any>;
  type SummaryFormState = {
    order_id: string;
    location: string;
    device_type: string;
    serial_number: string;
    model_type: string;
    processor: string;
    gpu: string;
    ram: string;
    storage: string;
    os: string;
    battery_health: string;
    display: string;
    touch: string;
    cosmetic_condition_grade: string;
    notes: string;
    data_wipe_enabled: boolean;
    data_wipe_calendar: string;
    hdd_model: string;
    hdd_serial_number: string;
    next_step: string;
  };
  type InventoryDeviceEntry = {
    id: string;
    inventory_type: string;
    inventory_number: string; // quantity
    summaries: SummaryFormState[];
  };
  const makeSummaryState = (summary: Record<string, any> = {}, fallbackOrderId = '', fallbackType = ''): SummaryFormState => ({
    order_id: String((summary.order_id ?? fallbackOrderId)).trim(),
    location: String(summary.location ?? '').trim(),
    device_type: String(summary.device_type ?? fallbackType).trim(),
    serial_number: String(summary.serial_number ?? '').trim(),
    model_type: String(summary.model_type ?? '').trim(),
    processor: String(summary.processor ?? '').trim(),
    gpu: String(summary.gpu ?? '').trim(),
    ram: String(summary.ram ?? '').trim(),
    storage: String(summary.storage ?? '').trim(),
    os: String(summary.os ?? '').trim(),
    battery_health: String(summary.battery_health ?? '').trim(),
    display: String(summary.display ?? '').trim(),
    touch: String(summary.touch ?? 'No').trim() || 'No',
    cosmetic_condition_grade: String(summary.cosmetic_condition_grade ?? '').trim(),
    notes: String(summary.notes ?? '').trim(),
    data_wipe_enabled: Boolean(summary.data_wipe_enabled ?? false),
    data_wipe_calendar: String(summary.data_wipe_calendar ?? '').trim(),
    hdd_model: String(summary.hdd_model ?? '').trim(),
    hdd_serial_number: String(summary.hdd_serial_number ?? '').trim(),
    next_step: String(summary.next_step ?? '').trim(),
  });
  const legacySummary = (inventoryDetail.summary ?? {}) as Record<string, any>;
  const initialDeviceEntries: InventoryDeviceEntry[] = (() => {
    const existing = Array.isArray(inventoryDetail.devices) ? inventoryDetail.devices : [];
    if (existing.length > 0) {
      return existing.map((device: any, idx: number) => {
        const inventoryType = String(device?.inventory_type ?? device?.summary?.device_type ?? '').trim();
        return {
          id: `device-${idx + 1}`,
          inventory_type: inventoryType || String(device?.summary?.device_type ?? '').trim(),
          inventory_number: '1',
          summaries: [makeSummaryState(device?.summary ?? {}, String(order.source_order_id ?? ''), inventoryType)],
        };
      });
    }
    return [{
      id: 'device-1',
      inventory_type: String(legacySummary.device_type ?? '').trim(),
      inventory_number: '1',
      summaries: [makeSummaryState(legacySummary, String(order.source_order_id ?? ''), String(legacySummary.device_type ?? '').trim())],
    }];
  })();
  const orderUser = getOrderCompanyUser(company, order);
  const pickupAddress =
    company.addresses.find((address) => address.id === order.pickup_address_id) ??
    company.addresses.find((address) => address.kind === 'billing') ??
    null;
  const [pickupBy, setPickupBy] = useState('HB Team');
  const [pickupByOptions, setPickupByOptions] = useState<string[]>(['HB Team', 'Mubarak', 'JKA']);
  const [deliveredDate, setDeliveredDate] = useState('');
  const [bol, setBol] = useState('');
  const [serviceOptions, setServiceOptions] = useState<string[]>([
    'Recycling (Acknowledgement)',
    'Data wipe',
  ]);
  const [deviceTypeOptions, setDeviceTypeOptions] = useState<string[]>([]);
  const [deviceEntries, setDeviceEntries] = useState<InventoryDeviceEntry[]>(initialDeviceEntries);
  const [selectedServices, setSelectedServices] = useState<string[]>(() => {
    const services = Array.isArray(manual.services)
      ? manual.services
      : Array.isArray(order.services)
        ? order.services
        : [];
    return services.map((service) => String(service).trim()).filter((service) => service !== '');
  });
  const [certificates, setCertificates] = useState<Array<{ name: string; url?: string; path?: string | null }>>(() => {
    const fromPayload = Array.isArray(inventoryDetail.certificates) ? inventoryDetail.certificates : [];
    return normalizeCertificateItems(fromPayload);
  });
  const [isSavingInventoryDetail, setIsSavingInventoryDetail] = useState(false);
  const [inventorySaveError, setInventorySaveError] = useState('');
  const [inventorySaveOk, setInventorySaveOk] = useState('');
  const [editingSummaryRowKey, setEditingSummaryRowKey] = useState<string | null>(null);
  const [outsideEditConfirmOpen, setOutsideEditConfirmOpen] = useState(false);
  const [isAddDataModalOpen, setIsAddDataModalOpen] = useState(false);
  const [addDataRows, setAddDataRows] = useState<Array<{ id: string; inventory_type: string; inventory_count: string }>>([]);
  const summaryTableWrapRef = useRef<HTMLDivElement | null>(null);
  const outsideEditConfirmRef = useRef<HTMLDivElement | null>(null);
  const outsideEditConfirmOpenRef = useRef(false);
  outsideEditConfirmOpenRef.current = outsideEditConfirmOpen;

  const parseCsvRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        const next = line[i + 1];
        if (inQuotes && next === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result.map((value) => value.replace(/^"|"$/g, '').trim());
  };

  const asBoolean = (value: string) => {
    const v = value.trim().toLowerCase();
    return v === '1' || v === 'true' || v === 'yes' || v === 'y';
  };

  const handleDownloadCsvTemplate = () => {
    const sampleLine = [
      'Laptop',
      '1',
      String(order.source_order_id ?? ''),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'No',
      '',
      '',
      'No',
      '',
      '',
      '',
      '',
    ];
    const csv = `${csvTemplateHeaders.join(',')}\n${sampleLine.join(',')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'inventory_summary_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setInventorySaveError('');
    setInventorySaveOk('');
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '');
      if (lines.length < 2) {
        throw new Error('CSV is empty. Please use the ERP template.');
      }
      const headerRow = parseCsvRow(lines[0]).map((header) => header.toLowerCase());
      const headerIndex = new Map<string, number>();
      headerRow.forEach((header, idx) => headerIndex.set(header, idx));
      const requiredHeaders = ['inventory_type', 'inventory_number'];
      const missing = requiredHeaders.filter((header) => !headerIndex.has(header));
      if (missing.length > 0) {
        throw new Error(`Missing CSV columns: ${missing.join(', ')}`);
      }

      const grouped = new Map<string, { inventory_type: string; summaries: SummaryFormState[] }>();
      for (let i = 1; i < lines.length; i += 1) {
        const columns = parseCsvRow(lines[i]);
        const get = (key: string) => {
          const idx = headerIndex.get(key);
          return idx == null ? '' : String(columns[idx] ?? '').trim();
        };
        const inventoryType = get('inventory_type');
        if (!inventoryType) continue;
        const summary: SummaryFormState = {
          order_id: get('order_id') || String(order.source_order_id ?? ''),
          location: get('location'),
          device_type: inventoryType,
          serial_number: get('serial_number'),
          model_type: get('model_type'),
          processor: get('processor'),
          gpu: get('gpu'),
          ram: get('ram'),
          storage: get('storage'),
          os: get('os'),
          battery_health: get('battery_health'),
          display: get('display'),
          touch: get('touch') || 'No',
          cosmetic_condition_grade: get('cosmetic_condition_grade'),
          notes: get('notes'),
          data_wipe_enabled: asBoolean(get('data_wipe_enabled')),
          data_wipe_calendar: get('data_wipe_calendar'),
          hdd_model: get('hdd_model'),
          hdd_serial_number: get('hdd_serial_number'),
          next_step: get('next_step'),
        };
        const key = inventoryType.toLowerCase();
        const existing = grouped.get(key);
        if (existing) {
          existing.summaries.push(summary);
        } else {
          grouped.set(key, { inventory_type: inventoryType, summaries: [summary] });
        }
      }

      const nextEntries: InventoryDeviceEntry[] = Array.from(grouped.values()).map((group, idx) => ({
        id: `device-csv-${Date.now()}-${idx + 1}`,
        inventory_type: group.inventory_type,
        inventory_number: String(group.summaries.length),
        summaries: group.summaries,
      }));
      if (nextEntries.length === 0) {
        throw new Error('No valid inventory rows found in CSV.');
      }
      setDeviceEntries(nextEntries);
      setInventorySaveOk('CSV imported. Review and click Save Changes.');
    } catch (error) {
      setInventorySaveError(error instanceof Error ? error.message : 'Unable to import CSV.');
    }
  };
  const patchDeviceSummary = (deviceId: string, summaryIndex: number, patch: Partial<SummaryFormState>) => {
    setDeviceEntries((prev) =>
      prev.map((entry) =>
        entry.id === deviceId
          ? {
              ...entry,
              summaries: entry.summaries.map((summary, idx) =>
                idx === summaryIndex
                  ? {
                      ...summary,
                      ...patch,
                    }
                  : summary,
              ),
            }
          : entry,
      ),
    );
  };
  const removeSummaryRow = (deviceId: string, summaryIndex: number) => {
    setDeviceEntries((prev) =>
      prev
        .map((entry) => {
          if (entry.id !== deviceId) return entry;
          const summaries = entry.summaries.filter((_, idx) => idx !== summaryIndex);
          return {
            ...entry,
            summaries,
            inventory_number: String(summaries.length),
          };
        })
        .filter((entry) => entry.summaries.length > 0),
    );
  };
  const summaryRows = deviceEntries.flatMap((entry) =>
    entry.summaries.map((summary, summaryIdx) => ({
      key: `${entry.id}-${summaryIdx}`,
      deviceId: entry.id,
      summaryIdx,
      inventoryType: entry.inventory_type || summary.device_type || 'Device',
      inventoryNumber: summaryIdx + 1,
      summary,
    })),
  );
  const openAddDataModal = () => {
    const fallbackType = deviceEntries[0]?.inventory_type || deviceTypeOptions[0] || '';
    setAddDataRows([{ id: `row-${Date.now()}`, inventory_type: fallbackType, inventory_count: '1' }]);
    setIsAddDataModalOpen(true);
  };
  useEffect(() => {
    if (!editingSummaryRowKey) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const wrapper = summaryTableWrapRef.current;
      if (!wrapper) return;
      const target = event.target;
      if (!target || !(target instanceof Node)) return;

      if (outsideEditConfirmOpenRef.current) {
        if (outsideEditConfirmRef.current?.contains(target)) return;
        outsideEditConfirmOpenRef.current = false;
        setOutsideEditConfirmOpen(false);
        return;
      }

      let activeRow: HTMLElement | null = null;
      wrapper.querySelectorAll('tr[data-summary-row-key]').forEach((tr) => {
        if (tr.getAttribute('data-summary-row-key') === editingSummaryRowKey) {
          activeRow = tr as HTMLElement;
        }
      });
      if (!activeRow) {
        setEditingSummaryRowKey(null);
        return;
      }
      if (!activeRow.contains(target)) {
        outsideEditConfirmOpenRef.current = true;
        setOutsideEditConfirmOpen(true);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [editingSummaryRowKey]);

  useEffect(() => {
    outsideEditConfirmOpenRef.current = false;
    setOutsideEditConfirmOpen(false);
  }, [editingSummaryRowKey]);

  const handleAddDataSave = () => {
    const normalizedRows = addDataRows
      .map((row) => ({
        inventory_type: row.inventory_type.trim(),
        inventory_count: Number.parseInt(row.inventory_count, 10),
      }))
      .filter((row) => row.inventory_type !== '');
    if (normalizedRows.length === 0) {
      setInventorySaveError('Please add at least one device row.');
      return;
    }
    const invalidRow = normalizedRows.find((row) => !Number.isFinite(row.inventory_count) || row.inventory_count <= 0);
    if (invalidRow) {
      setInventorySaveError('Inventory number must be greater than 0 for all device rows.');
      return;
    }
    setInventorySaveError('');
    setDeviceEntries((prev) => {
      const next = [...prev];
      normalizedRows.forEach((row) => {
        const idx = next.findIndex(
          (entry) => entry.inventory_type.toLowerCase() === row.inventory_type.toLowerCase(),
        );
        const generated = Array.from({ length: row.inventory_count }).map(() =>
          makeSummaryState(
            { device_type: row.inventory_type },
            String(order.source_order_id ?? ''),
            row.inventory_type,
          ),
        );
        if (idx >= 0) {
          const entry = next[idx];
          const merged = [...entry.summaries, ...generated];
          next[idx] = {
            ...entry,
            summaries: merged,
            inventory_number: String(merged.length),
          };
        } else {
          next.push({
            id: `device-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            inventory_type: row.inventory_type,
            inventory_number: String(row.inventory_count),
            summaries: generated,
          });
        }
      });
      return next;
    });
    setIsAddDataModalOpen(false);
  };

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/settings/pickup-by');
        const options = Array.isArray(json?.data)
          ? json.data
              .map((item: any) => String(item?.name ?? '').trim())
              .filter((name: string) => name !== '')
          : [];
        if (options.length > 0) {
          setPickupByOptions(options);
          const preferred = String(inventoryDetail.pickup_by ?? '').trim();
          if (preferred && options.includes(preferred)) {
            setPickupBy(preferred);
          } else {
            setPickupBy((prev) => (options.includes(prev) ? prev : options[0]));
          }
        }
      } catch {
        // Keep default static options as fallback.
      }
    };
    void run();
  }, [inventoryDetail.pickup_by]);

  useEffect(() => {
    const savedDeliveredDate = String(inventoryDetail.delivered_date ?? '').trim();
    const savedBol = String(inventoryDetail.bol ?? '').trim();
    if (savedDeliveredDate) {
      setDeliveredDate(savedDeliveredDate);
    }
    if (savedBol) {
      setBol(savedBol);
    }
  }, [inventoryDetail.delivered_date, inventoryDetail.bol]);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/settings/services');
        const options = Array.isArray(json?.data)
          ? json.data
              .map((item: any) => String(item?.name ?? '').trim())
              .filter((name: string) => name !== '')
          : [];
        if (options.length > 0) {
          setServiceOptions(options);
        }
      } catch {
        // Keep fallback service options.
      }
    };
    void run();
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/settings/inventory-types');
        const options = Array.isArray(json?.data)
          ? json.data
              .map((item: any) => String(item?.name ?? '').trim())
              .filter((name: string) => name !== '')
          : [];
        if (options.length > 0) {
          setDeviceTypeOptions(options);
          setDeviceEntries((prev) =>
            prev.map((entry, idx) => {
              if (idx !== 0 || entry.inventory_type) return entry;
              return {
                ...entry,
                inventory_type: options[0],
                summaries: entry.summaries.map((summary) => ({
                  ...summary,
                  device_type: summary.device_type || options[0],
                })),
              };
            }),
          );
        }
      } catch {
        // Keep text input fallback when settings are unavailable.
      }
    };
    void run();
  }, []);

  useEffect(() => {
    return () => {
      certificates.forEach((file) => {
        if (file.url && file.url.startsWith('blob:')) {
          URL.revokeObjectURL(file.url);
        }
      });
    };
  }, [certificates]);

  const handleCertificatesUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setInventorySaveError('');
    setInventorySaveOk('');
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('certificates[]', file));
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}/certificates`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(json, 'Unable to upload certificates.'));
      }
      const json = await res.json().catch(() => ({}));
      const uploaded = Array.isArray(json?.data) ? json.data : [];
      const normalized = normalizeCertificateItems(uploaded);
      if (normalized.length > 0) {
        setCertificates(normalized);
        setInventorySaveOk('Certificates uploaded.');
      }
    } catch (error) {
      setInventorySaveError(error instanceof Error ? error.message : 'Unable to upload certificates.');
    }
  };

  const saveInventoryDetail = async () => {
    const invalidCountEntry = deviceEntries.find((entry) => {
      const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
      return !Number.isFinite(parsed) || parsed <= 0;
    });
    if (invalidCountEntry) {
      setInventorySaveError('Inventory number must be greater than 0 for all device types.');
      setInventorySaveOk('');
      return;
    }

    const normalizedEntries = deviceEntries.map((entry) => {
      const parsed = Number.parseInt(String(entry.inventory_number || ''), 10);
      const count = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
      const summaries = [...entry.summaries];
      while (summaries.length < count) {
        summaries.push(
          makeSummaryState(
            { device_type: entry.inventory_type },
            String(order.source_order_id ?? ''),
            entry.inventory_type,
          ),
        );
      }
      if (summaries.length > count) {
        summaries.length = count;
      }
      return {
        ...entry,
        inventory_number: String(count),
        summaries,
      };
    });

    setDeviceEntries(normalizedEntries);
    setIsSavingInventoryDetail(true);
    setInventorySaveError('');
    setInventorySaveOk('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          services: selectedServices,
          inventory_detail: {
            pickup_by: pickupBy,
            delivered_date: deliveredDate || null,
            bol: bol.trim() || null,
            summary: (normalizedEntries[0]?.summaries?.[0] ?? makeSummaryState({}, String(order.source_order_id ?? ''), '')),
            devices: normalizedEntries.flatMap((entry) =>
              entry.summaries.map((summary, idx) => ({
                inventory_type: String(entry.inventory_type ?? '').trim(),
                inventory_number: String(idx + 1),
                summary,
              })),
            ),
            certificates: certificates
              .map((file) => ({
                name: String(file.name ?? '').trim(),
                url: file.url ?? null,
                path: file.path ?? null,
              }))
              .filter((file) => file.name !== ''),
          },
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(json, 'Unable to save inventory detail changes.'));
      }
      setInventorySaveOk('Inventory detail changes saved.');
    } catch (error) {
      setInventorySaveError(
        error instanceof Error ? error.message : 'Unable to save inventory detail changes.',
      );
    } finally {
      setIsSavingInventoryDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-divider bg-subtle text-muted hover:text-fg"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <p className="label-mono">Order Detail</p>
            <h2 className="font-display mt-1 text-2xl font-bold text-fg">{order.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {company.name} · {order.source_order_id}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-primary px-3 py-1.5 text-xs"
            onClick={() => void saveInventoryDetail()}
            disabled={isSavingInventoryDetail}
          >
            {isSavingInventoryDetail ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
      {inventorySaveError ? <p className="text-sm text-rose">{inventorySaveError}</p> : null}
      {inventorySaveOk ? <p className="text-sm text-emerald">{inventorySaveOk}</p> : null}

      <div className="glass-card p-6">
        <p className="label-mono">1st box</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <InfoRow icon={Building2} label="HB Order ID" value={order.source_order_id || '—'} />
          <InfoRow icon={User2} label="Pick up POC" value={orderUser.name || '—'} />
          <InfoRow icon={Mail} label="Email" value={orderUser.email || '—'} />
          <InfoRow icon={Phone} label="Phone" value={formatPhone(orderUser.phone || '—')} />
        </div>
      </div>

      <div className="glass-card p-6">
        <p className="label-mono">2nd box</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <InfoRow icon={Calendar} label="Pickup Date" value={order.pickup_date ? formatDate(order.pickup_date) : '—'} />
          <InfoRow icon={MapPin} label="Pickup Address" value={formatAddressInline(pickupAddress)} />
          <label className="rounded-xl border border-divider bg-subtle px-3 py-2.5">
            <p className="label-mono">Pickup By</p>
            <select
              value={pickupBy}
              onChange={(event) => setPickupBy(event.target.value)}
              className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
            >
              {pickupByOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="rounded-xl border border-divider bg-subtle px-3 py-2.5">
            <p className="label-mono">Delivered Date</p>
            <input
              type="date"
              value={deliveredDate}
              onChange={(event) => setDeliveredDate(event.target.value)}
              className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
            />
          </label>
          <label className="rounded-xl border border-divider bg-subtle px-3 py-2.5 md:col-span-2">
            <p className="label-mono">BOL (Optional)</p>
            <input
              value={bol}
              onChange={(event) => setBol(event.target.value)}
              placeholder="Enter BOL number"
              className="mt-1 w-full bg-transparent text-sm text-fg outline-none"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="glass-card p-6">
          <p className="label-mono">3rd box</p>
          <p className="mt-2 text-sm text-muted">Services</p>
          <div className="mt-3 space-y-2">
            {serviceOptions.map((service) => {
              const checked = selectedServices.includes(service);
              return (
                <label key={service} className="flex items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => {
                      const nextChecked = event.target.checked;
                      setSelectedServices((prev) => {
                        if (nextChecked) {
                          return prev.includes(service) ? prev : [...prev, service];
                        }
                        return prev.filter((item) => item !== service);
                      });
                    }}
                  />
                  {service}
                </label>
              );
            })}
          </div>
        </div>

        <div className="glass-card p-6">
          <p className="label-mono">4th box</p>
          <p className="mt-2 text-sm text-muted">Certificates - Multiple upload and download</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
              Upload Certificates
              <input type="file" multiple onChange={handleCertificatesUpload} className="hidden" />
            </label>
            {certificates.length > 0 ? (
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setCertificates([])}
              >
                Clear All
              </button>
            ) : null}
          </div>
          <div className="mt-3 space-y-2">
            {certificates.length === 0 ? (
              <p className="text-sm text-muted">No certificates uploaded.</p>
            ) : (
              certificates.map((file, idx) => (
                <div
                  key={`${file.name}-${file.url ?? idx}`}
                  className="flex items-center justify-between rounded-lg border border-divider bg-subtle px-3 py-2"
                >
                    {(file.url || file.path) ? (
                    <a
                        href={getCertificateUrl(order.id, idx, false)}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-sm text-accent hover:underline"
                    >
                      {file.name}
                    </a>
                  ) : (
                    <span className="truncate text-sm text-fg">{file.name}</span>
                  )}
                  <div className="ml-3 flex items-center gap-2">
                    {(file.url || file.path) ? (
                      <a href={getCertificateUrl(order.id, idx, true)} className="text-xs font-semibold text-accent hover:underline">
                        Download
                      </a>
                    ) : null}
                    <button
                      type="button"
                      className="text-xs font-semibold text-rose hover:underline"
                      onClick={() =>
                        setCertificates((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="label-mono">Summary Table</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs text-rose"
              onClick={() => {
                setDeviceEntries([]);
                setEditingSummaryRowKey(null);
              }}
            >
              Clear Table
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs"
              onClick={openAddDataModal}
            >
              Add Data
            </button>
          </div>
        </div>
        <div ref={summaryTableWrapRef} className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[2200px] border-collapse text-sm">
            <thead className="bg-subtle/60">
              <tr>
                <Th>Type</Th>
                <Th>#</Th>
                <Th>Order ID</Th>
                <Th>Location</Th>
                <Th>Serial</Th>
                <Th>Model</Th>
                <Th>Processor</Th>
                <Th>GPU</Th>
                <Th>RAM</Th>
                <Th>Storage</Th>
                <Th>OS</Th>
                <Th>Battery</Th>
                <Th>Display</Th>
                <Th>Touch</Th>
                <Th>Grade</Th>
                <Th>Data Wipe</Th>
                <Th>Wipe Date</Th>
                <Th>HDD Model</Th>
                <Th>HDD Serial</Th>
                <Th>Next Step</Th>
                <Th>Notes</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {summaryRows.map((row) => {
                const isEditing = editingSummaryRowKey === row.key;
                const s = row.summary;
                return (
                  <tr
                    key={row.key}
                    data-summary-row-key={row.key}
                    className="border-t border-divider hover:bg-subtle"
                    onDoubleClick={() => setEditingSummaryRowKey(row.key)}
                  >
                    <Td>{row.inventoryType}</Td>
                    <Td>{String(row.inventoryNumber)}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.order_id} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { order_id: e.target.value })} /> : s.order_id || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.location} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { location: e.target.value })} /> : s.location || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.serial_number} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { serial_number: e.target.value })} /> : s.serial_number || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.model_type} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { model_type: e.target.value })} /> : s.model_type || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.processor} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { processor: e.target.value })} /> : s.processor || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.gpu} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { gpu: e.target.value })} /> : s.gpu || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[100px]" value={s.ram} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { ram: e.target.value })} /> : s.ram || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[120px]" value={s.storage} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { storage: e.target.value })} /> : s.storage || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[120px]" value={s.os} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { os: e.target.value })} /> : s.os || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[120px]" value={s.battery_health} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { battery_health: e.target.value })} /> : s.battery_health || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[120px]" value={s.display} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { display: e.target.value })} /> : s.display || '—'}</Td>
                    <Td>
                      {isEditing ? (
                        <select className="input-surface w-[90px]" value={s.touch} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { touch: e.target.value })}>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      ) : (s.touch || 'No')}
                    </Td>
                    <Td>
                      {isEditing ? (
                        <select className="input-surface w-[90px]" value={s.cosmetic_condition_grade} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { cosmetic_condition_grade: e.target.value })}>
                          <option value="">-</option>
                          {cosmeticGradeOptions.map((gradeOption) => (
                            <option key={gradeOption} value={gradeOption}>{gradeOption}</option>
                          ))}
                        </select>
                      ) : (s.cosmetic_condition_grade || '—')}
                    </Td>
                    <Td>
                      {isEditing ? (
                        <select className="input-surface w-[90px]" value={s.data_wipe_enabled ? 'Yes' : 'No'} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { data_wipe_enabled: e.target.value === 'Yes' })}>
                          <option value="No">No</option>
                          <option value="Yes">Yes</option>
                        </select>
                      ) : (s.data_wipe_enabled ? 'Yes' : 'No')}
                    </Td>
                    <Td>{isEditing ? <input type="date" className="input-surface w-[140px]" value={s.data_wipe_calendar} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { data_wipe_calendar: e.target.value })} /> : s.data_wipe_calendar || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[130px]" value={s.hdd_model} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { hdd_model: e.target.value })} /> : s.hdd_model || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[130px]" value={s.hdd_serial_number} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { hdd_serial_number: e.target.value })} /> : s.hdd_serial_number || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[140px]" value={s.next_step} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { next_step: e.target.value })} /> : s.next_step || '—'}</Td>
                    <Td>{isEditing ? <input className="input-surface w-[180px]" value={s.notes} onChange={(e) => patchDeviceSummary(row.deviceId, row.summaryIdx, { notes: e.target.value })} /> : s.notes || '—'}</Td>
                    <Td>
                      {isEditing ? (
                        <div className="flex gap-2">
                          <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingSummaryRowKey(null)}>Save Row</button>
                          <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingSummaryRowKey(null)}>Close</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="text-xs font-semibold text-rose hover:underline"
                          onClick={() => removeSummaryRow(row.deviceId, row.summaryIdx)}
                        >
                          Delete
                        </button>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {outsideEditConfirmOpen ? (
        <>
          <div className="fixed inset-0 z-[55] bg-black/50" aria-hidden />
          <div
            ref={outsideEditConfirmRef}
            className="fixed inset-0 z-[56] flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="glass-card pointer-events-auto w-full max-w-md p-6 shadow-xl"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="outside-edit-confirm-title"
            >
              <p id="outside-edit-confirm-title" className="text-base font-semibold text-primary">
                Save changes?
              </p>
              <p className="mt-2 text-sm text-secondary">
                You clicked outside the row while editing. Close the editor? Your edits stay in the table until you
                save the order.
              </p>
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn-secondary px-4 py-2 text-sm"
                  onClick={() => setOutsideEditConfirmOpen(false)}
                >
                  No, keep editing
                </button>
                <button
                  type="button"
                  className="btn-primary px-4 py-2 text-sm"
                  onClick={() => {
                    setOutsideEditConfirmOpen(false);
                    setEditingSummaryRowKey(null);
                  }}
                >
                  Yes, close editor
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
      {isAddDataModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card w-full max-w-4xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="label-mono">Add Data</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => {
                    const fallbackType = addDataRows[addDataRows.length - 1]?.inventory_type || deviceTypeOptions[0] || '';
                    setAddDataRows((prev) => [
                      ...prev,
                      {
                        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        inventory_type: fallbackType,
                        inventory_count: '1',
                      },
                    ]);
                  }}
                >
                  Add Device
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={handleDownloadCsvTemplate}
                >
                  Download CSV Template
                </button>
                <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                  Upload CSV
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvUpload} />
                </label>
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => setIsAddDataModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs"
                  onClick={handleAddDataSave}
                >
                  Save
                </button>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {addDataRows.map((row, idx) => (
                <div key={row.id} className="md:col-span-2 grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto] rounded-xl border border-divider p-3">
                  <label className="block">
                    <span className="label-mono">Inventory Type</span>
                    {deviceTypeOptions.length > 0 ? (
                      <select
                        className="input-surface mt-2 w-full"
                        value={row.inventory_type}
                        onChange={(event) =>
                          setAddDataRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, inventory_type: event.target.value } : item,
                            ),
                          )
                        }
                      >
                        {deviceTypeOptions.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="input-surface mt-2 w-full"
                        value={row.inventory_type}
                        onChange={(event) =>
                          setAddDataRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id ? { ...item, inventory_type: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    )}
                  </label>
                  <label className="block">
                    <span className="label-mono">Inventory Number</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      className="input-surface mt-2 w-full"
                      value={row.inventory_count}
                      onChange={(event) =>
                        setAddDataRows((prev) =>
                          prev.map((item) =>
                            item.id === row.id ? { ...item, inventory_count: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    {addDataRows.length > 1 ? (
                      <button
                        type="button"
                        className="btn-secondary px-3 py-1.5 text-xs text-rose"
                        onClick={() =>
                          setAddDataRows((prev) => prev.filter((item) => item.id !== row.id))
                        }
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AddressCard({
  title,
  addresses,
  onEdit,
}: {
  title: string;
  addresses: CompanyAddress[];
  onEdit?: () => void;
}) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-accent" />
          <p className="label-mono">{title}</p>
        </div>
        {onEdit ? (
          <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={onEdit}>
            Edit
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        {addresses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-divider bg-subtle p-4 text-sm text-muted">
            None recorded.
          </div>
        ) : (
          addresses.map((address) => (
            <div key={address.id} className="rounded-2xl border border-divider bg-subtle p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted">Address #{address.id}</p>
                <Pill tone="neutral">{address.kind}</Pill>
              </div>
              <p className="mt-2 text-sm font-medium leading-relaxed text-fg">
                {address.line1}
                {address.line2 ? <>, {address.line2}</> : null}
              </p>
              <p className="text-sm text-muted">
                {address.city}, {address.state} {address.zip} · {address.country}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function LastPickupAddressCard({
  addresses,
  onView,
  onEdit,
}: {
  addresses: CompanyAddress[];
  onView: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-accent" />
          <p className="label-mono">Last Pick Up Address</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={onEdit}>
            Edit
          </button>
          <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={onView}>
            View
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {addresses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-divider bg-subtle p-4 text-sm text-muted">
            None recorded.
          </div>
        ) : (
          addresses.map((address) => (
            <div key={address.id} className="rounded-2xl border border-divider bg-subtle p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted">Address #{address.id}</p>
                <Pill tone="neutral">{address.kind}</Pill>
              </div>
              <p className="mt-2 text-sm font-medium leading-relaxed text-fg">
                {address.line1}
                {address.line2 ? <>, {address.line2}</> : null}
              </p>
              <p className="text-sm text-muted">
                {address.city}, {address.state} {address.zip} · {address.country}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-divider bg-subtle px-3 py-2.5">
      <Icon size={14} className="text-muted" />
      <div className="min-w-0">
        <p className="label-mono">{label}</p>
        <p className="truncate text-sm text-fg">{value}</p>
      </div>
    </div>
  );
}

function AttrTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-divider bg-subtle p-3">
      <p className="label-mono">{label}</p>
      <p className="font-display mt-2 break-words text-base font-semibold capitalize leading-snug tracking-tight text-fg sm:text-lg">
        {value}
      </p>
    </div>
  );
}

function EditableField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="label-mono">{label}</span>
      <input
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={cn('input-surface mt-2 w-full', disabled ? 'cursor-not-allowed opacity-70' : '')}
      />
    </label>
  );
}

function EditableSelectField({
  label,
  value,
  options,
  getOptionLabel,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  getOptionLabel?: (value: string) => string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="label-mono">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="input-surface mt-2 w-full"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {getOptionLabel ? getOptionLabel(option) : toLabel(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th className={cn('whitespace-nowrap px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-muted', className)}>
      {children}
    </th>
  );
}

function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('px-6 py-4 align-middle text-fg', className)}>{children}</td>;
}

function formatDate(input: string) {
  try {
    const d = new Date(input);
    return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
  } catch {
    return input;
  }
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function orderStatusTone(status: ErpOrder['status']) {
  switch (status) {
    case 'completed':
      return 'emerald' as const;
    case 'in_progress':
      return 'sky' as const;
    case 'new':
      return 'accent' as const;
    case 'cancelled':
      return 'rose' as const;
    default:
      return 'neutral' as const;
  }
}

function getLatestPickupDate(orders: ErpOrder[]) {
  const latest = [...orders]
    .filter((order) => Boolean(order.pickup_date))
    .sort((a, b) => new Date(b.pickup_date).getTime() - new Date(a.pickup_date).getTime())[0];
  return latest?.pickup_date ? formatDate(latest.pickup_date) : '—';
}

function getLatestOrder(orders: ErpOrder[]) {
  return [...orders].sort((a, b) => {
    const aTime = new Date(a.created_at || a.pickup_date || '').getTime();
    const bTime = new Date(b.created_at || b.pickup_date || '').getTime();
    return bTime - aTime;
  })[0];
}

function getPickupAddressesFromOrders(company: Company): CompanyAddress[] {
  const latestOrders = [...company.orders].sort((a, b) => {
    const aTime = new Date(a.created_at || a.pickup_date || '').getTime();
    const bTime = new Date(b.created_at || b.pickup_date || '').getTime();
    return bTime - aTime;
  });
  const seen = new Set<number>();
  const resolved: CompanyAddress[] = [];
  for (const order of latestOrders) {
    const addressId = order.pickup_address_id;
    if (!addressId || seen.has(addressId)) continue;
    const address = company.addresses.find((item) => item.id === addressId);
    if (!address) continue;
    seen.add(addressId);
    resolved.push(address);
  }
  return resolved;
}

function getOverallVolumeLbs(orders: ErpOrder[]) {
  return orders.reduce((total, order) => {
    const quantity = Number(order.quantity);
    return Number.isFinite(quantity) ? total + quantity : total;
  }, 0);
}

function formatAddressInline(address: CompanyAddress | null) {
  if (!address) return '—';
  return `${address.line1}${address.line2 ? `, ${address.line2}` : ''}, ${address.city}, ${address.state} ${address.zip}, ${address.country}`;
}

function getAddressLabelById(company: Company, addressId: number) {
  const address = company.addresses.find((item) => item.id === addressId) ?? null;
  return formatAddressInline(address);
}

function getPickupSummary(order: ErpOrder) {
  const equipment = order.type_of_equipment || 'Equipment';
  const quantity = order.quantity ? `${order.quantity} units` : 'Quantity n/a';
  const stage = order.status.replace('_', ' ');
  return `${equipment} · ${quantity} · ${stage}`;
}

function getOrderCompanyUser(company: Company, order: ErpOrder) {
  const orderWithUser = order as ErpOrder & { company_user_id?: number | null };
  const matchedUser = (company.users ?? []).find((user) => user.id === orderWithUser.company_user_id);
  if (matchedUser) {
    return {
      name: matchedUser.name || '—',
      email: matchedUser.email || '—',
      phone: matchedUser.phone || '—',
    };
  }
  return {
    name: company.primary_contact_name || '—',
    email: company.primary_email || '—',
    phone: company.primary_phone || '—',
  };
}

function normalizeCertificateItems(
  items: any[],
): Array<{ name: string; url?: string; path?: string | null }> {
  const map = new Map<string, { name: string; url?: string; path?: string | null }>();

  for (const item of items) {
    let next: { name: string; url?: string; path?: string | null } | null = null;
    if (typeof item === 'string') {
      const name = item.trim();
      if (!name) continue;
      next = { name };
    } else if (item && typeof item === 'object') {
      const name = String(item.name ?? '').trim();
      const url = String(item.url ?? '').trim();
      const path = String(item.path ?? '').trim();
      if (!name && !url && !path) continue;
      next = {
        name: name || (path ? path.split('/').pop() || 'certificate.pdf' : 'certificate.pdf'),
        url: url || undefined,
        path: path || null,
      };
    }
    if (!next) continue;
    const key = next.name.trim().toLowerCase();
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, next);
      continue;
    }
    const existingHasUrl = Boolean(existing.url);
    const nextHasUrl = Boolean(next.url);
    if (!existingHasUrl && nextHasUrl) {
      map.set(key, next);
      continue;
    }
    const existingHasPath = Boolean(existing.path);
    const nextHasPath = Boolean(next.path);
    if (!existingHasPath && nextHasPath) {
      map.set(key, next);
    }
  }

  return Array.from(map.values());
}

function getCertificateUrl(orderId: number, certificateIndex: number, download: boolean) {
  const base = `/api/v1/crm/orders/${orderId}/certificates/${certificateIndex}`;
  return download ? `${base}?download=1` : base;
}

function formatPhone(phone: string) {
  const raw = (phone || '').trim();
  if (!raw || raw === '—') return '—';
  const keepPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');

  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (keepPlus) {
    return `+${digits}`;
  }
  return digits || raw;
}

function getIndustryOptions(crmIndustry: string) {
  const normalized = crmIndustry?.trim().toLowerCase();
  const base = [
    'automotive',
    'banking',
    'construction',
    'education',
    'energy',
    'finance',
    'government',
    'healthcare',
    'hospitality',
    'insurance',
    'logistics',
    'manufacturing',
    'retail',
    'technology',
    'telecommunications',
  ];
  if (normalized && !base.includes(normalized)) {
    return [normalized, ...base];
  }
  return base;
}

function toLabel(value: string) {
  if (!value) return '—';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatIndustryType(value: string) {
  const normalized = (value || '').trim().toLowerCase();
  if (!normalized || normalized === 'new' || normalized === 'existing') {
    return '—';
  }
  return toLabel(normalized);
}

function IndustryTypeBadge({ value }: { value: string }) {
  const normalized = (value || '').trim().toLowerCase();
  const label = formatIndustryType(value);
  const dotClass =
    normalized === 'commercial'
      ? 'bg-sky'
      : normalized === 'residential'
        ? 'bg-emerald'
        : 'bg-muted';

  return (
    <span className="inline-flex items-center gap-2 rounded-lg border border-divider bg-subtle px-2.5 py-1 text-xs font-semibold text-fg">
      <span className={cn('h-1.5 w-1.5 rounded-full', dotClass)} />
      {label}
    </span>
  );
}

function toNullableString(value: string) {
  const trimmed = (value || '').trim();
  return trimmed === '' ? null : trimmed;
}

function toNullableEmail(value: string) {
  const trimmed = (value || '').trim();
  return trimmed === '' ? null : trimmed;
}

function normalizeCountryCode(value: string) {
  const trimmed = (value || '').trim();
  if (!trimmed) return 'US';
  return trimmed.toUpperCase().slice(0, 2);
}

function extractApiErrorMessage(errorData: any, fallback: string) {
  const message = typeof errorData?.message === 'string' ? errorData.message : '';
  const errors = errorData?.errors && typeof errorData.errors === 'object' ? errorData.errors : null;
  if (!errors) {
    return message || fallback;
  }
  const firstFieldErrors = Object.values(errors).find((value) => Array.isArray(value) && value.length > 0) as
    | string[]
    | undefined;
  const firstDetail = firstFieldErrors?.[0];
  if (typeof firstDetail === 'string' && firstDetail.trim()) {
    return firstDetail;
  }
  return message || fallback;
}

function getCompanyUsersForSelection(company: Company) {
  return Array.isArray(company.users) ? company.users : [];
}

function resolvePrimaryContactUserId(companyUsers: ReturnType<typeof getCompanyUsersForSelection>, company: Company) {
  if (companyUsers.length === 0) return '';
  const primary = companyUsers.find((user) => user.is_primary);
  if (primary) return String(primary.id);
  const byEmail = companyUsers.find(
    (user) =>
      (user.email ?? '').trim().toLowerCase() !== '' &&
      (user.email ?? '').trim().toLowerCase() === (company.primary_email ?? '').trim().toLowerCase(),
  );
  if (byEmail) return String(byEmail.id);
  const byName = companyUsers.find(
    (user) =>
      (user.name ?? '').trim().toLowerCase() !== '' &&
      (user.name ?? '').trim().toLowerCase() === (company.primary_contact_name ?? '').trim().toLowerCase(),
  );
  if (byName) return String(byName.id);
  return String(companyUsers[0].id);
}

function applyPrimaryContactUser(
  prev: {
    primary_contact_user_id: string;
    primary_contact_name: string;
    primary_email: string;
    primary_phone: string;
  },
  companyUsers: ReturnType<typeof getCompanyUsersForSelection>,
  userId: number,
) {
  const user = companyUsers.find((item) => item.id === userId);
  if (!user) return prev;
  return {
    ...prev,
    primary_contact_user_id: String(user.id),
    primary_contact_name: user.name ?? '',
    primary_email: user.email ?? '',
    primary_phone: user.phone ?? '',
  };
}
