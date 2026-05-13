import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'motion/react';
import { clsx } from 'clsx';

interface MagicCardProps {
  children?: React.ReactNode;
  className?: string;
  /** Mouse-follow spotlight size in px */
  gradientSize?: number;
  /** Orb glow start color (uses theme accent by default) */
  glowFrom?: string;
  /** Orb glow end color (uses theme secondary by default) */
  glowTo?: string;
  glowAngle?: number;
  glowSize?: number;
  glowBlur?: number;
  glowOpacity?: number;
  /** Whether the app is in dark mode — affects blend mode */
  isDark?: boolean;
  /** Border gradient start color */
  gradientFrom?: string;
  /** Border gradient end color */
  gradientTo?: string;
  style?: React.CSSProperties;
}

export function MagicCard({
  children,
  className,
  gradientSize = 200,
  gradientFrom = 'var(--accent)',
  gradientTo = 'var(--indigo)',
  glowFrom = 'var(--accent)',
  glowTo = 'var(--indigo)',
  glowAngle = 90,
  glowSize = 320,
  glowBlur = 55,
  glowOpacity = 0.55,
  isDark = false,
  style,
}: MagicCardProps) {
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const orbX = useSpring(mouseX, { stiffness: 250, damping: 30, mass: 0.6 });
  const orbY = useSpring(mouseY, { stiffness: 250, damping: 30, mass: 0.6 });
  const orbVisible = useSpring(0, { stiffness: 300, damping: 35 });

  const glowOpacityRef = useRef(glowOpacity);
  useEffect(() => { glowOpacityRef.current = glowOpacity; }, [glowOpacity]);

  const reset = useCallback(
    (reason: 'enter' | 'leave' | 'global' | 'init' = 'leave') => {
      if (reason === 'enter') orbVisible.set(glowOpacityRef.current);
      else orbVisible.set(0);
    },
    [orbVisible],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY],
  );

  useEffect(() => { reset('init'); }, [reset]);

  useEffect(() => {
    const handleOut = (e: PointerEvent) => { if (!e.relatedTarget) reset('global'); };
    const handleBlur = () => reset('global');
    const handleVis = () => { if (document.visibilityState !== 'visible') reset('global'); };
    window.addEventListener('pointerout', handleOut);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      window.removeEventListener('pointerout', handleOut);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [reset]);

  const borderGradient = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientFrom}, ${gradientTo}, transparent 100%)`;

  return (
    <motion.div
      className={clsx(
        'group relative isolate overflow-hidden rounded-[inherit]',
        className,
      )}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => reset('leave')}
      onPointerEnter={() => reset('enter')}
      style={style}
    >
      {/* Animated border overlay — 1px ring using mask, never touches card background */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
        style={{
          padding: '1px',
          background: borderGradient,
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />
      {/* Orb glow that follows cursor */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute z-20"
        style={{
          width: glowSize,
          height: glowSize,
          x: orbX,
          y: orbY,
          translateX: '-50%',
          translateY: '-50%',
          borderRadius: 9999,
          filter: `blur(${glowBlur}px)`,
          opacity: orbVisible,
          background: `linear-gradient(${glowAngle}deg, ${glowFrom}, ${glowTo})`,
          mixBlendMode: isDark ? 'screen' : 'multiply',
          willChange: 'transform, opacity',
        }}
      />
      <div className="relative z-30">{children}</div>
    </motion.div>
  );
}
