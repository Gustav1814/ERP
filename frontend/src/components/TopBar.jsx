import { LogOut } from 'lucide-react';
import { AnimatedThemeToggler } from './ui/animated-theme-toggler';
import NotificationBell from './NotificationBell';

export default function TopBar({ darkMode, setDarkMode, t, userEmail, onLogout }) {
  const profileName = userEmail?.split('@')[0]?.trim() || 'Admin';
  const nameParts = profileName.split(/[^a-zA-Z0-9]+/).filter(Boolean);
  const profileInitials =
    nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : profileName.slice(0, 2).toUpperCase();

  return (
    <header className="flex items-center justify-between gap-4 py-3">
      {/* Spacer (search bar hidden — not in use) */}
      <div className="flex-1" />

      <div className="flex items-center gap-2">
        {/* Theme Toggle */}
        <AnimatedThemeToggler
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          glassBorder={t.glassBorder}
          inputBg={t.inputBg}
          cardShine={t.cardShine}
          textSecondary={t.textSecondary}
        />


        <NotificationBell t={t} />

        {/* Profile */}
        <div
          className="flex items-center gap-2.5 rounded-xl border py-1.5 pl-1.5 pr-3 transition-shadow duration-300"
          style={{
            borderColor: t.glassBorder,
            background: `linear-gradient(120deg, color-mix(in srgb, ${t.inputBg} 75%, transparent), ${t.inputBg})`,
            boxShadow: `0 4px 16px ${t.cardShadow}, inset 0 1px 0 ${t.cardShine}`,
            backdropFilter: 'blur(12px)',
          }}
          aria-label={`Signed in as ${profileName}`}
        >
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold"
            style={{
              background: `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`,
              color: '#fff',
            }}
          >
            {profileInitials}
          </div>
          <div className="hidden sm:block">
            <div className="text-[12px] font-semibold leading-tight" style={{ color: t.text }}>
              {profileName}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="ml-1 flex h-6 w-6 items-center justify-center rounded transition-colors"
            style={{ color: t.textSecondary }}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={13} />
          </button>
        </div>
      </div>
    </header>
  );
}
