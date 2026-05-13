import { useEffect, useState, type CSSProperties } from 'react';
import { clsx } from 'clsx';

interface MeteorsProps {
  number?: number;
  minDelay?: number;
  maxDelay?: number;
  minDuration?: number;
  maxDuration?: number;
  angle?: number;
  color?: string;
  className?: string;
}

export function Meteors({
  number = 6,
  minDelay = 0.2,
  maxDelay = 3,
  minDuration = 3,
  maxDuration = 8,
  angle = 215,
  color = 'var(--accent)',
  className,
}: MeteorsProps) {
  const [styles, setStyles] = useState<CSSProperties[]>([]);

  useEffect(() => {
    setStyles(
      Array.from({ length: number }, () => {
        const delay = (Math.random() * (maxDelay - minDelay) + minDelay).toFixed(2);
        const duration = Math.floor(Math.random() * (maxDuration - minDuration) + minDuration);
        return {
          '--angle': `${-angle}deg`,
          top: '-5%',
          left: `calc(0% + ${Math.floor(Math.random() * window.innerWidth)}px)`,
          animationDelay: `${delay}s`,
          animationDuration: `${duration}s`,
        } as CSSProperties;
      }),
    );
  }, [number, minDelay, maxDelay, minDuration, maxDuration, angle, color]);

  return (
    <>
      {styles.map((style, i) => (
        <span
          key={i}
          style={style}
          className={clsx(
            'animate-meteor pointer-events-none absolute size-0.5 rotate-(--angle) rounded-full',
            'shadow-[0_0_0_1px_rgba(255,255,255,0.08)]',
            className,
          )}
          aria-hidden="true"
        >
          <div
            className="pointer-events-none absolute top-1/2 -z-10 h-px w-[50px] -translate-y-1/2"
            style={{
              background: `linear-gradient(to right, ${color}, transparent)`,
            }}
          />
        </span>
      ))}
    </>
  );
}
