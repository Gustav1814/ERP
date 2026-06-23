import React, { useCallback, useEffect, useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { clsx } from 'clsx';

interface MagicCardProps {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  role?: string;
  'aria-modal'?: boolean | 'true' | 'false';
  'aria-label'?: string;
  gradientSize?: number;
  gradientFrom?: string;
  gradientTo?: string;
  glowFrom?: string;
  glowTo?: string;
  glowAngle?: number;
  glowSize?: number;
  glowBlur?: number;
  glowOpacity?: number;
  isDark?: boolean;
  disableEffects?: boolean;
}

export function MagicCard({
  children,
  className,
  style,
  onClick,
  role,
  'aria-modal': ariaModal,
  'aria-label': ariaLabel,
  gradientSize = 220,
  gradientFrom = 'var(--accent)',
  gradientTo = 'var(--indigo)',
  glowFrom = 'var(--accent)',
  glowTo = 'var(--indigo)',
  glowAngle = 90,
  glowSize = 320,
  glowBlur = 55,
  glowOpacity = 0.5,
  isDark = false,
  disableEffects = false,
}: MagicCardProps) {
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);
  const orbX = useSpring(mouseX, { stiffness: 250, damping: 30, mass: 0.6 });
  const orbY = useSpring(mouseY, { stiffness: 250, damping: 30, mass: 0.6 });
  const orbVisible = useSpring(0, { stiffness: 300, damping: 35 });
  const glowOpacityRef = useRef(glowOpacity);

  useEffect(() => {
    glowOpacityRef.current = isDark ? glowOpacity : glowOpacity * 0.45;
  }, [glowOpacity, isDark]);

  const reset = useCallback(
    (reason: 'enter' | 'leave' | 'global' | 'init' = 'leave') => {
      orbVisible.set(reason === 'enter' ? glowOpacityRef.current : 0);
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
      className={clsx('group relative isolate overflow-hidden rounded-[inherit]', className)}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => reset('leave')}
      onPointerEnter={() => reset('enter')}
      onClick={onClick}
      role={role}
      aria-modal={ariaModal}
      aria-label={ariaLabel}
      style={style}
    >
      {!disableEffects ? (
        <>
          {/* Animated 1px border ring — mask punches out interior so only border shows */}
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
          {/* Cursor-following orb glow */}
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
              mixBlendMode: isDark ? 'screen' : 'soft-light',
              willChange: 'transform, opacity',
            }}
          />
        </>
      ) : null}
      <div className="relative z-30">{children}</div>
    </motion.div>
  );
}
