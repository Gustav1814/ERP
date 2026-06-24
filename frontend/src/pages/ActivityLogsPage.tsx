import React, { useEffect, useState } from 'react';
import { Card, Empty, ModalFrame, PageHeader, PageLoader, PaginationBar, StatusNotice, ThemedSelect } from '../components/ui';
import { ActivityLogRequestInfo } from '@/src/components/activity/ActivityLogRequestInfo';
import { ActivityLogValueDisplay } from '@/src/components/activity/ActivityLogValueDisplay';
import {
  SummaryDeviceRowsDiffPanel,
  SummarySimpleRowsDiffPanel,
} from '@/src/components/activity/SummaryTableRowsDiff';
import {
  activityLogActorLabel,
  formatActivityLogAction,
  formatActivityLogFieldName,
  getActivityLogChanges,
  getActivityLogContextItems,
  getActivityLogOrderId,
  getActivityLogStatusSummary,
  mergeActivityLogActionOptions,
  type ActivityLogChange,
} from '@/src/lib/activityLogDisplay';
import { DEFAULT_PAGE_SIZE, parsePaginationMeta, type PageSizeOption, type PaginationMeta } from '@/src/lib/pagination';
import { fetchJson } from '../lib/api';
import { Eye, ChevronDown, ChevronUp } from 'lucide-react';

type Actor = { id: number; name: string; email: string; display_name?: string };
type AdminUser = { id: number; name: string; email: string };

type ChangeSet = {
  field: string;
  old_value: string | null;
  new_value: string | null;
};

type RelatedActivity = {
  type: string;
  count: number;
  items: Array<{
    action: string;
    description: string;
    timestamp: string;
  }>;
};

type LogItem = {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  metadata: {
    changes?: ChangeSet[];
    description?: string;
    related_activities?: RelatedActivity[];
    [key: string]: any;
  };
  ip: string | null;
  user_agent: string | null;
  actor: Actor | null;
  created_at: string | null;
};

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
}

function fmtTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function fmtDateTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

function getActionTone(action: string): 'emerald' | 'cyan' | 'rose' | 'amber' | 'neutral' {
  const a = action.toLowerCase();
  if (a.includes('create') || a.includes('add')) return 'emerald';
  if (a.includes('update') || a.includes('edit') || a.includes('modify')) return 'cyan';
  if (a.includes('delete') || a.includes('remove')) return 'rose';
  if (a.includes('login') || a.includes('logout')) return 'amber';
  return 'neutral';
}

function getHumanReadableModelName(entityType: string | null): string {
  if (!entityType) return '';
  
  // Map common Laravel model names to human-readable names
  const modelMap: Record<string, string> = {
    'App\\Models\\User': 'user',
    'App\\Models\\Company': 'company',
    'App\\Models\\Item': 'item',
    'App\\Models\\Folder': 'folder',
    'App\\Models\\Tag': 'tag',
    'App\\Models\\CustomField': 'custom field',
    'Spatie\\Permission\\Models\\Role': 'role',
    'Spatie\\Permission\\Models\\Permission': 'permission',
    erp_order: 'order',
  };
  
  // Check exact match first
  if (modelMap[entityType]) return modelMap[entityType];
  
  // Try to extract class name from full namespace
  const parts = entityType.split('\\');
  const className = parts[parts.length - 1];
  
  // Convert PascalCase to readable format
  return className
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .toLowerCase();
}

