import { ArrowRight } from 'lucide-react';

export default function PriorityCard({ t }) {
  return (
    <div
      className="flex items-center justify-between rounded-2xl border p-5"
      style={{
        borderColor: t.border,
        backgroundImage: `linear-gradient(135deg, ${t.priorityGradientA}, ${t.priorityGradientB})`,
      }}
    >
      <div>
        <div className="metric-label mb-1" style={{ color: t.textSecondary }}>
          Priority Task
        </div>
        <div className="font-semibold" style={{ color: t.text }}>
          Configure new address mapping
        </div>
        <div className="mt-1 text-xs" style={{ color: t.textSecondary }}>
          12 pending leads awaiting address validation
        </div>
      </div>
      <button
        type="button"
        className="flex h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: t.accent }}
      >
        <ArrowRight size={18} style={{ color: '#FFFFFF' }} />
      </button>
    </div>
  );
}
