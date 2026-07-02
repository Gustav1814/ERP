import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Package } from 'lucide-react';
import {
  dateKeyLocal,
  isSameDay,
  pickupDateKey,
  startOfDay,
} from '@/src/lib/dockWorkflowMetrics';
import { BorderBeam } from '@/src/components/ui/border-beam';

export const CALENDAR_VISIBLE_ORDERS = 4;

export type PickupCalendarOrderRow = {
  id: number | string;
  pickup_date: string;
  delivery_date?: string;
  crm_payload_json?: Record<string, unknown> | null;
  source_order_id?: string;
  company_name?: string;
};

/* Distinct color for orders scheduled by delivery date (vs pickup). */
const DELIVERY_CHIP_COLOR = 'var(--emerald, #10b981)';

/** Delivery date (from inventory_detail) takes precedence over pickup date for scheduling. */
function resolveDeliveryDate(order: PickupCalendarOrderRow): string {
  const direct = String(order.delivery_date ?? '').trim();
  if (direct) return direct;
  const inv = (order.crm_payload_json?.inventory_detail ?? {}) as Record<string, unknown>;
  return String(inv?.delivery_date ?? '').trim();
}

/* Chip color based on load: 1-2 accent, 3-5 amber, 6+ rose */
function chipAccent(count: number): string {
  if (count >= 6) return 'var(--rose)';
  if (count >= 3) return 'var(--amber)';
  return 'var(--accent)';
}

