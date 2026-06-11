import type { Key, ReactNode } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import type { DockWorkflowKpiCardConfig } from '@/src/lib/dockWorkflowMetrics';
import { MagicCard } from '@/src/components/ui/magic-card';

function MotionEnterCardGlow({ tone }: { tone: string }) {
  return (
    <div
      className="absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-[0.08] blur-2xl transition-opacity duration-500 group-hover:opacity-[0.16]"
      style={{ backgroundColor: tone }}
    />
  );
}

function MotionEnterCardValue({ children }: { children: ReactNode }) {
  return <div className="mt-3 font-display text-3xl font-bold leading-none text-fg">{children}</div>;
}

function DockWorkflowKpiCard({
  card,
  index,
}: {
  card: DockWorkflowKpiCardConfig;
  index: number;
  key?: Key;
}) {
  const Icon = card.icon;
  const gradientId = `dock-kpi-${index}`;
  const toneColor: Record<DockWorkflowKpiCardConfig['tone'], string> = {
    accent: 'var(--accent)',
    emerald: 'var(--emerald)',
    amber: 'var(--amber)',
    sky: 'var(--sky)',
  };

  return (
    <MagicCard
      className="glass-card kpi-float-animated rounded-2xl scheduled-kpi-enter"
      glowFrom={toneColor[card.tone]}
      glowTo="var(--indigo)"
      gradientFrom={`${toneColor[card.tone]}40`}
      gradientTo="var(--indigo)28"
      glowOpacity={0.5}
      style={{
        animation: `float-gentle ${6 + index * 0.7}s ease-in-out infinite, scheduled-fade-up 0.55s ease-out forwards`,
        animationDelay: `${index * 90}ms, ${index * 90}ms`,
      }}
    >
      <div className="p-5">
      <MotionEnterCardGlow tone={toneColor[card.tone]} />
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-subtle text-accent">
            <Icon size={16} />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{card.label}</span>
        </div>
        <MotionEnterCardValue>{card.value.toLocaleString()}</MotionEnterCardValue>
        <div className="mt-3 h-10">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={card.points}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={toneColor[card.tone]} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={toneColor[card.tone]} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <Area dataKey="y" type="monotone" stroke={toneColor[card.tone]} strokeWidth={1.5} fill={`url(#${gradientId})`} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      </div>
    </MagicCard>
  );
}

export function DockWorkflowAnimatedKpiCards({ cards }: { cards: DockWorkflowKpiCardConfig[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {cards.map((card, index) => (
        <DockWorkflowKpiCard key={card.label} card={card} index={index} />
      ))}
    </div>
  );
}
