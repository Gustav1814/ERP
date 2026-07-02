import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { computeFloatingMenuRect } from '@/src/lib/floatingMenuPosition';
import { FLOATING_MENU_Z_INDEX } from '@/src/components/ui/FloatingPortalMenu';
import { ThemedSelect } from '@/src/components/ui';
import {
  dateToIsoLocal,
  formatIsoAsMdy,
  isIsoDate,
  isIsoWithinBounds,
  isoToLocalDate,
  MAX_DATE_ISO,
  minDateIso,
  minYear,
  todayIsoLocal,
} from '@/src/lib/erpOrderDates';

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const CALENDAR_ESTIMATED_HEIGHT = 380;

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, month) => ({
  value: month,
  label: new Date(2000, month, 1).toLocaleDateString('en-US', { month: 'long' }),
}));

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

function buildMonthGrid(month: Date): Date[] {
  const first = startOfMonth(month);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  const cells: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    cells.push(day);
  }
  return cells;
}

function monthHasSelectableDay(
  year: number,
  monthIndex: number,
  minIso?: string,
  maxIso?: string,
): boolean {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = dateToIsoLocal(new Date(year, monthIndex, day));
    if (isIsoWithinBounds(iso, minIso, maxIso)) return true;
  }
  return false;
}

function yearOptions(minDate: Date | null, maxDate: Date | null): number[] {
  const floorYear = Math.max(minDate?.getFullYear() ?? minYear(), minYear());
  const maxYear = maxDate?.getFullYear() ?? 2100;
  const years: number[] = [];
  for (let year = floorYear; year <= maxYear; year += 1) {
    years.push(year);
  }
  return years;
}

