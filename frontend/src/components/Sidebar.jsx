import {
  BarChart3,
  Building2,
  GitMerge,
  Key,
  LayoutDashboard,
  ListOrdered,
  Settings,
  Shield,
  Workflow,
} from 'lucide-react';

const iconMap = {
  dashboard: LayoutDashboard,
  companies: Building2,
  orders: ListOrdered,
  tokens: Key,
  idempotency: Shield,
  push: Workflow,
  mapping: GitMerge,
  settings: Settings,
};

export default function Sidebar({ navItems, activeNav, setActiveNav, t }) {
  return (
    <aside
      className="flex h-full w-64 shrink-0 flex-col"
      style={{
        backgroundColor: t.bgSidebar,
        borderRight: `1px solid ${t.border}`,
      }}
    >
      <div className="p-6">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-lg font-bold shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`,
              color: t.textOnAccent,
              boxShadow: `0 8px 24px ${t.glow}`,
            }}
          >
            HB
          </div>
          <div>
            <div className="text-[15px] font-semibold tracking-tight" style={{ color: t.sidebarText }}>
              HB ERP
            </div>
            <div className="text-[11px] font-medium uppercase tracking-widest" style={{ color: t.sidebarMuted, opacity: 0.7 }}>
              Operations Suite
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-4 pb-4">
        <div className="mb-3 px-3 text-[10px] font-bold uppercase tracking-widest" style={{ color: t.sidebarMuted, opacity: 0.5 }}>
          Navigation
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = iconMap[item.id] || BarChart3;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-all duration-200"
                style={{
                  color: active ? t.sidebarText : t.sidebarMuted,
                  backgroundColor: active ? t.bgSidebarActive : 'transparent',
                  boxShadow: active ? `0 4px 12px ${t.glow}, inset 0 1px 0 rgba(255,255,255,0.06)` : 'none',
                }}
              >
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200"
                  style={{
                    backgroundColor: active ? `${t.accent}22` : 'transparent',
                  }}
                >
                  <Icon size={18} strokeWidth={active ? 2.25 : 1.75} />
                </div>
                <span className="flex-1">{item.label}</span>
                {active && (
                  <div
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: t.accent,
                      boxShadow: `0 0 8px ${t.accent}`,
                    }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4">
        <div
          className="rounded-2xl p-4"
          style={{
            background: `linear-gradient(135deg, ${t.bgSidebarActive}, transparent)`,
            border: `1px solid ${t.border}`,
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: t.green,
                boxShadow: `0 0 10px ${t.green}`,
                animation: 'pulse 2s infinite',
              }}
            />
            <span className="text-xs font-medium" style={{ color: t.sidebarText }}>
              All systems operational
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]" style={{ color: t.sidebarMuted, opacity: 0.7 }}>
            <span>API latency</span>
            <span className="font-mono font-medium" style={{ color: t.sidebarText }}>45ms</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
