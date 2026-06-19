import React, {
  Children,
  forwardRef,
  isValidElement,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DiaTextReveal } from '@/src/components/ui/dia-text-reveal';
import { MagicCard } from '@/src/components/ui/magic-card';
import { FloatingPortalMenu } from '@/src/components/ui/FloatingPortalMenu';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Info,
} from 'lucide-react';
import { ThemeRingLoader } from '@/src/components/ui/theme-ring-loader';
import {
  getPageRange,
  normalizePageSize,
  PAGE_SIZE_OPTIONS,
  shouldShowPagination,
  type PageSizeOption,
} from '@/src/lib/pagination';

type Tone = 'neutral' | 'accent' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'pink' | 'sky' | 'indigo';
const alignStyles = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const;

const toneStyles: Record<Tone, string> = {
  neutral: 'text-muted',
  accent:  'text-accent',
  emerald: 'text-emerald',
  amber:   'text-amber',
  rose:    'text-rose',
  cyan:    'text-cyan',
  pink:    'text-pink',
  sky:     'text-sky',
  indigo:  'text-indigo',
};

const toneDotStyles: Record<Tone, string> = {
  neutral: 'bg-muted',
  accent:  'bg-accent',
  emerald: 'bg-emerald',
  amber:   'bg-amber',
  rose:    'bg-rose',
  cyan:    'bg-cyan',
  pink:    'bg-pink',
  sky:     'bg-sky',
  indigo:  'bg-indigo',
};

export function Pill({
  children,
  tone = 'neutral',
  className = '',
  nowrap = false,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  /** Keeps label on one line — use for short status/qualify chips. */
  nowrap?: boolean;
  key?: React.Key;
}) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 ${nowrap ? 'whitespace-nowrap' : ''} ${toneStyles[tone]} ${className}`}
    >
      <span className={`h-[6px] w-[6px] shrink-0 rounded-full ${toneDotStyles[tone]}`} />
      <span className="text-[12px] font-medium">{children}</span>
    </span>
  );
}


export function Dot({ tone = 'accent' }: { tone?: Tone }) {
  const color: Record<Tone, string> = {
    neutral: 'bg-muted',
    accent: 'bg-accent',
    emerald: 'bg-emerald',
    amber: 'bg-amber',
    rose: 'bg-rose',
    cyan: 'bg-cyan',
    pink: 'bg-pink',
    sky: 'bg-sky',
    indigo: 'bg-indigo',
  };
  return <span className={`h-1.5 w-1.5 rounded-full shadow-[0_0_4px_currentColor] ${color[tone]}`} />;
}

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div className={`glass-card rounded-[20px] ${padded ? 'p-6 md:p-7' : ''} ${className}`}>
      {children}
    </div>
  );
}

type StatusNoticeTone = 'warning' | 'error' | 'info' | 'success' | 'neutral';

export function StatusNotice({
  tone = 'info',
  title,
  children,
  actions,
  compact = false,
  className = '',
}: {
  tone?: StatusNoticeTone;
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const Icon = {
    warning: AlertTriangle,
    error: CircleAlert,
    info: Info,
    success: CheckCircle2,
    neutral: Info,
  }[tone];

  return (
    <aside
      className={`erp-status-notice erp-status-notice--${tone} ${compact ? 'erp-status-notice--compact' : ''} ${className}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <span className="erp-status-notice__accent" aria-hidden />
      <span className="erp-status-notice__icon" aria-hidden>
        <Icon size={compact ? 15 : 17} strokeWidth={2} />
      </span>
      <div className="erp-status-notice__content">
        {title ? <p className="erp-status-notice__title">{title}</p> : null}
        <div className="erp-status-notice__message">{children}</div>
      </div>
      {actions ? <div className="erp-status-notice__actions">{actions}</div> : null}
    </aside>
  );
}

export function KpiCard({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <MagicCard className={`glass-card rounded-[20px] ${padded ? 'p-6 md:p-7' : ''} ${className}`}>
      {children}
    </MagicCard>
  );
}

