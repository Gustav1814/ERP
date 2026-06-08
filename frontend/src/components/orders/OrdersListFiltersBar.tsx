import { useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Filter, X } from 'lucide-react';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import { cn } from '@/src/lib/utils';
import { MAX_DATE_ISO, minDateIso } from '@/src/lib/erpOrderDates';
import {
  countActiveOrdersListFilters,
  EMPTY_ORDERS_LIST_FILTERS,
  type OrdersListFilterOption,
  type OrdersListFilterOptions,
  type OrdersListFilters,
  type OrdersListMarketplaceFilter,
} from '@/src/lib/ordersListFilters';
import type { ErpOrderStatus } from '@/src/lib/erpOrderStatus';

type Props = {
  filters: OrdersListFilters;
  options: OrdersListFilterOptions;
  onChange: (next: OrdersListFilters) => void;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
};

function FilterDropdown({
  label,
  badge,
  children,
  disabled,
}: {
  label: string;
  badge?: number;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex min-w-[7.5rem] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors',
          open || (badge ?? 0) > 0
            ? 'border-accent/40 bg-accent/10 text-accent'
            : 'border-divider bg-card text-fg hover:border-accent/30 hover:bg-accent/5',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <span className="truncate">{label}</span>
        <span className="inline-flex items-center gap-1">
          {(badge ?? 0) > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
              {badge}
            </span>
          ) : null}
          <ChevronDown size={14} className={cn('shrink-0 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      <FloatingPortalMenu
        open={open}
        anchor={triggerRef.current}
        estimatedHeight={320}
        minWidth={260}
        className="border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]"
        onClose={() => setOpen(false)}
      >
        {children}
      </FloatingPortalMenu>
    </>
  );
}

function DropdownCheckItem({
  checked,
  onToggle,
  children,
  meta,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
  meta?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors',
        checked ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-subtle',
      )}
    >
      <span className="min-w-0 truncate font-medium">{children}</span>
      <span className="shrink-0 tabular-nums text-[10px] text-muted">{meta}</span>
    </button>
  );
}

function toggleValue<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function MultiSelectDropdown({
  label,
  selected,
  options,
  onChange,
}: {
  label: string;
  selected: string[];
  options: OrdersListFilterOption[];
  onChange: (next: string[]) => void;
}) {
  return (
    <FilterDropdown label={label} badge={selected.length || undefined} disabled={options.length === 0}>
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </div>
      {options.length === 0 ? (
        <p className="px-2.5 py-2 text-xs text-muted">No options</p>
      ) : (
        options.map((option) => (
          <DropdownCheckItem
            key={option.value}
            checked={selected.includes(option.value)}
            onToggle={() => onChange(toggleValue(selected, option.value))}
            meta={String(option.count)}
          >
            {option.label}
          </DropdownCheckItem>
        ))
      )}
    </FilterDropdown>
  );
}

const MARKETPLACE_OPTIONS: Array<{ value: OrdersListMarketplaceFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pushed', label: 'Pushed' },
  { value: 'not_pushed', label: 'Not pushed' },
];

export function OrdersListFiltersToggle({
  activeCount,
  expanded,
  onToggle,
  onClear,
}: {
  activeCount: number;
  expanded: boolean;
  onToggle: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors',
          expanded || activeCount > 0
            ? 'border-accent/40 bg-accent/10 text-accent'
            : 'border-divider bg-card text-fg hover:border-accent/30 hover:bg-accent/5',
        )}
      >
        <Filter size={14} />
        Filters
        {activeCount > 0 ? (
          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
            {activeCount}
          </span>
        ) : null}
      </button>
      {activeCount > 0 ? (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose/30 bg-rose/8 px-3 py-2 text-xs font-medium text-rose transition-colors hover:bg-rose/15"
        >
          <X size={13} />
          Clear
        </button>
      ) : null}
    </div>
  );
}

export function OrdersListFiltersPanel({
  filters,
  options,
  onChange,
}: {
  filters: OrdersListFilters;
  options: OrdersListFilterOptions;
  onChange: (next: OrdersListFilters) => void;
}) {
  return (
    <div className="glass-card overflow-visible rounded-[20px] p-4 md:p-5">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] xl:items-end">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MultiSelectDropdown
            label="Status"
            selected={filters.statuses}
            options={options.statuses}
            onChange={(statuses) =>
              onChange({ ...filters, statuses: statuses as ErpOrderStatus[] })
            }
          />
          <MultiSelectDropdown
            label="Company"
            selected={filters.companies}
            options={options.companies}
            onChange={(companies) => onChange({ ...filters, companies })}
          />
          <MultiSelectDropdown
            label="Services"
            selected={filters.services}
            options={options.services}
            onChange={(services) => onChange({ ...filters, services })}
          />
          <FilterDropdown
            label="Marketplace"
            badge={filters.marketplace === 'all' ? undefined : 1}
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              Marketplace
            </div>
            {MARKETPLACE_OPTIONS.map((option) => (
              <DropdownCheckItem
                key={option.value}
                checked={filters.marketplace === option.value}
                onToggle={() => onChange({ ...filters, marketplace: option.value })}
              >
                {option.label}
              </DropdownCheckItem>
            ))}
          </FilterDropdown>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className="label-mono text-[10px] text-muted">Pickup from</span>
            <MdyDatePicker
              value={filters.pickupFrom}
              onChange={(pickupFrom) => onChange({ ...filters, pickupFrom })}
              minIso={minDateIso()}
              maxIso={filters.pickupTo || MAX_DATE_ISO}
              allowClear
              placeholder="Any date"
              aria-label="Pickup from"
              className="mt-1 w-full"
            />
          </label>
          <label className="block min-w-0">
            <span className="label-mono text-[10px] text-muted">Pickup to</span>
            <MdyDatePicker
              value={filters.pickupTo}
              onChange={(pickupTo) => onChange({ ...filters, pickupTo })}
              minIso={filters.pickupFrom || minDateIso()}
              maxIso={MAX_DATE_ISO}
              allowClear
              placeholder="Any date"
              aria-label="Pickup to"
              className="mt-1 w-full"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

export function OrdersListFiltersBar({ filters, options, onChange, expanded, onExpandedChange }: Props) {
  const activeCount = countActiveOrdersListFilters(filters);
  const showPanel = expanded || activeCount > 0;

  const clearFilters = () => {
    onChange({ ...EMPTY_ORDERS_LIST_FILTERS });
    onExpandedChange(false);
  };

  return (
    <div className="space-y-3">
      <OrdersListFiltersToggle
        activeCount={activeCount}
        expanded={expanded}
        onToggle={() => onExpandedChange(!expanded)}
        onClear={clearFilters}
      />
      {showPanel ? <OrdersListFiltersPanel filters={filters} options={options} onChange={onChange} /> : null}
    </div>
  );
}
