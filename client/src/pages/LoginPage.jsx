import {
  DashboardBrowsingIcon,
  Layers01Icon,
  LockKeyholeIcon,
  Mail01Icon,
  PackageDeliveredIcon,
  PackageOpenIcon,
  ShoppingCart01Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import './LoginPage.css';

const STOW_CARDS = [
  {
    id: 'catalog',
    quote:
      'Live catalog counts update directly alongside each submitted order so shelf quantities stay accurate.',
    name: 'Catalog & Stock',
    role: 'Storefront Ledger',
    initials: 'CS',
    avatarClass: 'kl-avatar kl-avatar--a',
  },
  {
    id: 'mail',
    quote:
      'Accounts verify by email link and shoppers receive automatic SMTP updates across every shipping stage.',
    name: 'Orders & Mail',
    role: 'Nodemailer Dispatch',
    initials: 'OM',
    avatarClass: 'kl-avatar kl-avatar--b',
  },
  {
    id: 'admin',
    quote:
      'Role-checked admin tools handle products, Cloudinary images, categories, orders, and user access.',
    name: 'Admin Console',
    role: 'Staff Operations',
    initials: 'AC',
    avatarClass: 'kl-avatar kl-avatar--c',
  },
];

const MODULE_MARKS_TOP = [
  { label: 'Catalog', icon: PackageOpenIcon },
  { label: 'Categories', icon: Layers01Icon },
  { label: 'Cart', icon: ShoppingCart01Icon },
  { label: 'Orders', icon: PackageDeliveredIcon },
];

const MODULE_MARKS_BOTTOM = [
  { label: 'Mailer', icon: Mail01Icon },
  { label: 'Admin', icon: DashboardBrowsingIcon },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.02H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.3-2.56c-.9.61-2.05.98-3.32.98-2.55 0-4.72-1.72-5.5-4.04l-3.41 2.63C4.73 19.86 8.1 22 12 22Z"
      />
      <path
        fill="#4A90E2"
        d="M6.5 13.96A5.99 5.99 0 0 1 6.18 12c0-.68.12-1.34.32-1.96L3.09 7.41A9.97 9.97 0 0 0 2 12c0 1.61.39 3.14 1.09 4.59l3.41-2.63Z"
      />
      <path
        fill="#FBBC05"
        d="M12 6c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2 8.1 2 4.73 4.14 3.09 7.41l3.41 2.63C7.28 7.72 9.45 6 12 6Z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.48 2 2 6.48 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.68-.22.68-.48 0-.24-.01-.87-.01-1.71-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.8c.85 0 1.71.11 2.51.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10.01 10.01 0 0 0 22 12c0-5.52-4.48-10-10-10Z"
      />
    </svg>
  );
}

export function resolveSafeRedirect(rawFrom, role = 'user') {
  const defaultDest = role === 'admin' ? '/admin' : '/dashboard';
  if (!rawFrom) return defaultDest;

  let candidate = '';
  if (typeof rawFrom === 'string') {
    candidate = rawFrom;
  } else if (typeof rawFrom === 'object' && typeof rawFrom.pathname === 'string') {
    candidate = `${rawFrom.pathname}${typeof rawFrom.search === 'string' ? rawFrom.search : ''}`;
  }

  const sanitized = candidate.replace(/[\u0000-\u0020]+/g, '').trim();
  if (!sanitized) return defaultDest;

  const slashNormalized = sanitized.replace(/\\/g, '/');
  if (
    !slashNormalized.startsWith('/') ||
    slashNormalized.startsWith('//') ||
    /^\/(%2f|%5c)/i.test(slashNormalized)
  ) {
    return defaultDest;
  }

  try {
    const parsed = new URL(slashNormalized, 'https://stow.invalid');
    if (parsed.origin !== 'https://stow.invalid') {
      return defaultDest;
    }
    const cleanPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (cleanPath === '/login' || cleanPath === '/register') {
      return defaultDest;
    }
    if (cleanPath.startsWith('/admin') && role !== 'admin') {
      return '/dashboard';
    }
    return cleanPath;
  } catch {
    return defaultDest;
  }
}

