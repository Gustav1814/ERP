import { Bell, ChevronDown, Command, LogOut, Moon, Search, Sun } from 'lucide-react';

export default function TopBar({ darkMode, setDarkMode, t, userEmail, onLogout }) {
  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <div
        className="group flex max-w-lg flex-1 items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-200"
        style={{
          background: `linear-gradient(135deg, ${t.inputBg}, color-mix(in srgb, ${t.bgCard} 95%, ${t.accent} 5%))`,
          border: `1px solid ${t.border}`,
          boxShadow: `0 4px 16px ${t.glow}`,
        }}
      >
        <Search size={18} style={{ color: t.textSecondary, opacity: 0.6 }} />
        <input
          placeholder="Search anything..."
          className="flex-1 bg-transparent text-[14px] font-medium outline-none"
          style={{ color: t.text }}
        />
        <div
          className="flex items-center gap-1 rounded-lg px-2 py-1"
          style={{ backgroundColor: t.inputBg, border: `1px solid ${t.border}` }}
        >
          <Command size={11} style={{ color: t.textSecondary, opacity: 0.6 }} />
          <span className="text-[11px] font-medium" style={{ color: t.textSecondary, opacity: 0.6 }}>K</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          className="flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-200 hover:scale-105"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 12px ${t.glow}`,
          }}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? (
            <Sun size={18} style={{ color: t.amber }} />
          ) : (
            <Moon size={18} style={{ color: t.accent }} />
          )}
        </button>

        <button
          type="button"
          className="relative flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-200 hover:scale-105"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 12px ${t.glow}`,
          }}
        >
          <Bell size={18} style={{ color: t.textSecondary }} />
          <span className="absolute right-2.5 top-2.5 flex h-2 w-2">
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
              style={{ backgroundColor: t.accent }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{ backgroundColor: t.accent, boxShadow: `0 0 6px ${t.accent}` }}
            />
          </span>
        </button>

        <div
          className="flex items-center gap-3 rounded-2xl py-2 pl-2 pr-2 transition-all duration-200 hover:scale-[1.02]"
          style={{
            backgroundColor: t.bgCard,
            border: `1px solid ${t.border}`,
            boxShadow: `0 4px 16px ${t.glow}`,
          }}
        >
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold"
            style={{
              background: `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`,
              color: t.textOnAccent,
              boxShadow: `0 4px 10px ${t.glow}`,
            }}
          >
            RA
          </div>
          <div className="hidden min-w-0 sm:block">
            <div className="text-[13px] font-semibold leading-tight" style={{ color: t.text }}>
              Rafay Ahmed
            </div>
            <div className="text-[11px] font-medium" style={{ color: t.textSecondary, opacity: 0.7 }}>
              {userEmail || 'Administrator'}
            </div>
          </div>
          <ChevronDown size={14} style={{ color: t.textSecondary, opacity: 0.5 }} />
          <button
            type="button"
            onClick={onLogout}
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:bg-subtle"
            style={{ borderColor: t.border, color: t.textSecondary }}
            title="Sign out"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