/** Full-screen modal: shared blur backdrop + glass panel (single stacking layer). */
export function ModalFrame({
  children,
  onBackdropClick,
  zClass = 'z-50',
  panelClassName = '',
}: {
  children: ReactNode;
  onBackdropClick?: () => void;
  zClass?: string;
  panelClassName?: string;
}) {
  return (
    <div className={`fixed inset-0 ${zClass} isolate flex items-center justify-center p-4`}>
      {onBackdropClick ? (
        <button
          type="button"
          className="modal-backdrop absolute inset-0 cursor-default border-0 p-0"
          aria-label="Close dialog"
          onClick={onBackdropClick}
        />
      ) : (
        <div className="modal-backdrop absolute inset-0" aria-hidden />
      )}
      <MagicCard
        className={`modal-panel animate-modal-in relative z-10 max-h-[min(90vh,48rem)] w-full overflow-y-auto ${panelClassName}`}
        glowOpacity={0}
        gradientFrom="transparent"
        gradientTo="transparent"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </MagicCard>
    </div>
  );
}

/**
 * Modal with backdrop and shell on separate z-layers (for click-outside detection refs).
 * Shell uses `pointer-events-none` so pointer events reach the backdrop; panel re-enables them.
 */
export const ModalFrameSplit = forwardRef<
  HTMLDivElement,
  {
    children: ReactNode;
    backdropZClass: string;
    shellZClass: string;
    panelClassName?: string;
  }
>(function ModalFrameSplit({ children, backdropZClass, shellZClass, panelClassName = '' }, ref) {
  return (
    <>
      <div className={`modal-backdrop fixed inset-0 ${backdropZClass}`} aria-hidden />
      <div
        ref={ref}
        className={`fixed inset-0 ${shellZClass} flex items-center justify-center p-4 pointer-events-none`}
      >
        <MagicCard
          className={`modal-panel animate-modal-in pointer-events-auto relative max-h-[min(90vh,48rem)] w-full overflow-y-auto ${panelClassName}`}
          glowOpacity={0}
          gradientFrom="transparent"
          gradientTo="transparent"
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </MagicCard>
      </div>
    </>
  );
});

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-divider bg-subtle px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" style={{ boxShadow: '0 0 6px var(--accent)' }} />
            {eyebrow}
          </div>
        ) : null}
        <h1 className="font-display text-4xl font-bold tracking-tight leading-none sm:text-5xl">
          <DiaTextReveal
            text={title}
            textColor="var(--fg)"
            colors={['var(--accent)', 'var(--sky)', 'var(--fg)']}
            duration={1.2}
          />
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-[14px] text-muted leading-relaxed">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-3 self-start sm:self-auto">{actions}</div> : null}
    </div>
  );
}

