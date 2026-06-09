import {
  formatRoughSummaryLockedLabel,
  parseRoughSummaryAudit,
  storedRoughSummaryPayload,
  type RoughSummaryLinePayload,
} from '@/src/lib/roughSummaryAudit';
import { formatServicesSelectionUpdatedAt } from '@/src/lib/servicesSelectionAudit';
import { formatErpOrderStatus, ERP_ORDER_STATUSES } from '@/src/lib/erpOrderStatus';

const ERP_STATUS_SET = new Set<string>(ERP_ORDER_STATUSES);

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}

function isRoughSummaryShape(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Array.isArray((value as Record<string, unknown>).lines);
}

function isUserShape(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return ('email' in row || 'name' in row) && 'id' in row;
}

function resolveUserLabel(user: Record<string, unknown>): string {
  const name = String(user.name ?? '').trim();
  const email = String(user.email ?? '').trim();
  if (email && (!name || name === email)) return email;
  if (name && email) return `${name} (${email})`;
  return name || email || '—';
}

function formatWeightMode(mode: string): string {
  return mode === 'manual' ? 'Manual entry' : 'From settings';
}

function RoughSummaryTable({ lines }: { lines: RoughSummaryLinePayload[] }) {
  if (!lines.length) {
    return <p className="text-sm text-muted italic">No line items recorded.</p>;
  }

  const totalCount = lines.reduce((sum, line) => {
    const match = line.count.match(/^(\d+)/);
    return sum + (match ? Number.parseInt(match[1], 10) : 0);
  }, 0);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-divider">
        <table className="w-full text-sm">
          <thead className="bg-subtle/50 text-left">
            <tr>
              <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Device type</th>
              <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted w-20">Qty</th>
              <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted w-28">Weight (lbs)</th>
              <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Weight source</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => (
              <tr key={`${line.device_type}-${idx}`} className="border-t border-divider/60">
                <td className="px-3 py-2.5 font-medium text-fg">{line.device_type || '—'}</td>
                <td className="px-3 py-2.5 text-fg">{line.count || '—'}</td>
                <td className="px-3 py-2.5 text-fg">
                  {line.weight_mode === 'manual' && line.weight_lbs ? line.weight_lbs : '—'}
                </td>
                <td className="px-3 py-2.5 text-muted">{formatWeightMode(line.weight_mode)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-divider bg-subtle/30">
            <tr>
              <td className="px-3 py-2 text-xs font-semibold text-muted">Total units</td>
              <td className="px-3 py-2 text-xs font-semibold text-fg" colSpan={3}>
                {totalCount}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

type SummaryAuditRow = Record<string, unknown>;

function isSummaryTableAuditShape(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Array.isArray(row.simple_rows) || Array.isArray(row.device_rows);
}

function isSummaryRowRecord(value: unknown): value is SummaryAuditRow {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function SummarySimpleRowsTable({ rows }: { rows: SummaryAuditRow[] }) {
  if (!rows.length) {
    return <p className="text-sm text-muted italic">No short-summary rows.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-subtle/50 text-left">
          <tr>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Order #</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Device type</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted w-20">Count</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted w-28">Weight (lbs)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={`${String(row.order_number ?? '')}-${idx}`} className="border-t border-divider/60">
              <td className="px-3 py-2.5 font-mono text-fg">{String(row.order_number ?? '—')}</td>
              <td className="px-3 py-2.5 font-medium text-fg">{String(row.device_type ?? '—')}</td>
              <td className="px-3 py-2.5 tabular-nums text-fg">{String(row.count ?? '—')}</td>
              <td className="px-3 py-2.5 tabular-nums text-fg">{String(row.weight_lbs ?? '—')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SummaryDeviceRowsTable({ rows }: { rows: SummaryAuditRow[] }) {
  if (!rows.length) {
    return <p className="text-sm text-muted italic">No per-unit summary rows.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-subtle/50 text-left">
          <tr>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Order #</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Device type</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Serial #</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Location</th>
            <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Part #</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={`${String(row.order_id ?? '')}-${idx}`} className="border-t border-divider/60">
              <td className="px-3 py-2.5 font-mono text-fg">{String(row.order_id ?? '—')}</td>
              <td className="px-3 py-2.5 font-medium text-fg">{String(row.device_type ?? '—')}</td>
              <td className="px-3 py-2.5 text-fg">{String(row.serial_number ?? '—')}</td>
              <td className="px-3 py-2.5 text-fg">{String(row.location ?? '—')}</td>
              <td className="px-3 py-2.5 text-fg">{String(row.part_number ?? '—')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SummaryTableAuditBlock({ data }: { data: Record<string, unknown> }) {
  const layout = String(data.summary_layout ?? '').trim();
  const simpleRows = Array.isArray(data.simple_rows)
    ? data.simple_rows.filter(isSummaryRowRecord)
    : [];
  const deviceRows = Array.isArray(data.device_rows)
    ? data.device_rows.filter(isSummaryRowRecord)
    : [];

  return (
    <div className="space-y-4">
      {layout ? (
        <p className="text-sm text-muted">
          <span className="font-semibold text-fg">Layout:</span> {layout === 'simple' ? 'Short summary' : layout === 'detailed' ? 'Full per-unit table' : layout}
        </p>
      ) : null}
      {simpleRows.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Short summary rows</p>
          <SummarySimpleRowsTable rows={simpleRows} />
        </div>
      ) : null}
      {deviceRows.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Per-unit rows</p>
          <SummaryDeviceRowsTable rows={deviceRows} />
        </div>
      ) : null}
      {simpleRows.length === 0 && deviceRows.length === 0 ? (
        <p className="text-sm text-muted italic">No summary rows recorded.</p>
      ) : null}
    </div>
  );
}

function FileNameList({ names }: { names: string[] }) {
  if (!names.length) {
    return <p className="text-sm text-muted italic">No files.</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {names.map((name) => (
        <li key={name} className="font-medium text-fg break-all">
          {name}
        </li>
      ))}
    </ul>
  );
}

function RoughSummaryBlock({ data }: { data: Record<string, unknown> }) {
  const { lines } = storedRoughSummaryPayload({ rough_summary: data });
  const audit = parseRoughSummaryAudit({ rough_summary: data });
  const lockedLabel = formatRoughSummaryLockedLabel(audit);
  const lockedWhen = formatServicesSelectionUpdatedAt(audit.lockedAt);

  return (
    <div className="space-y-3">
      <RoughSummaryTable lines={lines} />
      {(lockedLabel || lockedWhen) && (
        <div className="rounded-lg border border-divider bg-subtle/30 px-3 py-2.5 text-sm">
          {lockedLabel ? <p className="font-medium text-fg">{lockedLabel}</p> : null}
          {lockedWhen && !lockedLabel ? (
            <p className="text-fg">
              <span className="text-muted">Completed on </span>
              {lockedWhen}
            </p>
          ) : null}
          {audit.lockedByName && lockedWhen && lockedLabel ? (
            <p className="mt-1 text-xs text-muted">{lockedWhen}</p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function formatScalar(value: unknown, fieldKey?: string): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const key = (fieldKey ?? '').toLowerCase();
  if (key.includes('status') && typeof value === 'string' && ERP_STATUS_SET.has(value.trim().toLowerCase())) {
    return formatErpOrderStatus(value.trim().toLowerCase() as (typeof ERP_ORDER_STATUSES)[number]);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => formatScalar(entry, fieldKey)).filter(Boolean).join(', ') || '—';
  }
  return String(value);
}

export function ActivityLogValueDisplay({
  value,
  fieldKey,
  className,
}: {
  value: unknown;
  fieldKey?: string;
  className?: string;
}) {
  const resolved = tryParseJson(value);

  if (resolved === null || resolved === undefined || resolved === '') {
    return <span className={cn('text-muted italic', className)}>— Empty —</span>;
  }

  if (isRoughSummaryShape(resolved) || fieldKey === 'rough_summary') {
    return (
      <div className={className}>
        <RoughSummaryBlock data={resolved as Record<string, unknown>} />
      </div>
    );
  }

  if (isSummaryTableAuditShape(resolved)) {
    return (
      <div className={className}>
        <SummaryTableAuditBlock data={resolved as Record<string, unknown>} />
      </div>
    );
  }

  if (fieldKey === 'simple_rows' && Array.isArray(resolved)) {
    return (
      <div className={className}>
        <SummarySimpleRowsTable rows={resolved.filter(isSummaryRowRecord)} />
      </div>
    );
  }

  if (fieldKey === 'device_rows' && Array.isArray(resolved)) {
    return (
      <div className={className}>
        <SummaryDeviceRowsTable rows={resolved.filter(isSummaryRowRecord)} />
      </div>
    );
  }

  if (fieldKey === 'file_names' && Array.isArray(resolved)) {
    return (
      <div className={className}>
        <FileNameList names={resolved.map((entry) => String(entry)).filter(Boolean)} />
      </div>
    );
  }

  if (isUserShape(resolved) || fieldKey === 'locked_by') {
    return <span className={cn('font-medium text-fg', className)}>{resolveUserLabel(resolved as Record<string, unknown>)}</span>;
  }

  if (typeof resolved === 'object') {
    const entries = Object.entries(resolved as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && v !== '',
    );
    if (entries.length === 0) {
      return <span className={cn('text-muted italic', className)}>— Empty —</span>;
    }
    return (
      <dl className={cn('space-y-2 text-sm', className)}>
        {entries.map(([key, entryValue]) => (
          <div key={key}>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {key.replace(/_/g, ' ')}
            </dt>
            <dd className="mt-0.5 font-medium text-fg">
              <ActivityLogValueDisplay value={entryValue} fieldKey={key} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  const text = formatScalar(resolved, fieldKey);
  if (!text) {
    return <span className={cn('text-muted italic', className)}>— Empty —</span>;
  }

  return <span className={cn('font-medium text-fg break-words', className)}>{text}</span>;
}