function getHumanReadableDescription(it: LogItem): string {
  // Use explicit description from metadata if available
  if (it.metadata?.description) return it.metadata.description;
  
  const actorName = activityLogActorLabel(it.actor);
  const action = it.action.toLowerCase();
  const modelName = getHumanReadableModelName(it.entity_type);
  
  // Try to get entity name from various metadata locations
  let entityName = it.metadata?.name;
  if (!entityName && it.metadata?.after?.name) {
    entityName = it.metadata.after.name;
  }
  if (!entityName && it.metadata?.before?.name) {
    entityName = it.metadata.before.name;
  }
  // For users, also check email as fallback
  if (!entityName && it.entity_type?.includes('User')) {
    entityName = it.metadata?.email || it.metadata?.after?.email || it.metadata?.before?.email;
  }
  // Fallback to ID if no name found
  if (!entityName && it.entity_id) {
    entityName = `#${it.entity_id}`;
  }
  
  // User-specific activities
  if (it.entity_type?.includes('User')) {
    if (action.includes('create')) return `${actorName} created a new user account${entityName ? ` (${entityName})` : ''}`;
    if (action.includes('update') || action.includes('edit')) return `${actorName} updated user information for ${entityName || 'a user'}`;
    if (action.includes('delete')) return `${actorName} deleted a user account${entityName ? ` (${entityName})` : ''}`;
    if (action.includes('login')) return `${actorName} logged in`;
    if (action.includes('logout')) return `${actorName} logged out`;
    return `${actorName} performed action "${it.action}" on a user`;
  }
  
  // Role-specific activities
  if (it.entity_type?.includes('Role')) {
    if (action.includes('create')) return `${actorName} created a new role${entityName ? ` "${entityName}"` : ''}`;
    if (action.includes('update') || action.includes('edit')) return `${actorName} updated role "${entityName || 'Unknown'}"`;
    if (action.includes('delete')) return `${actorName} deleted role${entityName ? ` "${entityName}"` : ''}`;
    return `${actorName} ${action} role "${entityName || 'Unknown'}"`;
  }
  
  // Company-specific activities
  if (it.entity_type?.includes('Company')) {
    if (action.includes('create')) return `${actorName} created a new company${entityName ? ` "${entityName}"` : ''}`;
    if (action.includes('update') || action.includes('edit')) return `${actorName} updated company "${entityName || 'Unknown'}"`;
    if (action.includes('delete')) return `${actorName} deleted company${entityName ? ` "${entityName}"` : ''}`;
    return `${actorName} ${action} company "${entityName || 'Unknown'}"`;
  }
  
  // ERP CRM order activities
  if (it.entity_type === 'erp_order' || it.action.startsWith('erp_order.') || it.action.startsWith('order.')) {
    const orderLabel = getActivityLogOrderId(it.metadata ?? undefined) ?? (it.entity_id ? `#${it.entity_id}` : 'order');
    const statusSummary = getActivityLogStatusSummary(it);

    if (it.action === 'erp_order.status_updated') {
      return statusSummary
        ? `${actorName} updated order ${orderLabel}: ${statusSummary}`
        : `${actorName} updated order ${orderLabel} status`;
    }
    if (it.action === 'order.marketplace_pushed') {
      return `${actorName} pushed order ${orderLabel} to Marketplace`;
    }
    if (it.action === 'order.marketplace_summary_row_updated') {
      const sub = it.metadata?.order_id || it.metadata?.serial_number;
      return `${actorName} updated marketplace row on ${orderLabel}${sub ? ` (${sub})` : ''}`;
    }
    if (it.action === 'order.marketplace_summary_row_pushed') {
      const sub = it.metadata?.order_id || it.metadata?.serial_number;
      return `${actorName} pushed marketplace row on ${orderLabel}${sub ? ` (${sub})` : ''}`;
    }
    if (it.action === 'order.marketplace_summary_row_processed') {
      const sub = it.metadata?.order_id || it.metadata?.serial_number;
      return `${actorName} moved marketplace row to Processed on ${orderLabel}${sub ? ` (${sub})` : ''}`;
    }
    if (it.action === 'erp_order.summary_table_locked') {
      return `${actorName} locked the summary table for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.summary_table_unlocked') {
      return `${actorName} unlocked the summary table for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.rough_summary_unlocked') {
      return `${actorName} unlocked the rough weight table for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.rough_summary_completed') {
      return `${actorName} completed rough summary for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.pickup_details_updated') {
      return statusSummary
        ? `${actorName} updated pickup details for order ${orderLabel}: ${statusSummary}`
        : `${actorName} updated pickup details for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.contact_updated') {
      return statusSummary
        ? `${actorName} updated contact details for order ${orderLabel}: ${statusSummary}`
        : `${actorName} updated contact details for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.pickup_photos_updated') {
      const op = String(it.metadata?.operation ?? 'updated');
      return `${actorName} ${op === 'remove' ? 'removed a pickup photo from' : 'added pickup photos to'} order ${orderLabel}`;
    }
    if (it.action === 'erp_order.certificates_updated') {
      const op = String(it.metadata?.operation ?? 'updated');
      return `${actorName} ${op === 'upload' ? 'uploaded certificates to' : 'updated certificates on'} order ${orderLabel}`;
    }
    if (it.action === 'erp_order.rough_summary_updated') {
      return statusSummary
        ? `${actorName} updated rough weight estimate for order ${orderLabel}: ${statusSummary}`
        : `${actorName} updated rough weight estimate for order ${orderLabel}`;
    }
    if (it.action === 'erp_order.summary_table_updated') {
      return statusSummary
        ? `${actorName} updated summary table for order ${orderLabel}: ${statusSummary}`
        : `${actorName} updated summary table for order ${orderLabel}`;
    }

    return `${actorName} updated order ${orderLabel}`;
  }

  // Generic description for other entities
  if (modelName && entityName) {
    return `${actorName} ${action} ${modelName} "${entityName}"`;
  }
  
  if (modelName) {
    return `${actorName} ${action} ${modelName}`;
  }
  
  return `${actorName} performed ${it.action}`;
}

