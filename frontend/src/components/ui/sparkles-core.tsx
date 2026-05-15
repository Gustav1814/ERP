import { useEffect, useId, useMemo, useState } from 'react';
import Particles, { initParticlesEngine } from '@tsparticles/react';
import type { Container, ISourceOptions } from '@tsparticles/engine';
import { loadSlim } from '@tsparticles/slim';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

export type SparklesCoreProps = {
  id?: string;
  className?: string;
  /** Canvas / engine background (use transparent to show parent) */
  background?: string;
  minSize?: number;
  maxSize?: number;
  speed?: number;
  particleColor?: string;
  particleDensity?: number;
  /** When true, fewer / softer sparkles for light backgrounds */
  darkMode?: boolean;
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SparklesCore({
  id,
  className,
  background = 'transparent',
  minSize,
  maxSize,
  speed,
  particleColor = '#ffffff',
  particleDensity,
  darkMode = true,
}: SparklesCoreProps) {
  const [init, setInit] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const generatedId = useId();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    let cancelled = false;
    initParticlesEngine(async (engine) => {
      await loadSlim(engine);
    }).then(() => {
      if (!cancelled) setInit(true);
    });
    return () => {
      cancelled = true;
    };
  }, [reducedMotion]);

  const particlesLoaded = async (_container?: Container) => {};

  const density = particleDensity ?? (darkMode ? 110 : 85);
  const min = minSize ?? (darkMode ? 0.8 : 0.6);
  const max = maxSize ?? (darkMode ? 2.6 : 2.2);
  const opacitySpeed = speed ?? (darkMode ? 3.2 : 2.4);

  const options: ISourceOptions = useMemo(() => {
    const moveSpeed = darkMode
      ? { min: 0.08, max: 0.55 }
      : { min: 0.06, max: 0.42 };
    return {
      background: {
        color: { value: background },
      },
      fullScreen: { enable: false, zIndex: 0 },
      fpsLimit: darkMode ? 90 : 75,
      detectRetina: true,
      interactivity: {
        events: {
          onClick: { enable: false, mode: 'push' },
          onHover: { enable: false, mode: 'repulse' },
          resize: true,
        },
        modes: {
          push: { quantity: darkMode ? 3 : 2 },
          repulse: { distance: 160, duration: 0.35 },
        },
      },
      particles: {
        color: { value: particleColor },
        move: {
          enable: true,
          direction: 'none',
          outModes: { default: 'out' },
          random: false,
          straight: false,
          speed: moveSpeed,
        },
        number: {
          value: density,
          density: { enable: true, width: 520, height: 520 },
        },
        opacity: {
          value: { min: 0.12, max: darkMode ? 0.85 : 0.55 },
          animation: {
            enable: true,
            speed: opacitySpeed,
            sync: false,
            mode: 'auto',
            startValue: 'random',
            destroy: 'none',
          },
        },
        shape: { type: 'circle' },
        size: {
          value: { min, max },
        },
        links: { enable: false },
      },
    };
  }, [background, darkMode, density, max, min, opacitySpeed, particleColor]);

  if (reducedMotion) {
    return <div className={cn(className)} aria-hidden />;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: init ? 1 : 0 }}
      transition={{ duration: 0.85, ease: 'easeOut' }}
      className={cn('pointer-events-none', className)}
    >
      {init ? (
        <Particles
          key={`${particleColor}-${darkMode ? 'd' : 'l'}`}
          id={id ?? generatedId}
          className="h-full w-full"
          particlesLoaded={particlesLoaded}
          options={options}
        />
      ) : null}
    </motion.div>
  );
}
