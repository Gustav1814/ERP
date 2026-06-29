import { useMemo, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Empty } from '@/src/components/ui';
import type { ReportDatasetId, ReportRecord } from '@/src/features/reporting/reportingEngine';
import { buildPresetVisualizationData } from '@/src/lib/presetReportVisualization';

const CHART_COLORS = [
  'var(--accent)',
  'var(--sky)',
  'var(--emerald)',
  'var(--amber)',
  'var(--rose)',
  '#7c3aed',
  '#0891b2',
];

type PresetReportVisualizationProps = {
  records: ReportRecord[];
  dataset: ReportDatasetId;
  presetId: string;
  presetLabel: string;
  loading?: boolean;
};

function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; name?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-surface px-3 py-2 text-[11px] shadow-lg ring-1 ring-divider/40">
      <p className="font-semibold text-fg">{label}</p>
      <p className="mt-0.5 text-muted">{formatCount(Number(payload[0]?.value ?? 0))} records</p>
    </div>
  );
}

function InsightsShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <div className="erp-preset-insights-card rounded-2xl border p-4 md:p-5">
      <p className="text-sm font-semibold tracking-[-0.02em] text-fg">{title}</p>
      <p className="mt-1 text-[11px] text-muted">{subtitle}</p>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}

export function PresetReportVisualization({
  records,
  dataset,
  presetId,
  presetLabel,
  loading = false,
}: PresetReportVisualizationProps) {
  const viz = useMemo(
    () => buildPresetVisualizationData(records, presetId, dataset),
    [dataset, presetId, records],
  );

  if (loading) {
    return (
      <InsightsShell
        title="Preset insights"
        subtitle={`Loading visualization for ${presetLabel}...`}
      />
    );
  }

  if (records.length === 0) {
    return (
      <InsightsShell title="Preset insights" subtitle="No filtered records to visualize for this preset.">
        <Empty label="Apply a preset with matching records to see distribution and activity patterns." />
      </InsightsShell>
    );
  }

  const distributionTotal = viz.distribution.reduce((sum, item) => sum + item.value, 0);
  const trendPeak = Math.max(...viz.trend.map((item) => item.value), 1);
  const trendCeiling = Math.max(trendPeak, Math.ceil(trendPeak * 1.15));

  return (
    <div className="erp-preset-insights-card rounded-2xl border p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold tracking-[-0.02em] text-fg">Preset insights</p>
          <p className="mt-1 max-w-2xl text-[11px] text-muted">
            Distribution and activity patterns across {formatCount(viz.total)} filtered records in {presetLabel}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="erp-preset-insights-chip">{viz.spec.distributionTitle}</span>
          <span className="erp-preset-insights-chip">{viz.spec.trendTitle}</span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="erp-preset-insights-panel">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{viz.spec.distributionTitle}</p>
          <div className="mt-4 grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_11rem]">
            <div className="relative h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={viz.distribution}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={62}
                    outerRadius={96}
                    paddingAngle={2}
                    stroke="transparent"
                  >
                    {viz.distribution.map((entry, index) => (
                      <Cell key={entry.label} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCount(Number(value))} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Records</p>
                  <p className="mt-1 text-2xl font-black text-fg">{formatCount(distributionTotal)}</p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {viz.distribution.map((item, index) => {
                const percent = distributionTotal > 0 ? Math.round((item.value / distributionTotal) * 100) : 0;
                return (
                  <div key={item.label} className="flex items-center gap-2 text-[11px]">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    <span className="min-w-0 flex-1 truncate text-fg" title={item.label}>
                      {item.label}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-muted">
                      {formatCount(item.value)} · {percent}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="erp-preset-insights-panel">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{viz.spec.trendTitle}</p>
          <div className="mt-4 h-[240px] min-w-0">
            {viz.trend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={viz.trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="presetTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--divider)" strokeOpacity={0.35} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: 'var(--muted)' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, trendCeiling]}
                    tick={{ fontSize: 10, fill: 'var(--muted)' }}
                    tickLine={false}
                    axisLine={false}
                    width={36}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#presetTrendFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: 'var(--accent)' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty label="No dated activity in the current filter window." />
            )}
          </div>
        </div>
      </div>

      {viz.breakdown.length > 0 ? (
        <div className="erp-preset-insights-panel mt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{viz.spec.breakdownTitle}</p>
          <div className="mt-3 h-[180px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={viz.breakdown} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--divider)" strokeOpacity={0.35} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={108}
                  tick={{ fontSize: 10, fill: 'var(--muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="value" fill="var(--accent)" radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