export function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const shellRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState('credentials');
  const [mfaMethod, setMfaMethod] = useState('totp');
  const [mfaCode, setMfaCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [mfaExpired, setMfaExpired] = useState(false);

  const isBusy = submitting || resending;

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || typeof shell.animate !== 'function') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const anims = [];
    const quint = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const targets = shell.querySelectorAll(
      '.kl-logo, .kl-hero-title, .kl-hero-copy, .kl-panel-title, .kl-panel-sub, .kl-form'
    );
    targets.forEach((el, idx) => {
      try {
        anims.push(
          el.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 12px, 0)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 540, delay: idx * 55, easing: quint, fill: 'both' }
          )
        );
      } catch {
        // Ignore WAAPI environments without full fill support
      }
    });

    return () => {
      anims.forEach((anim) => {
        try {
          anim.cancel();
        } catch {
          // ignore
        }
      });
    };
  }, []);

  if (auth.user && step === 'credentials') {
    const dest = resolveSafeRedirect(location.state?.from, auth.user.role);
    return <Navigate to={dest} replace />;
  }

  const handleBackToCredentials = () => {
    setStep('credentials');
    setPassword('');
    setMfaCode('');
    setErrorMsg('');
    setStatusNote('');
    setMfaExpired(false);
  };

  const handleProviderClick = (providerName) => {
    setErrorMsg('');
    if (import.meta.env.VITE_ENABLE_OAUTH === 'true') {
      const slug = providerName.toLowerCase();
      window.location.assign(`/api/auth/oauth/${slug}`);
      return;
    }
    const msg = `${providerName} OAuth is not configured on this server yet. Sign in with your email and password above.`;
    setStatusNote(msg);
    toast.info(msg);
  };

  const handleCredentialsSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setStatusNote('');
    setUnverifiedEmail('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/auth/login', {
        email: normalizedEmail,
        password,
      });

      if (res.data?.mfaRequired) {
        setMfaMethod(res.data.mfaMethod || 'totp');
        setMfaCode('');
        setMfaExpired(false);
        setStatusNote('');
        setUnverifiedEmail('');
        setStep('mfa');
        return;
      }

      if (res.data?.user) {
        auth.setUser(res.data.user);
        toast.success('Signed in');
        const dest = resolveSafeRedirect(location.state?.from, res.data.user.role);
        navigate(dest, { replace: true });
      }
    } catch (err) {
      const apiErr = err?.response?.data?.error;
      if (apiErr?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(normalizedEmail);
      }
      setErrorMsg(apiErr?.message || 'Unable to sign in right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail || isBusy) return;
    setResending(true);
    setStatusNote('');
    try {
      const res = await api.post('/auth/resend-verification', { email: unverifiedEmail });
      const msg =
        res.data?.message ||
        'If an unverified account exists, a verification link has been sent.';
      setStatusNote(msg);
      toast.success(msg);
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error?.message || 'Unable to resend verification email.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleMfaSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setMfaExpired(false);
    const trimmed = mfaCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setErrorMsg('Enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/auth/mfa/verify', { code: trimmed });
      if (res.data?.user) {
        auth.setUser(res.data.user);
        toast.success('Verification complete');
        const dest = resolveSafeRedirect(location.state?.from, res.data.user.role);
        navigate(dest, { replace: true });
      }
    } catch (err) {
      if (err?.response?.status === 401) {
        setMfaExpired(true);
      }
      setErrorMsg(
        err?.response?.data?.error?.message || 'Verification code is invalid or expired.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={shellRef} className="kl-shell">
      <aside className="kl-brand" aria-label="About STOW">
        <div className="kl-brand-inset kl-brand-top">
          <Link className="kl-logo" to="/" aria-label="STOW Home">
            <span className="kl-logo-mark" aria-hidden="true">
              <HugeiconsIcon icon={LockKeyholeIcon} size={20} strokeWidth={1.8} />
            </span>
            <span className="kl-logo-word">stow.</span>
          </Link>
        </div>

        <div className="kl-brand-mid">
          <div className="kl-brand-inset kl-hero">
            <h2 className="kl-hero-title">Unlock calmly. Manage stock without worry.</h2>
            <p className="kl-hero-copy">
              Sign in to inspect stock counts, track customer orders, or open your operations
              console.
            </p>
          </div>

          <div className="kl-reel" aria-label="STOW platform highlights">
            <div className="kl-reel-track">
              {[0, 1, 2].map((repeatIndex) =>
                STOW_CARDS.map((card) => (
                  <figure
                    key={`${card.id}-${repeatIndex}`}
                    className="kl-card"
                    aria-hidden={repeatIndex > 0 ? true : undefined}
                  >
                    <blockquote className="kl-card-quote">&ldquo;{card.quote}&rdquo;</blockquote>
                    <figcaption className="kl-card-who">
                      <span className="kl-card-id">
                        <span className="kl-card-name">{card.name}</span>
                        <span className="kl-card-role">{card.role}</span>
                      </span>
                      <span className={card.avatarClass} aria-hidden="true">
                        {card.initials}
                      </span>
                    </figcaption>
                  </figure>
                ))
              )}
            </div>
          </div>

          <div className="kl-brand-inset kl-trust">
            <div className="kl-trust-rule">
              <span className="kl-trust-label">Built around STOW modules</span>
            </div>
            <div className="kl-marks">
              <div className="kl-marks-row">
                {MODULE_MARKS_TOP.map((mod) => (
                  <span key={mod.label} className="kl-mark">
                    <HugeiconsIcon icon={mod.icon} size={17} strokeWidth={1.5} aria-hidden="true" />
                    {mod.label}
                  </span>
                ))}
              </div>
              <div className="kl-marks-row">
                {MODULE_MARKS_BOTTOM.map((mod) => (
                  <span key={mod.label} className="kl-mark">
                    <HugeiconsIcon icon={mod.icon} size={17} strokeWidth={1.5} aria-hidden="true" />
                    {mod.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="kl-brand-inset kl-brand-bottom">
          <p className="kl-legal">STOW Inventory &amp; Orders · MERN Stack Platform</p>
        </div>
      </aside>

      <div className="kl-auth">
        <div className="kl-auth-main">
          {auth.isLoading && step === 'credentials' ? (
            <div
              className="kl-panel space-y-4"
              aria-busy="true"
              aria-label="Checking active session"
            >
              <div className="h-10 w-48 rounded-[var(--radius-md)] border border-border bg-surface" />
              <div className="h-5 w-36 rounded-[var(--radius-sm)] border border-border bg-surface" />
              <div className="h-44 rounded-[var(--radius-lg)] border border-border bg-surface" />
            </div>
          ) : (
            <section className="kl-panel" aria-labelledby="signin-title">
              {step === 'credentials' ? (
                <>
                  <h1 className="kl-panel-title" id="signin-title">
                    Hello again
                  </h1>
                  <p className="kl-panel-sub">Sign in to carry on.</p>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
                    >
                      <p>{errorMsg}</p>
                      {unverifiedEmail && (
                        <div className="mt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={handleResendVerification}
                          >
                            {resending ? 'Sending link...' : 'Resend verification email'}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {statusNote && (
                    <div
                      role="status"
                      className="mt-4 rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3 text-sm text-primary"
                    >
                      {statusNote}
                    </div>
                  )}

                  <form className="kl-form" id="signin" onSubmit={handleCredentialsSubmit} noValidate>
                    <div className="kl-field">
                      <label className="kl-label" htmlFor="login-email">
                        Email address
                      </label>
                      <div className="kl-control">
                        <span className="kl-control-icon" aria-hidden="true">
                          <HugeiconsIcon icon={Mail01Icon} size={16} strokeWidth={1.5} />
                        </span>
                        <input
                          className="kl-input"
                          id="login-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="kl-field">
                      <label className="kl-label" htmlFor="login-password">
                        Password
                      </label>
                      <div className="kl-control">
                        <span className="kl-control-icon" aria-hidden="true">
                          <HugeiconsIcon icon={LockKeyholeIcon} size={16} strokeWidth={1.5} />
                        </span>
                        <input
                          className="kl-input"
                          id="login-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                        <button
                          className="kl-reveal"
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          aria-controls="login-password"
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          <HugeiconsIcon
                            icon={showPassword ? ViewOffSlashIcon : ViewIcon}
                            size={15}
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>

                    <div className="kl-row">
                      <Link className="kl-link-strong" to="/forgot-password">
                        Forgot password?
                      </Link>
                    </div>

                    <div className="kl-cta-slot">
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        disabled={isBusy}
                        className="w-full"
                      >
                        {submitting ? 'Signing in...' : 'Sign in'}
                      </Button>
                    </div>
                  </form>

                  <div className="kl-or" role="separator">
                    <span>Or continue with</span>
                  </div>

                  <div className="kl-providers">
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      className="w-full"
                      disabled={isBusy}
                      icon={<GoogleIcon />}
                      onClick={() => handleProviderClick('Google')}
                    >
                      Continue with Google
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      className="w-full"
                      disabled={isBusy}
                      icon={<GitHubIcon />}
                      onClick={() => handleProviderClick('GitHub')}
                    >
                      Continue with GitHub
                    </Button>
                  </div>

                  <p className="kl-switch">
                    New to STOW? <Link to="/register">Create an account</Link>
                  </p>
                </>
              ) : (
                <>
                  <h1 className="kl-panel-title" id="signin-title">
                    Two-step verification
                  </h1>
                  <p className="kl-panel-sub">
                    {mfaMethod === 'email'
                      ? 'Enter the 6-digit verification code sent to your email.'
                      : 'Enter the 6-digit verification code from your authenticator app.'}
                  </p>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
                    >
                      <p>{errorMsg}</p>
                      {mfaExpired && (
                        <div className="mt-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleBackToCredentials}
                          >
                            Restart sign in
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  <form className="kl-form" onSubmit={handleMfaSubmit} noValidate>
                    <div className="kl-field">
                      <label className="kl-label" htmlFor="login-mfa-code">
                        Verification code
                      </label>
                      <div className="kl-control">
                        <span className="kl-control-icon" aria-hidden="true">
                          <HugeiconsIcon icon={LockKeyholeIcon} size={16} strokeWidth={1.5} />
                        </span>
                        <input
                          className="kl-input tabular-nums"
                          id="login-mfa-code"
                          name="code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          autoComplete="one-time-code"
                          placeholder="000000"
                          value={mfaCode}
                          onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          required
                        />
                      </div>
                    </div>

                    <div className="kl-cta-slot">
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        disabled={isBusy}
                        className="w-full"
                      >
                        {submitting ? 'Verifying...' : 'Verify & sign in'}
                      </Button>
                    </div>

                    <div className="mt-4 flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={handleBackToCredentials}
                      >
                        Back to sign in
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </section>
          )}
        </div>

        <div className="kl-auth-foot">
          <Link to="/products">Catalog</Link>
          <Link to="/orders">Orders</Link>
          <Link to="/register">Register</Link>
        </div>
      </div>
    </div>
  );
}
