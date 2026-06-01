import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '@/src/lib/utils';

type SummaryTableScrollShellProps = {
  children: ReactNode;
  className?: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  horizontalScrollRef?: RefObject<HTMLDivElement | null>;
  'aria-label'?: string;
};

function measureTableWidth(viewport: HTMLElement): number {
  const table = viewport.querySelector('table');
  if (!table) return 0;
  const el = table as HTMLElement;
  return Math.ceil(Math.max(el.scrollWidth, el.offsetWidth, el.getBoundingClientRect().width));
}

/**
 * Summary table scroll region (below the Summary Table toolbar).
 * - Vertical scroll in the grid area
 * - Horizontal track pinned to the bottom of this box (always visible when columns overflow)
 * - Sticky column headers via CSS on `th` (not `tr`)
 */
export function SummaryTableScrollShell({
  children,
  className,
  scrollRef,
  horizontalScrollRef,
  'aria-label': ariaLabel = 'Summary table',
}: SummaryTableScrollShellProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const hBarRef = useRef<HTMLDivElement | null>(null);
  const hInnerRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);

  const setViewportRef = useCallback(
    (node: HTMLDivElement | null) => {
      viewportRef.current = node;
      if (scrollRef) scrollRef.current = node;
      if (horizontalScrollRef) horizontalScrollRef.current = node;
    },
    [horizontalScrollRef, scrollRef],
  );

  const syncMetrics = useCallback(() => {
    const viewport = viewportRef.current;
    const inner = hInnerRef.current;
    const bar = hBarRef.current;
    if (!viewport || !inner || !bar) return;

    const tableWidth = measureTableWidth(viewport);
    inner.style.width = `${Math.max(tableWidth, 1)}px`;
    inner.style.height = '1px';

    const hasOverflow = tableWidth > bar.clientWidth + 2;
    bar.classList.toggle('is-hidden', !hasOverflow);
    bar.setAttribute('aria-hidden', hasOverflow ? 'false' : 'true');
  }, []);

  const syncBarFromViewport = useCallback(() => {
    const viewport = viewportRef.current;
    const bar = hBarRef.current;
    if (!viewport || !bar || syncingRef.current) return;
    syncingRef.current = true;
    bar.scrollLeft = viewport.scrollLeft;
    syncingRef.current = false;
  }, []);

  const syncViewportFromBar = useCallback(() => {
    const viewport = viewportRef.current;
    const bar = hBarRef.current;
    if (!viewport || !bar || syncingRef.current) return;
    syncingRef.current = true;
    viewport.scrollLeft = bar.scrollLeft;
    syncingRef.current = false;
  }, []);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    syncMetrics();
    const table = viewport.querySelector('table');
    const ro = new ResizeObserver(() => syncMetrics());
    ro.observe(viewport);
    if (table) ro.observe(table);
    const mo = new MutationObserver(() => syncMetrics());
    mo.observe(viewport, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [children, syncMetrics]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onScroll = () => syncBarFromViewport();
    viewport.addEventListener('scroll', onScroll, { passive: true });
    return () => viewport.removeEventListener('scroll', onScroll);
  }, [syncBarFromViewport]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      if (measureTableWidth(viewport) <= viewport.clientWidth) return;
      viewport.scrollLeft += event.deltaX;
      syncBarFromViewport();
      event.preventDefault();
    };

    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [syncBarFromViewport]);

  return (
    <div className={cn('erp-summary-table-scroll-host', className)}>
      <div className="erp-summary-table-scroll erp-summary-table-scroll-shell">
        <div
          ref={setViewportRef}
          role="region"
          aria-label={ariaLabel}
          className="erp-summary-table-scroll-viewport"
        >
          <div className="erp-summary-table-scroll-table-wrap">{children}</div>
        </div>
        <div
          ref={hBarRef}
          className="erp-summary-table-scroll-x"
          onScroll={syncViewportFromBar}
          aria-label="Scroll table horizontally"
          role="scrollbar"
          aria-orientation="horizontal"
        >
          <div ref={hInnerRef} className="erp-summary-table-scroll-x-inner" />
        </div>
      </div>
    </div>
  );
}
