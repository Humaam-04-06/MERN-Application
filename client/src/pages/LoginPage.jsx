import { LockKeyholeIcon, Mail01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useReducer } from 'react';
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
import { createInitialLoginState, loginMachineReducer } from '../components/auth/authStateMachines.js';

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

  const [state, dispatch] = useReducer(loginMachineReducer, undefined, createInitialLoginState);
  const {
    phase,
    email,
    password,
    showPassword,
    mfaMethod,
    mfaCode,
    unverifiedEmail,
    errorMsg,
    statusNote,
  } = state;

  const isMfaStep = phase === 'mfa_challenge' || phase === 'verifying_mfa' || phase === 'mfa_expired';
  const mfaExpired = phase === 'mfa_expired';
  const submitting = phase === 'submitting_credentials' || phase === 'verifying_mfa';
  const resending = phase === 'resending_verification';
  const isBusy = submitting || resending;

  useEffect(() => {
    const oauthError = searchParams.get('oauthError');
    const pendingMfa = searchParams.get('mfa');
    const methodParam = searchParams.get('method');
    if (!oauthError && pendingMfa !== 'pending') return;

    if (oauthError) {
      dispatch({
        type: 'OAUTH_ERROR',
        errorMsg: OAUTH_ERROR_MESSAGES[oauthError] || OAUTH_ERROR_MESSAGES.oauth_failed,
      });
    } else if (pendingMfa === 'pending') {
      dispatch({ type: 'ENTER_MFA', method: methodParam });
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

  if (auth.user && !isMfaStep) {
    const dest = resolveSafeRedirect(location.state?.from, auth.user.role);
    return <Navigate to={dest} replace />;
  }

  const handleBackToCredentials = () => {
    dispatch({ type: 'BACK_TO_CREDENTIALS' });
  };

  const handleCredentialsSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      dispatch({ type: 'CREDENTIALS_VALIDATION_ERROR', errorMsg: 'Please enter a valid email address.' });
      return;
    }
    if (!password) {
      dispatch({ type: 'CREDENTIALS_VALIDATION_ERROR', errorMsg: 'Please enter your password.' });
      return;
    }

    dispatch({ type: 'SUBMIT_CREDENTIALS' });
    try {
      const res = await api.post('/auth/login', {
        email: normalizedEmail,
        password,
      });

      if (res.data?.mfaRequired) {
        dispatch({ type: 'ENTER_MFA', method: res.data.mfaMethod });
        return;
      }

      if (res.data?.user) {
        auth.setUser(res.data.user);
        toast.success('Signed in');
        const dest = resolveSafeRedirect(location.state?.from, res.data.user.role);
        navigate(dest, { replace: true });
      } else {
        dispatch({ type: 'CREDENTIALS_FAILED', errorMsg: '' });
      }
    } catch (err) {
      const apiErr = err?.response?.data?.error;
      const message = apiErr?.message || 'Unable to sign in right now.';
      if (apiErr?.code === 'EMAIL_NOT_VERIFIED') {
        dispatch({ type: 'CREDENTIALS_UNVERIFIED', email: normalizedEmail, errorMsg: message });
      } else {
        dispatch({ type: 'CREDENTIALS_FAILED', errorMsg: message });
      }
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail || isBusy) return;
    dispatch({ type: 'START_RESEND' });
    try {
      const res = await api.post('/auth/resend-verification', { email: unverifiedEmail });
      const msg =
        res.data?.message ||
        'If an unverified account exists, a verification link has been sent.';
      dispatch({ type: 'RESEND_SUCCESS', statusNote: msg });
      toast.success(msg);
    } catch (err) {
      dispatch({
        type: 'RESEND_FAILED',
        errorMsg: err?.response?.data?.error?.message || 'Unable to resend verification email.',
      });
    }
  };

  const handleMfaSubmit = async (event) => {
    event.preventDefault();
    if (isBusy || mfaExpired) return;
    const trimmed = mfaCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      dispatch({ type: 'MFA_VALIDATION_ERROR', errorMsg: 'Enter the 6-digit verification code.' });
      return;
    }

    dispatch({ type: 'SUBMIT_MFA' });
    try {
      const res = await api.post('/auth/mfa/verify', { code: trimmed });
      if (res.data?.user) {
        auth.setUser(res.data.user);
        toast.success('Verification complete');
        const dest = resolveSafeRedirect(location.state?.from, res.data.user.role);
        navigate(dest, { replace: true });
      }
    } catch (err) {
      dispatch({
        type: 'MFA_FAILED',
        expired: err?.response?.status === 401,
        errorMsg: err?.response?.data?.error?.message || 'Verification code is invalid or expired.',
      });
    }
  };

  return (
    <AuthSplitLayout
      heroTitle="Unlock calmly. Manage stock without worry."
      heroCopy="Sign in to inspect stock counts, track customer orders, or open your operations console."
      isLoadingSession={auth.isLoading && !isMfaStep}
      sessionBusyLabel="Checking active session"
      panelLabelledBy="signin-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/orders', label: 'Orders' },
        { to: '/register', label: 'Register' },
      ]}
    >
      {!isMfaStep ? (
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
                  onChange={(e) => dispatch({ type: 'SET_EMAIL', value: e.target.value })}
                  required
                />
              </div>
            </div>

            <AuthPasswordField
              id="login-password"
              name="password"
              label="Password"
              value={password}
              onChange={(e) => dispatch({ type: 'SET_PASSWORD', value: e.target.value })}
              autoComplete="current-password"
              placeholder="Enter your password"
              visible={showPassword}
              onToggleVisible={() => dispatch({ type: 'TOGGLE_SHOW_PASSWORD' })}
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
                setErrorMsg: (msg) => dispatch({ type: 'SET_ERROR', errorMsg: msg }),
                setStatusNote: (note) => dispatch({ type: 'SET_STATUS_NOTE', statusNote: note }),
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
                  onChange={(e) =>
                    dispatch({
                      type: 'SET_MFA_CODE',
                      value: e.target.value.replace(/\D/g, '').slice(0, 6),
                    })
                  }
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