export default function ActivityLogsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState<LogItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);

  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [actionOptions, setActionOptions] = useState<string[]>([]);
  const [selectedLog, setSelectedLog] = useState<LogItem | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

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

  const loadActionOptions = async () => {
    try {
      const json = await fetchJson('/api/v1/admin/activity-logs/actions');
      const fromApi = Array.isArray(json?.data) ? json.data.map((row: unknown) => String(row)) : [];
      setActionOptions(mergeActivityLogActionOptions(fromApi));
    } catch {
      setActionOptions([]);
    }
  };

  const load = async (targetPage = page, targetPageSize = pageSize) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (action.trim()) params.set('action', action.trim());
      if (userId) params.set('user_id', userId);
      if (dateFrom.trim()) params.set('date_from', dateFrom.trim());
      if (dateTo.trim()) params.set('date_to', dateTo.trim());
      params.set('page', String(targetPage));
      params.set('per_page', String(targetPageSize));
      const json = await fetchJson(`/api/v1/admin/activity-logs?${params.toString()}`);
      setItems(Array.isArray(json?.data) ? json.data : []);
      setMeta(parsePaginationMeta(json?.meta));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load activity logs.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
    void loadActionOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  useEffect(() => {
    const fromItems = items.map((it) => String(it.action ?? '')).filter(Boolean);
    if (fromItems.length === 0) return;
    setActionOptions((prev) => mergeActivityLogActionOptions(prev, fromItems));
  }, [items]);

  return (
    <div className="space-y-6">
      <PageHeader title="Activity Logs" description="Audit trail of user actions across ERP." />

      {error ? <StatusNotice tone="error" title="Activity logs unavailable">{error}</StatusNotice> : null}

      <Card>
        <div className="border-b border-divider pb-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search order ID, action…"
                className="input-surface h-9 w-full min-w-0 px-3 text-sm sm:col-span-2 xl:col-span-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setPage(1);
                    void load(1, pageSize);
                  }
                }}
              />
              <ThemedSelect
                wrapperClassName="w-full min-w-0"
                className="h-9 text-sm"
                value={action}
                onChange={(e) => setAction(e.target.value)}
              >
                <option value="">All actions</option>
                {actionOptions.map((a) => (
                  <option key={a} value={a}>
                    {formatActivityLogAction(a)}
                  </option>
                ))}
              </ThemedSelect>
              <ThemedSelect
                wrapperClassName="w-full min-w-0"
                className="h-9 text-sm"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
              >
                <option value="">All users</option>
                {users.map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </ThemedSelect>
              <input
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                type="date"
                aria-label="Date from"
                className="input-surface h-9 w-full min-w-0 px-3 text-sm"
              />
              <input
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                type="date"
                aria-label="Date to"
                className="input-surface h-9 w-full min-w-0 px-3 text-sm"
              />
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                className="btn-secondary h-9 px-3 text-xs"
                onClick={() => {
                  setQ('');
                  setAction('');
                  setUserId('');
                  setDateFrom('');
                  setDateTo('');
                  setPage(1);
                  void load(1, pageSize);
                }}
                disabled={loading}
              >
                Reset
              </button>
              <button
                type="button"
                className="btn-primary h-9 px-3 text-xs"
                onClick={() => {
                  setPage(1);
                  void load(1, pageSize);
                }}
                disabled={loading}
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {loading ? (
            <PageLoader />
          ) : items.length ? (
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 sm:overflow-visible">
              <div className="min-w-[900px] sm:min-w-0 overflow-hidden rounded-xl border border-divider bg-card sm:w-full">
                <table className="w-full text-sm">
                  <thead className="bg-subtle/40">
                    <tr>
                      <th className="px-3 sm:px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">User</th>
                      <th className="px-3 sm:px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Order ID</th>
                      <th className="px-3 sm:px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Action</th>
                      <th className="px-3 sm:px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Description</th>
                      <th className="px-3 sm:px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-muted">Date & Time</th>
                      <th className="px-3 sm:px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-muted">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => {
                      const description = getHumanReadableDescription(it);
                      const orderId = getActivityLogOrderId(it.metadata ?? undefined);
                      return (
                        <tr key={it.id} className="border-t border-divider/60 hover:bg-subtle/20 transition-colors">
                          <td className="px-3 sm:px-4 py-3">
                            <div className="font-semibold text-fg">{activityLogActorLabel(it.actor)}</div>
                          </td>
                          <td className="px-3 sm:px-4 py-3 text-fg font-medium text-xs sm:text-sm whitespace-nowrap">
                            {orderId ?? '—'}
                          </td>
                          <td className="px-3 sm:px-4 py-3">
                            <span className={cn(
                              'erp-ledger-label inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold',
                              getActionTone(it.action) === 'emerald' && 'bg-emerald/10 text-emerald border-emerald/20',
                              getActionTone(it.action) === 'cyan' && 'bg-cyan/10 text-cyan border-cyan/20',
                              getActionTone(it.action) === 'rose' && 'bg-rose/10 text-rose border-rose/20',
                              getActionTone(it.action) === 'amber' && 'bg-amber/10 text-amber border-amber/20',
                              getActionTone(it.action) === 'neutral' && 'bg-subtle text-muted border-divider'
                            )}>
                              <span className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                getActionTone(it.action) === 'emerald' && 'bg-emerald',
                                getActionTone(it.action) === 'cyan' && 'bg-cyan',
                                getActionTone(it.action) === 'rose' && 'bg-rose',
                                getActionTone(it.action) === 'amber' && 'bg-amber',
                                getActionTone(it.action) === 'neutral' && 'bg-muted'
                              )} />
                              {formatActivityLogAction(it.action)}
                            </span>
                          </td>
                          <td className="px-3 sm:px-4 py-3 text-fg max-w-[200px] sm:max-w-md">
                            <div className="line-clamp-2 text-xs sm:text-sm">{description}</div>
                          </td>
                          <td className="px-3 sm:px-4 py-3">
                            <div className="font-medium text-fg text-xs sm:text-sm">{fmtDate(it.created_at)}</div>
                            <div className="text-[11px] sm:text-xs text-muted">{fmtTime(it.created_at)}</div>
                          </td>
                          <td className="px-3 sm:px-4 py-3 text-right">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-white hover:bg-accent/90 transition-colors"
                              onClick={() => setSelectedLog(it)}
                            >
                              <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              <span className="hidden sm:inline">View</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Empty label="No activity yet." />
          )}
        </div>
        <PaginationBar
          page={meta?.current_page ?? page}
          pageSize={meta?.per_page ?? pageSize}
          totalItems={meta?.total ?? 0}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          disabled={loading}
        />
      </Card>

      {selectedLog && (
        <ActivityDetailModal
          log={selectedLog}
          onClose={() => setSelectedLog(null)}
          expandedSections={expandedSections}
          setExpandedSections={setExpandedSections}
        />
      )}
    </div>
  );
}

