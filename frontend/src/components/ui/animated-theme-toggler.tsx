import { useCallback, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { flushSync } from 'react-dom';

export type TransitionVariant =
  | 'circle'
  | 'square'
  | 'triangle'
  | 'diamond'
  | 'hexagon'
  | 'rectangle'
  | 'star';

interface AnimatedThemeTogglerProps {
  darkMode: boolean;
  setDarkMode: (fn: (v: boolean) => boolean) => void;
  duration?: number;
  variant?: TransitionVariant;
  fromCenter?: boolean;
  glassBorder?: string;
  inputBg?: string;
  cardShine?: string;
  textSecondary?: string;
}

function polygonCollapsed(cx: number, cy: number, n: number) {
  return `polygon(${Array.from({ length: n }, () => `${cx}px ${cy}px`).join(', ')})`;
}

function getClipPaths(
  variant: TransitionVariant,
  cx: number, cy: number,
  maxR: number,
  vw: number, vh: number,
): [string, string] {
  switch (variant) {
    case 'circle':
      return [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxR}px at ${cx}px ${cy}px)`];
    case 'square': {
      const h = Math.max(cx, vw - cx, cy, vh - cy) * 1.05;
      const end = [`${cx-h}px ${cy-h}px`,`${cx+h}px ${cy-h}px`,`${cx+h}px ${cy+h}px`,`${cx-h}px ${cy+h}px`].join(', ');
      return [polygonCollapsed(cx, cy, 4), `polygon(${end})`];
    }
    case 'triangle': {
      const s = maxR * 2.2, dx = (Math.sqrt(3) / 2) * s;
      const v = [`${cx}px ${cy-s}px`,`${cx+dx}px ${cy+0.5*s}px`,`${cx-dx}px ${cy+0.5*s}px`].join(', ');
      return [polygonCollapsed(cx, cy, 3), `polygon(${v})`];
    }
    case 'diamond': {
      const R = maxR * Math.SQRT2;
      const v = [`${cx}px ${cy-R}px`,`${cx+R}px ${cy}px`,`${cx}px ${cy+R}px`,`${cx-R}px ${cy}px`].join(', ');
      return [polygonCollapsed(cx, cy, 4), `polygon(${v})`];
    }
    case 'hexagon': {
      const R = maxR * Math.SQRT2;
      const verts = Array.from({ length: 6 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        return `${cx + R * Math.cos(a)}px ${cy + R * Math.sin(a)}px`;
      });
      return [polygonCollapsed(cx, cy, 6), `polygon(${verts.join(', ')})`];
    }
    case 'rectangle': {
      const hw = Math.max(cx, vw - cx), hh = Math.max(cy, vh - cy);
      const v = [`${cx-hw}px ${cy-hh}px`,`${cx+hw}px ${cy-hh}px`,`${cx+hw}px ${cy+hh}px`,`${cx-hw}px ${cy+hh}px`].join(', ');
      return [polygonCollapsed(cx, cy, 4), `polygon(${v})`];
    }
    case 'star': {
      const R = maxR * Math.SQRT2 * 1.03, inner = 0.42;
      const star = (r: number) => {
        const verts: string[] = [];
        for (let i = 0; i < 5; i++) {
          const oa = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          verts.push(`${cx + r * Math.cos(oa)}px ${cy + r * Math.sin(oa)}px`);
          const ia = oa + Math.PI / 5;
          verts.push(`${cx + r * inner * Math.cos(ia)}px ${cy + r * inner * Math.sin(ia)}px`);
        }
        return `polygon(${verts.join(', ')})`;
      };
      return [star(Math.max(2, R * 0.025)), star(R)];
    }
    default:
      return [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxR}px at ${cx}px ${cy}px)`];
  }
}

export function AnimatedThemeToggler({
  darkMode,
  setDarkMode,
  duration = 400,
  variant = 'circle',
  fromCenter = false,
  glassBorder,
  inputBg,
  cardShine,
  textSecondary,
}: AnimatedThemeTogglerProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  const toggle = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;

    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    let cx: number, cy: number;
    if (fromCenter) {
      cx = vw / 2; cy = vh / 2;
    } else {
      const r = btn.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    }
    const maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));

    const applyTheme = () => setDarkMode((v) => !v);

    if (typeof document.startViewTransition !== 'function') {
      applyTheme();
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

    const transition = document.startViewTransition(() => {
      flushSync(applyTheme);
    });

    transition.finished?.finally?.(cleanup) ?? cleanup();

    transition.ready?.then(() => {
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
  }, [darkMode, setDarkMode, variant, fromCenter, duration]);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggle}
      title={darkMode ? 'Light mode' : 'Dark mode'}
      className="flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 hover:scale-105"
      style={{
        borderColor: glassBorder ?? 'var(--divider)',
        color: textSecondary ?? 'var(--text-secondary)',
        background: inputBg ?? 'var(--bg-subtle)',
        boxShadow: `inset 0 1px 0 ${cardShine ?? 'var(--card-shine)'}`,
        backdropFilter: 'blur(10px)',
      }}
    >
      {darkMode ? <Sun size={16} /> : <Moon size={16} />}
      <span className="sr-only">Toggle theme</span>
    </button>
  );
}
