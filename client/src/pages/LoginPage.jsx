import { LockKeyholeIcon, Mail01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AuthPasswordField,
  AuthSplitLayout,
  EMAIL_PATTERN,
  OAuthProviderGroup,
  resolveSafeRedirect,
  triggerOAuthProvider,
} from '../components/auth/AuthSplitLayout.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';

export { resolveSafeRedirect };

const OAUTH_ERROR_MESSAGES = {
  cancelled: 'Social sign-in was cancelled.',
  invalid_state: 'Security verification failed during social sign-in. Please try again.',
  unverified_email:
    'Your Google or GitHub account does not expose a verified email address. Please use a verified email or register locally.',
  account_deactivated: 'This account has been deactivated. Contact an administrator.',
  account_conflict: 'This account is linked to a different external identity.',
  provider_unavailable: 'That social login provider is not configured on this server.',
  rate_limited: 'Too many social login attempts. Please wait a few minutes and try again.',
  oauth_failed: 'Could not complete social sign-in right now. Please try again.',
};

export function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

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
    const oauthError = searchParams.get('oauthError');
    const pendingMfa = searchParams.get('mfa');
    const methodParam = searchParams.get('method');
    if (!oauthError && pendingMfa !== 'pending') return;

    if (oauthError) {
      setErrorMsg(OAUTH_ERROR_MESSAGES[oauthError] || OAUTH_ERROR_MESSAGES.oauth_failed);
    } else if (pendingMfa === 'pending') {
      setMfaMethod(methodParam === 'email' ? 'email' : 'totp');
      setMfaCode('');
      setMfaExpired(false);
      setStatusNote('');
      setErrorMsg('');
      setStep('mfa');
    }

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('oauthError');
        next.delete('mfa');
        next.delete('method');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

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
    <AuthSplitLayout
      heroTitle="Unlock calmly. Manage stock without worry."
      heroCopy="Sign in to inspect stock counts, track customer orders, or open your operations console."
      isLoadingSession={auth.isLoading && step === 'credentials'}
      sessionBusyLabel="Checking active session"
      panelLabelledBy="signin-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/orders', label: 'Orders' },
        { to: '/register', label: 'Register' },
      ]}
    >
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

            <AuthPasswordField
              id="login-password"
              name="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Enter your password"
              visible={showPassword}
              onToggleVisible={() => setShowPassword((prev) => !prev)}
            />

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

          <OAuthProviderGroup
            disabled={isBusy}
            oauthProviders={auth.oauthProviders}
            onProviderClick={(providerName) =>
              triggerOAuthProvider({
                providerName,
                verb: 'Sign in',
                oauthProviders: auth.oauthProviders,
                returnTo: typeof location.state?.from === 'string' ? location.state.from : '',
                setErrorMsg,
                setStatusNote,
              })
            }
          />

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
    </AuthSplitLayout>
  );
}
