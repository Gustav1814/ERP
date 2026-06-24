import {
  summaryDeviceRowKey,
  summarySimpleRowKey,
  type SummaryTableChangedCell,
} from '@/src/lib/activityLogDisplay';

type SummaryAuditRow = Record<string, unknown>;

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function isSummaryRow(value: unknown): value is SummaryAuditRow {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function cellHighlightClass(
  rowKey: string,
  field: string,
  side: 'before' | 'after',
  changedCells: SummaryTableChangedCell[],
): string | false {
  const match = changedCells.find((cell) => cell.row_key === rowKey && cell.field === field);
  if (!match) return false;
  if (match.side === 'both') {
    return side === 'before' ? 'bg-rose/15' : 'bg-emerald/15';
  }
  if (match.side === side) {
    return side === 'before' ? 'bg-rose/15' : 'bg-emerald/15';
  }
  return false;
}

type DeviceDiffPanelProps = {
  rows: unknown;
  changedCells: SummaryTableChangedCell[];
  side: 'before' | 'after';
};

export function SummaryDeviceRowsDiffPanel({ rows, changedCells, side }: DeviceDiffPanelProps) {
  const tableRows = Array.isArray(rows) ? rows.filter(isSummaryRow) : [];

  if (!tableRows.length) {
    return <p className="text-sm text-muted italic">No per-unit summary rows.</p>;
  }

  const columns = [
    { field: 'order_id', label: 'Order #' },
    { field: 'device_type', label: 'Device type' },
    { field: 'serial_number', label: 'Serial #' },
  ] as const;

  return (
    <div className="max-h-64 overflow-auto rounded-xl border border-divider">
      <table className="w-full min-w-[320px] text-sm">
        <thead className="sticky top-0 z-10 bg-subtle/95 text-left backdrop-blur-sm">
          <tr>
            {columns.map((column) => (
              <th
                key={column.field}
                className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row, index) => {
            const rowKey = summaryDeviceRowKey(row, index);
            return (
              <tr key={`${rowKey}-${index}`} className="border-t border-divider/60">
                {columns.map((column) => (
                  <td
                    key={column.field}
                    className={cn(
                      'px-3 py-2.5 text-fg',
                      column.field === 'order_id' && 'font-mono',
                      column.field === 'device_type' && 'font-medium',
                      cellHighlightClass(rowKey, column.field, side, changedCells),
                    )}
                  >
                    {formatCell(row[column.field])}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type SimpleDiffPanelProps = {
  rows: unknown;
  changedCells: SummaryTableChangedCell[];
  side: 'before' | 'after';
};

export function SummarySimpleRowsDiffPanel({ rows, changedCells, side }: SimpleDiffPanelProps) {
  const tableRows = Array.isArray(rows) ? rows.filter(isSummaryRow) : [];

  if (!tableRows.length) {
    return <p className="text-sm text-muted italic">No short-summary rows.</p>;
  }

  const columns = [
    { field: 'order_number', label: 'Order #' },
    { field: 'device_type', label: 'Device type' },
    { field: 'count', label: 'Count' },
    { field: 'weight_lbs', label: 'Weight (lbs)' },
  ] as const;

  return (
    <div className="max-h-64 overflow-auto rounded-xl border border-divider">
      <table className="w-full min-w-[360px] text-sm">
        <thead className="sticky top-0 z-10 bg-subtle/95 text-left backdrop-blur-sm">
          <tr>
            {columns.map((column) => (
              <th
                key={column.field}
                className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row, index) => {
            const rowKey = summarySimpleRowKey(row, index);
            return (
              <tr key={`${rowKey}-${index}`} className="border-t border-divider/60">
                {columns.map((column) => (
                  <td
                    key={column.field}
                    className={cn(
                      'px-3 py-2.5 text-fg',
                      column.field === 'order_number' && 'font-mono',
                      column.field === 'device_type' && 'font-medium',
                      cellHighlightClass(rowKey, column.field, side, changedCells),
                    )}
                  >
                    {formatCell(row[column.field])}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