export function MdyDatePicker({
  value,
  onChange,
  minIso = minDateIso(),
  maxIso = MAX_DATE_ISO,
  disabled = false,
  allowClear = true,
  placeholder = 'Select date',
  size = 'default',
  className,
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (iso: string) => void;
  minIso?: string;
  maxIso?: string;
  disabled?: boolean;
  allowClear?: boolean;
  placeholder?: string;
  size?: 'default' | 'compact';
  className?: string;
  'aria-label'?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<ReturnType<typeof computeFloatingMenuRect> | null>(null);

  const effectiveMinIso = useMemo(() => {
    const floor = minDateIso();
    if (!minIso || !isIsoDate(minIso)) return floor;
    return minIso > floor ? minIso : floor;
  }, [minIso]);

  const selectedDate = useMemo(() => (value && isIsoDate(value) ? isoToLocalDate(value) : null), [value]);

  /* Month shown when nothing is selected: prefer today, else the nearest bound. */
  const defaultViewMonth = useMemo(() => {
    const today = new Date();
    if (isIsoWithinBounds(dateToIsoLocal(today), effectiveMinIso, maxIso)) {
      return startOfMonth(today);
    }
    return startOfMonth(isoToLocalDate(effectiveMinIso) ?? today);
  }, [effectiveMinIso, maxIso]);

  const [viewMonth, setViewMonth] = useState<Date>(() => selectedDate ?? defaultViewMonth);

  useEffect(() => {
    if (!open) return;
    setViewMonth(selectedDate ? startOfMonth(selectedDate) : defaultViewMonth);
  }, [open, selectedDate, defaultViewMonth]);

  useEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuStyle(
        computeFloatingMenuRect(rect, {
          estimatedHeight: CALENDAR_ESTIMATED_HEIGHT,
          minWidth: 300,
        }),
      );
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && triggerRef.current?.contains(target)) return;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      if (target instanceof HTMLElement && target.closest('.mdy-datepicker-select')) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && menuRef.current?.contains(active) && active.tagName === 'SELECT') {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    updatePosition();
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  const minDate = isoToLocalDate(effectiveMinIso);
  const maxDate = isoToLocalDate(maxIso);
  const viewYear = viewMonth.getFullYear();
  const viewMonthIndex = viewMonth.getMonth();
  const monthStart = startOfMonth(viewMonth);
  const canPrevMonth = !minDate || addMonths(monthStart, -1) >= startOfMonth(minDate);
  const canNextMonth = !maxDate || addMonths(monthStart, 1) <= startOfMonth(maxDate);

  const years = useMemo(() => yearOptions(minDate, maxDate), [minDate, maxDate]);

  const cells = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);
  const displayValue = value ? formatIsoAsMdy(value) : '';

  const pickDay = (day: Date) => {
    const iso = dateToIsoLocal(day);
    if (!isIsoWithinBounds(iso, effectiveMinIso, maxIso)) return;
    onChange(iso);
    setOpen(false);
  };

  const setViewYear = (year: number) => {
    setViewMonth((current) => {
      let next = new Date(year, current.getMonth(), 1);
      if (!monthHasSelectableDay(year, next.getMonth(), effectiveMinIso, maxIso)) {
        for (let month = 0; month < 12; month += 1) {
          if (monthHasSelectableDay(year, month, effectiveMinIso, maxIso)) {
            next = new Date(year, month, 1);
            break;
          }
        }
      }
      return next;
    });
  };

  const setViewMonthIndex = (monthIndex: number) => {
    setViewMonth(new Date(viewYear, monthIndex, 1));
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inhouse-status-trigger flex w-full items-center justify-between gap-2 rounded-xl px-3 text-left font-medium transition-all',
          size === 'compact' ? 'h-9 text-xs' : 'h-11 text-sm',
          disabled && 'cursor-not-allowed opacity-60',
          className,
        )}
        data-open={open ? 'true' : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ?? 'Select date'}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          <Calendar className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <span className={cn('truncate', !displayValue && 'text-muted')}>
            {displayValue || placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open && menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              role="dialog"
              aria-label={ariaLabel ?? 'Date picker'}
              className="inhouse-status-menu fixed flex flex-col overflow-hidden rounded-xl p-3"
              style={{
                left: menuStyle.left,
                top: menuStyle.top,
                width: menuStyle.width,
                maxHeight: menuStyle.maxHeight,
                zIndex: FLOATING_MENU_Z_INDEX,
              }}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-1.5">
                <button
                  type="button"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-fg disabled:opacity-40"
                  disabled={!canPrevMonth}
                  onClick={() => setViewMonth((m) => addMonths(m, -1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>

                <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
                  <ThemedSelect
                    wrapperClassName="min-w-0 flex-1"
                    className="h-8 min-h-8 rounded-lg px-2 text-xs"
                    value={viewMonthIndex}
                    aria-label="Month"
                    onChange={(event) => setViewMonthIndex(Number.parseInt(event.target.value, 10))}
                  >
                    {MONTH_OPTIONS.map(({ value: monthValue, label }) => {
                      const enabled = monthHasSelectableDay(viewYear, monthValue, effectiveMinIso, maxIso);
                      return (
                        <option key={monthValue} value={monthValue} disabled={!enabled}>
                          {label}
                        </option>
                      );
                    })}
                  </ThemedSelect>
                  <ThemedSelect
                    wrapperClassName="w-[5.25rem] shrink-0"
                    className="h-8 min-h-8 rounded-lg px-2 text-xs"
                    value={viewYear}
                    aria-label="Year"
                    onChange={(event) => setViewYear(Number.parseInt(event.target.value, 10))}
                  >
                    {years.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </ThemedSelect>
                </div>

                <button
                  type="button"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-fg disabled:opacity-40"
                  disabled={!canNextMonth}
                  onClick={() => setViewMonth((m) => addMonths(m, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {WEEKDAY_LABELS.map((label) => (
                    <span key={label} className="py-1 text-[10px] font-semibold uppercase text-muted">
                      {label}
                    </span>
                  ))}
                  {cells.map((day) => {
                    const iso = dateToIsoLocal(day);
                    const inMonth = day.getMonth() === viewMonth.getMonth();
                    const selectable = isIsoWithinBounds(iso, effectiveMinIso, maxIso);
                    const isSelected = selectedDate ? dateToIsoLocal(selectedDate) === iso : false;
                    const isToday = dateToIsoLocal(new Date()) === iso;

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={!selectable}
                        onClick={() => pickDay(day)}
                        className={cn(
                          'h-8 rounded-lg text-[12px] font-medium transition-colors',
                          !inMonth && 'text-muted/50',
                          inMonth && selectable && 'text-fg hover:bg-subtle',
                          !selectable && 'cursor-not-allowed text-muted/35',
                          isSelected && 'bg-accent text-white hover:bg-accent',
                          !isSelected && isToday && selectable && 'ring-1 ring-accent/40',
                        )}
                      >
                        {day.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-divider pt-2">
                {allowClear ? (
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-muted hover:text-fg"
                    onClick={() => {
                      onChange('');
                      setOpen(false);
                    }}
                  >
                    Clear
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="text-[11px] font-semibold text-accent hover:underline"
                  onClick={() => {
                    const today = todayIsoLocal();
                    if (isIsoWithinBounds(today, effectiveMinIso, maxIso)) {
                      onChange(today);
                      setOpen(false);
                    }
                  }}
                >
                  Today
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