export function KpiTile({
  label,
  value,
  delta,
  tone = 'accent',
  icon,
}: {
  key?: string;
  label: string;
  value: string;
  delta?: string;
  tone?: Tone;
  icon?: ReactNode;
}) {
  const toneBg: Record<Tone, string> = {
    neutral: 'from-muted/15',
    accent: 'from-accent/20',
    emerald: 'from-emerald/20',
    amber: 'from-amber/20',
    rose: 'from-rose/20',
    cyan: 'from-cyan/20',
    pink: 'from-pink/20',
    sky: 'from-sky/20',
    indigo: 'from-indigo/20',
  };
  const toneIcon: Record<Tone, string> = {
    neutral: 'text-muted border-divider',
    accent: 'text-accent border-accent/25',
    emerald: 'text-emerald border-emerald/25',
    amber: 'text-amber border-amber/25',
    rose: 'text-rose border-rose/25',
    cyan: 'text-cyan border-cyan/25',
    pink: 'text-pink border-pink/25',
    sky: 'text-sky border-sky/25',
    indigo: 'text-indigo border-indigo/25',
  };
  const toneGlow: Record<Tone, [string, string]> = {
    neutral: ['var(--divider)',  'var(--muted)'],
    accent:  ['var(--accent)',   'var(--indigo)'],
    emerald: ['var(--emerald)',  'var(--accent)'],
    amber:   ['var(--amber)',    'var(--rose)'],
    rose:    ['var(--rose)',     'var(--amber)'],
    cyan:    ['var(--cyan)',     'var(--sky)'],
    pink:    ['var(--pink)',     'var(--indigo)'],
    sky:     ['var(--sky)',      'var(--cyan)'],
    indigo:  ['var(--indigo)',   'var(--pink)'],
  };
  return (
    <MagicCard
      className="glass-card group rounded-[20px] transition-all duration-300 hover:scale-[1.02]"
      glowFrom={toneGlow[tone][0]}
      glowTo={toneGlow[tone][1]}
      gradientFrom={`${toneGlow[tone][0]}40`}
      gradientTo={`${toneGlow[tone][1]}28`}
      glowOpacity={0.45}
    >
      {/* Accent left bar */}
      <div
        className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full"
        style={{ background: `linear-gradient(180deg, ${toneGlow[tone][0]}, ${toneGlow[tone][1]})`, opacity: 0.7 }}
      />
      <div className="p-6 pl-5">
        <div
          className={`pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-gradient-to-br ${toneBg[tone]} to-transparent blur-2xl opacity-40 transition-opacity duration-500 group-hover:opacity-70`}
        />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted opacity-65">{label}</div>
            <div className="mt-3 font-display text-3xl font-extrabold leading-none text-fg tracking-tight">{value}</div>
            {delta ? (
              <div className="mt-1.5 text-[12px] text-muted font-medium">{delta}</div>
            ) : null}
          </div>
          {icon ? (
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneIcon[tone]}`}
              style={{
                background: `linear-gradient(135deg, color-mix(in srgb, ${toneGlow[tone][0]} 12%, transparent), color-mix(in srgb, ${toneGlow[tone][1]} 8%, transparent))`,
                border: `1px solid color-mix(in srgb, ${toneGlow[tone][0]} 18%, transparent)`,
              }}
            >
              {icon}
            </div>
          ) : null}
        </div>
      </div>
    </MagicCard>
  );
}

export function Th({
  children,
  align = 'left',
  className = '',
}: {
  key?: string;
  children: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  return (
    <th
      className={`text-[11px] font-semibold uppercase tracking-wider text-muted px-5 py-3 ${alignStyles[align]} first:rounded-tl-2xl last:rounded-tr-2xl ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = 'left',
  className = '',
  onMouseDown,
  onClick,
  onDoubleClick,
}: {
  key?: string;
  children: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  onMouseDown?: React.MouseEventHandler<HTMLTableCellElement>;
  onClick?: React.MouseEventHandler<HTMLTableCellElement>;
  onDoubleClick?: React.MouseEventHandler<HTMLTableCellElement>;
}) {
  return (
    <td
      className={`px-5 py-3 text-[13px] text-fg ${alignStyles[align]} ${className}`}
      onMouseDown={onMouseDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {children}
    </td>
  );
}

/**
 * Single-line truncated table cell. Copy modal disabled — row clicks open order detail or status dialogs.
 */
export function TableCellPopover({
  value,
  previewValue,
  emptyLabel = 'none',
  popoverTitle = 'Details',
  className = '',
  hoverClassName = 'hover:bg-subtle/60',
  textClassName = '',
  /** 0 = always offer a popup when non-empty; default 44 = popup only for longer text (keeps short IDs plain). */
  minCharsForPopover = 44,
  /** When true, skip the copy modal so parent row handlers (e.g. status dialog) receive the click. */
  popoverDisabled = true,
}: {
  value: string;
  previewValue?: string;
  emptyLabel?: string;
  popoverTitle?: string;
  className?: string;
  /** Hover styling for the clickable preview button. */
  hoverClassName?: string;
  /** Applied to the one-line preview span (e.g. font size). */
  textClassName?: string;
  minCharsForPopover?: number;
  popoverDisabled?: boolean;
}) {
  const trimmed = (value ?? '').trim();
  const previewText = (previewValue ?? trimmed).trim();
  const isEmpty = trimmed.length === 0;
  const preview = previewText.length === 0 ? emptyLabel : previewText;
  void popoverDisabled;
  void minCharsForPopover;
  void hoverClassName;
  void popoverTitle;

  return (
    <div
      className={`w-full max-w-full ${isEmpty ? 'text-muted' : ''} ${className}`}
      title={!isEmpty ? trimmed : undefined}
    >
      <span
        className={`block truncate text-[14px] font-medium leading-normal ${isEmpty ? 'text-muted' : 'text-fg'} ${textClassName}`}
      >
        {preview}
      </span>
    </div>
  );
}

export function TableShell({
  children,
  className = '',
  tableClassName = '',
  /** When true, table stays within the card width (no horizontal scroll). */
  fitContent = false,
}: {
  children: ReactNode;
  className?: string;
  tableClassName?: string;
  fitContent?: boolean;
}) {
  return (
    <div className={`glass-card overflow-hidden ${className}`}>
      <div className={fitContent ? 'overflow-x-hidden' : 'overflow-x-auto'}>
        <table className={`table-sticky-head w-full border-separate border-spacing-0 ${tableClassName}`}>{children}</table>
      </div>
    </div>
  );
}

export function PageLoader({
  label = 'Loading…',
  className = '',
  layout = 'section',
}: {
  label?: string;
  className?: string;
  layout?: 'section' | 'screen';
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`flex flex-col items-center justify-center gap-3 text-center ${
        layout === 'screen' ? 'min-h-[min(70vh,28rem)]' : 'py-16'
      } ${className}`}
    >
      <ThemeRingLoader className="shrink-0" />
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: PageSizeOption) => void;
  disabled?: boolean;
  pageSizeOptions?: readonly PageSizeOption[];
}) {
  const pageSizeId = useId();

  if (!shouldShowPagination(totalItems, pageSize)) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const { start, end } = getPageRange(safePage, pageSize, totalItems);
  const canGoPrev = safePage > 1;
  const canGoNext = safePage < totalPages;

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-3 border-t border-divider bg-subtle/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-[13px] tabular-nums text-muted">
        {totalItems > 0 ? (
          <>
            Showing <span className="font-medium text-fg">{start}</span>–<span className="font-medium text-fg">{end}</span> of{' '}
            <span className="font-medium text-fg">{totalItems}</span>
          </>
        ) : (
          'No results'
        )}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-3 sm:gap-4">
        <div className="flex shrink-0 items-center gap-2.5 rounded-xl border border-divider bg-subtle/70 px-3 py-1.5 shadow-[inset_0_1px_0_var(--card-shine)]">
          <label
            htmlFor={pageSizeId}
            className="shrink-0 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] text-muted"
          >
            Rows per page
          </label>
          <ThemedSelect
            id={pageSizeId}
            value={pageSize}
            disabled={disabled}
            ghost
            wrapperClassName="w-auto shrink-0"
            onChange={(event) => onPageSizeChange(normalizePageSize(Number(event.target.value)))}
            className="h-9 min-w-[4.75rem] shrink-0 px-1 pr-7 text-sm font-semibold leading-none"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </ThemedSelect>
        </div>
        <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-divider bg-subtle/70 p-1 shadow-[inset_0_1px_0_var(--card-shine)]">
          <button
            type="button"
            aria-label="Previous page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
            disabled={disabled || !canGoPrev}
            onClick={() => onPageChange(safePage - 1)}
          >
            <ChevronLeft size={16} strokeWidth={2.25} aria-hidden />
          </button>
          <span className="min-w-[5.5rem] px-1 text-center text-[12px] font-medium tabular-nums text-muted">
            <span className="text-fg">{safePage}</span>
            <span className="px-1 text-muted/70">/</span>
            {totalPages}
          </span>
          <button
            type="button"
            aria-label="Next page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
            disabled={disabled || !canGoNext}
            onClick={() => onPageChange(safePage + 1)}
          >
            <ChevronRight size={16} strokeWidth={2.25} aria-hidden />
          </button>
        </div>
      </div>
    </nav>
  );
}

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

type ThemedSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
};

function selectOptionLabel(children: ReactNode): string {
  if (children == null || typeof children === 'boolean') return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(selectOptionLabel).join('');
  if (isValidElement(children)) {
    const props = children.props as { children?: ReactNode };
    return selectOptionLabel(props.children);
  }
  return String(children);
}

function parseSelectChildren(children: ReactNode): ThemedSelectOption[] {
  const options: ThemedSelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === 'option') {
      const optionProps = child.props as {
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
      };
      options.push({
        value: String(optionProps.value ?? ''),
        label: selectOptionLabel(optionProps.children ?? optionProps.value ?? ''),
        disabled: !!optionProps.disabled,
      });
      return;
    }

    if (child.type === 'optgroup') {
      const groupProps = child.props as {
        label?: string;
        children?: ReactNode;
        disabled?: boolean;
      };
      Children.forEach(groupProps.children, (optionChild) => {
        if (!isValidElement(optionChild) || optionChild.type !== 'option') return;
        const optionProps = optionChild.props as {
          value?: string | number;
          children?: ReactNode;
          disabled?: boolean;
        };
        options.push({
          value: String(optionProps.value ?? ''),
          label: selectOptionLabel(optionProps.children ?? optionProps.value ?? ''),
          disabled: !!groupProps.disabled || !!optionProps.disabled,
          group: String(groupProps.label ?? ''),
        });
      });
    }
  });
  return options;
}