function CalendarDayOrders<T extends PickupCalendarOrderRow>({
  dayOrders,
  onOrderClick,
  accentHex,
}: {
  dayOrders: T[];
  onOrderClick: (order: T) => void;
  accentHex: string;
}) {
  return (
    <div
      className={`min-h-0 flex-1 space-y-0.5 ${
        dayOrders.length > CALENDAR_VISIBLE_ORDERS
          ? 'scheduled-calendar-scroll max-h-28 overflow-y-auto pr-0.5'
          : ''
      }`}
    >
      {dayOrders.map((order) => {
        const isDelivery = resolveDeliveryDate(order) !== '';
        const chipColor = isDelivery ? DELIVERY_CHIP_COLOR : accentHex;
        return (
          <button
            key={order.id}
            type="button"
            onClick={() => onOrderClick(order)}
            className="group flex w-full items-center gap-1.5 overflow-hidden rounded-md py-0.5 pl-1.5 pr-1.5 text-left transition-all duration-150 hover:scale-[1.02] hover:shadow-sm"
            style={{ backgroundColor: `color-mix(in srgb, ${chipColor} 12%, transparent)` }}
            title={`${order.source_order_id ?? ''} · ${order.company_name ?? ''}${
              isDelivery ? ' · Delivery date' : ''
            }`}
          >
            <span
              className="h-3.5 w-[3px] shrink-0 rounded-full"
              style={{ backgroundColor: chipColor }}
            />
            <span
              className="truncate text-[11px] font-semibold"
              style={{ color: chipColor }}
            >
              {order.source_order_id || `ERP-${order.id}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function PickupCalendar<T extends PickupCalendarOrderRow>({
  month,
  onMonthChange,
  orders,
  onOrderChipClick,
  subtitle = 'Pickup schedule',
}: {
  month: Date;
  onMonthChange: (next: Date) => void;
  orders: T[];
  onOrderChipClick: (order: T) => void;
  subtitle?: string;
}) {
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const startOffset = monthStart.getDay();
  const daysInMonth = monthEnd.getDate();
  const today = startOfDay(new Date());

  const ordersByDay = useMemo(() => {
    const map = new Map<string, T[]>();
    orders.forEach((order) => {
      const deliveryDate = resolveDeliveryDate(order);
      const key = deliveryDate ? pickupDateKey(deliveryDate) : pickupDateKey(order.pickup_date);
      if (!key) return;
      const bucket = map.get(key) ?? [];
      bucket.push(order);
      map.set(key, bucket);
    });
    return map;
  }, [orders]);

  const cells: Array<{ key: string; day: number | null; date: Date | null }> = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ key: `pad-${i}`, day: null, date: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    cells.push({ key: dateKeyLocal(date), day, date });
  }

  const totalOrders = orders.length;

  return (
    <div className="space-y-4">
      {/* ── Month nav header ── */}
      <div className="relative overflow-hidden flex items-center justify-between gap-3 rounded-2xl border border-divider bg-subtle/60 px-4 py-3 shadow-[inset_0_1px_0_var(--card-shine)]">
        <BorderBeam size={60} duration={10} colorFrom="var(--accent)" colorTo="var(--indigo)" borderWidth={1} />
        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-all hover:border-accent/40 hover:bg-accent/10 hover:text-accent hover:scale-105"
          aria-label="Previous month"
        >
          <ChevronLeft size={17} strokeWidth={2.5} aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="font-display text-lg font-bold text-fg tracking-tight">
            {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
            <Package size={10} />
            <span>{subtitle}</span>
            {/* {totalOrders > 0 && (
              <span
                className="erp-compact-counter px-1.5 py-0.5 text-[10px] text-white"
                style={{ backgroundColor: chipAccent(totalOrders) }}
              >
                {totalOrders}
              </span>
            )} */}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-all hover:border-accent/40 hover:bg-accent/10 hover:text-accent hover:scale-105"
          aria-label="Next month"
        >
          <ChevronRight size={17} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      {/* ── Calendar grid ── */}
      <div className="glass-card overflow-hidden">
        {/* Day-of-week header */}
        <div className="grid grid-cols-7 border-b border-white/[0.05]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, i) => (
            <div
              key={label}
              className="px-2 py-2.5 text-center text-[10px] font-bold uppercase tracking-[0.12em]"
              style={{ color: 'var(--muted)', opacity: i === 0 || i === 6 ? 0.55 : 0.85 }}
            >
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{label[0]}</span>
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="calendar-grid-gap grid grid-cols-7 gap-px" style={{ backgroundColor: 'color-mix(in srgb, var(--divider) 35%, transparent)' }}>
          {cells.map((cell, idx) => {
            /* Padding cell */
            if (!cell.date || cell.day == null) {
              return (
                <div
                  key={cell.key}
                  className="calendar-cell-muted min-h-[8rem] sm:min-h-[9.5rem]"
                  style={{ backgroundColor: 'color-mix(in srgb, var(--bg-subtle) 60%, var(--bg-card))' }}
                />
              );
            }

            const key = dateKeyLocal(cell.date);
            const dayOrders = ordersByDay.get(key) ?? [];
            const isToday = isSameDay(cell.date, today);
            const isWeekend = cell.date.getDay() === 0 || cell.date.getDay() === 6;
            const accent = chipAccent(dayOrders.length);
            const overflow = dayOrders.length - CALENDAR_VISIBLE_ORDERS;

            return (
              <div
                key={cell.key}
                className={`group relative flex min-h-[8rem] flex-col transition-colors duration-100 sm:min-h-[9.5rem] ${
                  isToday ? 'calendar-cell-today' : isWeekend ? 'calendar-cell-weekend' : 'calendar-cell'
                }`}
                style={{
                  backgroundColor: isToday
                    ? 'color-mix(in srgb, var(--accent) 4%, var(--bg-card))'
                    : isWeekend
                    ? 'color-mix(in srgb, var(--bg-subtle) 40%, var(--bg-card))'
                    : 'var(--bg-card)',
                }}
              >
                {/* Today top accent bar */}
                {isToday && (
                  <div
                    className="absolute inset-x-0 top-0 h-[2px]"
                    style={{ background: 'var(--accent)', boxShadow: '0 1px 8px var(--glow-accent)' }}
                  />
                )}

                {/* Date number row */}
                <div className="flex items-center justify-between px-2 pt-2 pb-0.5">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                      isToday
                        ? 'bg-accent text-white shadow-sm shadow-accent/30'
                        : 'group-hover:bg-accent/10 group-hover:text-accent'
                    }`}
                    style={{ color: isToday ? undefined : isWeekend ? 'var(--muted)' : 'var(--fg)' }}
                  >
                    {cell.day}
                  </span>
                  {dayOrders.length > 0 && (
                    <span
                      className="h-[5px] w-[5px] rounded-full"
                      style={{ backgroundColor: isToday ? 'var(--accent)' : accent, opacity: isToday ? 1 : 0.5 }}
                    />
                  )}
                </div>

                {/* Order chips */}
                <div className="min-h-0 flex-1 px-1 pb-1">
                  <CalendarDayOrders
                    dayOrders={dayOrders.slice(0, CALENDAR_VISIBLE_ORDERS)}
                    onOrderClick={onOrderChipClick}
                    accentHex={accent}
                  />
                  {overflow > 0 && (
                    <div className="pl-1 text-[10px] font-semibold" style={{ color: accent, opacity: 0.7 }}>
                      +{overflow} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