function renderActivityLogChangeBody(change: ActivityLogChange) {
  if (change.display === 'summary_device_rows') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-rose/25 bg-rose/[0.03] p-4">
          <div className="flex items-center gap-1.5 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-rose" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose">Before</span>
          </div>
          <SummaryDeviceRowsDiffPanel
            side="before"
            rows={change.old_value}
            changedCells={change.changed_cells ?? []}
          />
        </div>
        <div className="rounded-xl border border-emerald/25 bg-emerald/[0.03] p-4">
          <div className="flex items-center gap-1.5 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald">After</span>
          </div>
          <SummaryDeviceRowsDiffPanel
            side="after"
            rows={change.new_value}
            changedCells={change.changed_cells ?? []}
          />
        </div>
      </div>
    );
  }

  if (change.display === 'summary_simple_rows') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-rose/25 bg-rose/[0.03] p-4">
          <div className="flex items-center gap-1.5 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-rose" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose">Before</span>
          </div>
          <SummarySimpleRowsDiffPanel
            side="before"
            rows={change.old_value}
            changedCells={change.changed_cells ?? []}
          />
        </div>
        <div className="rounded-xl border border-emerald/25 bg-emerald/[0.03] p-4">
          <div className="flex items-center gap-1.5 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald">After</span>
          </div>
          <SummarySimpleRowsDiffPanel
            side="after"
            rows={change.new_value}
            changedCells={change.changed_cells ?? []}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-xl border border-rose/25 bg-rose/[0.03] p-4">
        <div className="flex items-center gap-1.5 mb-2">
          <span className="h-1.5 w-1.5 rounded-full bg-rose" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-rose">Before</span>
        </div>
        <div className="text-sm text-fg break-words font-medium">
          <ActivityLogValueDisplay fieldKey={change.field} value={change.old_value} />
        </div>
      </div>
      <div className="rounded-xl border border-emerald/25 bg-emerald/[0.03] p-4">
        <div className="flex items-center gap-1.5 mb-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald">After</span>
        </div>
        <div className="text-sm text-fg break-words font-medium">
          <ActivityLogValueDisplay fieldKey={change.field} value={change.new_value} />
        </div>
      </div>
    </div>
  );
}

