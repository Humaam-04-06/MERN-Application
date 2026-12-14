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
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../ui/Button.jsx';
import { StowLogoMark } from '../ui/StowBrandLogo.jsx';
import './AuthSplitLayout.css';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

/** Multi-color Google mark used inside outline provider buttons. */
export function GoogleIcon() {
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

/** Monochrome GitHub octocat mark inheriting current button ink. */
export function GitHubIcon() {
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

/** Validates in-app redirect targets and rejects open redirects or role-mismatched paths. */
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

export const PASSWORD_POLICY_HINT =
  'Use 8+ characters with an uppercase letter, lowercase letter, and number (max 72 bytes).';

export const PENDING_VERIFICATION_STORAGE_KEY = 'stow_pending_verification_email';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,256}$/;

/** Reads any saved pending verification email safely from sessionStorage. */
export function readPendingVerificationEmail() {
  try {
    return window.sessionStorage.getItem(PENDING_VERIFICATION_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

/** Saves or clears pending verification email safely in sessionStorage. */
export function writePendingVerificationEmail(email) {
  try {
    if (email) {
      window.sessionStorage.setItem(PENDING_VERIFICATION_STORAGE_KEY, email);
    } else {
      window.sessionStorage.removeItem(PENDING_VERIFICATION_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted sessionStorage environments
  }
}

/** Clears saved pending verification email safely from sessionStorage. */
export function clearPendingVerificationEmail() {
  writePendingVerificationEmail('');
}

/** Formats API error messages cleanly while highlighting 429 rate-limit wait times. */
export function formatRateLimitOrApiError(err, fallbackMsg) {
  if (err?.response?.status === 429) {
    return (
      err?.response?.data?.error?.message ||
      'Too many requests. Please wait a few minutes and try again.'
    );
  }
  return err?.response?.data?.error?.message || fallbackMsg;
}

/** Checks whether an email verification or password reset token is URL-safe and within 32–256 chars. */
export function isValidOpaqueToken(raw) {
  return TOKEN_PATTERN.test(String(raw || '').trim());
}

/** Shared client-side password & confirmation validation matching server passwordField. */
export function validatePasswordRules(
  password,
  confirmPassword,
  { passwordInputId = 'reg-password', confirmInputId = 'reg-confirm-password' } = {}
) {
  if (password.length < 8) {
    return {
      field: 'password',
      inputId: passwordInputId,
      error: 'Password must be at least 8 characters.',
    };
  }
  if (new TextEncoder().encode(password).length > 72) {
    return {
      field: 'password',
      inputId: passwordInputId,
      error: 'Password must be at most 72 bytes.',
    };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return {
      field: 'password',
      inputId: passwordInputId,
      error: 'Password must include an uppercase letter, a lowercase letter, and a number.',
    };
  }
  if (password !== confirmPassword) {
    return {
      field: 'confirmPassword',
      inputId: confirmInputId,
      error: 'Passwords do not match.',
    };
  }
  return null;
}

/** Handles Google/GitHub OAuth click via dynamic backend availability or VITE_ENABLE_OAUTH. */
export function triggerOAuthProvider({
  providerName,
  verb = 'Sign in',
  oauthProviders,
  returnTo,
  setErrorMsg,
  setStatusNote,
}) {
  setErrorMsg('');
  const slug = providerName.toLowerCase();
  const isEnabled =
    Boolean(oauthProviders?.[slug]) || import.meta.env.VITE_ENABLE_OAUTH === 'true';
  if (isEnabled) {
    const query =
      typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')
        ? `?from=${encodeURIComponent(returnTo)}`
        : '';
    window.location.assign(`/api/auth/oauth/${slug}${query}`);
    return;
  }
  const msg = `${providerName} OAuth is not configured on this server yet. ${verb} with your email and password above.`;
  setStatusNote(msg);
  toast.info(msg);
}

/** Shared accessible password field with hugeicons show/hide toggle. */
export function AuthPasswordField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  visible,
  onToggleVisible,
  toggleSubject = 'password',
  describedBy,
  invalid = false,
  hint,
}) {
  return (
    <div className="kl-field">
      <label className="kl-label" htmlFor={id}>
        {label}
      </label>
      <div className="kl-control">
        <span className="kl-control-icon" aria-hidden="true">
          <HugeiconsIcon icon={LockKeyholeIcon} size={16} strokeWidth={1.5} />
        </span>
        <input
          className="kl-input"
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          aria-describedby={describedBy}
          aria-invalid={invalid ? 'true' : undefined}
          required
        />
        <button
          className="kl-reveal"
          type="button"
          aria-label={visible ? `Hide ${toggleSubject}` : `Show ${toggleSubject}`}
          aria-pressed={visible}
          aria-controls={id}
          onClick={onToggleVisible}
        >
          <HugeiconsIcon
            icon={visible ? ViewOffSlashIcon : ViewIcon}
            size={15}
            strokeWidth={1.6}
            aria-hidden="true"
          />
        </button>
      </div>
      {hint}
    </div>
  );
}

/** Shared OAuth buttons (Google & GitHub) using Originkit RadialRevealButton. */
export function OAuthProviderGroup({ disabled = false, oauthProviders, onProviderClick }) {
  const oauthConfigured =
    Boolean(oauthProviders?.google || oauthProviders?.github) ||
    import.meta.env.VITE_ENABLE_OAUTH === 'true';

  return (
    <>
      <div className="kl-or" role="separator">
        <span>Or continue with</span>
      </div>

      <div className="kl-providers">
        <Button
          type="button"
          variant="outline"
          size="md"
          className="w-full"
          disabled={disabled}
          icon={<GoogleIcon />}
          onClick={() => onProviderClick('Google')}
        >
          Continue with Google
        </Button>
        <Button
          type="button"
          variant="outline"
          size="md"
          className="w-full"
          disabled={disabled}
          icon={<GitHubIcon />}
          onClick={() => onProviderClick('GitHub')}
        >
          Continue with GitHub
        </Button>
      </div>
      {!oauthConfigured && (
        <p className="mt-2 text-center text-xs text-ink-muted">
          Social sign-in activates once OAuth credentials are configured on the server.
        </p>
      )}
    </>
  );
}

/** Split-screen Keylight shell shared across auth flows with STOW brand marquee & WAAPI entrance. */
export function AuthSplitLayout({
  heroTitle,
  heroCopy,
  isLoadingSession = false,
  sessionBusyLabel = 'Checking active session',
  panelLabelledBy,
  footerLinks = [],
  reverseDesktop = false,
  children,
}) {
  const shellRef = useRef(null);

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
        // Ignore environments with incomplete WAAPI fill support
      }
    });

    return () => {
      anims.forEach((anim) => {
        try {
          anim.cancel();
        } catch {
          // ignore cleanup failures
        }
      });
    };
  }, []);

  return (
    <div
      ref={shellRef}
      className={reverseDesktop ? 'kl-shell kl-shell--reversed' : 'kl-shell'}
    >
      <div className="kl-auth">
        <div className="kl-auth-main">
          {isLoadingSession ? (
            <div className="kl-panel space-y-4" aria-busy="true" aria-label={sessionBusyLabel}>
              <div className="h-10 w-48 rounded-[var(--radius-md)] border border-border bg-surface" />
              <div className="h-5 w-36 rounded-[var(--radius-sm)] border border-border bg-surface" />
              <div className="h-44 rounded-[var(--radius-lg)] border border-border bg-surface" />
            </div>
          ) : (
            <section className="kl-panel" aria-labelledby={panelLabelledBy}>
              {children}
            </section>
          )}
        </div>

        <div className="kl-auth-foot">
          {footerLinks.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <aside className="kl-brand" aria-label="About STOW">
        <div className="kl-brand-inset kl-brand-top">
          <Link className="kl-logo" to="/" aria-label="STOW Home">
            <span className="kl-logo-mark" aria-hidden="true">
              <StowLogoMark size={26} />
            </span>
            <span className="kl-logo-word">stow.</span>
          </Link>
        </div>

        <div className="kl-brand-mid">
          <div className="kl-brand-inset kl-hero">
            <h2 className="kl-hero-title">{heroTitle}</h2>
            <p className="kl-hero-copy">{heroCopy}</p>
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
    </div>
  );
}
