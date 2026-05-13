import React, { useState, useCallback, useMemo, useRef, useEffect, type ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  Clock,
  Grid3x3,
  List,
  Search,
  Filter,
  X,
  Tag,
  Layers,
} from 'lucide-react';

/* ─── Types ─── */
export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  color: string;
  category?: string;
  attendees?: string[];
  tags?: string[];
}

export interface EventManagerProps {
  events?: CalendarEvent[];
  onEventCreate?: (event: Omit<CalendarEvent, 'id'>) => void;
  onEventUpdate?: (id: string, event: Partial<CalendarEvent>) => void;
  onEventDelete?: (id: string) => void;
  categories?: string[];
  colors?: { name: string; value: string; hex: string }[];
  defaultView?: 'month' | 'week' | 'day' | 'list';
  className?: string;
  availableTags?: string[];
}

/* ─── Defaults ─── */
const DEFAULT_COLORS: { name: string; value: string; hex: string }[] = [
  { name: 'Accent',  value: 'accent',  hex: 'var(--accent)'  },
  { name: 'Emerald', value: 'emerald', hex: 'var(--emerald)'  },
  { name: 'Amber',   value: 'amber',   hex: 'var(--amber)'    },
  { name: 'Rose',    value: 'rose',    hex: 'var(--rose)'     },
  { name: 'Sky',     value: 'sky',     hex: 'var(--sky)'      },
  { name: 'Indigo',  value: 'indigo',  hex: 'var(--indigo)'   },
];

const DEFAULT_CATEGORIES = ['Meeting', 'Task', 'Reminder', 'Personal'];
const DEFAULT_TAGS = ['Important', 'Urgent', 'Work', 'Personal', 'Team', 'Client'];

/* ─── Small shared pieces ─── */
function Pill({ children, active = false, style }: { children: ReactNode; active?: boolean; style?: React.CSSProperties }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide border transition-colors ${
        active
          ? 'bg-accent/20 text-accent border-accent/30'
          : 'bg-subtle text-muted border-divider'
      }`}
      style={style}
    >
      {children}
    </span>
  );
}

function IconBtn({
  onClick,
  children,
  title,
  className = '',
}: {
  onClick?: () => void;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-card text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent ${className}`}
    >
      {children}
    </button>
  );
}

function ViewBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? 'bg-accent text-white shadow-md shadow-accent/30' : 'text-muted hover:text-fg hover:bg-subtle'
      }`}
    >
      {children}
    </button>
  );
}

/* ─── Dropdown (self-contained, no library) ─── */
function Dropdown({
  label,
  badge,
  children,
}: {
  label: string;
  badge?: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-divider bg-card px-3 py-2 text-xs font-medium text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
      >
        <Filter size={13} />
        {label}
        {badge ? (
          <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
            {badge}
          </span>
        ) : null}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
            {children}
          </div>
        </>
      )}
    </div>
  );
}

function DropdownCheckItem({
  checked,
  onToggle,
  children,
  dotColor,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
  dotColor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center gap-2.5 px-3 py-2 text-xs text-fg transition-colors hover:bg-accent/8 hover:text-accent"
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
          checked ? 'border-accent bg-accent' : 'border-divider bg-subtle'
        }`}
      >
        {checked && (
          <svg viewBox="0 0 10 8" className="h-2.5 w-2.5 fill-white">
            <path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </svg>
        )}
      </span>
      {dotColor && (
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dotColor }} />
      )}
      {children}
    </button>
  );
}

/* ─── Modal dialog ─── */
function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="modal-panel animate-modal-in relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl">
        <div className="flex items-center justify-between border-b border-divider bg-subtle/70 px-6 py-4">
          <h3 className="font-display text-base font-semibold text-fg">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-divider bg-card text-muted transition-colors hover:text-fg"
          >
            <X size={15} />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/* ─── Form field wrappers ─── */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</label>
      {children}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  value?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <input
      type={type}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-xl border border-divider bg-subtle px-3 py-2 text-sm text-fg outline-none transition-colors placeholder:text-muted focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
    />
  );
}