function ActivityDetailModal({
  log,
  onClose,
  expandedSections,
  setExpandedSections,
}: {
  log: LogItem;
  onClose: () => void;
  expandedSections: Set<string>;
  setExpandedSections: React.Dispatch<React.SetStateAction<Set<string>>>;
}) {
  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  const changes = getActivityLogChanges(log);
  const contextItems = getActivityLogContextItems(log.metadata ?? undefined);
  const orderId = getActivityLogOrderId(log.metadata ?? undefined);
  const roughSummaryItem = contextItems.find((item) => item.type === 'rough_summary');
  const otherContextItems = contextItems.filter((item) => item.type !== 'rough_summary');
  const relatedActivities = log.metadata?.related_activities || [];

  return (
    <ModalFrame onBackdropClick={onClose} panelClassName="max-w-3xl p-0 max-h-[90vh] overflow-y-auto">
      <div className="border-b border-divider px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-fg">Activity Details</h3>
            <p className="mt-1 text-sm text-muted">
              {getHumanReadableDescription(log)}
            </p>
          </div>
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <div className="px-6 py-5 space-y-5">
        {/* Summary Info */}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted">By:</span>
            <span className="font-medium text-fg">{activityLogActorLabel(log.actor)}</span>
            {log.actor?.email &&
            activityLogActorLabel(log.actor) !== log.actor.email ? (
              <span className="text-muted">({log.actor.email})</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted">When:</span>
            <span className="font-medium text-fg">{fmtDateTime(log.created_at)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted">Action:</span>
            <span className={cn(
              'erp-ledger-label inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold',
              getActionTone(log.action) === 'emerald' && 'bg-emerald/10 text-emerald border-emerald/20',
              getActionTone(log.action) === 'cyan' && 'bg-cyan/10 text-cyan border-cyan/20',
              getActionTone(log.action) === 'rose' && 'bg-rose/10 text-rose border-rose/20',
              getActionTone(log.action) === 'amber' && 'bg-amber/10 text-amber border-amber/20',
              getActionTone(log.action) === 'neutral' && 'bg-subtle text-muted border-divider'
            )}>
              <span className={cn(
                'h-1.5 w-1.5 rounded-full',
                getActionTone(log.action) === 'emerald' && 'bg-emerald',
                getActionTone(log.action) === 'cyan' && 'bg-cyan',
                getActionTone(log.action) === 'rose' && 'bg-rose',
                getActionTone(log.action) === 'amber' && 'bg-amber',
                getActionTone(log.action) === 'neutral' && 'bg-muted'
              )} />
              {formatActivityLogAction(log.action)}
            </span>
          </div>
        </div>

        {/* Entity Information - Context-aware display */}
        {log.entity_type && (
          <div className="rounded-2xl border border-divider bg-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <span className="h-2 w-2 rounded-full bg-accent" />
              <h4 className="font-display text-base font-semibold text-fg">
                {(() => {
                  const entityName = log.metadata?.name || log.metadata?.after?.name || log.metadata?.before?.name;
                  const modelType = getHumanReadableModelName(log.entity_type);
                  if (log.entity_type?.includes('Company')) {
                    return entityName || 'Company Details';
                  }
                  if (log.entity_type === 'erp_order' || log.entity_type?.includes('Order')) {
                    if (orderId) return `Order ${orderId}`;
                    return entityName ? `Order: ${entityName}` : `Order #${log.entity_id || 'Unknown'}`;
                  }
                  return entityName || `${modelType.charAt(0).toUpperCase() + modelType.slice(1)} Details`;
                })()}
              </h4>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {/* Primary Name/Identifier */}
              <div className="sm:col-span-2 lg:col-span-1">
                <span className="text-muted text-xs">Name</span>
                <div className="font-semibold text-fg text-base">
                  {log.metadata?.name || log.metadata?.after?.name || log.metadata?.before?.name || '—'}
                </div>
              </div>
              
              {/* Context-specific secondary info */}
              {log.metadata?.email && (
                <div>
                  <span className="text-muted text-xs">Email</span>
                  <div className="font-medium text-fg">{log.metadata.email}</div>
                </div>
              )}
              
              {/* Company-specific info */}
              {(log.metadata?.primary_email || log.metadata?.after?.primary_email) && (
                <div>
                  <span className="text-muted text-xs">Primary Email</span>
                  <div className="font-medium text-fg">
                    {log.metadata?.primary_email || log.metadata?.after?.primary_email}
                  </div>
                </div>
              )}
              
              {(log.metadata?.primary_phone || log.metadata?.after?.primary_phone) && (
                <div>
                  <span className="text-muted text-xs">Primary Phone</span>
                  <div className="font-medium text-fg">
                    {log.metadata?.primary_phone || log.metadata?.after?.primary_phone}
                  </div>
                </div>
              )}
              
              {(log.metadata?.primary_contact_name || log.metadata?.after?.primary_contact_name) && (
                <div>
                  <span className="text-muted text-xs">Contact Person</span>
                  <div className="font-medium text-fg">
                    {log.metadata?.primary_contact_name || log.metadata?.after?.primary_contact_name}
                  </div>
                </div>
              )}
              
              {/* Role info */}
              {(log.metadata?.role || log.metadata?.after?.roles?.[0]) && (
                <div>
                  <span className="text-muted text-xs">Role</span>
                  <div className="font-medium text-fg">
                    {log.metadata?.role || log.metadata?.after?.roles?.[0] || log.metadata?.after?.roles}
                  </div>
                </div>
              )}
              
              {orderId && (
                <div>
                  <span className="text-muted text-xs">Order ID</span>
                  <div className="font-semibold text-fg">{orderId}</div>
                </div>
              )}

              {log.entity_id && !orderId && (
                <div>
                  <span className="text-muted text-xs">Reference ID</span>
                  <div className="font-medium text-fg text-muted">#{log.entity_id}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main Changes */}
        {changes.length > 0 && (
          <div className="space-y-4">
            <h4 className="font-display text-base font-semibold text-fg flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Changes Made ({changes.length})
            </h4>
            {changes.map((change, idx) => (
              <div key={idx} className="rounded-2xl border border-divider bg-card p-5">
                <div className="flex items-center gap-2 mb-4">
                  <h5 className="font-display text-base font-semibold text-fg">{formatActivityLogFieldName(change.field)}</h5>
                </div>
                {renderActivityLogChangeBody(change)}
              </div>
            ))}
          </div>
        )}

        {roughSummaryItem && (
          <div className="space-y-3">
            <h4 className="font-display text-base font-semibold text-fg flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent" />
              {roughSummaryItem.label}
            </h4>
            <div className="rounded-2xl border border-divider bg-card p-5">
              <ActivityLogValueDisplay fieldKey="rough_summary" value={roughSummaryItem.value} />
            </div>
          </div>
        )}

        {otherContextItems.length > 0 && (
          <div className="space-y-3">
            <h4 className="font-display text-base font-semibold text-fg flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Additional details
            </h4>
            <div className="rounded-2xl border border-divider bg-card p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                {otherContextItems.map((item) => (
                  <div key={item.label}>
                    <span className="text-muted text-xs">{item.label}</span>
                    <div className="mt-1 font-medium text-fg break-words">
                      {item.type === 'text' ? (
                        item.value
                      ) : (
                        <ActivityLogValueDisplay fieldKey="locked_by" value={item.value} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Related Activities */}
        {relatedActivities.length > 0 && (
          <div className="space-y-3">
            <h4 className="font-display text-lg font-semibold text-fg">Related Activities</h4>
            {relatedActivities.map((section, idx) => {
              const isExpanded = expandedSections.has(section.type);
              return (
                <div key={idx} className="rounded-2xl border border-divider bg-subtle/20 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection(section.type)}
                    className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-subtle/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-2 w-2 rounded-full bg-accent" />
                      <span className="font-display text-base font-semibold text-fg">{section.type}</span>
                      <span className="erp-compact-counter h-6 min-w-6 px-2 text-xs">
                        {section.count}
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-muted" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-muted" />
                    )}
                  </button>
                  {isExpanded && (
                    <div className="px-5 pb-4 space-y-3 border-t border-divider/60 pt-3">
                      {section.items.map((item, itemIdx) => (
                        <div key={itemIdx} className="rounded-xl border border-divider bg-card p-4">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-medium text-fg">{item.action}</span>
                            <span className="text-xs text-accent bg-accent/10 px-2 py-1 rounded-md">
                              {fmtDateTime(item.timestamp)}
                            </span>
                          </div>
                          <p className="text-sm text-muted">{item.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <ActivityLogRequestInfo ip={log.ip} userAgent={log.user_agent} />
      </div>
    </ModalFrame>
  );
}
