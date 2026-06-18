import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Copy, ExternalLink, KeyRound, RefreshCw, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Card, Empty, ModalFrame, PageLoader, PaginationBar, Pill, StatusNotice } from '@/src/components/ui';
import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import { portalLoginUrl } from '@/src/lib/portalRoutes';

type PortalSettingsUser = {
  id: number;
  company_id: number;
  company_name: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  is_primary?: boolean;
  portal_enabled: boolean;
  has_portal_password: boolean;
  last_login_at?: string | null;
};

type PortalSettingsResponse = {
  data?: PortalSettingsUser[];
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};

function formatWhen(iso?: string | null) {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

export default function CompanyPortalSettingsSection() {
  const [users, setUsers] = useState<PortalSettingsUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [passwordModalUser, setPasswordModalUser] = useState<PortalSettingsUser | null>(null);
  const [passwordValue, setPasswordValue] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);

  const portalUrl = useMemo(() => portalLoginUrl(), []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(pageSize),
      });
      if (search.trim()) params.set('search', search.trim());
      const json = (await fetchJson(
        `/api/v1/crm/settings/company-portal-users?${params.toString()}`,
      )) as PortalSettingsResponse;
      setUsers(Array.isArray(json?.data) ? json.data : []);
      setTotal(json?.meta?.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load company portal users.');
      setUsers([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = searchInput.trim();
      setPage(1);
      setSearch((current) => (current === next ? current : next));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const emptyLabel = search.trim()
    ? `No contacts matched "${search.trim()}".`
    : 'No company contacts with email addresses were found.';

  const patchUser = async (
    user: PortalSettingsUser,
    body: Record<string, unknown>,
  ): Promise<{ user: PortalSettingsUser | null; generatedPassword?: string }> => {
    setSavingId(user.id);
    setError('');
    setNotice('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/settings/company-portal-users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof json?.message === 'string' ? json.message : 'Unable to update portal access.');
      }
      const generated = typeof json?.generated_password === 'string' ? json.generated_password : undefined;
      if (generated) {
        setGeneratedPassword(generated);
      }
      const updated = (json?.data ?? null) as PortalSettingsUser | null;
      if (updated) {
        setUsers((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
      }
      return { user: updated, generatedPassword: generated };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update portal access.');
      return { user: null };
    } finally {
      setSavingId(null);
    }
  };

  const togglePortal = async (user: PortalSettingsUser) => {
    const { user: updated, generatedPassword: generated } = await patchUser(user, {
      portal_enabled: !user.portal_enabled,
    });
    if (updated?.portal_enabled && generated) {
      setNotice(`Portal enabled for ${updated.email}. A new password was generated — copy it below.`);
    } else if (updated) {
      setNotice(
        updated.portal_enabled
          ? `Portal enabled for ${updated.email}.`
          : `Portal disabled for ${updated.email}.`,
      );
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser) return;
    const { user: updated, generatedPassword: generated } = await patchUser(passwordModalUser, {
      portal_enabled: true,
      password: passwordValue.trim() || undefined,
      generate_password: !passwordValue.trim(),
    });
    if (updated) {
      setPasswordModalUser(null);
      setPasswordValue('');
      setNotice(
        generated
          ? `Password updated for ${updated.email}. Copy the generated password below.`
          : `Password updated for ${updated.email}.`,
      );
    }
  };

  const copyPortalUrl = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setNotice('Portal login URL copied.');
    } catch {
      setNotice(portalUrl);
    }
  };

  const copyGeneratedPassword = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setNotice('Generated password copied.');
    } catch {
      setNotice(generatedPassword);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="portal-luxe-panel rounded-[2rem] px-5 py-5 md:px-8 md:py-8">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-3xl">
            <div className="portal-luxe-chip mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em]">
              <Sparkles size={12} />
            Company Portal
          </div>
            <h2 className="portal-luxe-title font-display text-3xl font-extrabold md:text-5xl">Customer portal access</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            Enable company contacts to sign in at the customer portal, view their company dashboard, and
            review orders read-only.
          </p>
        </div>
          <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary inline-flex items-center gap-2 text-sm" onClick={() => void loadUsers()}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <a href="/portal/login" target="_blank" rel="noopener noreferrer" className="btn-secondary inline-flex items-center gap-2 text-sm">
            <ExternalLink size={14} />
            Open portal
          </a>
        </div>
      </div>
      </Card>

      <Card className="portal-luxe-card portal-card-copper rounded-[1.5rem] p-5">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="portal-luxe-chip flex h-10 w-10 items-center justify-center rounded-2xl">
            <Building2 size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Portal login URL</p>
            <code className="mt-1 block truncate rounded-xl bg-background/45 px-3 py-2 text-xs text-fg">{portalUrl}</code>
          </div>
          <button type="button" className="btn-secondary inline-flex items-center gap-2 text-xs" onClick={() => void copyPortalUrl()}>
            <Copy size={12} /> Copy
          </button>
        </div>
      </Card>

      {error ? (
        <div>
          <StatusNotice tone="error" title="Portal settings error">
            {error}
          </StatusNotice>
        </div>
      ) : null}
      {notice ? (
        <div>
          <StatusNotice tone="success" title="Portal settings updated">
            {notice}
          </StatusNotice>
        </div>
      ) : null}
      {generatedPassword ? (
        <div className="rounded-[1.35rem] border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-fg shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Generated password</p>
              <p className="mt-1 font-mono text-base">{generatedPassword}</p>
            </div>
            <button type="button" className="btn-secondary text-sm" onClick={() => void copyGeneratedPassword()}>
              Copy password
            </button>
          </div>
        </div>
      ) : null}

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(searchInput.trim());
        }}
      >
        <div className="portal-luxe-input flex min-w-[240px] flex-1 items-center gap-2 rounded-[1.25rem] px-3 py-2.5">
          <Search size={15} className="text-accent" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search company, contact, or email…"
            className="w-full border-0 bg-transparent text-sm outline-none"
          />
          {searchInput ? (
            <button
              type="button"
              className="text-muted transition hover:text-fg"
              aria-label="Clear search"
              onClick={() => {
                setSearchInput('');
                setPage(1);
                setSearch('');
              }}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
        <button type="submit" className="btn-primary text-sm">
          Search
        </button>
      </form>

      <Card className="portal-luxe-card portal-card-sky rounded-[1.5rem] p-0">
        {loading ? (
          <PageLoader label="Loading company contacts…" />
        ) : users.length === 0 ? (
          <Empty label={emptyLabel} />
        ) : (
          <div className="overflow-x-auto rounded-[1.5rem]">
            <table className="portal-luxe-table min-w-full text-sm">
              <thead>
                <tr className="border-b border-divider text-left text-[10px] uppercase tracking-[0.16em] text-muted">
                  <th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Contact</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Portal</th>
                  <th className="px-3 py-2">Last login</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b border-divider/70">
                    <td className="px-3 py-3">
                      <div className="font-medium text-fg">{user.company_name || `Company #${user.company_id}`}</div>
                      {user.is_primary ? (
                        <Pill tone="accent" nowrap className="mt-1">
                          Primary
                        </Pill>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-fg">{user.name}</td>
                    <td className="px-3 py-3 text-muted">{user.email}</td>
                    <td className="px-3 py-3">
                      <label className="inline-flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={user.portal_enabled}
                          disabled={savingId === user.id}
                          onChange={() => void togglePortal(user)}
                        />
                        <span className={user.portal_enabled ? 'font-semibold text-emerald' : 'text-muted'}>{user.portal_enabled ? 'Enabled' : 'Disabled'}</span>
                      </label>
                      <p className="mt-1 text-xs text-muted">
                        {user.has_portal_password ? 'Password set' : 'No password yet'}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-muted">{formatWhen(user.last_login_at)}</td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs"
                        disabled={savingId === user.id}
                        onClick={() => {
                          setPasswordModalUser(user);
                          setPasswordValue('');
                          setGeneratedPassword(null);
                        }}
                      >
                        <KeyRound size={12} />
                        Set password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {!loading && total > 0 ? (
        <div>
          <PaginationBar
            page={page}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        </div>
      ) : null}

      {passwordModalUser ? (
        <ModalFrame onBackdropClick={() => setPasswordModalUser(null)} panelClassName="max-w-md p-6">
          <h3 className="font-display text-xl font-semibold text-fg">Set portal password</h3>
          <p className="mt-1 text-sm text-muted">
            {passwordModalUser.name} · {passwordModalUser.email}
          </p>
          <form className="mt-5 space-y-4" onSubmit={(e) => void submitPassword(e)}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                New password
              </label>
              <input
                type="text"
                value={passwordValue}
                onChange={(e) => setPasswordValue(e.target.value)}
                placeholder="Leave blank to auto-generate"
                className="input-surface w-full rounded-xl px-3 py-2 text-sm"
                minLength={8}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setPasswordModalUser(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={savingId === passwordModalUser.id}>
                Save & enable portal
              </button>
            </div>
          </form>
        </ModalFrame>
      ) : null}
    </div>
  );
}
