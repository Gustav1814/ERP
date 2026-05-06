import { useEffect, useMemo, useState } from 'react';
import { Card, Empty, PageHeader } from '../components/ui';
import { fetchJson } from '../lib/api';

type Actor = { id: number; name: string; email: string };
type AdminUser = { id: number; name: string; email: string };
type LogItem = {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  metadata: any;
  ip: string | null;
  user_agent: string | null;
  actor: Actor | null;
  created_at: string | null;
};

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function ActivityLogsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState<LogItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);

  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState<string>('');
  const [entityType, setEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadUsers = async () => {
    try {
      const json = await fetchJson('/api/v1/admin/users');
      const list = Array.isArray(json?.data) ? json.data : [];
      setUsers(
        list
          .map((u: any) => ({ id: Number(u?.id ?? 0), name: String(u?.name ?? ''), email: String(u?.email ?? '') }))
          .filter((u: AdminUser) => u.id > 0),
      );
    } catch {
      setUsers([]);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (action.trim()) params.set('action', action.trim());
      if (userId) params.set('user_id', userId);
      if (entityType.trim()) params.set('entity_type', entityType.trim());
      if (entityId.trim()) params.set('entity_id', entityId.trim());
      if (dateFrom.trim()) params.set('date_from', dateFrom.trim());
      if (dateTo.trim()) params.set('date_to', dateTo.trim());
      const json = await fetchJson(`/api/v1/admin/activity-logs?${params.toString()}`);
      setItems(Array.isArray(json?.data) ? json.data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load activity logs.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const actionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const it of items) {
      if (it?.action) set.add(String(it.action));
    }
    return [...set].sort();
  }, [items]);

  return (
    <div className="space-y-6">
      <PageHeader title="Activity Logs" description="Audit trail of user actions across ERP." />

      {error ? (
        <div className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-sm text-rose">{error}</div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search action/entity…"
              className="input-surface h-9 w-56 px-3 text-sm"
            />
            <select value={action} onChange={(e) => setAction(e.target.value)} className="input-surface h-9 w-56 px-3 text-sm">
              <option value="">All actions</option>
              {actionOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className="input-surface h-9 w-56 px-3 text-sm">
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
            <input
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              placeholder="Entity type (optional)"
              className="input-surface h-9 w-56 px-3 text-sm"
            />
            <input
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
              placeholder="Entity ID (optional)"
              className="input-surface h-9 w-40 px-3 text-sm"
            />
            <input value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} type="date" className="input-surface h-9 px-3 text-sm" />
            <input value={dateTo} onChange={(e) => setDateTo(e.target.value)} type="date" className="input-surface h-9 px-3 text-sm" />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary h-9 px-3 text-xs"
              onClick={() => {
                setQ('');
                setAction('');
                setUserId('');
                setEntityType('');
                setEntityId('');
                setDateFrom('');
                setDateTo('');
              }}
              disabled={loading}
            >
              Reset
            </button>
            <button type="button" className="btn-primary h-9 px-3 text-xs" onClick={() => void load()} disabled={loading}>
              Apply
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {loading ? (
            <div className="text-sm text-muted">Loading…</div>
          ) : items.length ? (
            <div className="overflow-hidden rounded-xl border border-divider">
              <table className="w-full text-sm">
                <thead className="bg-subtle/40">
                  <tr>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">When</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">User</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Action</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Entity</th>
                    <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-muted">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const expanded = expandedId === it.id;
                    const entity = it.entity_type ? `${it.entity_type}${it.entity_id ? ` #${it.entity_id}` : ''}` : '—';
                    return (
                      <>
                        <tr key={it.id} className="border-t border-divider/60 hover:bg-subtle/40">
                          <td className="px-4 py-3 text-muted">{fmtTime(it.created_at)}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-fg">{it.actor?.name ?? 'System'}</div>
                            <div className="text-xs text-muted">{it.actor?.email ?? ''}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-full border border-divider bg-subtle px-2.5 py-1 text-xs font-semibold text-fg">
                              {it.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted">{entity}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              className="text-xs font-semibold text-accent hover:underline"
                              onClick={() => setExpandedId(expanded ? null : it.id)}
                            >
                              {expanded ? 'Hide' : 'View'}
                            </button>
                          </td>
                        </tr>
                        {expanded ? (
                          <tr className="border-t border-divider/60 bg-subtle/20">
                            <td colSpan={5} className="px-4 py-4">
                              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.2fr_0.8fr]">
                                <div className="rounded-2xl border border-divider bg-subtle/30 p-4">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Metadata</div>
                                  <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words text-xs text-fg/90">
                                    {JSON.stringify(it.metadata ?? {}, null, 2)}
                                  </pre>
                                </div>
                                <div className="rounded-2xl border border-divider bg-subtle/30 p-4">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Request</div>
                                  <div className="mt-3 space-y-2 text-xs">
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="text-muted">IP</span>
                                      <span className="font-semibold text-fg">{it.ip ?? '—'}</span>
                                    </div>
                                    <div className="space-y-1">
                                      <div className="text-muted">User agent</div>
                                      <div className="rounded-xl border border-divider bg-subtle px-3 py-2 text-fg">
                                        {it.user_agent ?? '—'}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty label="No activity yet." />
          )}
        </div>
      </Card>
    </div>
  );
}

