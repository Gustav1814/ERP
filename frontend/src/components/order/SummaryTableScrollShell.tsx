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
  /** When true, viewport scroll position is preserved across row layout changes (inline edit). */
  lockScrollPosition?: boolean;
  /** Scroll position to pin while `lockScrollPosition` is active (from parent, captured before edit). */
  pinnedScroll?: { left: number; top: number } | null;
  horizontalScrollbarPosition?: 'none' | 'top' | 'bottom' | 'both';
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
function restoreViewportScroll(
  viewport: HTMLElement,
  bar: HTMLElement | null,
  left: number,
  top: number,
): void {
  if (viewport.scrollLeft !== left) viewport.scrollLeft = left;
  if (viewport.scrollTop !== top) viewport.scrollTop = top;
  if (bar && !bar.classList.contains('is-hidden') && bar.scrollLeft !== left) {
    bar.scrollLeft = left;
  }
}

export function SummaryTableScrollShell({
  children,
  className,
  scrollRef,
  horizontalScrollRef,
  lockScrollPosition = false,
  pinnedScroll = null,
  horizontalScrollbarPosition = 'bottom',
  'aria-label': ariaLabel = 'Summary table',
}: SummaryTableScrollShellProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const topHBarRef = useRef<HTMLDivElement | null>(null);
  const bottomHBarRef = useRef<HTMLDivElement | null>(null);
  const topHInnerRef = useRef<HTMLDivElement | null>(null);
  const bottomHInnerRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);
  const lockedScrollRef = useRef({ left: 0, top: 0 });
  const lockScrollPositionRef = useRef(lockScrollPosition);
  lockScrollPositionRef.current = lockScrollPosition;
  if (pinnedScroll) {
    lockedScrollRef.current = pinnedScroll;
  }

  const setViewportRef = useCallback(
    (node: HTMLDivElement | null) => {
      viewportRef.current = node;
      if (scrollRef) scrollRef.current = node;
      if (horizontalScrollRef) horizontalScrollRef.current = node;
    },
    [horizontalScrollRef, scrollRef],
  );

  const captureScroll = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    lockedScrollRef.current = {
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
  }, []);

  const applyLockedScroll = useCallback(() => {
    if (!lockScrollPositionRef.current) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const { left, top } = lockedScrollRef.current;
    restoreViewportScroll(viewport, topHBarRef.current, left, top);
    restoreViewportScroll(viewport, bottomHBarRef.current, left, top);
  }, []);

  const syncMetrics = useCallback(() => {
    const viewport = viewportRef.current;
    const bars = [topHBarRef.current, bottomHBarRef.current].filter(Boolean) as HTMLElement[];
    const inners = [topHInnerRef.current, bottomHInnerRef.current].filter(Boolean) as HTMLElement[];
    if (!viewport || bars.length === 0 || inners.length === 0) return;

    const tableWidth = measureTableWidth(viewport);
    for (const inner of inners) {
      inner.style.width = `${Math.max(tableWidth, 1)}px`;
      inner.style.height = '1px';
    }

    const hasOverflow = tableWidth > viewport.clientWidth + 2;
    for (const bar of bars) {
      bar.classList.toggle('is-hidden', !hasOverflow);
      bar.setAttribute('aria-hidden', hasOverflow ? 'false' : 'true');
    }

    if (!lockScrollPositionRef.current) {
      restoreViewportScroll(viewport, topHBarRef.current, viewport.scrollLeft, viewport.scrollTop);
      restoreViewportScroll(viewport, bottomHBarRef.current, viewport.scrollLeft, viewport.scrollTop);
    }
  }, []);

  const syncBarFromViewport = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || syncingRef.current) return;
    syncingRef.current = true;
    if (topHBarRef.current) topHBarRef.current.scrollLeft = viewport.scrollLeft;
    if (bottomHBarRef.current) bottomHBarRef.current.scrollLeft = viewport.scrollLeft;
    syncingRef.current = false;
  }, []);

  const syncViewportFromBar = useCallback((source: HTMLDivElement | null) => {
    const viewport = viewportRef.current;
    if (!viewport || !source || syncingRef.current) return;
    syncingRef.current = true;
    viewport.scrollLeft = source.scrollLeft;
    if (topHBarRef.current && topHBarRef.current !== source) topHBarRef.current.scrollLeft = source.scrollLeft;
    if (bottomHBarRef.current && bottomHBarRef.current !== source) bottomHBarRef.current.scrollLeft = source.scrollLeft;
    syncingRef.current = false;
  }, []);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    syncMetrics();
    const table = viewport.querySelector('table');
    const ro = new ResizeObserver(() => {
      syncMetrics();
      applyLockedScroll();
    });
    ro.observe(viewport);
    if (table) ro.observe(table);
    const mo = new MutationObserver((mutations) => {
      const structural = mutations.some(
        (mutation) =>
          mutation.type === 'childList' &&
          (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0),
      );
      syncMetrics();
      if (lockScrollPositionRef.current && structural) {
        applyLockedScroll();
      }
    });
    mo.observe(viewport, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [applyLockedScroll, captureScroll, syncMetrics]);

  useLayoutEffect(() => {
    if (pinnedScroll) {
      lockedScrollRef.current = pinnedScroll;
    }
  }, [pinnedScroll]);

  useLayoutEffect(() => {
    if (!lockScrollPosition) return;
    if (pinnedScroll) {
      lockedScrollRef.current = pinnedScroll;
    } else {
      captureScroll();
    }
    applyLockedScroll();
    const raf1 = requestAnimationFrame(() => {
      applyLockedScroll();
      requestAnimationFrame(applyLockedScroll);
    });
    return () => cancelAnimationFrame(raf1);
  }, [lockScrollPosition, pinnedScroll, captureScroll, applyLockedScroll]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onScroll = () => syncBarFromViewport();
    viewport.addEventListener('scroll', onScroll, { passive: true });
    return () => viewport.removeEventListener('scroll', onScroll);
  }, [syncBarFromViewport]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const shell = viewport?.closest('.erp-summary-table-scroll-shell');
    if (!viewport || !shell) return;

    const onWheel = (event: WheelEvent) => {
      const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!horizontal) return;
      const deltaX = event.shiftKey && event.deltaY !== 0 ? event.deltaY : event.deltaX;
      if (deltaX === 0) return;
      if (measureTableWidth(viewport) <= viewport.clientWidth) return;
      viewport.scrollLeft += deltaX;
      syncBarFromViewport();
      event.preventDefault();
    };

    // Capture on the shell so horizontal wheel works while focus is inside row inputs.
    shell.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => shell.removeEventListener('wheel', onWheel, { capture: true });
  }, [syncBarFromViewport]);

  const renderHorizontalBar = (position: 'top' | 'bottom') => {
    const ref = position === 'top' ? topHBarRef : bottomHBarRef;
    const innerRef = position === 'top' ? topHInnerRef : bottomHInnerRef;

    return (
      <div
        ref={ref}
        className={cn('erp-summary-table-scroll-x', position === 'top' && 'erp-summary-table-scroll-x--top')}
        onScroll={() => syncViewportFromBar(ref.current)}
        aria-label="Scroll table horizontally"
        role="scrollbar"
        aria-orientation="horizontal"
      >
        <div ref={innerRef} className="erp-summary-table-scroll-x-inner" />
      </div>
    );
  };

  const showTopBar = horizontalScrollbarPosition === 'top' || horizontalScrollbarPosition === 'both';
  const showBottomBar = horizontalScrollbarPosition === 'bottom' || horizontalScrollbarPosition === 'both';

  return (
    <div className={cn('erp-summary-table-scroll-host', className)}>
      <div className="erp-summary-table-scroll erp-summary-table-scroll-shell">
        {showTopBar ? renderHorizontalBar('top') : null}
        <div
          ref={setViewportRef}
          role="region"
          aria-label={ariaLabel}
          className="erp-summary-table-scroll-viewport"
        >
          <div className="erp-summary-table-scroll-table-wrap">{children}</div>
        </div>
        {showBottomBar ? renderHorizontalBar('bottom') : null}
      </div>
    </div>
  );
}
