import type { ReactNode } from 'react';

type Tone = 'neutral' | 'accent' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'pink' | 'sky' | 'indigo';
const alignStyles = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const;

const toneStyles: Record<Tone, string> = {
  neutral: 'bg-subtle text-muted border border-divider',
  accent: 'bg-accent/20 text-accent border border-accent/25',
  emerald: 'bg-emerald/20 text-emerald border border-emerald/25',
  amber: 'bg-amber/20 text-amber border border-amber/25',
  rose: 'bg-rose/20 text-rose border border-rose/25',
  cyan: 'bg-cyan/20 text-cyan border border-cyan/25',
  pink: 'bg-pink/20 text-pink border border-pink/25',
  sky: 'bg-sky/20 text-sky border border-sky/25',
  indigo: 'bg-indigo/20 text-indigo border border-indigo/25',
};

export function Pill({
  children,
  tone = 'neutral',
  className = '',
  nowrap = false,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  /** Keeps label on one line — use for short status/qualify chips. */
  nowrap?: boolean;
}) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${nowrap ? 'whitespace-nowrap' : ''} ${toneStyles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Dot({ tone = 'accent' }: { tone?: Tone }) {
  const color: Record<Tone, string> = {
    neutral: 'bg-muted',
    accent: 'bg-accent',
    emerald: 'bg-emerald',
    amber: 'bg-amber',
    rose: 'bg-rose',
    cyan: 'bg-cyan',
    pink: 'bg-pink',
    sky: 'bg-sky',
    indigo: 'bg-indigo',
  };
  return <span className={`h-1.5 w-1.5 rounded-full shadow-[0_0_4px_currentColor] ${color[tone]}`} />;
}

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div className={`glass-card ${padded ? 'p-6 md:p-7' : ''} ${className}`}>{children}</div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted opacity-70">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-[14px] text-muted leading-relaxed">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-3 self-start sm:self-auto">{actions}</div> : null}
    </div>
  );
}

export function KpiTile({
  label,
  value,
  delta,
  tone = 'accent',
  icon,
}: {
  label: string;
  value: string;
  delta?: string;
  tone?: Tone;
  icon?: ReactNode;
}) {
  const toneBg: Record<Tone, string> = {
    neutral: 'from-muted/15',
    accent: 'from-accent/20',
    emerald: 'from-emerald/20',
    amber: 'from-amber/20',
    rose: 'from-rose/20',
    cyan: 'from-cyan/20',
    pink: 'from-pink/20',
    sky: 'from-sky/20',
    indigo: 'from-indigo/20',
  };
  return (
    <div className="glass-card group relative overflow-hidden p-6 transition-all duration-300 hover:scale-[1.02]">
      <div
        className={`pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-gradient-to-br ${toneBg[tone]} to-transparent blur-3xl opacity-60 transition-opacity duration-500 group-hover:opacity-80`}
      />
      <div className="relative flex items-start justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted opacity-70">{label}</div>
        {icon ? (
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-subtle text-muted">
            {icon}
          </div>
        ) : null}
      </div>
      <div className="relative mt-5 font-display text-3xl font-bold leading-none text-fg tracking-tight">{value}</div>
      {delta ? (
        <div className="relative mt-2 text-[12px] text-muted font-medium">{delta}</div>
      ) : null}
    </div>
  );
}

export function Th({ children, align = 'left' }: { children: ReactNode; align?: 'left' | 'right' | 'center' }) {
  return (
    <th
      className={`text-[11px] font-semibold uppercase tracking-wider text-muted opacity-70 border-b border-divider bg-subtle/50 px-5 py-4 ${alignStyles[align]} first:rounded-tl-2xl last:rounded-tr-2xl`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = 'left',
  className = '',
}: {
  children: ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}) {
  return (
    <td className={`px-5 py-4 text-[13px] text-fg ${alignStyles[align]} ${className}`}>{children}</td>
  );
}

export function TableShell({
  children,
  className = '',
  tableClassName = '',
}: {
  children: ReactNode;
  className?: string;
  tableClassName?: string;
}) {
  return (
    <div className={`glass-card overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className={`min-w-full border-separate border-spacing-0 ${tableClassName}`}>{children}</table>
      </div>
    </div>
  );
}

export function Empty({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center rounded-2xl border border-dashed border-divider px-6 py-16 text-[13px] text-muted opacity-70">
      {label}
    </div>
  );
}
