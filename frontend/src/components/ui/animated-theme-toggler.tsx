import { type ComponentPropsWithoutRef, useCallback, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { flushSync } from 'react-dom';
import { clsx } from 'clsx';

type TransitionVariant = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'star';

interface AnimatedThemeTogglerProps extends ComponentPropsWithoutRef<'button'> {
  isDark: boolean;
  onToggle: () => void;
  duration?: number;
  variant?: TransitionVariant;
}

function polygonCollapsed(cx: number, cy: number, n: number) {
  return `polygon(${Array.from({ length: n }, () => `${cx}px ${cy}px`).join(', ')})`;
}

function getClipPaths(
  variant: TransitionVariant,
  cx: number,
  cy: number,
  maxR: number,
  vw: number,
  vh: number,
): [string, string] {
  switch (variant) {
    case 'circle':
      return [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxR}px at ${cx}px ${cy}px)`];
    case 'square': {
      const h = Math.max(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) * 1.05;
      const end = `${cx - h}px ${cy - h}px, ${cx + h}px ${cy - h}px, ${cx + h}px ${cy + h}px, ${cx - h}px ${cy + h}px`;
      return [polygonCollapsed(cx, cy, 4), `polygon(${end})`];
    }
    case 'triangle': {
      const s = maxR * 2.2;
      const dx = (Math.sqrt(3) / 2) * s;
      return [polygonCollapsed(cx, cy, 3), `polygon(${cx}px ${cy - s}px, ${cx + dx}px ${cy + 0.5 * s}px, ${cx - dx}px ${cy + 0.5 * s}px)`];
    }
    case 'diamond': {
      const R = maxR * Math.SQRT2;
      return [polygonCollapsed(cx, cy, 4), `polygon(${cx}px ${cy - R}px, ${cx + R}px ${cy}px, ${cx}px ${cy + R}px, ${cx - R}px ${cy}px)`];
    }
    case 'hexagon': {
      const R = maxR * Math.SQRT2;
      const verts = Array.from({ length: 6 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        return `${cx + R * Math.cos(a)}px ${cy + R * Math.sin(a)}px`;
      });
      return [polygonCollapsed(cx, cy, 6), `polygon(${verts.join(', ')})`];
    }
    case 'star': {
      const R = maxR * Math.SQRT2 * 1.03;
      const inner = 0.42;
      const star = (r: number) => Array.from({ length: 5 }, (_, i) => {
        const oa = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const ia = oa + Math.PI / 5;
        return `${cx + r * Math.cos(oa)}px ${cy + r * Math.sin(oa)}px, ${cx + r * inner * Math.cos(ia)}px ${cy + r * inner * Math.sin(ia)}px`;
      }).join(', ');
      return [`polygon(${star(Math.max(2, R * 0.025))})`, `polygon(${star(R)})`];
    }
    default:
      return [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxR}px at ${cx}px ${cy}px)`];
  }
}

export function AnimatedThemeToggler({
  isDark,
  onToggle,
  duration = 400,
  variant = 'circle',
  className,
  ...props
}: AnimatedThemeTogglerProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleClick = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) { onToggle(); return; }

    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const { top, left, width, height } = btn.getBoundingClientRect();
    const cx = left + width / 2;
    const cy = top + height / 2;
    const maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));

    if (typeof document.startViewTransition !== 'function') {
      onToggle();
      return;
    }

    const clipPath = getClipPaths(variant, cx, cy, maxR, vw, vh);
    const root = document.documentElement;
    root.dataset.magicuiThemeVt = 'active';
    root.style.setProperty('--magicui-theme-toggle-vt-duration', `${duration}ms`);
    root.style.setProperty('--magicui-theme-vt-clip-from', clipPath[0]);

    const cleanup = () => {
      delete root.dataset.magicuiThemeVt;
      root.style.removeProperty('--magicui-theme-toggle-vt-duration');
      root.style.removeProperty('--magicui-theme-vt-clip-from');
    };

    const transition = document.startViewTransition(() => { flushSync(onToggle); });
    transition?.finished?.finally?.(cleanup);
    transition?.ready?.then?.(() => {
      document.documentElement.animate(
        { clipPath },
        {
          duration,
          easing: variant === 'star' ? 'linear' : 'ease-in-out',
          fill: 'forwards',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    });
  }, [isDark, onToggle, variant, duration]);

  return (
    <button
      type="button"
      ref={buttonRef}
      onClick={handleClick}
      className={clsx(className)}
      {...props}
    >
      {isDark ? <Sun size={16} /> : <Moon size={16} />}
      <span className="sr-only">{isDark ? 'Switch to light mode' : 'Switch to dark mode'}</span>
    </button>
  );
}
