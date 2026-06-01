import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import {
  marketplacePkStatusSelectOptions,
  normalizeMarketplacePkStatus,
} from '@/src/lib/marketplacePkStatus';

export function MarketplacePkStatusSelect({
  value,
  onChange,
  allowedNames,
  'aria-label': ariaLabel,
  className,
  compact = false,
}: {
  value: string;
  onChange: (next: string) => void;
  allowedNames: string[];
  'aria-label': string;
  className?: string;
  /** Tighter trigger for inline summary table cells */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const normalized = normalizeMarketplacePkStatus(value, allowedNames);
  const options = marketplacePkStatusSelectOptions(allowedNames, value);
  const displayLabel = normalized || '— Select status —';
  const estimatedHeight = Math.min(360, Math.max(140, options.length * 40 + 12));

  const close = () => {
    setOpen(false);
    setAnchor(null);
  };

  return (
    <div className={cn('relative w-full', className)}>
      <button
        type="button"
        className={cn(
          'erp-marketplace-pk-status-trigger inhouse-status-trigger w-full min-w-0',
          compact && 'erp-marketplace-pk-status-trigger--compact',
        )}
        data-open={open ? 'true' : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={(event) => {
          event.stopPropagation();
          if (open) {
            close();
            return;
          }
          setAnchor(event.currentTarget);
          setOpen(true);
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <span className={cn('min-w-0 truncate text-left', !normalized && 'text-muted')}>
          {displayLabel}
        </span>
        <ChevronDown
          className={cn(
            'inhouse-status-trigger__chevron',
            open && 'inhouse-status-trigger__chevron--open',
          )}
          aria-hidden
        />
      </button>

      <FloatingPortalMenu
        open={open}
        anchor={open ? anchor : null}
        onClose={close}
        minWidth={Math.max(220, anchor?.getBoundingClientRect().width ?? 220)}
        estimatedHeight={estimatedHeight}
        aria-label={ariaLabel}
        className="erp-marketplace-pk-status-menu"
      >
        {options.map((opt) => {
          const optionValue = normalizeMarketplacePkStatus(opt, allowedNames);
          const isSelected = optionValue === normalized;
          const label = opt || '— Select status —';
          return (
            <button
              key={opt || '__empty__'}
              type="button"
              role="option"
              aria-selected={isSelected}
              data-selected={isSelected ? 'true' : undefined}
              className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors"
              onClick={(event) => {
                event.stopPropagation();
                onChange(opt);
                close();
              }}
            >
              <span className={cn(!opt && 'text-muted')}>{label}</span>
              {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
            </button>
          );
        })}
      </FloatingPortalMenu>
    </div>
  );
}
