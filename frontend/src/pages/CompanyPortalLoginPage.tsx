import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { DEFAULT_ACCENT_ID, getTheme, normalizeAccentId, themeToCssVars } from '@/src/theme';

type CompanyPortalLoginPageProps = {
  darkMode: boolean;
  accentId?: string;
  onLogin: (email: string, password: string) => Promise<string | null>;
  onToggleTheme: () => void;
};

export default function CompanyPortalLoginPage({
  darkMode,
  accentId,
  onLogin,
  onToggleTheme,
}: CompanyPortalLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const resolvedAccent = normalizeAccentId(accentId ?? DEFAULT_ACCENT_ID);
  const t = useMemo(() => getTheme(darkMode, resolvedAccent), [darkMode, resolvedAccent]);
  const cssVars = useMemo(() => themeToCssVars(t, darkMode), [t, darkMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const loginError = await onLogin(email.trim().toLowerCase(), password);
      if (loginError) setError(loginError);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="portal-login portal-entry relative min-h-screen w-full overflow-hidden"
      data-erp-theme={darkMode ? 'dark' : 'light'}
      style={{ ...cssVars, backgroundColor: t.bg, color: t.text }}
    >
      <div className="portal-member-backdrop pointer-events-none absolute inset-0" />

      <header className="portal-member-header">
        <div className="portal-member-wordmark">
          <span>CS</span>
          <div><strong>Client Suite</strong><small>Private portal</small></div>
        </div>
        <div className="portal-member-header-side">
          <span className="portal-member-secure"><ShieldCheck size={12} /> Secure access</span>
          <button type="button" onClick={onToggleTheme} className="portal-member-theme" aria-label="Toggle theme">
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="portal-member-main">
        <div className="portal-member-frame">
          <section className="portal-member-editorial">
            <div className="portal-member-edition">Private client access <span>01</span></div>

            <div className="portal-member-copy">
              <p>Your company portfolio</p>
              <h1>A considered view<br />of work in motion.</h1>
              <div className="portal-member-rule" />
              <p className="portal-member-intro">
                Orders, collections, inventory, and evidence—organized into one quiet,
                dependable view for your company.
              </p>
            </div>

            <div className="portal-member-footnotes">
              <span>Live order movement</span>
              <span>Released documentation</span>
              <span>Company-scoped access</span>
            </div>
          </section>

          <section className="portal-member-access">
            <div className="portal-member-access-head">
              <span className="portal-member-key"><KeyRound size={17} /></span>
              <div>
                <p>Member access</p>
                <h2>Sign in to continue</h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="portal-member-form">
              <label>
                <span>Company email</span>
                <div className="portal-member-field">
                  <Mail size={16} />
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@company.com"
                    autoComplete="email"
                    required
                  />
                </div>
              </label>

              <label>
                <span>Password</span>
                <div className="portal-member-field">
                  <Lock size={16} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                  />
                  <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label="Toggle password visibility">
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>

              {error ? <p className="portal-member-error">{error}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="portal-member-submit"
                style={{ backgroundColor: t.accent }}
              >
                <span>{submitting ? 'Opening your portal…' : 'Enter client suite'}</span>
                {!submitting ? <ArrowRight size={16} /> : null}
              </button>
            </form>

            <div className="portal-member-access-foot">
              <div><ShieldCheck size={13} /><span>Encrypted and read-only</span></div>
              <p>Access is limited to information associated with your company account.</p>
            </div>
          </section>
        </div>

        <footer className="portal-member-footer">
          <span>Need assistance?</span>
          <strong><Headphones size={13} /> Contact your account team</strong>
        </footer>
      </main>
    </div>
  );
}
