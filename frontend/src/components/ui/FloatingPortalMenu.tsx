import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/src/lib/utils';
import { computeFloatingMenuRect, type FloatingMenuRect } from '@/src/lib/floatingMenuPosition';

export const FLOATING_MENU_Z_INDEX = 99999;

export function FloatingPortalMenu({
  open,
  anchor,
  children,
  estimatedHeight = 280,
  minWidth = 200,
  maxWidth,
  className,
  role = 'listbox',
  'aria-label': ariaLabel,
  onClose,
}: {
  open: boolean;
  anchor: HTMLElement | null;
  children: ReactNode;
  estimatedHeight?: number;
  minWidth?: number;
  maxWidth?: number;
  className?: string;
  role?: string;
  'aria-label'?: string;
  onClose?: () => void;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<FloatingMenuRect | null>(null);

  useEffect(() => {
    if (!open || !anchor) {
      setMenuStyle(null);
      return;
    }

    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      setMenuStyle(
        computeFloatingMenuRect(rect, {
          estimatedHeight,
          minWidth,
          maxWidth,
        }),
      );
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && anchor.contains(target)) return;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      onClose?.();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.();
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
  }, [open, anchor, estimatedHeight, minWidth, maxWidth, onClose]);

  if (!open || !menuStyle) return null;

  return createPortal(
    <div
      ref={menuRef}
      role={role}
      aria-label={ariaLabel}
      className={cn('inhouse-status-menu fixed overflow-auto rounded-xl p-1', className)}
      style={{
        left: menuStyle.left,
        top: menuStyle.top,
        width: menuStyle.width,
        maxHeight: menuStyle.maxHeight,
        zIndex: FLOATING_MENU_Z_INDEX,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
