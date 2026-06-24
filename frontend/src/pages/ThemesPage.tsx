import { useMemo, useState } from 'react';
import { Palette, Sparkles } from 'lucide-react';
import { AnimatedThemeToggler } from '@/src/components/ui/animated-theme-toggler';
import ThemeAccentPicker from '@/src/components/ThemeAccentPicker';
import { Card, PageHeader, StatusNotice } from '@/src/components/ui';
import { saveWorkspaceTheme } from '@/src/lib/workspaceTheme';
import { ACCENT_OPTIONS, getTheme, normalizeAccentId } from '@/src/theme';

type ThemesPageProps = {
  accentId: string;
  darkMode: boolean;
  onAccentChange: (accentId: string) => void;
  onDarkModeChange: (darkMode: boolean) => void;
};

export default function ThemesPage({
  accentId,
  darkMode,
  onAccentChange,
  onDarkModeChange,
}: ThemesPageProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const resolvedAccent = normalizeAccentId(accentId);
  const selectedAccent = useMemo(
    () => ACCENT_OPTIONS.find((opt) => opt.id === resolvedAccent) ?? ACCENT_OPTIONS[0],
    [resolvedAccent],
  );
  const previewTheme = useMemo(() => getTheme(darkMode, resolvedAccent), [darkMode, resolvedAccent]);

  const persistTheme = async (nextAccentId: string, nextDarkMode: boolean) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await saveWorkspaceTheme({
        accent_id: normalizeAccentId(nextAccentId),
        theme_mode: nextDarkMode ? 'dark' : 'light',
      });
      setNotice('Workspace default theme updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save workspace theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleAccentChange = (nextAccentId: string) => {
    onAccentChange(nextAccentId);
    void persistTheme(nextAccentId, darkMode);
  };

  const handleDarkModeChange = (nextDarkMode: boolean) => {
    onDarkModeChange(nextDarkMode);
    void persistTheme(resolvedAccent, nextDarkMode);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Themes"
        description="Set the workspace default accent and color mode. Users who pick their own theme in the top bar keep their personal choice."
      />

      {error ? (
        <StatusNotice tone="error" title="Theme update failed">
          {error}
        </StatusNotice>
      ) : null}
      {notice ? (
        <StatusNotice tone="success" title="Theme saved">
          {notice}
        </StatusNotice>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)]">
        <Card className="space-y-5 px-5 py-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Palette size={18} />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-fg">Appearance</h2>
              <p className="mt-1 text-sm text-muted">
                Applies as the default for new sessions until a user chooses their own appearance in the top bar.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">Accent palette</div>
            <ThemeAccentPicker
              accentId={resolvedAccent}
              onAccentChange={handleAccentChange}
              disabled={saving}
            />
            <p className="text-sm text-muted">
              <span className="font-semibold text-fg">{selectedAccent.label}</span>
              {' — '}
              {selectedAccent.hint}
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-divider bg-subtle/40 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-fg">Color mode</div>
              <div className="text-xs text-muted">{darkMode ? 'Dark mode' : 'Light mode'}</div>
            </div>
            <AnimatedThemeToggler
              darkMode={darkMode}
              setDarkMode={(next) => {
                const resolved = typeof next === 'function' ? next(darkMode) : next;
                handleDarkModeChange(resolved);
              }}
              glassBorder={previewTheme.glassBorder}
              inputBg={previewTheme.inputBg}
              cardShine={previewTheme.cardShine}
              textSecondary={previewTheme.textSecondary}
            />
          </div>
        </Card>

        <Card className="overflow-hidden px-0 py-0">
          <div className="border-b border-divider px-5 py-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Sparkles size={16} className="text-accent" />
              Live preview
            </div>
          </div>
          <div
            className="p-5"
            style={{
              background: `linear-gradient(145deg, color-mix(in srgb, ${previewTheme.bg} 92%, ${previewTheme.accent}), ${previewTheme.bg})`,
            }}
          >
            <div
              className="rounded-2xl border p-5 shadow-lg"
              style={{
                borderColor: previewTheme.glassBorder,
                background: previewTheme.bgCard,
                boxShadow: `0 18px 40px ${previewTheme.glow}`,
              }}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted">Dashboard</div>
                  <div className="font-display text-xl font-semibold" style={{ color: previewTheme.text }}>
                    Workspace overview
                  </div>
                </div>
                <div
                  className="rounded-full px-3 py-1 text-xs font-semibold"
                  style={{ background: previewTheme.accentMuted, color: previewTheme.accent }}
                >
                  {selectedAccent.label}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {['Active orders', 'Pickups today'].map((label) => (
                  <div
                    key={label}
                    className="rounded-xl border px-3 py-3"
                    style={{
                      borderColor: previewTheme.border,
                      background: previewTheme.bgCardSoft,
                    }}
                  >
                    <div className="text-[11px] text-muted">{label}</div>
                    <div className="mt-1 text-lg font-bold" style={{ color: previewTheme.text }}>
                      128
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="mt-4 inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold text-white"
                style={{
                  background: `linear-gradient(135deg, ${previewTheme.avatarGradientA}, ${previewTheme.avatarGradientB})`,
                }}
              >
                Primary action
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
