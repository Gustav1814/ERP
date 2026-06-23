import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Plus, Send, Trash2 } from 'lucide-react';
import { Card, PageLoader, StatusNotice } from '@/src/components/ui';
import { fetchWithFallback } from '@/src/lib/api';
import { readStoredPermissions } from '@/src/lib/erpPermissions';

type NotificationScenario = {
  id: number;
  slug: string;
  name: string;
  title_template: string;
  body_template: string;
  trigger_type: string;
  sla_track?: string | null;
  sla_status?: string | null;
  sla_business_days?: number | null;
  is_system: boolean;
  is_enabled: boolean;
  notify_admin: boolean;
  role_names: string[];
};

type ScenarioDraft = {
  name: string;
  title_template: string;
  body_template: string;
  role_names: string[];
  notify_admin: boolean;
  is_enabled: boolean;
};

const EMPTY_DRAFT: ScenarioDraft = {
  name: '',
  title_template: '',
  body_template: '',
  role_names: [],
  notify_admin: true,
  is_enabled: true,
};

function triggerLabel(scenario: NotificationScenario): string {
  if (scenario.trigger_type === 'summary_next_step_sla') {
    return `SLA · no Next Step · ${scenario.sla_business_days ?? '—'} business days`;
  }
  if (scenario.trigger_type === 'sla') {
    return `SLA · ${scenario.sla_business_days ?? '—'} business days`;
  }
  if (scenario.trigger_type === 'manual') {
    return 'Manual send only';
  }
  return 'Automatic event';
}

