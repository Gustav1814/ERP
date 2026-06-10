export type FloatingMenuRect = {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
};

const DEFAULT_PADDING = 8;
const DEFAULT_GAP = 6;

/**
 * Position a fixed popover within the viewport. Flips above the anchor when there
 * is not enough room below (common inside modals and near the bottom of the page).
 */
export function computeFloatingMenuRect(
  anchor: DOMRect,
  options: {
    estimatedHeight: number;
    minWidth: number;
    maxWidth?: number;
    gap?: number;
    padding?: number;
  },
): FloatingMenuRect {
  const padding = options.padding ?? DEFAULT_PADDING;
  const gap = options.gap ?? DEFAULT_GAP;
  const estimatedHeight = options.estimatedHeight;
  const width = options.maxWidth
    ? Math.min(Math.max(options.minWidth, anchor.width), options.maxWidth)
    : Math.max(options.minWidth, anchor.width);

  let left = anchor.left;
  if (left + width > window.innerWidth - padding) {
    left = window.innerWidth - padding - width;
  }
  if (left < padding) {
    left = padding;
  }

  const spaceBelow = window.innerHeight - anchor.bottom - padding;
  const spaceAbove = anchor.top - padding;
  const openBelow = spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove;

  let top: number;
  let maxHeight: number;

  if (openBelow) {
    top = anchor.bottom + gap;
    maxHeight = Math.max(120, Math.min(estimatedHeight, spaceBelow - gap));
  } else {
    maxHeight = Math.max(120, Math.min(estimatedHeight, spaceAbove - gap));
    top = anchor.top - gap - maxHeight;
  }

  if (top < padding) {
    top = padding;
    maxHeight = Math.max(120, window.innerHeight - padding * 2);
  }
  if (top + maxHeight > window.innerHeight - padding) {
    maxHeight = Math.max(120, window.innerHeight - padding - top);
  }

  return { left, top, width, maxHeight };
}