function SelectInput({
  value,
  onChange,
  options,
}: {
  value?: string;
  onChange: (v: string) => void;
  options: { label: string; value: string }[];
}) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-divider bg-subtle px-3 py-2 text-sm text-fg outline-none transition-colors focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/* ─── Event chip with hover tooltip ─── */
function EventChip({
  event,
  onClick,
  onDragStart,
  onDragEnd,
  getColor,
  variant = 'compact',
}: {
  event: CalendarEvent;
  onClick: (e: CalendarEvent) => void;
  onDragStart: (e: CalendarEvent) => void;
  onDragEnd: () => void;
  getColor: (v: string) => { name: string; value: string; hex: string };
  variant?: 'compact' | 'default' | 'detailed';
}) {
  const [hovered, setHovered] = useState(false);
  const color = getColor(event.color);

  const fmt = (d: Date) =>
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  const duration = () => {
    const diff = event.endTime.getTime() - event.startTime.getTime();
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  const tooltip = hovered && (
    <div className="absolute left-0 top-full z-50 mt-1.5 w-64 animate-[fade-in_0.15s_ease]">
      <div className="rounded-2xl border border-divider bg-card p-3 shadow-[0_8px_24px_var(--card-shadow)]">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-fg leading-snug">{event.title}</p>
          <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color.hex }} />
        </div>
        {event.description && (
          <p className="mt-1 text-xs text-muted line-clamp-2">{event.description}</p>
        )}
        <div className="mt-2 flex items-center gap-1 text-[11px] text-muted">
          <Clock size={11} />
          {fmt(event.startTime)} – {fmt(event.endTime)}
          <span className="ml-1 opacity-60">({duration()})</span>
        </div>
        {(event.category || (event.tags?.length ?? 0) > 0) && (
          <div className="mt-2 flex flex-wrap gap-1">
            {event.category && <Pill>{event.category}</Pill>}
            {event.tags?.map((t) => <Pill key={t}>{t}</Pill>)}
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'detailed') {
    return (
      <div
        draggable
        onDragStart={() => onDragStart(event)}
        onDragEnd={onDragEnd}
        onClick={() => onClick(event)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="relative cursor-pointer rounded-xl p-3 transition-all duration-200 hover:scale-[1.02] hover:shadow-lg"
        style={{
          backgroundColor: `color-mix(in srgb, ${color.hex} 18%, transparent)`,
          borderLeft: `3px solid ${color.hex}`,
        }}
      >
        <div className="text-sm font-semibold text-fg">{event.title}</div>
        {event.description && (
          <div className="mt-0.5 text-xs text-muted line-clamp-2">{event.description}</div>
        )}
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted">
          <Clock size={11} />
          {fmt(event.startTime)} – {fmt(event.endTime)}
        </div>
        {hovered && event.tags && event.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {event.tags.map((t) => <Pill key={t}>{t}</Pill>)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={() => onDragStart(event)}
      onDragEnd={onDragEnd}
      onClick={() => onClick(event)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative cursor-pointer"
    >
      <div
        className="truncate rounded-lg px-2 py-0.5 text-[11px] font-semibold text-white transition-all duration-200 hover:scale-105"
        style={{ backgroundColor: color.hex }}
      >
        {variant === 'default' && (
          <span className="mr-1 opacity-80">{fmt(event.startTime)}</span>
        )}
        {event.title}
      </div>
      {tooltip}
    </div>
  );
}

/* ══════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════ */
export function EventManager({
  events: initialEvents = [],
  onEventCreate,
  onEventUpdate,
  onEventDelete,
  categories = DEFAULT_CATEGORIES,
  colors = DEFAULT_COLORS,
  defaultView = 'month',
  className = '',
  availableTags = DEFAULT_TAGS,
}: EventManagerProps) {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'month' | 'week' | 'day' | 'list'>(defaultView);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null);
  const [newEvent, setNewEvent] = useState<Partial<CalendarEvent>>({
    title: '',
    description: '',
    color: colors[0].value,
    category: categories[0],
    tags: [],
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [filterColors, setFilterColors] = useState<string[]>([]);
  const [filterTags, setFilterTags] = useState<string[]>([]);
  const [filterCategories, setFilterCategories] = useState<string[]>([]);

  /* ── Filtering ── */
  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (
          !ev.title.toLowerCase().includes(q) &&
          !ev.description?.toLowerCase().includes(q) &&
          !ev.category?.toLowerCase().includes(q) &&
          !ev.tags?.some((t) => t.toLowerCase().includes(q))
        ) return false;
      }
      if (filterColors.length && !filterColors.includes(ev.color)) return false;
      if (filterTags.length && !ev.tags?.some((t) => filterTags.includes(t))) return false;
      if (filterCategories.length && ev.category && !filterCategories.includes(ev.category)) return false;
      return true;
    });
  }, [events, searchQuery, filterColors, filterTags, filterCategories]);

  const hasFilters = filterColors.length > 0 || filterTags.length > 0 || filterCategories.length > 0;

  const clearFilters = () => {
    setFilterColors([]); setFilterTags([]); setFilterCategories([]); setSearchQuery('');
  };

  /* ── CRUD ── */
  const handleCreate = useCallback(() => {
    if (!newEvent.title || !newEvent.startTime || !newEvent.endTime) return;
    const ev: CalendarEvent = {
      id: Math.random().toString(36).slice(2, 9),
      title: newEvent.title,
      description: newEvent.description,
      startTime: newEvent.startTime,
      endTime: newEvent.endTime,
      color: newEvent.color || colors[0].value,
      category: newEvent.category,
      tags: newEvent.tags || [],
    };
    setEvents((p) => [...p, ev]);
    onEventCreate?.(ev);
    setDialogOpen(false);
    setIsCreating(false);
    setNewEvent({ title: '', description: '', color: colors[0].value, category: categories[0], tags: [] });
  }, [newEvent, colors, categories, onEventCreate]);

  const handleUpdate = useCallback(() => {
    if (!selectedEvent) return;
    setEvents((p) => p.map((e) => (e.id === selectedEvent.id ? selectedEvent : e)));
    onEventUpdate?.(selectedEvent.id, selectedEvent);
    setDialogOpen(false);
    setSelectedEvent(null);
  }, [selectedEvent, onEventUpdate]);

  const handleDelete = useCallback((id: string) => {
    setEvents((p) => p.filter((e) => e.id !== id));
    onEventDelete?.(id);
    setDialogOpen(false);
    setSelectedEvent(null);
  }, [onEventDelete]);

  const handleDrop = useCallback((date: Date, hour?: number) => {
    if (!draggedEvent) return;
    const duration = draggedEvent.endTime.getTime() - draggedEvent.startTime.getTime();
    const start = new Date(date);
    if (hour !== undefined) start.setHours(hour, 0, 0, 0);
    const end = new Date(start.getTime() + duration);
    const updated = { ...draggedEvent, startTime: start, endTime: end };
    setEvents((p) => p.map((e) => (e.id === draggedEvent.id ? updated : e)));
    onEventUpdate?.(draggedEvent.id, updated);
    setDraggedEvent(null);
  }, [draggedEvent, onEventUpdate]);

  const navigate = useCallback((dir: 'prev' | 'next') => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      if (view === 'month') d.setMonth(prev.getMonth() + (dir === 'next' ? 1 : -1));
      else if (view === 'week') d.setDate(prev.getDate() + (dir === 'next' ? 7 : -7));
      else d.setDate(prev.getDate() + (dir === 'next' ? 1 : -1));
      return d;
    });
  }, [view]);

  const getColor = useCallback((v: string) => colors.find((c) => c.value === v) ?? colors[0], [colors]);

  const toggleTag = (tag: string) => {
    if (isCreating) {
      setNewEvent((p) => ({
        ...p,
        tags: p.tags?.includes(tag) ? p.tags.filter((t) => t !== tag) : [...(p.tags ?? []), tag],
      }));
    } else {
      setSelectedEvent((p) =>
        p ? { ...p, tags: p.tags?.includes(tag) ? p.tags.filter((t) => t !== tag) : [...(p.tags ?? []), tag] } : null
      );
    }
  };

  const openCreate = () => { setIsCreating(true); setDialogOpen(true); };
  const openEvent = (ev: CalendarEvent) => { setSelectedEvent(ev); setIsCreating(false); setDialogOpen(true); };

  const headingLabel = (() => {
    if (view === 'month') return currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (view === 'week') return `Week of ${currentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    if (view === 'day') return currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return 'All Events';
  })();

  /* ── Datetime helpers for form ── */
  const toLocalIso = (d?: Date) =>
    d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';

  const activeEventForForm = isCreating ? newEvent : selectedEvent ?? {};
  const setField = (key: keyof CalendarEvent, val: unknown) => {
    if (isCreating) setNewEvent((p) => ({ ...p, [key]: val }));
    else setSelectedEvent((p) => p ? { ...p, [key]: val } : null);
  };

  return (
    <div className={`flex flex-col gap-5 ${className}`}>

      {/* ── Header ── */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl font-bold text-fg lg:text-2xl">{headingLabel}</h2>
          <div className="flex items-center gap-1">
            <IconBtn onClick={() => navigate('prev')} title="Previous">
              <ChevronLeft size={16} />
            </IconBtn>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="rounded-xl border border-divider bg-card px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:border-accent/35 hover:bg-accent/10 hover:text-accent"
            >
              Today
            </button>
            <IconBtn onClick={() => navigate('next')} title="Next">
              <ChevronRight size={16} />
            </IconBtn>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-px rounded-xl border border-divider bg-subtle/70 p-1 shadow-[inset_0_1px_0_var(--card-shine)]">
            <ViewBtn active={view === 'month'} onClick={() => setView('month')}><Calendar size={13} />Month</ViewBtn>
            <ViewBtn active={view === 'week'}  onClick={() => setView('week')}> <Grid3x3 size={13} />Week</ViewBtn>
            <ViewBtn active={view === 'day'}   onClick={() => setView('day')}>  <Clock size={13} />Day</ViewBtn>
            <ViewBtn active={view === 'list'}  onClick={() => setView('list')}> <List size={13} />List</ViewBtn>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-md shadow-accent/30 transition-all hover:scale-[1.02] hover:brightness-110"
          >
            <Plus size={15} />
            New Event
          </button>
        </div>
      </div>

      {/* ── Search + Filters ── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events…"
              className="w-full rounded-xl border border-divider bg-subtle py-2 pl-9 pr-8 text-sm text-fg outline-none transition-colors placeholder:text-muted focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg">
                <X size={14} />
              </button>
            )}
          </div>

          <Dropdown label="Colors" badge={filterColors.length || undefined}>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Filter by Color</div>
            {colors.map((c) => (
              <DropdownCheckItem
                key={c.value}
                checked={filterColors.includes(c.value)}
                onToggle={() => setFilterColors((p) => p.includes(c.value) ? p.filter((x) => x !== c.value) : [...p, c.value])}
                dotColor={c.hex}
              >
                {c.name}
              </DropdownCheckItem>
            ))}
          </Dropdown>

          <Dropdown label="Tags" badge={filterTags.length || undefined}>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Filter by Tag</div>
            {availableTags.map((t) => (
              <DropdownCheckItem
                key={t}
                checked={filterTags.includes(t)}
                onToggle={() => setFilterTags((p) => p.includes(t) ? p.filter((x) => x !== t) : [...p, t])}
              >
                {t}
              </DropdownCheckItem>
            ))}
          </Dropdown>

          <Dropdown label="Categories" badge={filterCategories.length || undefined}>
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Filter by Category</div>
            {categories.map((c) => (
              <DropdownCheckItem
                key={c}
                checked={filterCategories.includes(c)}
                onToggle={() => setFilterCategories((p) => p.includes(c) ? p.filter((x) => x !== c) : [...p, c])}
              >
                {c}
              </DropdownCheckItem>
            ))}
          </Dropdown>

          {hasFilters && (
            <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-xl border border-divider px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-rose/35 hover:bg-rose/8 hover:text-rose">
              <X size={13} /> Clear
            </button>
          )}
        </div>

        {/* Active filter pills */}
        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted">Active filters:</span>
            {filterColors.map((v) => {
              const c = getColor(v);
              return (
                <span key={v} className="inline-flex items-center gap-1 rounded-full border border-divider bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-fg">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.hex }} />{c.name}
                  <button type="button" onClick={() => setFilterColors((p) => p.filter((x) => x !== v))} className="ml-0.5 text-muted hover:text-fg"><X size={10} /></button>
                </span>
              );
            })}
            {filterTags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full border border-divider bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-fg">
                {t}<button type="button" onClick={() => setFilterTags((p) => p.filter((x) => x !== t))} className="ml-0.5 text-muted hover:text-fg"><X size={10} /></button>
              </span>
            ))}
            {filterCategories.map((c) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full border border-divider bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-fg">
                {c}<button type="button" onClick={() => setFilterCategories((p) => p.filter((x) => x !== c))} className="ml-0.5 text-muted hover:text-fg"><X size={10} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Calendar Views ── */}
      {view === 'month' && <MonthView currentDate={currentDate} events={filtered} onEventClick={openEvent} onDragStart={(e) => setDraggedEvent(e)} onDragEnd={() => setDraggedEvent(null)} onDrop={handleDrop} getColor={getColor} />}
      {view === 'week'  && <WeekView  currentDate={currentDate} events={filtered} onEventClick={openEvent} onDragStart={(e) => setDraggedEvent(e)} onDragEnd={() => setDraggedEvent(null)} onDrop={handleDrop} getColor={getColor} />}
      {view === 'day'   && <DayView   currentDate={currentDate} events={filtered} onEventClick={openEvent} onDragStart={(e) => setDraggedEvent(e)} onDragEnd={() => setDraggedEvent(null)} onDrop={handleDrop} getColor={getColor} />}
      {view === 'list'  && <ListView  events={filtered} onEventClick={openEvent} getColor={getColor} />}

      {/* ── Event Dialog ── */}
      <Modal
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setIsCreating(false); setSelectedEvent(null); }}
        title={isCreating ? 'Create Event' : 'Event Details'}
      >
        <div className="space-y-4">
          <Field label="Title">
            <TextInput value={activeEventForForm.title} onChange={(v) => setField('title', v)} placeholder="Event title" />
          </Field>

          <Field label="Description">
            <textarea
              value={activeEventForForm.description ?? ''}
              onChange={(e) => setField('description', e.target.value)}
              placeholder="Event description"
              rows={3}
              className="w-full resize-none rounded-xl border border-divider bg-subtle px-3 py-2 text-sm text-fg outline-none transition-colors placeholder:text-muted focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Start Time">
              <TextInput
                type="datetime-local"
                value={toLocalIso(activeEventForForm.startTime as Date | undefined)}
                onChange={(v) => setField('startTime', new Date(v))}
              />
            </Field>
            <Field label="End Time">
              <TextInput
                type="datetime-local"
                value={toLocalIso(activeEventForForm.endTime as Date | undefined)}
                onChange={(v) => setField('endTime', new Date(v))}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <SelectInput
                value={activeEventForForm.category}
                onChange={(v) => setField('category', v)}
                options={categories.map((c) => ({ label: c, value: c }))}
              />
            </Field>
            <Field label="Color">
              <SelectInput
                value={activeEventForForm.color}
                onChange={(v) => setField('color', v)}
                options={colors.map((c) => ({ label: c.name, value: c.value }))}
              />
            </Field>
          </div>

          <Field label="Tags">
            <div className="flex flex-wrap gap-1.5">
              {availableTags.map((t) => {
                const sel = isCreating ? newEvent.tags?.includes(t) : selectedEvent?.tags?.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTag(t)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-all hover:scale-105 ${
                      sel ? 'border-accent/30 bg-accent/20 text-accent' : 'border-divider bg-subtle text-muted hover:border-accent/30 hover:text-accent'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="flex items-center justify-between gap-2 border-t border-divider pt-4">
            {!isCreating && (
              <button
                type="button"
                onClick={() => selectedEvent && handleDelete(selectedEvent.id)}
                className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-2 text-sm font-semibold text-rose transition-colors hover:bg-rose/20"
              >
                Delete
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => { setDialogOpen(false); setIsCreating(false); setSelectedEvent(null); }}
                className="rounded-xl border border-divider bg-subtle px-4 py-2 text-sm font-medium text-fg transition-colors hover:bg-card"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={isCreating ? handleCreate : handleUpdate}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-md shadow-accent/30 transition-all hover:brightness-110"
              >
                {isCreating ? 'Create' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ══════════════════════════════════════════════
   MONTH VIEW
══════════════════════════════════════════════ */
function MonthView({
  currentDate, events, onEventClick, onDragStart, onDragEnd, onDrop, getColor,
}: {
  currentDate: Date; events: CalendarEvent[];
  onEventClick: (e: CalendarEvent) => void;
  onDragStart: (e: CalendarEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date) => void;
  getColor: (v: string) => { name: string; value: string; hex: string };
}) {
  const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - startDate.getDay());

  const days: Date[] = [];
  const cur = new Date(startDate);
  for (let i = 0; i < 42; i++) { days.push(new Date(cur)); cur.setDate(cur.getDate() + 1); }

  const eventsForDay = (date: Date) =>
    events
      .filter((ev) => {
        const d = new Date(ev.startTime);
        return d.getDate() === date.getDate() && d.getMonth() === date.getMonth() && d.getFullYear() === date.getFullYear();
      })
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const VISIBLE = 3;

  const fmt = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="overflow-hidden rounded-2xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
      {/* Day-of-week header */}
      <div className="grid grid-cols-7 border-b border-divider bg-subtle/60">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
          <div
            key={d}
            className={`px-2 py-3 text-center text-[11px] font-bold uppercase tracking-widest ${
              i === 0 || i === 6 ? 'text-muted/60' : 'text-muted'
            }`}
          >
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{d[0]}</span>
          </div>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-divider/60">
        {days.map((day, i) => {
          const dayEvs = eventsForDay(day);
          const isCurrentMonth = day.getMonth() === currentDate.getMonth();
          const isToday = day.getTime() === today.getTime();
          const isWeekend = day.getDay() === 0 || day.getDay() === 6;
          const overflow = dayEvs.length - VISIBLE;

          return (
            <div
              key={i}
              className="group relative flex min-h-[7.5rem] flex-col transition-colors duration-150 sm:min-h-[9rem]"
              style={{
                backgroundColor: isToday
                  ? 'color-mix(in srgb, var(--accent) 5%, var(--bg-card))'
                  : isWeekend && isCurrentMonth
                  ? 'color-mix(in srgb, var(--bg-subtle) 55%, var(--bg-card))'
                  : !isCurrentMonth
                  ? 'color-mix(in srgb, var(--bg-subtle) 70%, var(--bg-card))'
                  : 'var(--bg-card)',
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(day)}
            >
              {/* Today accent line */}
              {isToday && (
                <div className="absolute inset-x-0 top-0 h-0.5 rounded-b bg-accent shadow-sm shadow-accent/40" />
              )}

              {/* Date number */}
              <div className="flex items-center justify-between px-2 pt-2 pb-1">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                    isToday
                      ? 'bg-accent text-white shadow-md shadow-accent/40'
                      : isCurrentMonth
                      ? 'text-fg group-hover:bg-accent/10 group-hover:text-accent'
                      : 'text-muted/50'
                  }`}
                >
                  {day.getDate()}
                </span>
                {dayEvs.length > 0 && (
                  <span className="rounded-full border border-divider bg-subtle/80 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-muted">
                    {dayEvs.length}
                  </span>
                )}
              </div>

              {/* Events */}
              <div className="min-h-0 flex-1 space-y-0.5 px-1 pb-1">
                {dayEvs.slice(0, VISIBLE).map((ev) => {
                  const color = getColor(ev.color);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      draggable
                      onDragStart={() => onDragStart(ev)}
                      onDragEnd={onDragEnd}
                      onClick={() => onEventClick(ev)}
                      className="group/chip flex w-full items-center gap-1.5 overflow-hidden rounded-md py-0.5 pl-1.5 pr-1 text-left transition-all duration-150 hover:scale-[1.02] hover:shadow-sm"
                      style={{ backgroundColor: `color-mix(in srgb, ${color.hex} 14%, transparent)` }}
                      title={`${ev.title} · ${fmt(ev.startTime)}`}
                    >
                      <span
                        className="h-3.5 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: color.hex }}
                      />
                      <span className="truncate text-[11px] font-semibold" style={{ color: color.hex }}>
                        {ev.title}
                      </span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted opacity-0 transition-opacity group-hover/chip:opacity-100">
                        {fmt(ev.startTime)}
                      </span>
                    </button>
                  );
                })}
                {overflow > 0 && (
                  <button
                    type="button"
                    className="w-full rounded-md px-2 py-0.5 text-left text-[10px] font-bold text-accent transition-colors hover:bg-accent/10"
                  >
                    +{overflow} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   WEEK VIEW  — proper time-grid
══════════════════════════════════════════════ */
function WeekView({
  currentDate, events, onEventClick, onDragStart, onDragEnd, onDrop, getColor,
}: {
  currentDate: Date; events: CalendarEvent[];
  onEventClick: (e: CalendarEvent) => void;
  onDragStart: (e: CalendarEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date, hour: number) => void;
  getColor: (v: string) => { name: string; value: string; hex: string };
}) {
  const startOfWeek = new Date(currentDate);
  startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfWeek); d.setDate(startOfWeek.getDate() + i); return d;
  });
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const now = new Date();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const currentMinutePercent = (now.getHours() * 60 + now.getMinutes()) / (24 * 60) * 100;
  const ROW_H = 56; // px per hour

  const eventsForDay = (date: Date) =>
    events.filter((ev) => {
      const d = new Date(ev.startTime);
      return d.getDate() === date.getDate() && d.getMonth() === date.getMonth() && d.getFullYear() === date.getFullYear();
    });

  const fmt = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="overflow-auto rounded-2xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
      {/* Sticky header */}
      <div className="sticky top-0 z-20 grid border-b border-divider bg-subtle/90 backdrop-blur-sm" style={{ gridTemplateColumns: '3.5rem repeat(7, 1fr)' }}>
        <div className="border-r border-divider/40" />
        {weekDays.map((day) => {
          const isToday = day.getTime() === today.getTime();
          return (
            <div key={day.toISOString()} className={`border-r border-divider/40 px-2 py-3 text-center last:border-r-0 ${isToday ? '' : ''}`}>
              <div className={`text-[10px] font-bold uppercase tracking-widest ${isToday ? 'text-accent' : 'text-muted'}`}>
                {day.toLocaleDateString('en-US', { weekday: 'short' })}
              </div>
              <div className={`mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                isToday ? 'bg-accent text-white shadow-md shadow-accent/40' : 'text-fg'
              }`}>
                {day.getDate()}
              </div>
            </div>
          );
        })}
      </div>

      {/* Time grid */}
      <div className="relative" style={{ gridTemplateColumns: '3.5rem repeat(7, 1fr)' }}>
        {/* Current time indicator */}
        <div
          className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
          style={{ top: `${currentMinutePercent}%` }}
        >
          <div className="ml-14 h-px flex-1 bg-rose" style={{ boxShadow: '0 0 4px var(--rose)' }} />
          <div className="h-2 w-2 rounded-full bg-rose" style={{ marginLeft: '-4px', boxShadow: '0 0 6px var(--rose)' }} />
        </div>

        <div className="grid" style={{ gridTemplateColumns: '3.5rem repeat(7, 1fr)' }}>
          {hours.map((hour) => (
            <React.Fragment key={hour}>
              {/* Time label */}
              <div
                className="border-r border-b border-divider/40 pr-2 text-right text-[10px] text-muted"
                style={{ height: `${ROW_H}px`, lineHeight: `${ROW_H}px` }}
              >
                {hour === 0 ? '' : `${hour < 10 ? '0' : ''}${hour}:00`}
              </div>

              {/* Day columns */}
              {weekDays.map((day) => {
                const isToday = day.getTime() === today.getTime();
                const slotEvs = eventsForDay(day).filter((ev) => new Date(ev.startTime).getHours() === hour);
                return (
                  <div
                    key={`${day.toISOString()}-${hour}`}
                    className={`relative border-r border-b border-divider/30 last:border-r-0 transition-colors hover:bg-accent/4 ${
                      isToday ? 'bg-accent/[0.02]' : ''
                    }`}
                    style={{ height: `${ROW_H}px` }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop(day, hour)}
                  >
                    <div className="absolute inset-x-1 inset-y-0.5 space-y-0.5 overflow-hidden">
                      {slotEvs.map((ev) => {
                        const color = getColor(ev.color);
                        const durH = (ev.endTime.getTime() - ev.startTime.getTime()) / 3600000;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            draggable
                            onDragStart={() => onDragStart(ev)}
                            onDragEnd={onDragEnd}
                            onClick={() => onEventClick(ev)}
                            className="flex w-full items-start gap-1 overflow-hidden rounded-md px-1.5 py-1 text-left transition-all hover:scale-[1.02] hover:shadow-md"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${color.hex} 18%, transparent)`,
                              borderLeft: `3px solid ${color.hex}`,
                              minHeight: `${Math.max(20, durH * ROW_H - 4)}px`,
                            }}
                          >
                            <span className="truncate text-[11px] font-semibold leading-tight" style={{ color: color.hex }}>
                              {ev.title}
                            </span>
                            <span className="ml-auto shrink-0 text-[9px] text-muted">{fmt(ev.startTime)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   DAY VIEW  — single-day time grid
══════════════════════════════════════════════ */
function DayView({
  currentDate, events, onEventClick, onDragStart, onDragEnd, onDrop, getColor,
}: {
  currentDate: Date; events: CalendarEvent[];
  onEventClick: (e: CalendarEvent) => void;
  onDragStart: (e: CalendarEvent) => void;
  onDragEnd: () => void;
  onDrop: (date: Date, hour: number) => void;
  getColor: (v: string) => { name: string; value: string; hex: string };
}) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const now = new Date();
  const isToday =
    currentDate.getDate() === now.getDate() &&
    currentDate.getMonth() === now.getMonth() &&
    currentDate.getFullYear() === now.getFullYear();
  const currentMinutePercent = (now.getHours() * 60 + now.getMinutes()) / (24 * 60) * 100;
  const ROW_H = 72;

  const dayEvents = events
    .filter((ev) => {
      const d = new Date(ev.startTime);
      return d.getDate() === currentDate.getDate() && d.getMonth() === currentDate.getMonth() && d.getFullYear() === currentDate.getFullYear();
    })
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  const fmt = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const durLabel = (ev: CalendarEvent) => {
    const diff = ev.endTime.getTime() - ev.startTime.getTime();
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return h > 0 ? `${h}h ${m > 0 ? `${m}m` : ''}`.trim() : `${m}m`;
  };

  return (
    <div className="overflow-auto rounded-2xl border border-divider bg-card shadow-[0_8px_24px_var(--card-shadow)]">
      {/* Day header */}
      <div className="sticky top-0 z-20 border-b border-divider bg-subtle/90 px-5 py-4 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl font-bold ${
            isToday ? 'bg-accent text-white shadow-lg shadow-accent/40' : 'bg-subtle text-fg'
          }`}>
            {currentDate.getDate()}
          </div>
          <div>
            <div className={`text-base font-bold ${isToday ? 'text-accent' : 'text-fg'}`}>
              {currentDate.toLocaleDateString('en-US', { weekday: 'long' })}
            </div>
            <div className="text-xs text-muted">
              {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              {dayEvents.length > 0 && ` · ${dayEvents.length} event${dayEvents.length !== 1 ? 's' : ''}`}
            </div>
          </div>
        </div>
      </div>

      {/* Time grid */}
      <div className="relative">
        {/* Current time line */}
        {isToday && (
          <div
            className="pointer-events-none absolute inset-x-0 z-10 flex items-center gap-1"
            style={{ top: `${currentMinutePercent}%` }}
          >
            <div className="ml-16 h-2 w-2 rounded-full bg-rose shadow-[0_0_6px_var(--rose)]" style={{ marginRight: '-4px' }} />
            <div className="h-px flex-1 bg-rose opacity-70" style={{ boxShadow: '0 0 4px var(--rose)' }} />
          </div>
        )}

        {hours.map((hour) => {
          const slotEvs = dayEvents.filter((ev) => new Date(ev.startTime).getHours() === hour);
          const isCurHour = isToday && now.getHours() === hour;
          return (
            <div
              key={hour}
              className="flex border-b border-divider/30 last:border-b-0"
              style={{ minHeight: `${ROW_H}px` }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(currentDate, hour)}
            >
              {/* Time */}
              <div className={`w-16 shrink-0 border-r border-divider/30 pt-2 pr-3 text-right text-[11px] font-medium ${
                isCurHour ? 'text-rose' : 'text-muted'
              }`} style={{ minHeight: `${ROW_H}px` }}>
                {hour === 0 ? '' : `${String(hour).padStart(2, '0')}:00`}
              </div>

              {/* Events column */}
              <div className={`flex-1 space-y-1.5 p-2 transition-colors hover:bg-accent/4 ${
                isCurHour ? 'bg-rose/[0.03]' : ''
              }`}>
                {slotEvs.map((ev) => {
                  const color = getColor(ev.color);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      draggable
                      onDragStart={() => onDragStart(ev)}
                      onDragEnd={onDragEnd}
                      onClick={() => onEventClick(ev)}
                      className="group/ev flex w-full items-start gap-3 overflow-hidden rounded-xl p-3 text-left transition-all hover:scale-[1.01] hover:shadow-lg"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${color.hex} 12%, transparent)`,
                        borderLeft: `4px solid ${color.hex}`,
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-fg">{ev.title}</span>
                          {ev.category && (
                            <span className="rounded-full border border-divider bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted">
                              {ev.category}
                            </span>
                          )}
                        </div>
                        {ev.description && (
                          <p className="mt-0.5 truncate text-xs text-muted">{ev.description}</p>
                        )}
                        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted">
                          <span className="flex items-center gap-1">
                            <Clock size={11} />
                            {fmt(ev.startTime)} – {fmt(ev.endTime)}
                          </span>
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold">
                            {durLabel(ev)}
                          </span>
                        </div>
                      </div>
                      <div
                        className="h-2.5 w-2.5 shrink-0 rounded-full mt-0.5 shadow-sm"
                        style={{ backgroundColor: color.hex, boxShadow: `0 0 6px ${color.hex}80` }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   LIST VIEW
══════════════════════════════════════════════ */
function ListView({
  events,
  onEventClick,
  getColor,
}: {
  events: CalendarEvent[];
  onEventClick: (e: CalendarEvent) => void;
  getColor: (v: string) => { name: string; value: string; hex: string };
}) {
  const sorted = [...events].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  const grouped = sorted.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    const key = ev.startTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    (acc[key] ??= []).push(ev);
    return acc;
  }, {});

  const fmt = (d: Date) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  if (sorted.length === 0) {
    return (
      <div className="rounded-2xl border border-divider bg-card py-16 text-center shadow-[0_8px_24px_var(--card-shadow)]">
        <Calendar size={32} className="mx-auto mb-3 text-muted opacity-40" />
        <p className="text-sm font-medium text-muted">No events found</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {Object.entries(grouped).map(([date, dayEvs]) => (
        <div key={date}>
          <div className="mb-3 flex items-center gap-3">
            <div className="h-px flex-1 bg-divider" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{date}</span>
            <div className="h-px flex-1 bg-divider" />
          </div>
          <div className="space-y-2">
            {dayEvs.map((ev) => {
              const color = getColor(ev.color);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onEventClick(ev)}
                  className="group w-full cursor-pointer overflow-hidden rounded-2xl border border-divider bg-card p-4 text-left shadow-sm transition-all hover:scale-[1.01] hover:border-accent/30 hover:shadow-md"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="mt-1 h-3 w-3 shrink-0 rounded-full shadow-sm"
                      style={{ backgroundColor: color.hex, boxShadow: `0 0 6px ${color.hex}60` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-fg transition-colors group-hover:text-accent">{ev.title}</h4>
                          {ev.description && (
                            <p className="mt-0.5 text-xs text-muted line-clamp-2">{ev.description}</p>
                          )}
                        </div>
                        {ev.category && (
                          <span className="shrink-0 rounded-full border border-divider bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                            {ev.category}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1 text-[11px] text-muted">
                          <Clock size={11} />
                          {fmt(ev.startTime)} – {fmt(ev.endTime)}
                        </div>
                        {ev.tags && ev.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {ev.tags.map((t) => (
                              <span key={t} className="rounded-full border border-divider bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted">
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
