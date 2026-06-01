import { useCallback, useEffect, useRef, type RefObject } from 'react';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[role="listbox"], [role="combobox"]'));
}

function isArrowKey(key: string): boolean {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
}

/**
 * Arrow-key panning for wide/tall scroll regions (e.g. marketplace summary table).
 * When the container is visible on screen, arrow keys scroll it — no click, focus, or selection required.
 */
export function useArrowKeyScrollContainer(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  /** When set, horizontal arrow keys scroll this element instead of `ref`. */
  horizontalRef?: RefObject<HTMLElement | null>,
) {
  const visibleInViewportRef = useRef(false);

  const scrollByArrow = useCallback(
    (key: string): boolean => {
      const el = ref.current;
      if (!el) return false;
      const hEl = horizontalRef?.current ?? el;

      const hStep = Math.max(160, Math.floor(hEl.clientWidth * 0.18));
      const vStep = Math.max(56, Math.floor(el.clientHeight * 0.18));

      let deltaX = 0;
      let deltaY = 0;
      if (key === 'ArrowLeft') deltaX = -hStep;
      if (key === 'ArrowRight') deltaX = hStep;
      if (key === 'ArrowUp') deltaY = -vStep;
      if (key === 'ArrowDown') deltaY = vStep;

      const maxLeft = Math.max(0, hEl.scrollWidth - hEl.clientWidth);
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      let scrolled = false;

      if (deltaX !== 0 && maxLeft > 0) {
        const nextLeft = Math.max(0, Math.min(maxLeft, hEl.scrollLeft + deltaX));
        if (nextLeft !== hEl.scrollLeft) {
          hEl.scrollLeft = nextLeft;
          scrolled = true;
          const bar = hEl
            .closest('.erp-summary-table-scroll-shell')
            ?.querySelector<HTMLElement>('.erp-summary-table-scroll-x');
          if (bar) bar.scrollLeft = nextLeft;
        } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
          scrolled = true;
        }
      }

      if (deltaY !== 0 && maxTop > 0) {
        const nextTop = Math.max(0, Math.min(maxTop, el.scrollTop + deltaY));
        if (nextTop !== el.scrollTop) {
          el.scrollTop = nextTop;
          scrolled = true;
        }
      }

      return scrolled;
    },
    [horizontalRef, ref],
  );

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visibleInViewportRef.current = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.08);
      },
      { threshold: [0, 0.08, 0.2] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, ref]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const el = ref.current;
      if (!el || !visibleInViewportRef.current) return;
      if (!isArrowKey(event.key)) return;

      const hEl = horizontalRef?.current ?? el;
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        isEditableElement(active) &&
        !el.contains(active) &&
        !hEl.contains(active)
      ) {
        return;
      }

      if (scrollByArrow(event.key)) {
        window.getSelection()?.removeAllRanges();
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled, ref, scrollByArrow]);

  /** Prevents accidental text selection while using arrow keys on the table. */
  const scrollContainerClassName = 'select-none';
  return { scrollContainerClassName };
}