function sortSelectOptions(options: ThemedSelectOption[]): ThemedSelectOption[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const placeholders = options.filter((option) => option.value === '');
  const rest = options.filter((option) => option.value !== '');

  return [
    ...placeholders,
    ...rest.sort(
      (a, b) =>
        collator.compare(a.group ?? '', b.group ?? '') ||
        collator.compare(a.label, b.label) ||
        collator.compare(a.value, b.value),
    ),
  ];
}

/** Themed dropdown (portal menu) — matches ERP light/dark surfaces, not the OS select list. */
export const ThemedSelect = forwardRef<
  HTMLButtonElement,
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
    children: ReactNode;
    wrapperClassName?: string;
    /** Transparent trigger inside bordered field cells (order detail pickup, etc.). */
    embedded?: boolean;
    /** Borderless trigger inside pagination / compact toolbars. */
    ghost?: boolean;
    placeholder?: string;
  }
>(function ThemedSelect(
  {
    className = '',
    wrapperClassName = '',
    embedded = false,
    ghost = false,
    children,
    value,
    defaultValue,
    onChange,
    disabled,
    id,
    name,
    'aria-label': ariaLabel,
    placeholder = 'Select…',
    ...rest
  },
  ref,
) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const typeaheadRef = useRef('');
  const typeaheadTimerRef = useRef<number | null>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const options = useMemo(() => sortSelectOptions(parseSelectChildren(children)), [children]);
  const controlledValue = value != null ? String(value) : undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(
    () => String(defaultValue ?? options.find((o) => o.value)?.value ?? ''),
  );
  const currentValue = controlledValue ?? uncontrolledValue;
  const selected = options.find((o) => o.value === currentValue);
  const displayLabel = selected?.label ?? (currentValue ? currentValue : placeholder);

  const setValue = (next: string, closeAfterSelect = true) => {
    if (controlledValue === undefined) setUncontrolledValue(next);
    onChange?.({
      target: { value: next, name },
      currentTarget: { value: next, name },
    } as React.ChangeEvent<HTMLSelectElement>);
    if (closeAfterSelect) setOpen(false);
  };

  const selectByPrefix = (prefix: string) => {
    const needle = prefix.trim().toLowerCase();
    if (!needle) return false;
    const searchable = options.filter((option) => !option.disabled && option.value !== '');
    const startIndex = Math.max(0, searchable.findIndex((option) => option.value === currentValue) + 1);
    const ordered = [...searchable.slice(startIndex), ...searchable.slice(0, startIndex)];
    const match = ordered.find((option) => option.label.trim().toLowerCase().startsWith(needle));
    if (!match) return false;
    setValue(match.value, false);
    window.requestAnimationFrame(() => {
      optionRefs.current.get(match.value)?.scrollIntoView({ block: 'nearest' });
    });
    return true;
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!disabled) setOpen(true);
      return;
    }

    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }

    if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey) return;

    typeaheadRef.current += event.key;
    if (typeaheadTimerRef.current !== null) {
      window.clearTimeout(typeaheadTimerRef.current);
    }
    typeaheadTimerRef.current = window.setTimeout(() => {
      typeaheadRef.current = '';
      typeaheadTimerRef.current = null;
    }, 800);

    if (!selectByPrefix(typeaheadRef.current)) {
      typeaheadRef.current = event.key;
      selectByPrefix(typeaheadRef.current);
    }
    event.preventDefault();
  };

  const mergeRef = (node: HTMLButtonElement | null) => {
    triggerRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <div
      className={cn(
        'erp-select-wrap relative',
        embedded && 'erp-select-wrap--embedded',
        wrapperClassName,
      )}
    >
      <button
        {...rest}
        ref={mergeRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-open={open ? 'true' : undefined}
        className={cn(
          'inhouse-status-trigger w-full min-w-0',
          embedded && 'erp-select--embedded min-h-0 h-auto border-0 bg-transparent px-0 shadow-none',
          ghost && 'erp-select--ghost min-h-9 border-0 bg-transparent shadow-none',
          !embedded && !ghost && 'input-surface erp-select h-9 text-xs font-medium',
          !selected && currentValue === '' && 'text-muted',
          className,
        )}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="min-w-0 truncate text-left">{displayLabel}</span>
        <ChevronDown
          className={cn('inhouse-status-trigger__chevron', open && 'inhouse-status-trigger__chevron--open')}
          aria-hidden
        />
      </button>

      {name ? <input type="hidden" name={name} value={currentValue} readOnly /> : null}

      <FloatingPortalMenu
        open={open}
        anchor={triggerRef.current}
        estimatedHeight={Math.min(320, options.length * 44 + 16)}
        minWidth={triggerRef.current?.offsetWidth ?? 160}
        aria-label={ariaLabel ?? 'Select option'}
        onClose={() => setOpen(false)}
      >
        {options.map((option, index) => {
          const isSelected = option.value === currentValue;
          const previous = options[index - 1];
          const showGroup = option.group && previous?.group !== option.group;
          return (
            <React.Fragment key={`${option.group ?? ''}-${option.value}-${option.label}`}>
              {showGroup ? (
                <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  {option.group}
                </div>
              ) : null}
              <button
                ref={(node) => {
                  if (node) optionRefs.current.set(option.value, node);
                  else optionRefs.current.delete(option.value);
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? 'true' : undefined}
                disabled={option.disabled}
                className="inhouse-status-option flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                onClick={() => {
                  if (!option.disabled) setValue(option.value);
                }}
              >
                <span className="min-w-0 truncate">{option.label}</span>
                {isSelected ? <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden /> : null}
              </button>
            </React.Fragment>
          );
        })}
      </FloatingPortalMenu>
    </div>
  );
});

export function Empty({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-divider px-6 py-16 text-center">
      <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-subtle">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-muted">
          <path d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <span className="text-[13px] text-muted opacity-70">{label}</span>
    </div>
  );
}

export { ThemeRingLoader } from './ui/theme-ring-loader';
