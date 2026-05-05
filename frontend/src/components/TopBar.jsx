import { Bell, LogOut, Moon, Search, Sun } from 'lucide-react';

export default function TopBar({ darkMode, setDarkMode, t, userEmail, onLogout }) {
  return (
    <header className="flex items-center justify-between gap-4 py-4">
      {/* Search */}
      <div
        className="flex max-w-md flex-1 items-center gap-3 rounded-xl border px-4 py-2.5 transition-all duration-300 ease-out"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${t.inputBg} 88%, transparent), ${t.inputBg})`,
          borderColor: t.glassBorder,
          boxShadow: `0 2px 12px ${t.cardShadow}, inset 0 1px 0 ${t.cardShine}`,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        }}
      >
        <Search size={16} style={{ color: t.textSecondary }} />
        <input
          placeholder="Search..."
          className="flex-1 bg-transparent text-[13px] font-medium outline-none"
          style={{ color: t.text }}
        />
      </div>

      <div className="flex items-center gap-2">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 hover:scale-105"
          style={{
            borderColor: t.glassBorder,
            color: t.textSecondary,
            background: t.inputBg,
            boxShadow: `inset 0 1px 0 ${t.cardShine}`,
            backdropFilter: 'blur(10px)',
          }}
          title={darkMode ? 'Light mode' : 'Dark mode'}
        >
          {darkMode ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* Notifications */}
        <button
          type="button"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 hover:scale-105"
          style={{
            borderColor: t.glassBorder,
            color: t.textSecondary,
            background: t.inputBg,
            boxShadow: `inset 0 1px 0 ${t.cardShine}`,
            backdropFilter: 'blur(10px)',
          }}
        >
          <Bell size={16} />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: t.accent }} />
        </button>

        {/* Profile */}
        <div
          className="flex items-center gap-2.5 rounded-xl border py-1.5 pl-1.5 pr-3 transition-shadow duration-300"
          style={{
            borderColor: t.glassBorder,
            background: `linear-gradient(120deg, color-mix(in srgb, ${t.inputBg} 75%, transparent), ${t.inputBg})`,
            boxShadow: `0 4px 16px ${t.cardShadow}, inset 0 1px 0 ${t.cardShine}`,
            backdropFilter: 'blur(12px)',
          }}
        >
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold"
            style={{
              background: `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`,
              color: '#fff',
            }}
          >
            RA
          </div>
          <div className="hidden sm:block">
            <div className="text-[12px] font-semibold leading-tight" style={{ color: t.text }}>
              {userEmail?.split('@')[0] || 'Admin'}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="ml-1 flex h-6 w-6 items-center justify-center rounded transition-colors"
            style={{ color: t.textSecondary }}
            title="Sign out"
          >
            <LogOut size={13} />
          </button>
        </div>
      </div>
    </header>
  );
}
