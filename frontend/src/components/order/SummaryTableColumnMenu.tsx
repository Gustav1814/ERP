import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Columns3 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import {
  SUMMARY_TABLE_COLUMNS,
  type SummaryColumnId,
} from '@/src/lib/summaryTableColumns';

type Props = {
  visibleColumns: Set<SummaryColumnId>;
  onChange: (next: Set<SummaryColumnId>) => void;
};

const PANEL_MIN_WIDTH = 300;
const PANEL_MAX_HEIGHT = 320;

export function SummaryTableColumnMenu({ visibleColumns, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<{ left: number; top: number; width: number } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.max(PANEL_MIN_WIDTH, rect.width);
      let left = rect.right - width;
      left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
      const top = rect.top - 8;
      setPanelStyle({ left, top, width });
    };

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && triggerRef.current?.contains(target)) return;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    updatePosition();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  const toggle = (id: SummaryColumnId) => {
    const next = new Set(visibleColumns);
    if (next.has(id)) {
      if (next.size <= 1) return;
      next.delete(id);
    } else {
      next.add(id);
    }
    onChange(next);
  };

  const showAll = () => {
    onChange(new Set(SUMMARY_TABLE_COLUMNS.map((c) => c.id)));
  };

  const visibleCount = visibleColumns.size;
  const totalCount = SUMMARY_TABLE_COLUMNS.length;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          'btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs',
          open && 'ring-2 ring-accent/25',
        )}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Columns3 size={14} aria-hidden />
        Columns
        <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted">
          {visibleCount}/{totalCount}
        </span>
      </button>

      {open && panelStyle
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="Choose visible columns"
              className="erp-columns-popover fixed z-[10000] rounded-xl border p-3 shadow-2xl"
              style={{
                left: panelStyle.left,
                top: panelStyle.top,
                width: panelStyle.width,
                transform: 'translateY(-100%)',
                maxHeight: PANEL_MAX_HEIGHT,
              }}
            >
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-divider pb-3">
                <div>
                  <p className="text-xs font-semibold text-fg">Visible columns</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {visibleCount} of {totalCount} shown
                  </p>
                </div>
                <button
                  type="button"
                  className="shrink-0 rounded-lg border border-divider bg-subtle px-2.5 py-1 text-[11px] font-semibold text-fg transition-colors hover:border-accent/30 hover:text-accent"
                  onClick={showAll}
                >
                  Show all
                </button>
              </div>
              <ul className="grid max-h-52 grid-cols-2 gap-x-3 gap-y-0.5 overflow-y-auto pr-1">
                {SUMMARY_TABLE_COLUMNS.map((col) => {
                  const checked = visibleColumns.has(col.id);
                  const locked = checked && visibleColumns.size <= 1;
                  return (
                    <li key={col.id}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition-colors hover:bg-subtle',
                          locked && 'cursor-not-allowed opacity-50',
                        )}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 rounded border-divider accent-[var(--accent)]"
                          checked={checked}
                          disabled={locked}
                          onChange={() => toggle(col.id)}
                        />
                        <span className="truncate text-fg">{col.label}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
