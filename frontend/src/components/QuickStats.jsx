import { Building2, CheckCircle2, Clock, XCircle } from 'lucide-react';

const iconMap = {
  companies: Building2,
  success: CheckCircle2,
  pending: Clock,
  failed: XCircle,
};

export default function QuickStats({ rows, t }) {
  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const Icon = iconMap[row.icon] || Building2;
        return (
          <div
            key={row.label}
            className="flex items-center gap-3 rounded-xl border px-3 py-2"
            style={{ borderColor: t.border, backgroundColor: t.bgCard }}
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${row.color}1F` }}
            >
              <Icon size={14} style={{ color: row.color }} />
            </div>
            <div className="flex-1">
              <div className="text-xs" style={{ color: t.textSecondary }}>
                {row.label}
              </div>
              <div className="text-sm font-semibold" style={{ color: t.text }}>
                {row.value}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
