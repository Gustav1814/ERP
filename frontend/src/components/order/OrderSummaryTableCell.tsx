import { orderSummaryPreviewText } from '@/src/lib/orderSummaryTablePreview';

export function OrderSummaryTableCell({
  crmPayload,
}: {
  crmPayload: Record<string, unknown> | null | undefined;
}) {
  const { lines, moreCount, fullText } = orderSummaryPreviewText(crmPayload);

  if (lines.length === 0) {
    return <span className="text-[12px] text-muted">—</span>;
  }

  return (
    <div className="min-w-0 space-y-0.5" title={fullText}>
      {lines.map((line, index) => (
        <p key={`${index}-${line}`} className="truncate text-[12px] leading-snug text-fg">
          {line}
        </p>
      ))}
      {moreCount > 0 ? (
        <p className="text-[11px] font-medium text-muted">+{moreCount} more</p>
      ) : null}
    </div>
  );
}
