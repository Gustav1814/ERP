import { Package } from 'lucide-react';
import type { MarketplacePushConfirmRow } from '@/src/lib/confirmAction';

function displayCell(value: string): string {
  const trimmed = value.trim();
  return trimmed || '—';
}

export function MarketplacePushConfirmContent({ rows }: { rows: MarketplacePushConfirmRow[] }) {
  const countLabel = rows.length === 1 ? '1 device selected' : `${rows.length} devices selected`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="erp-marketplace-push-confirm-note shrink-0 rounded-2xl px-4 py-3.5 text-sm leading-relaxed">
        <p className="font-semibold text-primary">These devices will be pushed to Marketplace.</p>
        <p className="mt-1.5 text-secondary">
          No further edits or changes can be made to them on this table after you continue.
        </p>
      </div>

      <div className="erp-marketplace-push-confirm-list min-h-0 overflow-hidden rounded-2xl bg-bg-card">
        <div className="erp-marketplace-push-confirm-list__top sticky top-0 z-[2] flex items-center justify-between gap-3 px-4 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <span className="erp-marketplace-push-confirm-list__icon flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-accent">
              <Package className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span>{countLabel}</span>
          </div>
          <span className="erp-marketplace-push-confirm-list__hint erp-ledger-label hidden px-2.5 py-1 text-[11px] font-semibold text-muted sm:inline-flex">
            Scroll to review
          </span>
        </div>
        <div
          className="h-[min(34vh,300px)] min-h-[220px] overflow-auto overscroll-contain"
          tabIndex={0}
          role="region"
          aria-label="Devices to push"
        >
          <table className="w-full min-w-[420px] text-sm">
            <thead className="erp-marketplace-push-confirm-list__head sticky top-0 z-[1] backdrop-blur-sm">
              <tr className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Order ID</th>
                <th className="px-4 py-3 font-semibold">Serial</th>
              </tr>
            </thead>
            <tbody className="erp-marketplace-push-confirm-list__body">
              {rows.map((row, index) => (
                <tr
                  key={row.key}
                  className={index % 2 === 0 ? 'erp-marketplace-push-confirm-list__row-alt' : undefined}
                >
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-primary">
                    {displayCell(row.deviceType)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-secondary">
                    {displayCell(row.orderId)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-secondary">
                    {displayCell(row.serialNumber)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
