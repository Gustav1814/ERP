import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  dateKeyLocal,
  isSameDay,
  pickupDateKey,
  startOfDay,
} from '@/src/lib/dockWorkflowMetrics';

export const CALENDAR_VISIBLE_ORDERS = 4;

export type PickupCalendarOrderRow = {
  id: number | string;
  pickup_date: string;
  source_order_id?: string;
  company_name?: string;
};

function CalendarDayOrders<T extends PickupCalendarOrderRow>({
  dayOrders,
  onOrderClick,
}: {
  dayOrders: T[];
  onOrderClick: (order: T) => void;
}) {
  return (
    <div
      className={`min-h-0 flex-1 space-y-1 ${
        dayOrders.length > CALENDAR_VISIBLE_ORDERS ? 'scheduled-calendar-scroll max-h-28 overflow-y-auto pr-0.5' : ''
      }`}
    >
      {dayOrders.map((order) => (
        <button
          key={order.id}
          type="button"
          onClick={() => onOrderClick(order)}
          className="block w-full truncate rounded-lg border border-divider bg-subtle/80 px-2 py-1 text-left text-[11px] font-medium text-fg transition-colors hover:border-accent/35 hover:bg-accent/10"
          title={`${order.source_order_id ?? ''} · ${order.company_name ?? ''}`}
        >
          {order.source_order_id || `ERP-${order.id}`}
        </button>
      ))}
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
      const key = pickupDateKey(order.pickup_date);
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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-divider bg-subtle/70 px-4 py-3 shadow-[inset_0_1px_0_var(--card-shine)]">
        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
          aria-label="Previous month"
        >
          <ChevronLeft size={18} strokeWidth={2.25} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="font-display text-lg font-semibold text-fg">
            {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <div className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted">{subtitle}</div>
        </div>
        <button
          type="button"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
          aria-label="Next month"
        >
          <ChevronRight size={18} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
        <div className="grid grid-cols-7 border-b border-divider bg-subtle/80">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
            <div key={label} className="px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-divider/70 p-px">
          {cells.map((cell) => {
            if (!cell.date || cell.day == null) {
              return <div key={cell.key} className="min-h-[8.5rem] bg-subtle/35" />;
            }

            const key = dateKeyLocal(cell.date);
            const dayOrders = ordersByDay.get(key) ?? [];
            const isToday = isSameDay(cell.date, today);
            return (
              <div
                key={cell.key}
                className={`flex min-h-[8.5rem] flex-col bg-card p-2 transition-colors ${
                  isToday ? 'bg-accent/5 ring-1 ring-inset ring-accent/25' : ''
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-1">
                  <div
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                      isToday ? 'bg-accent text-white shadow-sm shadow-accent/30' : 'text-muted'
                    }`}
                  >
                    {cell.day}
                  </div>
                  {dayOrders.length > 0 ? (
                    <span className="rounded-full border border-divider bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                      {dayOrders.length}
                    </span>
                  ) : null}
                </div>
                <CalendarDayOrders dayOrders={dayOrders} onOrderClick={onOrderChipClick} />
                {dayOrders.length > CALENDAR_VISIBLE_ORDERS ? (
                  <div className="mt-1 px-1 text-[10px] font-semibold text-accent">
                    Scroll for more orders
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
