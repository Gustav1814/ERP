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
import { type Company, type CompanyAddress, type ErpOrder, type CompanyUser } from '@/src/data/companies';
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
  const apiBase = import.meta.env.VITE_ERP_API_BASE_URL ?? '';

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch(`${apiBase}/api/v1/crm/companies?per_page=100`);
        if (!res.ok) return;
        const json = await res.json();
        const rawCompanies = Array.isArray(json?.data) ? json.data : [];
        setCompaniesData(rawCompanies.map(hydrateCompany));
      } catch {
        setCompaniesData([]);
      }
    };
    void run();
  }, [apiBase]);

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
        apiBase={apiBase}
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
        <div className="grid grid-cols-12 gap-4 border-b border-divider bg-subtle/60 px-6 py-3">
          <Header className="col-span-4">Company</Header>
          <Header className="col-span-3">Primary Contact</Header>
          <Header className="col-span-2">Company Type</Header>
          <Header className="col-span-1">Orders</Header>
          <Header className="col-span-2 text-right">Created</Header>
        </div>

        <div>
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">No companies match the current search.</div>
          ) : (
            filtered.map((company) => (
              <button
                key={company.id}
                type="button"
                onClick={() => setSelectedId(company.id)}
                className="group grid w-full grid-cols-12 items-center gap-4 border-b border-divider px-6 py-4 text-left transition-colors last:border-b-0 hover:bg-subtle"
              >
                <div className="col-span-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle-strong text-muted group-hover:bg-accent/20 group-hover:text-accent">
                    <Building2 size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-fg">{company.name}</p>
                    <p className="truncate text-xs text-muted">{company.primary_email}</p>
                  </div>
                </div>
                <div className="col-span-3">
                  <p className="truncate text-sm text-fg">{company.primary_contact_name}</p>
                  <p className="truncate text-xs text-muted">{company.primary_phone}</p>
                </div>
                <div className="col-span-2">
                  <Pill tone={getCompanyType(company) === 'New' ? 'amber' : 'emerald'}>
                    {getCompanyType(company)}
                  </Pill>
                </div>
                <div className="col-span-1 text-sm font-semibold text-fg">{company.orders.length}</div>
                <div className="col-span-2 flex items-center justify-end gap-2 text-xs text-muted">
                  {formatDate(company.created_at)}
                  <ChevronRight size={14} className="text-muted group-hover:text-accent" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
}

function CompanyDetail({
  company,
  onBack,
  apiBase,
  onCompanyUpdated,
}: {
  company: Company;
  onBack: () => void;
  apiBase: string;
  onCompanyUpdated: (company: Company) => void;
}) {
  const billingAddress = company.addresses.find((address) => address.kind === 'billing') ?? null;
  const billingAddresses = billingAddress ? [billingAddress] : [];
  const pickupAddresses = company.addresses.filter((address) => address.kind === 'pickup');
  const companyUsers: CompanyUser[] = getCompanyUsers(company);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    name: company.name ?? '',
    primary_contact_name: company.primary_contact_name ?? '',
    project_manager: company.project_manager ?? '',
    primary_email: company.primary_email ?? '',
    primary_phone: company.primary_phone ?? '',
    customer_type: company.customer_type ?? '',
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
  const selectedUser = companyUsers.find((user) => user.id === selectedUserId) ?? null;

  useEffect(() => {
    setEditForm({
      name: company.name ?? '',
      primary_contact_name: company.primary_contact_name ?? '',
      project_manager: company.project_manager ?? '',
      primary_email: company.primary_email ?? '',
      primary_phone: company.primary_phone ?? '',
      customer_type: company.customer_type ?? '',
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
  }, [company, billingAddress, pickupAddresses]);

  const handleEditSave = async () => {
    setIsSaving(true);
    setEditError('');
    try {
      const res = await fetch(`${apiBase}/api/v1/crm/companies/${company.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name,
          primary_contact_name: editForm.primary_contact_name,
          project_manager: editForm.project_manager,
          primary_email: editForm.primary_email,
          primary_phone: editForm.primary_phone,
          customer_type: editForm.customer_type,
          lead_channel: editForm.lead_channel,
          hear_about_us: editForm.hear_about_us,
          addresses: {
            billing: editForm.billing,
            pickups: editForm.pickups.filter((pickup) => pickup.line1.trim() !== ''),
          },
        }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData?.message || 'Unable to save company changes.');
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

  if (selectedOrder) {
    return (
      <CompanyOrderDetail
        company={company}
        order={selectedOrder}
        onBack={() => setSelectedOrderId(null)}
      />
    );
  }
  if (selectedUser) {
    return (
      <CompanyUserDetail
        company={company}
        user={selectedUser}
        onBack={() => setSelectedUserId(null)}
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
            {isEditing ? 'Close Edit' : 'Edit'}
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
            <EditableField label="Primary Contact" value={editForm.primary_contact_name} onChange={(value) => setEditForm((prev) => ({ ...prev, primary_contact_name: value }))} />
            <EditableField label="Email" value={editForm.primary_email} onChange={(value) => setEditForm((prev) => ({ ...prev, primary_email: value }))} />
            <EditableField label="Phone" value={editForm.primary_phone} onChange={(value) => setEditForm((prev) => ({ ...prev, primary_phone: value }))} />
            <EditableField label="Project Manager" value={editForm.project_manager} onChange={(value) => setEditForm((prev) => ({ ...prev, project_manager: value }))} />
            <EditableField label="Customer Type" value={editForm.customer_type} onChange={(value) => setEditForm((prev) => ({ ...prev, customer_type: value }))} />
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
            <InfoRow icon={Phone} label="Phone" value={company.primary_phone} />
            <InfoRow icon={User2} label="Project Manager" value={company.project_manager} />
            <InfoRow icon={Calendar} label="Created" value={formatDate(company.created_at)} />
          </div>
        </div>

        <div className="glass-card p-6 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 size={14} className="text-accent" />
              <p className="label-mono">Account Attributes</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AttrTile label="Company Type" value={getCompanyType(company)} />
            <AttrTile label="Lead Channel" value={company.lead_channel} />
            <AttrTile label="Project Manager" value={company.project_manager} />
            <AttrTile label="Hear About Us" value={company.hear_about_us} />
            <AttrTile label="Billing Address" value={billingAddress ? '1' : '0'} />
            <AttrTile label="Pickup Addresses" value={String(pickupAddresses.length)} />
            <AttrTile label="Company Users" value={String(companyUsers.length)} />
            <AttrTile label="Total Orders" value={String(company.orders.length)} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AddressCard title="Billing Address" addresses={billingAddresses} />
        <AddressCard title="Pickup Addresses" addresses={pickupAddresses} />
      </div>

      <div className="glass-card overflow-hidden">
        <div className="flex items-center gap-2 px-6 pt-5">
          <User2 size={14} className="text-accent" />
          <p className="label-mono">Company User Accounts</p>
        </div>
        <div className="mt-4 overflow-x-auto pb-2">
          {companyUsers.length === 0 ? (
            <div className="mx-6 mb-6 rounded-2xl border border-dashed border-divider bg-subtle p-4 text-sm text-muted">
              No linked users yet.
            </div>
          ) : (
            <table className="w-full min-w-[760px] table-fixed border-collapse text-sm">
              <thead className="bg-subtle/60">
                <tr>
                  <Th className="w-[24%]">User</Th>
                  <Th className="w-[26%]">Email</Th>
                  <Th className="w-[14%]">Phone</Th>
                  <Th className="w-[12%]">Pickups</Th>
                  <Th className="w-[16%]">Designation</Th>
                  <Th className="w-[8%]">Orders</Th>
                  <Th className="w-[8%]">Action</Th>
                </tr>
              </thead>
              <tbody>
                {companyUsers.map((user) => {
                  const orderCount = getOrdersForUser(company, user).length;
                  const pickupCount = getUserPickupAddresses(company, user).length;
                  return (
                    <tr key={user.id} className="border-t border-divider hover:bg-subtle">
                      <Td className="align-middle">
                        <div className="font-semibold leading-tight text-fg">{user.name}</div>
                        <div className="mt-1 text-xs text-muted">User #{user.id}</div>
                      </Td>
                      <Td className="align-middle">
                        <span className="block truncate">{user.email || 'No email'}</span>
                      </Td>
                      <Td className="align-middle">
                        <span className="block truncate">{user.phone || 'No phone'}</span>
                      </Td>
                      <Td className="align-middle">
                        <span className="font-semibold text-fg">{pickupCount}</span>
                      </Td>
                      <Td className="align-middle">
                        {user.is_primary ? (
                          <Pill tone="emerald">Primary Contact</Pill>
                        ) : user.role ? (
                          <Pill tone="neutral">{user.role}</Pill>
                        ) : (
                          '—'
                        )}
                      </Td>
                      <Td className="align-middle">
                        <span className="font-semibold text-fg">{orderCount}</span>
                      </Td>
                      <Td className="align-middle">
                        <button
                          type="button"
                          className="text-xs font-semibold text-accent hover:underline"
                          onClick={() => setSelectedUserId(user.id)}
                        >
                          View user
                        </button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function CompanyUserDetail({
  company,
  user,
  onBack,
}: {
  company: Company;
  user: CompanyUser;
  onBack: () => void;
}) {
  const userOrders = getOrdersForUser(company, user);
  const userPickups = getUserPickupAddresses(company, user);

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
            <p className="label-mono">Company User</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-fg">{user.name}</h2>
            <p className="mt-1 text-sm text-muted">
              {company.name} · User #{user.id}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user.role ? <Pill tone="neutral">{user.role}</Pill> : null}
          {user.is_primary ? <Pill tone="emerald">Primary Contact</Pill> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="glass-card p-6 xl:col-span-1">
          <div className="flex items-center gap-2">
            <User2 size={14} className="text-accent" />
            <p className="label-mono">User Profile</p>
          </div>
          <div className="mt-4 space-y-3">
            <InfoRow icon={Mail} label="Email" value={user.email || 'No email'} />
            <InfoRow icon={Phone} label="Phone" value={user.phone || 'No phone'} />
            <InfoRow icon={Building2} label="Company" value={company.name} />
            <InfoRow icon={Calendar} label="User Orders" value={String(userOrders.length)} />
            <InfoRow icon={MapPin} label="Pickup Addresses" value={String(userPickups.length)} />
          </div>
        </div>

        <div className="space-y-6 xl:col-span-2">
          <div className="glass-card p-6">
            <div className="flex items-center gap-2">
              <MapPin size={14} className="text-accent" />
              <p className="label-mono">Assigned Pickup Addresses</p>
            </div>
            <div className="mt-4 space-y-3">
              {userPickups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-divider bg-subtle p-4 text-sm text-muted">
                  No pickup addresses assigned to this user.
                </div>
              ) : (
                userPickups.map((address) => (
                  <div key={address.id} className="rounded-xl border border-divider bg-subtle px-4 py-3">
                    <div className="text-sm font-medium text-fg">{address.line1}</div>
                    {address.line2 ? <div className="text-xs text-muted">{address.line2}</div> : null}
                    <div className="mt-1 text-xs text-muted">
                      {address.city}, {address.state} {address.zip} · {address.country}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="glass-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-6 py-4">
            <div>
              <p className="label-mono">Orders linked to this user</p>
              <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-fg">
                {userOrders.length} orders assigned to {user.name}
              </h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] table-fixed border-collapse text-sm">
              <thead className="bg-subtle/60">
                <tr>
                  <Th className="w-[18%]">Order Ref</Th>
                  <Th className="w-[12%]">Lead</Th>
                  <Th className="w-[24%]">Equipment</Th>
                  <Th className="w-[12%]">Estimate</Th>
                  <Th className="w-[12%]">Pickup Cost</Th>
                  <Th className="w-[10%]">Stage</Th>
                  <Th className="w-[12%]">Schedule</Th>
                </tr>
              </thead>
              <tbody>
                {userOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-sm text-muted">
                      No orders found for this user.
                    </td>
                  </tr>
                ) : (
                  userOrders.map((order) => (
                    <tr key={order.id} className="border-t border-divider hover:bg-subtle/70">
                      <Td className="align-middle">
                        <div className="font-semibold text-fg">#{order.id}</div>
                        <div className="mt-1 truncate text-xs text-muted">{order.source_order_id || '—'}</div>
                      </Td>
                      <Td className="align-middle">
                        <div className="text-sm font-medium text-fg">{order.source_lead_id}</div>
                      </Td>
                      <Td className="align-middle">
                        <div className="truncate text-sm font-medium text-fg">{order.title || 'Untitled order'}</div>
                        <div className="mt-1 truncate text-xs text-muted">{order.type_of_equipment || '—'}</div>
                      </Td>
                      <Td className="align-middle">
                        <div className="font-semibold text-fg">{formatMoney(order.estimate_value)}</div>
                      </Td>
                      <Td className="align-middle">
                        <div className="font-semibold text-fg">{formatMoney(order.pickup_cost)}</div>
                      </Td>
                      <Td className="align-middle">
                        <div className="text-sm font-medium capitalize text-fg">
                          {order.status.replace('_', ' ')}
                        </div>
                        <div className="mt-1 text-xs capitalize text-muted">
                          qualify: {order.qualify_status}
                        </div>
                      </Td>
                      <Td className="align-middle">
                        <div className="text-sm text-fg">{order.start_date || '—'}</div>
                        <div className="mt-1 text-xs text-muted">pickup {order.pickup_date || '—'}</div>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

function getCompanyType(company: Company): 'New' | 'Existing' {
  const companyWithFlags = company as Company & { is_new?: boolean | number | null };
  const isNew = companyWithFlags.is_new === true || companyWithFlags.is_new === 1;
  return isNew ? 'New' : 'Existing';
}

function getOrdersForUser(company: Company, user: CompanyUser): ErpOrder[] {
  const ordersWithUser = company.orders.filter((order) => {
    const orderWithUser = order as ErpOrder & { company_user_id?: number | null };
    return orderWithUser.company_user_id === user.id;
  });

  // Backward compatibility for old payloads that do not have company_user_id yet.
  if (ordersWithUser.length > 0) {
    return ordersWithUser;
  }

  if (user.is_primary) {
    return company.orders;
  }

  return [];
}

function getUserPickupAddresses(company: Company, user: CompanyUser): CompanyAddress[] {
  const userWithPickups = user as CompanyUser & { pickup_addresses?: CompanyAddress[] };
  const explicit = Array.isArray(userWithPickups.pickup_addresses) ? userWithPickups.pickup_addresses : [];
  if (explicit.length > 0) {
    return explicit;
  }

  if (user.is_primary) {
    return company.addresses.filter((address) => address.kind === 'pickup');
  }

  return [];
}

function hydrateCompany(company: any): Company {
  const users = Array.isArray(company?.users) ? company.users : [];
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
    users,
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
      detail_rows: [],
    })),
  };
}

function getCompanyUsers(company: Company): CompanyUser[] {
  const explicitUsers = company.users ?? [];
  if (explicitUsers.length > 0) {
    return explicitUsers;
  }

  const primaryName = company.primary_contact_name?.trim();
  if (!primaryName) {
    return [];
  }

  // Fallback user derived from company primary contact for legacy payloads.
  return [
    {
      id: -company.id,
      company_id: company.id,
      name: primaryName,
      email: company.primary_email || null,
      phone: company.primary_phone || null,
      role: 'Primary Contact',
      is_primary: true,
    },
  ];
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
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="label-mono">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="input-surface mt-2 w-full"
      />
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
