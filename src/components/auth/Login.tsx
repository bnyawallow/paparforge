import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useTheme } from '../../lib/theme';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  User,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  CheckCircle2,
  ArrowRight,
  Sun,
  Moon,
} from 'lucide-react';
import { PapARForgeLogo } from '../common/PapARForgeLogo';
import loginHeroImg from '../../assets/images/login_ar_studio_hero_1798280803985.jpg';

export function Login() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  const setAuth = useAuthStore((state) => state.setAuth);
  const toggleEditorTheme = useEditorStore((state) => state.toggleEditorTheme);
  const t = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    fetch('/api/auth/setup-status')
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (active && data?.needsSetup) {
          setNeedsSetup(true);
        }
      })
      .catch(() => {
        // Ignore status check failures
      });
    return () => {
      active = false;
    };
  }, []);

  const parseJsonSafely = async (res: Response) => {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return res.json();
    }
    const text = await res.text();
    throw new Error(
      res.status === 405
        ? 'API endpoint is not reachable on this host (405 Method Not Allowed).'
        : text.slice(0, 120) || `Request failed (${res.status})`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const endpoint = needsSetup
        ? '/api/auth/setup-admin'
        : isRegistering
          ? '/api/auth/register'
          : '/api/auth/login';
      const payload =
        isRegistering || needsSetup
          ? { username, password, email }
          : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonSafely(res);

      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      if (needsSetup) {
        setNeedsSetup(false);
        useEditorStore.getState().closeProject();
        setAuth(data.token, data.user);
        useEditorStore.getState().syncProjectsWithServer();
        navigate('/');
      } else if (isRegistering) {
        setSuccessMsg(data.message);
        setIsRegistering(false);
        setPassword('');
      } else {
        useEditorStore.getState().closeProject();
        setAuth(data.token, data.user);
        useEditorStore.getState().syncProjectsWithServer();
        navigate('/');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (register: boolean) => {
    setIsRegistering(register);
    setError('');
    setSuccessMsg('');
  };

  const modeHeading = needsSetup
    ? 'Set up your studio'
    : isRegistering
      ? 'Create your account'
      : 'Welcome back';

  const modeSubtitle = needsSetup
    ? 'Create the initial administrator account to unlock your workspace.'
    : isRegistering
      ? 'Request access to author and publish WebAR experiences.'
      : 'Sign in to open your projects and spatial 3D editor.';

  return (
    <div
      className={`min-h-screen w-full grid lg:grid-cols-[1.12fr_0.88fr] items-stretch transition-colors duration-200 ${t.bgMain} ${t.textMain}`}
    >
      {/* Left Spatial Studio Showcase Panel */}
      <section
        aria-label="papAR Forge preview"
        className="hidden lg:flex relative overflow-hidden bg-[#090D16] theme-lock-dark"
      >
        {!imageFailed ? (
          <img
            src={loginHeroImg}
            alt="Printed geometric poster on a studio drafting desk projecting a translucent cobalt 3D wireframe sculpture beside an optical glass prism"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1220] via-[#111827] to-[#090D16]" />
        )}

        {/* Measured contrast scrim matching the slate/cobalt studio palette */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090D16]/95 via-[#090D16]/30 to-[#090D16]/55" />

        {/* Subtle optical registration corner brackets referencing the AR image target viewport */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-7 xl:inset-9">
          <div className="absolute top-0 left-0 w-6 h-6 border-t border-l border-sky-300/35" />
          <div className="absolute top-0 right-0 w-6 h-6 border-t border-r border-sky-300/35" />
          <div className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-sky-300/35" />
          <div className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-sky-300/35" />
        </div>

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 w-full h-full">
          <div>
            <PapARForgeLogo size="md" tone="dark" showBadge />
          </div>

          <div className="max-w-lg">
            <h2 className="text-[clamp(1.85rem,2.75vw,2.65rem)] font-semibold tracking-tight leading-[1.14] text-white [text-wrap:balance]">
              Turn printed media into interactive 3D AR.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-200/90 max-w-[46ch]">
              Browser-based 3D AR editor built for print-based advertising and spatial paper-to-digital experiences.
            </p>
            <div className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
              <span>Image Tracking</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Face Effects</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Surface AR</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Instant Web Publish</span>
            </div>
          </div>
        </div>
      </section>

      {/* Right Authentication Workspace Panel */}
      <main className="relative flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-12 xl:px-16 overflow-hidden">
        {/* Subtle viewport dot-grid backdrop tying the login screen directly to the 3D editor */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: t.isLight
              ? 'radial-gradient(rgba(15, 23, 42, 0.11) 1px, transparent 1px)'
              : 'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            t.isLight
              ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(29,78,216,0.07),transparent_62%)]'
              : 'bg-[radial-gradient(circle_at_50%_40%,rgba(37,99,235,0.14),transparent_62%)]'
          }`}
        />

        {/* Top Bar: Mobile logo + Light/Dark theme switch */}
        <header className="relative z-10 flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <PapARForgeLogo size="sm" showBadge={false} />
          </div>
          <div className="ml-auto">
            <button
              type="button"
              onClick={toggleEditorTheme}
              aria-label={t.isLight ? 'Switch to dark theme' : 'Switch to light theme'}
              title={t.isLight ? 'Switch to dark theme' : 'Switch to light theme'}
              className={`min-h-[40px] px-3 rounded-lg border inline-flex items-center gap-2 text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
                t.isLight
                  ? 'bg-white hover:bg-slate-50 border-[#CBD5E1] text-[#334155] focus-visible:ring-[#1D4ED8]/40'
                  : 'bg-[#111827] hover:bg-[#1B2436] border-[#334155] text-slate-200 focus-visible:ring-[#60A5FA]/45'
              }`}
            >
              {t.isLight ? <Moon size={14} /> : <Sun size={14} />}
              <span>{t.isLight ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </header>

        {/* Centered Single-Elevation Auth Studio Panel */}
        <div className="relative z-10 w-full max-w-[420px] mx-auto my-auto py-8">
          <div
            className={`rounded-2xl border p-7 sm:p-8 transition-colors duration-200 ${t.bgPanel} ${t.border} ${
              t.isLight
                ? 'shadow-[0_18px_45px_-24px_rgba(15,23,42,0.22)]'
                : 'shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)]'
            }`}
          >
            {/* Brand Lockup & Heading */}
            <div className="mb-6">
              <div className="hidden lg:block mb-5">
                <PapARForgeLogo variant="icon" size="md" />
              </div>
              <h1
                className={`text-[24px] sm:text-[26px] font-semibold tracking-tight leading-tight [text-wrap:balance] ${t.textHeading}`}
              >
                {modeHeading}
              </h1>
              <p className={`mt-1.5 text-sm leading-relaxed ${t.textMuted}`}>
                {modeSubtitle}
              </p>
            </div>

            {/* Segmented Mode Switcher matching ProjectManagerView */}
            {!needsSetup && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className={`grid grid-cols-2 p-1 rounded-lg border mb-6 ${
                  t.isLight
                    ? 'bg-[#EEF2F7] border-[#CBD5E1]'
                    : 'bg-[#0B1220] border-[#1E293B]'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegistering}
                  onClick={() => switchMode(false)}
                  className={`min-h-[36px] rounded-md text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
                    !isRegistering
                      ? t.isLight
                        ? 'bg-white text-[#0F172A] shadow-xs focus-visible:ring-[#1D4ED8]/40'
                        : 'bg-[#1B2436] text-white shadow-xs focus-visible:ring-[#60A5FA]/40'
                      : t.isLight
                        ? 'text-[#475569] hover:text-[#0F172A] focus-visible:ring-[#1D4ED8]/30'
                        : 'text-slate-400 hover:text-slate-100 focus-visible:ring-[#60A5FA]/30'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRegistering}
                  onClick={() => switchMode(true)}
                  className={`min-h-[36px] rounded-md text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${
                    isRegistering
                      ? t.isLight
                        ? 'bg-white text-[#0F172A] shadow-xs focus-visible:ring-[#1D4ED8]/40'
                        : 'bg-[#1B2436] text-white shadow-xs focus-visible:ring-[#60A5FA]/40'
                      : t.isLight
                        ? 'text-[#475569] hover:text-[#0F172A] focus-visible:ring-[#1D4ED8]/30'
                        : 'text-slate-400 hover:text-slate-100 focus-visible:ring-[#60A5FA]/30'
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            {needsSetup && (
              <div
                role="note"
                className={`mb-5 p-3.5 rounded-lg border flex items-start gap-2.5 text-xs leading-relaxed ${t.brandSoft}`}
              >
                <ShieldCheck size={16} className={`mt-0.5 shrink-0 ${t.brandIcon}`} />
                <p>No administrator exists on this server yet. Choose credentials with at least an 8-character password.</p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className={`mb-5 p-3.5 rounded-lg border flex items-start gap-2.5 text-sm leading-snug ${
                  t.isLight
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-red-500/40 bg-red-500/12 text-red-300'
                }`}
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className={`mb-5 p-3.5 rounded-lg border flex items-start gap-2.5 text-sm leading-snug ${
                  t.isLight
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                }`}
              >
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                <p>{successMsg}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-username"
                  className={`block text-xs font-semibold ${t.textSub}`}
                >
                  Username
                </label>
                <div className="relative">
                  <span
                    className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${t.textMuted}`}
                  >
                    <User size={16} />
                  </span>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className={`w-full min-h-[44px] border rounded-lg py-2.5 pl-10 pr-3.5 text-sm focus:outline-none focus-visible:ring-2 transition-colors ${t.bgInput} ${
                      t.isLight
                        ? 'focus-visible:ring-[#1D4ED8]/25'
                        : 'focus-visible:ring-[#60A5FA]/30'
                    }`}
                    placeholder="Enter your username"
                  />
                </div>
              </div>

              {(isRegistering || needsSetup) && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className={`block text-xs font-semibold ${t.textSub}`}
                  >
                    Email address{' '}
                    <span className={`font-normal ${t.textMuted}`}>(optional)</span>
                  </label>
                  <div className="relative">
                    <span
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${t.textMuted}`}
                    >
                      <Mail size={16} />
                    </span>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={`w-full min-h-[44px] border rounded-lg py-2.5 pl-10 pr-3.5 text-sm focus:outline-none focus-visible:ring-2 transition-colors ${t.bgInput} ${
                        t.isLight
                          ? 'focus-visible:ring-[#1D4ED8]/25'
                          : 'focus-visible:ring-[#60A5FA]/30'
                      }`}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className={`block text-xs font-semibold ${t.textSub}`}
                >
                  Password
                </label>
                <div className="relative">
                  <span
                    className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${t.textMuted}`}
                  >
                    <Lock size={16} />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegistering || needsSetup ? 'new-password' : 'current-password'}
                    required
                    minLength={needsSetup ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`w-full min-h-[44px] border rounded-lg py-2.5 pl-10 pr-11 text-sm focus:outline-none focus-visible:ring-2 transition-colors ${t.bgInput} ${
                      t.isLight
                        ? 'focus-visible:ring-[#1D4ED8]/25'
                        : 'focus-visible:ring-[#60A5FA]/30'
                    }`}
                    placeholder={needsSetup ? 'At least 8 characters' : 'Enter your password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${t.textMuted} ${
                      t.isLight
                        ? 'hover:text-[#0F172A] hover:bg-slate-100 focus-visible:ring-[#1D4ED8]/35'
                        : 'hover:text-white hover:bg-white/10 focus-visible:ring-[#60A5FA]/40'
                    }`}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 text-sm font-semibold py-2.5 px-5 rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap ${t.brandBtn} ${
                  t.isLight
                    ? 'focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-white'
                    : 'focus-visible:ring-[#60A5FA] focus-visible:ring-offset-[#111827]'
                }`}
              >
                <span>
                  {loading
                    ? 'Please wait...'
                    : needsSetup
                      ? 'Create Admin Account'
                      : isRegistering
                        ? 'Create Account'
                        : 'Sign In'}
                </span>
                {!loading && <ArrowRight size={16} />}
              </button>
            </form>
          </div>
        </div>

        {/* Quiet Footer */}
        <footer className={`relative z-10 text-xs text-center lg:text-left ${t.textMuted}`}>
          <span>papAR Forge</span>
          <span aria-hidden="true" className="mx-2">·</span>
          <span>Browser-based 3D AR Studio</span>
        </footer>
      </main>
    </div>
  );
}
