import { FormEvent, useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { SparklesCore } from '../components/ui/sparkles-core';
import { DiaTextReveal } from '../components/ui/dia-text-reveal';
import { DEFAULT_ACCENT_ID, getTheme, normalizeAccentId, themeToCssVars } from '../theme';

type LoginPageProps = {
  darkMode: boolean;
  accentId?: string;
  onLogin: (email: string, password: string) => Promise<string | null>;
};

export default function LoginPage({ darkMode, accentId, onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const resolvedAccent = normalizeAccentId(accentId ?? DEFAULT_ACCENT_ID);
  const t = useMemo(() => getTheme(darkMode, resolvedAccent), [darkMode, resolvedAccent]);
  const cssVars = useMemo(() => themeToCssVars(t, darkMode), [t, darkMode]);
  const accentGrad = useMemo(
    () => `linear-gradient(135deg, ${t.accent}, ${t.chartB})`,
    [t.accent, t.chartB],
  );
  const inputBg = darkMode ? 'rgba(255,255,255,0.05)' : t.inputBg;

  /** Sparkles: cool neutrals on dark; accent-tinted on light so they read on pale backgrounds */
  const sparkleParticleColor = useMemo(() => {
    if (darkMode) return '#e8eaf6';
    return t.accent;
  }, [darkMode, t.accent]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    const loginError = await onLogin(email.trim().toLowerCase() || 'admin@hb-erp.local', password);
    if (loginError) setError(loginError);
    setSubmitting(false);
  };

  return (
    <div
      className="relative h-screen w-full overflow-hidden"
      data-erp-theme={darkMode ? 'dark' : 'light'}
      style={{ ...cssVars, backgroundColor: t.bg, color: t.text }}
    >
      {/* Sparkles (tsParticles + motion fade-in; theme-aware) */}
      <SparklesCore
        darkMode={darkMode}
        background="transparent"
        particleColor={sparkleParticleColor}
        particleDensity={darkMode ? 105 : 72}
        minSize={darkMode ? 0.7 : 0.5}
        maxSize={darkMode ? 2.4 : 2}
        speed={darkMode ? 3.5 : 2.2}
        className="absolute inset-0 z-0"
      />

      {/* Glow blobs */}
      <div
        className="pointer-events-none absolute -left-48 -top-48 h-[560px] w-[560px] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${t.accent}38, transparent 65%)` }}
      />
      <div
        className="pointer-events-none absolute -bottom-48 -right-48 h-[480px] w-[480px] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${t.chartB}28, transparent 65%)` }}
      />

      {/* Layout */}
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-4">
        <div className="w-full max-w-[380px]">

          {/* Brand pill */}
          <div className="mb-6 flex justify-center">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] backdrop-blur-md"
              style={{
                borderColor: `${t.accent}50`,
                color: t.accent,
                backgroundColor: `${t.accent}12`,
              }}
            >
              <ShieldCheck size={12} />
              ERP Operations Console
            </div>
          </div>

          {/* Heading */}
          <div className="mb-8 text-center">
            <h1 className="font-display text-4xl font-bold leading-none tracking-tight">
              <DiaTextReveal
                text="Welcome back"
                textColor={t.text}
                colors={[t.accent, t.sky ?? t.chartB, t.text]}
                duration={1.2}
              />
            </h1>
            <p className="mt-2.5 text-sm" style={{ color: t.textSecondary }}>
              Sign in to your workspace to continue
            </p>
          </div>

          {/* Card */}
          <div
            className="relative rounded-[20px] border p-7 backdrop-blur-2xl"
            style={{
              backgroundColor: darkMode ? `${t.bgCard}f0` : `${t.bgCard}e8`,
              borderColor: darkMode ? `${t.border}` : `${t.border}`,
              boxShadow: `0 24px 64px ${t.cardShadow}, 0 0 0 1px ${t.accent}14, 0 0 40px ${t.glow}`,
            }}
          >
            {/* Top accent line */}
            <div
              className="absolute left-8 right-8 top-0 h-px rounded-full"
              style={{ background: `linear-gradient(90deg, transparent, ${t.accent}60, transparent)` }}
            />

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Email */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: t.textSecondary }}>
                  Work Email
                </label>
                <div
                  className="group flex items-center gap-2.5 rounded-xl border px-3.5 transition-all duration-200"
                  style={{ borderColor: t.border, backgroundColor: inputBg }}
                >
                  <Mail size={14} style={{ color: t.textSecondary }} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full border-0 bg-transparent py-3 text-[13px] outline-none"
                    style={{ color: t.text }}
                    placeholder="you@company.com"
                    autoComplete="email"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: t.textSecondary }}>
                  Password
                </label>
                <div
                  className="group flex items-center gap-2.5 rounded-xl border px-3.5 transition-all duration-200"
                  style={{ borderColor: t.border, backgroundColor: inputBg }}
                >
                  <Lock size={14} style={{ color: t.textSecondary }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border-0 bg-transparent py-3 text-[13px] outline-none"
                    style={{ color: t.text }}
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="shrink-0 transition-opacity hover:opacity-80"
                    style={{ color: t.textSecondary }}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error ? (
                <p className="rounded-lg px-3 py-2 text-xs font-medium" style={{ color: t.red, backgroundColor: `${t.red}15`, border: `1px solid ${t.red}30` }}>
                  {error}
                </p>
              ) : null}

              {/* Submit */}
              <button
                type="submit"
                disabled={submitting}
                className="relative mt-1 w-full overflow-hidden rounded-xl py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:brightness-110 hover:scale-[1.012] active:scale-[0.99] disabled:opacity-60"
                style={{
                  background: accentGrad,
                  boxShadow: `0 8px 28px ${t.accentMuted}, 0 2px 8px ${t.glow}`,
                }}
              >
                <span className="relative z-10">{submitting ? 'Signing in…' : 'Sign In'}</span>
              </button>
            </form>
          </div>

          {/* Footer */}
          <div className="mt-6 flex items-center justify-center gap-4">
            {['Direct CRM', 'No SSO bridge', 'Role-based access'].map((item, i) => (
              <span key={item} className="flex items-center gap-4 text-[10px] font-medium" style={{ color: t.textSecondary }}>
                {i > 0 && <span className="h-3 w-px" style={{ backgroundColor: t.border }} />}
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
