import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import {
  filterJourneyOrderOptions,
  formatJourneyOrderOptionLabel,
  type JourneyOrderOption,
} from '@/src/lib/reportOrderJourneyPicker';

type ReportOrderJourneyPickerProps = {
  options: JourneyOrderOption[];
  value: number | null;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (orderId: number) => void;
  onSubmit: (query: string) => void;
  onClear: () => void;
  disabled?: boolean;
  loading?: boolean;
  presetOrderCount: number;
  placeholder?: string;
};

export function ReportOrderJourneyPicker({
  options,
  value,
  query,
  onQueryChange,
  onSelect,
  onSubmit,
  onClear,
  disabled = false,
  loading = false,
  presetOrderCount,
  placeholder = 'Search or enter order ID',
}: ReportOrderJourneyPickerProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const filteredOptions = useMemo(
    () => filterJourneyOrderOptions(options, query),
    [options, query],
  );

  const selectedOption = useMemo(
    () => (value != null ? options.find((option) => option.id === value) ?? null : null),
    [options, value],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const helperText = loading
    ? 'Loading orders for the current preset...'
    : presetOrderCount > 0
      ? `${presetOrderCount.toLocaleString()} orders in current filters`
      : 'No orders match the current preset filters';

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.min(current + 1, Math.max(filteredOptions.length - 1, 0)));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const activeOption = filteredOptions[activeIndex];
      if (open && activeOption) {
        onSelect(activeOption.id);
        setOpen(false);
        return;
      }
      onSubmit(query);
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative w-full sm:w-80">
      <div className="relative">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={query}
          disabled={disabled || loading}
          placeholder={placeholder}
          spellCheck={false}
          className="h-10 w-full rounded-xl border border-divider bg-surface pl-9 pr-16 text-[12px] text-fg outline-none transition focus:border-accent/60 disabled:cursor-not-allowed disabled:opacity-60"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {query || value != null ? (
            <button
              type="button"
              className="rounded-md p-1 text-muted transition hover:bg-subtle hover:text-fg"
              aria-label="Clear order selection"
              disabled={disabled || loading}
              onClick={() => {
                onClear();
                setOpen(false);
              }}
            >
              <X size={14} />
            </button>
          ) : null}
          <button
            type="button"
            className="rounded-md p-1 text-muted transition hover:bg-subtle hover:text-fg"
            aria-label="Toggle order suggestions"
            disabled={disabled || loading}
            onClick={() => setOpen((current) => !current)}
          >
            <ChevronDown size={14} className={open ? 'rotate-180 transition' : 'transition'} />
          </button>
        </div>
      </div>

      <p className="mt-1 text-[10px] text-muted">{helperText}</p>

      {open && !disabled && !loading ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-divider bg-surface py-1 shadow-lg"
        >
          {filteredOptions.length ? (
            filteredOptions.map((option, index) => {
              const isActive = index === activeIndex;
              const isSelected = value === option.id;
              return (
                <li key={option.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-[12px] ${
                      isActive ? 'bg-subtle text-fg' : 'text-fg hover:bg-subtle/80'
                    }`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      onSelect(option.id);
                      setOpen(false);
                    }}
                  >
                    <span className="truncate">{formatJourneyOrderOptionLabel(option)}</span>
                    {isSelected ? <span className="ml-2 shrink-0 text-[10px] text-muted">Selected</span> : null}
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-3 py-2 text-[12px] text-muted">
              {query.trim() ? 'No matching orders in current filters. Press Enter to look up any order.' : 'No orders in current filters.'}
            </li>
          )}
        </ul>
      ) : null}

      {selectedOption && !open ? (
        <p className="sr-only">Selected order {formatJourneyOrderOptionLabel(selectedOption)}</p>
      ) : null}
    </div>
  );
}
