import { FormEvent, useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';

type LoginPageProps = {
  darkMode: boolean;
  onLogin: (email: string, password: string) => Promise<string | null>;
};

export default function LoginPage({ darkMode, onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('admin@hb-erp.local');
  const [password, setPassword] = useState('password');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const palette = useMemo(
    () =>
      darkMode
        ? {
            bg: '#090f1f',
            card: '#121a2b',
            cardSoft: '#0f1727',
            text: '#f5f7ff',
            muted: '#9fb0d1',
            border: 'rgba(159,176,209,0.2)',
            accent: '#22c55e',
            accentSoft: 'rgba(34,197,94,0.18)',
          }
        : {
            bg: '#f4f8f5',
            card: '#ffffff',
            cardSoft: '#f8fcf9',
            text: '#0b1d18',
            muted: '#55706a',
            border: 'rgba(14,46,37,0.12)',
            accent: '#10b981',
            accentSoft: 'rgba(16,185,129,0.15)',
          },
    [darkMode],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    const loginError = await onLogin(email.trim().toLowerCase() || 'admin@hb-erp.local', password);
    if (loginError) {
      setError(loginError);
    }
    setSubmitting(false);
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-6"
      style={{ backgroundColor: palette.bg }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 620px at 12% 8%, rgba(16,185,129,0.18), transparent 60%), radial-gradient(700px 500px at 88% 92%, rgba(34,197,94,0.14), transparent 62%)',
        }}
      />

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl border lg:grid-cols-[1.05fr_1fr]" style={{ borderColor: palette.border }}>
        <section className="p-8 md:p-12" style={{ backgroundColor: palette.cardSoft }}>
          <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-widest" style={{ borderColor: palette.border, color: palette.muted }}>
            <ShieldCheck size={14} style={{ color: palette.accent }} />
            Direct CRM to ERP
          </div>
          <h1 className="mt-5 font-display text-4xl font-bold leading-tight" style={{ color: palette.text }}>
            ERP Operations Console
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed" style={{ color: palette.muted }}>
            Securely manage companies, orders, and intake processing from direct CRM pushes. No SSO bridge. No intermediary hops.
          </p>

          <div className="mt-8 space-y-3">
            {[
              'Realtime intake visibility',
              'Idempotent order commits',
              'Role-based internal access',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2 text-sm" style={{ color: palette.text }}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.accent, boxShadow: `0 0 10px ${palette.accent}` }} />
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="p-8 md:p-12" style={{ backgroundColor: palette.card }}>
          <h2 className="font-display text-2xl font-semibold" style={{ color: palette.text }}>
            Welcome back
          </h2>
          <p className="mt-1 text-sm" style={{ color: palette.muted }}>
            Sign in to continue to your ERP workspace.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-widest" style={{ color: palette.muted }}>
                Work Email
              </span>
              <div className="flex items-center gap-2 rounded-xl border px-3" style={{ borderColor: palette.border, backgroundColor: palette.cardSoft }}>
                <Mail size={15} style={{ color: palette.muted }} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent py-3 text-sm outline-none"
                  style={{ color: palette.text }}
                  placeholder="you@company.com"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-widest" style={{ color: palette.muted }}>
                Password
              </span>
              <div className="flex items-center gap-2 rounded-xl border px-3" style={{ borderColor: palette.border, backgroundColor: palette.cardSoft }}>
                <Lock size={15} style={{ color: palette.muted }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent py-3 text-sm outline-none"
                  style={{ color: palette.text }}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-muted"
                  style={{ color: palette.muted }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-xl py-3 text-sm font-semibold transition-transform hover:scale-[1.01]"
              style={{
                backgroundColor: palette.accent,
                color: '#fff',
                boxShadow: `0 8px 24px ${palette.accentSoft}`,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
            {error ? (
              <p className="text-xs font-medium" style={{ color: '#ef4444' }}>
                {error}
              </p>
            ) : null}
          </form>
        </section>
      </div>
    </div>
  );
}
