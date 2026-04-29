import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
  const [query, setQuery] = useState('');
  const [companiesData, setCompaniesData] = useState<Company[]>([]);
  const [addressPreview, setAddressPreview] = useState<{
    companyName: string;
    address: CompanyAddress | null;
  } | null>(null);

  useEffect(() => {
    const run = async () => {
      try {
        const json = await fetchJson('/api/v1/crm/companies?per_page=100');
        const rawCompanies = Array.isArray(json?.data) ? json.data : [];
        setCompaniesData(rawCompanies.map(hydrateCompany));
      } catch {
        setCompaniesData([]);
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

  const handleCompanyUpdated = (updatedCompany: Company) => {
    setCompaniesData((prev) =>
      prev.map((company) => (company.id === updatedCompany.id ? updatedCompany : company)),
    );
  };

  if (selected) {
    return (
      <CompanyDetail
        company={selected}
        onBack={() => setSelectedId(null)}
        onCompanyUpdated={handleCompanyUpdated}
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
        <div className="grid min-w-[1500px] grid-cols-12 gap-4 border-b border-divider bg-subtle/60 px-6 py-3">
          <Header className="col-span-3">Company</Header>
          <Header className="col-span-2">Primary Address</Header>
          <Header className="col-span-2">Primary Contact</Header>
          <Header className="col-span-1">Industry Type</Header>
          <Header className="col-span-1">Number of Pickups</Header>
          <Header className="col-span-1">Latest Pickup</Header>
          <Header className="col-span-1">Overall Volume (lbs)</Header>
          <Header className="col-span-1 text-right">Created</Header>
        </div>

        <div className="min-w-[1500px]">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">No companies match the current search.</div>
          ) : (
            filtered.map((company) => {
              const billingAddress = company.addresses.find((address) => address.kind === 'billing') ?? null;
              const pickupCount = company.orders.length;
              const latestPickup = getLatestPickupDate(company.orders);
              const latestPickupOrder = getLatestOrder(company.orders);
              const overallVolume = getOverallVolumeLbs(company.orders);
              return (
                <button
                  key={company.id}
                  type="button"
                  onClick={() => setSelectedId(company.id)}
                  className="group grid w-full grid-cols-12 items-center gap-4 border-b border-divider px-6 py-4 text-left transition-colors last:border-b-0 hover:bg-subtle"
                >
                <div className="col-span-3 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle-strong text-muted group-hover:bg-accent/20 group-hover:text-accent">
                      <Building2 size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">{company.name}</p>
                      <p className="truncate text-xs text-muted">{company.primary_email}</p>
                    </div>
                  </div>
                <div className="col-span-2">
                  <button
                    type="button"
                    className="max-w-full truncate text-left text-sm text-fg underline-offset-2 transition hover:text-accent hover:underline"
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
                <div className="col-span-2">
                  <p className="truncate text-sm text-fg">{company.primary_contact_name || '—'}</p>
                  <p className="truncate text-xs text-muted">{company.primary_email || '—'}</p>
                  <p className="truncate text-xs text-muted">{formatPhone(company.primary_phone || '—')}</p>
                  </div>
                <div className="col-span-1">
                  <IndustryTypeBadge value={company.customer_type} />
                  </div>
                <div className="col-span-1 text-sm font-semibold text-fg">{pickupCount}</div>
                <div className="col-span-1">
                  <p className="text-sm text-fg">{latestPickup}</p>
                  <p className="text-xs text-muted">
                    {latestPickupOrder?.source_order_id || `#${latestPickupOrder?.id ?? '—'}`}
                  </p>
                </div>
                <div className="col-span-1 text-sm font-semibold text-fg">{overallVolume}</div>
                <div className="col-span-1 flex items-center justify-end gap-2 text-xs text-muted">
                    {formatDate(company.created_at)}
                    <ChevronRight size={14} className="text-muted group-hover:text-accent" />
                  </div>
                </button>
            );
            })
          )}
        </div>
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
}: {
  company: Company;
  onBack: () => void;
  onCompanyUpdated: (company: Company) => void;
}) {
  const billingAddress = company.addresses.find((address) => address.kind === 'billing') ?? null;
  const billingAddresses = billingAddress ? [billingAddress] : [];
  const pickupAddresses = company.addresses.filter((address) => address.kind === 'pickup');
  const companyUsers = getCompanyUsersForSelection(company);
  const latestOrder = getLatestOrder(company.orders);
  const lastPickupAddress = latestOrder
    ? company.addresses.find((address) => address.id === latestOrder.pickup_address_id) ?? null
    : null;
  const lastPickupAddresses = lastPickupAddress ? [lastPickupAddress] : [];
  const allOrderPickupAddresses = getPickupAddressesFromOrders(company);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [isPickupAddressesModalOpen, setIsPickupAddressesModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isEditingAttributes, setIsEditingAttributes] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingAttributes, setIsSavingAttributes] = useState(false);
  const [editError, setEditError] = useState('');
  const [attributesEditError, setAttributesEditError] = useState('');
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
  const selectedOrder = company.orders.find((order) => order.id === selectedOrderId) ?? null;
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
        name: editForm.name,
        primary_contact_user_id: editForm.primary_contact_user_id
          ? Number(editForm.primary_contact_user_id)
          : null,
        primary_contact_name: toNullableString(editForm.primary_contact_name),
        project_manager: toNullableString(editForm.project_manager),
        primary_email: toNullableEmail(editForm.primary_email),
        primary_phone: toNullableString(editForm.primary_phone),
        customer_type: toNullableString(editForm.customer_type) ?? company.customer_type ?? 'commercial',
        is_new: editForm.is_new,
        lead_channel: toNullableString(editForm.lead_channel),
        hear_about_us: toNullableString(editForm.hear_about_us),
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

  if (selectedOrder) {
    return (
      <CompanyOrderDetail
        company={company}
        order={selectedOrder}
        onBack={() => setSelectedOrderId(null)}
      />
    );
  }
  if (selectedOrderId != null && !selectedOrder) {
    return (
      <div className="glass-card p-6">
        <p className="text-sm text-muted">Unable to load order detail.</p>
        <button type="button" onClick={() => setSelectedOrderId(null)} className="btn-secondary mt-3 text-sm">
          Back
        </button>
      </div>
    );
  }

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
          <Pill tone="indigo">{company.lead_channel}</Pill>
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
            <EditableField label="Project Manager" value={editForm.project_manager} onChange={(value) => setEditForm((prev) => ({ ...prev, project_manager: value }))} />
            <EditableSelectField
              label="Industry Type"
              value={editForm.customer_type}
              options={industryOptions}
              onChange={(value) => setEditForm((prev) => ({ ...prev, customer_type: value }))}
            />
            <EditableField label="Lead Channel" value={editForm.lead_channel} onChange={(value) => setEditForm((prev) => ({ ...prev, lead_channel: value }))} />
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

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AttrTile label="Company Type" value={getCompanyType(company)} />
            <AttrTile label="Industry Type" value={company.customer_type || '—'} />
            <AttrTile label="Lead Channel" value={company.lead_channel || '—'} />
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
                label="Company Type"
                value={editForm.is_new ? 'new' : 'existing'}
                options={['new', 'existing']}
                onChange={(value) => setEditForm((prev) => ({ ...prev, is_new: value === 'new' }))}
              />
              <EditableSelectField
                label="Industry Type"
                value={editForm.customer_type}
                options={industryOptions}
                onChange={(value) => setEditForm((prev) => ({ ...prev, customer_type: value }))}
              />
              <EditableSelectField
                label="Lead Channel"
                value={editForm.lead_channel}
                options={getLeadChannelOptions(editForm.lead_channel)}
                onChange={(value) => setEditForm((prev) => ({ ...prev, lead_channel: value }))}
              />
              <EditableField
                label="Hear About Us"
                value={editForm.hear_about_us}
                onChange={(value) => setEditForm((prev) => ({ ...prev, hear_about_us: value }))}
              />
              <EditableField
                label="Project Manager"
                value={editForm.project_manager}
                onChange={(value) => setEditForm((prev) => ({ ...prev, project_manager: value }))}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AddressCard title="Billing Address" addresses={billingAddresses} />
        <LastPickupAddressCard
          addresses={lastPickupAddresses}
          onView={() => setIsPickupAddressesModalOpen(true)}
        />
      </div>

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
                <Th className="w-[20%]">User Email</Th>
                <Th className="w-[12%]">User Phone</Th>
                <Th className="w-[18%]">Pickup Address</Th>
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
                        <div className="font-semibold text-fg">#{order.id}</div>
                        <div className="mt-1 truncate text-xs text-muted">{order.source_order_id || '—'}</div>
                      </Td>
                      <Td className="align-middle whitespace-nowrap">{user.name}</Td>
                      <Td className="align-middle whitespace-nowrap">{user.email}</Td>
                      <Td className="align-middle whitespace-nowrap">{formatPhone(user.phone)}</Td>
                      <Td className="align-middle">{getAddressLabelById(company, order.pickup_address_id)}</Td>
                      <Td className="align-middle whitespace-nowrap">{order.pickup_date || '—'}</Td>
                      <Td className="align-middle">{getPickupSummary(order)}</Td>
                      <Td className="align-middle">
                        <button
                          type="button"
                          className="text-xs font-semibold text-accent hover:underline"
                          onClick={() => setSelectedOrderId(order.id)}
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
        <div className="font-medium text-fg">{order.start_date}</div>
        <div className="mt-1 text-xs text-muted">pickup {order.pickup_date}</div>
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
      </div>

      <div className="glass-card p-6">
        <div className="mb-3 flex flex-wrap gap-2">
          {order.services.map((service) => (
            <Pill key={service} tone="indigo">
              {service}
            </Pill>
          ))}
        </div>
        <p className="text-sm text-muted">{order.type_of_equipment}</p>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-sm">
            <thead className="bg-subtle/60">
              <tr>
                <Th>Order Seq</Th>
                <Th>PK Status</Th>
                <Th>ASIN</Th>
                <Th>Make / Model</Th>
                <Th>Serial</Th>
                <Th>Condition</Th>
                <Th>Market</Th>
                <Th>Price</Th>
                <Th>Fees</Th>
                <Th>Profit</Th>
              </tr>
            </thead>
            <tbody>
              {order.detail_rows.length ? (
                order.detail_rows.map((item, index) => (
                  <tr key={`${item.order_seq}-${index}`} className="border-t border-divider hover:bg-subtle">
                    <Td>{item.order_seq}</Td>
                    <Td>{item.pk_status}</Td>
                    <Td>{item.asin}</Td>
                    <Td>
                      <div className="font-medium text-fg">{item.make_model}</div>
                      <div className="text-xs text-muted">{item.model_type}</div>
                    </Td>
                    <Td className="font-mono text-xs">{item.serial_number}</Td>
                    <Td>{item.condition}</Td>
                    <Td>{item.market}</Td>
                    <Td>{item.price != null ? formatMoney(item.price) : '—'}</Td>
                    <Td>{item.fees != null ? formatMoney(item.fees) : '—'}</Td>
                    <Td>{item.profit != null ? formatMoney(item.profit) : '—'}</Td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="px-6 py-10 text-center text-sm text-muted">
                    No line-item rows mapped for this order yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AddressCard({ title, addresses }: { title: string; addresses: CompanyAddress[] }) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center gap-2">
        <MapPin size={14} className="text-accent" />
        <p className="label-mono">{title}</p>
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
}: {
  addresses: CompanyAddress[];
  onView: () => void;
}) {
  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-accent" />
          <p className="label-mono">Last Pick Up Address</p>
        </div>
        <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={onView}>
          View
        </button>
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
      <p className="font-display mt-2 text-lg font-semibold capitalize tracking-tight text-fg">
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

function Header({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('label-mono', className)}>{children}</div>;
}

function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th className={cn('px-6 py-3 text-left text-[11px] uppercase tracking-[0.14em] text-muted', className)}>
      {children}
    </th>
  );
}

function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('px-6 py-4 align-top text-fg', className)}>{children}</td>;
}

function formatDate(input: string) {
  try {
    const d = new Date(input);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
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
  const base = ['commercial', 'residential'];
  if (normalized && !base.includes(normalized)) {
    return [normalized, ...base];
  }
  return base;
}

function toLabel(value: string) {
  if (!value) return '—';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getLeadChannelOptions(currentLeadChannel: string) {
  const normalized = currentLeadChannel?.trim().toLowerCase();
  const base = ['web', 'referral', 'outbound', 'event'];
  if (normalized && !base.includes(normalized)) {
    return [normalized, ...base];
  }
  return base;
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