export default function NotificationSettingsSection({ canManage }: { canManage: boolean }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [scenarios, setScenarios] = useState<NotificationScenario[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [draft, setDraft] = useState<ScenarioDraft>(EMPTY_DRAFT);
  const [creating, setCreating] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchWithFallback('/api/v1/crm/settings/notification-scenarios');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || 'Unable to load notification settings.');
      }
      setScenarios(Array.isArray(json?.data?.scenarios) ? json.data.scenarios : []);
      setRoles(Array.isArray(json?.data?.roles) ? json.data.roles : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load notification settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sortedScenarios = useMemo(
    () => [...scenarios].sort((a, b) => Number(b.is_system) - Number(a.is_system) || a.name.localeCompare(b.name)),
    [scenarios],
  );

  const saveScenario = async (scenario: NotificationScenario, patch: Partial<ScenarioDraft>) => {
    if (!canManage) return;
    setSavingId(scenario.id);
    setError('');
    setOk('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/settings/notification-scenarios/${scenario.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: patch.name ?? scenario.name,
          title_template: patch.title_template ?? scenario.title_template,
          body_template: patch.body_template ?? scenario.body_template,
          role_names: patch.role_names ?? scenario.role_names,
          notify_admin: patch.notify_admin ?? scenario.notify_admin,
          is_enabled: patch.is_enabled ?? scenario.is_enabled,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || 'Unable to save notification scenario.');
      }
      const updated = json?.data as NotificationScenario;
      setScenarios((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setOk('Notification scenario saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save notification scenario.');
    } finally {
      setSavingId(null);
    }
  };

  const createScenario = async () => {
    if (!canManage) return;
    setCreating(true);
    setError('');
    setOk('');
    try {
      const res = await fetchWithFallback('/api/v1/crm/settings/notification-scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(draft),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || 'Unable to create notification scenario.');
      }
      const created = json?.data as NotificationScenario;
      setScenarios((prev) => [...prev, created]);
      setDraft(EMPTY_DRAFT);
      setOk('Custom notification scenario created.');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create notification scenario.');
    } finally {
      setCreating(false);
    }
  };

  const deleteScenario = async (scenario: NotificationScenario) => {
    if (!canManage || scenario.is_system) return;
    setSavingId(scenario.id);
    setError('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/settings/notification-scenarios/${scenario.id}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || 'Unable to delete notification scenario.');
      }
      setScenarios((prev) => prev.filter((row) => row.id !== scenario.id));
      setOk('Notification scenario deleted.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete notification scenario.');
    } finally {
      setSavingId(null);
    }
  };

  const sendScenario = async (scenario: NotificationScenario) => {
    if (!canManage) return;
    setSendingId(scenario.id);
    setError('');
    setOk('');
    try {
      const res = await fetchWithFallback(`/api/v1/crm/settings/notification-scenarios/${scenario.id}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || 'Unable to send notification.');
      }
      const sent = Number(json?.data?.sent ?? 0);
      setOk(`Notification sent to ${sent} device(s) with FCM tokens.`);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Unable to send notification.');
    } finally {
      setSendingId(null);
    }
  };

  const toggleRole = (scenario: NotificationScenario, roleName: string) => {
    const next = scenario.role_names.includes(roleName)
      ? scenario.role_names.filter((name) => name !== roleName)
      : [...scenario.role_names, roleName];
    void saveScenario(scenario, { role_names: next });
  };

  if (loading) {
    return <PageLoader label="Loading notification settings…" />;
  }

  return (
    <div className="space-y-4">
      <Card className="px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Bell size={18} aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-fg">Push notifications</h2>
            <p className="mt-1 text-sm text-muted">
              Configure FCM alerts by role. Admin and Super Admin always receive copies when “Notify Admin” is enabled.
              Use {'{source_order_id}'} and {'{days}'} in templates.
            </p>
          </div>
        </div>
      </Card>

      {error ? <StatusNotice tone="error" title="Notification settings">{error}</StatusNotice> : null}
      {ok ? <StatusNotice tone="success" title="Saved">{ok}</StatusNotice> : null}

      {sortedScenarios.map((scenario) => (
        <Card key={scenario.id} className="px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-fg">{scenario.name}</p>
              <p className="mt-0.5 text-xs text-muted">{triggerLabel(scenario)}</p>
              <p className="mt-2 text-xs text-muted">
                Title: <span className="font-medium text-fg">{scenario.title_template}</span>
              </p>
              <p className="mt-1 text-xs text-muted">
                Body: <span className="text-fg">{scenario.body_template}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={scenario.is_enabled}
                  disabled={!canManage || savingId === scenario.id}
                  onChange={(event) => void saveScenario(scenario, { is_enabled: event.target.checked })}
                />
                Enabled
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={scenario.notify_admin}
                  disabled={!canManage || savingId === scenario.id}
                  onChange={(event) => void saveScenario(scenario, { notify_admin: event.target.checked })}
                />
                Notify Admin
              </label>
              {canManage ? (
                <button
                  type="button"
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  disabled={sendingId === scenario.id}
                  onClick={() => void sendScenario(scenario)}
                >
                  <Send size={13} aria-hidden />
                  {sendingId === scenario.id ? 'Sending…' : 'Send now'}
                </button>
              ) : null}
              {canManage && !scenario.is_system ? (
                <button
                  type="button"
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose"
                  disabled={savingId === scenario.id}
                  onClick={() => void deleteScenario(scenario)}
                >
                  <Trash2 size={13} aria-hidden />
                  Delete
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {roles.map((roleName) => {
              const selected = scenario.role_names.includes(roleName);
              return (
                <button
                  key={`${scenario.id}-${roleName}`}
                  type="button"
                  disabled={!canManage || savingId === scenario.id}
                  onClick={() => toggleRole(scenario, roleName)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-divider bg-subtle text-muted hover:text-fg'
                  }`}
                >
                  {roleName}
                </button>
              );
            })}
          </div>
        </Card>
      ))}

      {canManage ? (
        <Card className="px-5 py-4">
          <div className="flex items-center gap-2">
            <Plus size={16} className="text-accent" aria-hidden />
            <h3 className="text-sm font-semibold text-fg">Add custom notification case</h3>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-xs text-muted">
              Name
              <input
                className="input-surface mt-1 w-full"
                value={draft.name}
                onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
              />
            </label>
            <label className="block text-xs text-muted">
              Title
              <input
                className="input-surface mt-1 w-full"
                value={draft.title_template}
                onChange={(event) => setDraft((prev) => ({ ...prev, title_template: event.target.value }))}
              />
            </label>
            <label className="block text-xs text-muted md:col-span-2">
              Message
              <textarea
                className="input-surface mt-1 min-h-[80px] w-full"
                value={draft.body_template}
                onChange={(event) => setDraft((prev) => ({ ...prev, body_template: event.target.value }))}
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {roles.map((roleName) => {
              const selected = draft.role_names.includes(roleName);
              return (
                <button
                  key={`draft-${roleName}`}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      role_names: selected
                        ? prev.role_names.filter((name) => name !== roleName)
                        : [...prev.role_names, roleName],
                    }))
                  }
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    selected
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-divider bg-subtle text-muted'
                  }`}
                >
                  {roleName}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn-primary mt-4 px-4 py-2 text-xs"
            disabled={creating || !draft.name.trim() || !draft.title_template.trim() || !draft.body_template.trim()}
            onClick={() => void createScenario()}
          >
            {creating ? 'Creating…' : 'Create notification case'}
          </button>
        </Card>
      ) : null}
    </div>
  );
}

export function canViewNotificationSettings(): boolean {
  const permissions = readStoredPermissions();
  return permissions.includes('settings.view') || permissions.includes('settings.manage');
}

export function canManageNotificationSettings(): boolean {
  return readStoredPermissions().includes('settings.manage');
}
