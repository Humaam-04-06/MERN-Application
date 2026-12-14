import { AlertCircleIcon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  createInitialResetState,
  resetMachineReducer,
} from '../components/auth/authStateMachines.js';
import {
  AuthPasswordField,
  AuthSplitLayout,
  formatRateLimitOrApiError,
  isValidOpaqueToken,
  PASSWORD_POLICY_HINT,
  validatePasswordRules,
} from '../components/auth/AuthSplitLayout.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';

export function ResetPasswordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const [rawToken] = useState(() => (searchParams.get('token') || '').trim());
  const hasValidToken = isValidOpaqueToken(rawToken);

  const [state, dispatch] = useReducer(resetMachineReducer, undefined, () =>
    createInitialResetState(rawToken, hasValidToken)
  );
  const {
    phase,
    password,
    confirmPassword,
    showPassword,
    showConfirmPassword,
    invalidField,
    errorMsg,
  } = state;

  const submitting = phase === 'submitting';
  const tokenExpired = phase === 'expired';
  const done = phase === 'completed';

  useEffect(() => {
    if (searchParams.has('token')) {
      const next = new URLSearchParams(searchParams);
      next.delete('token');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (phase !== 'form') return;

    const check = validatePasswordRules(password, confirmPassword, {
      passwordInputId: 'reset-password',
      confirmInputId: 'reset-confirm-password',
    });
    if (check) {
      dispatch({ type: 'VALIDATION_ERROR', field: check.field, errorMsg: check.error });
      document.getElementById(check.inputId)?.focus();
      return;
    }

    dispatch({ type: 'SUBMIT' });
    try {
      const res = await api.post('/auth/reset-password', {
        token: rawToken,
        password,
      });
      auth?.setUser?.(null);
      queryClient.removeQueries({
        predicate: (q) =>
          q.queryKey[0] !== 'landing-products' && q.queryKey[0] !== 'landing-categories',
      });
      dispatch({ type: 'COMPLETE' });
      toast.success(res.data?.message || 'Password updated cleanly.');
    } catch (err) {
      const apiErr = err?.response?.data?.error;
      const message = formatRateLimitOrApiError(
        err,
        'Password reset link is invalid or has expired.'
      );
      if (err?.response?.status === 400 || apiErr?.code === 'INVALID_RESET_TOKEN') {
        dispatch({ type: 'EXPIRE', errorMsg: message });
      } else {
        dispatch({ type: 'FAILED', errorMsg: message });
      }
    }
  };

  return (
    <AuthSplitLayout
      reverseDesktop
      heroTitle="Fresh key. Protected stockroom."
      heroCopy="Updating your password rotates active session tokens automatically and notifies your inbox."
      panelLabelledBy="reset-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/login', label: 'Sign in' },
        { to: '/forgot-password', label: 'Reset link' },
      ]}
    >
      {done ? (
        <div>
          <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary/30 bg-surface text-primary">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              size={22}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>
          <h1 className="kl-panel-title" id="reset-title">
            Password updated
          </h1>
          <p className="kl-panel-sub">
            Your new password is active. Sign in with your updated credentials to continue.
          </p>

          <div className="kl-cta-slot">
            <Button asChild variant="primary" size="lg" className="w-full">
              <Link to="/login">Back to sign in</Link>
            </Button>
          </div>
        </div>
      ) : !hasValidToken ? (
        <div>
          <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-danger/40 bg-danger-soft text-danger">
            <HugeiconsIcon icon={AlertCircleIcon} size={22} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <h1 className="kl-panel-title" id="reset-title">
            Invalid reset link
          </h1>
          <div
            role="alert"
            className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            Your password reset token is missing or invalid. Request a new link to continue.
          </div>

          <div className="kl-cta-slot">
            <Button asChild variant="primary" size="lg" className="w-full">
              <Link to="/forgot-password">Request a new reset link</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <h1 className="kl-panel-title" id="reset-title">
            Choose a new password
          </h1>
          <p className="kl-panel-sub">Set a strong replacement password for your STOW account.</p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              <p>{errorMsg}</p>
              {tokenExpired && (
                <div className="mt-3">
                  <Button asChild variant="outline" size="sm">
                    <Link to="/forgot-password">Request a new reset link</Link>
                  </Button>
                </div>
              )}
            </div>
          )}

          {!tokenExpired && (
            <form className="kl-form" id="reset-password-form" onSubmit={handleSubmit} noValidate>
              <AuthPasswordField
                id="reset-password"
                name="password"
                label="New password"
                value={password}
                onChange={(e) =>
                  dispatch({ type: 'SET_FIELD', field: 'password', value: e.target.value })
                }
                autoComplete="new-password"
                placeholder="Enter new password"
                visible={showPassword}
                onToggleVisible={() => dispatch({ type: 'TOGGLE_SHOW_PASSWORD' })}
                describedBy="reset-password-hint"
                invalid={invalidField === 'password'}
                hint={
                  <p id="reset-password-hint" className="mt-1.5 text-xs text-ink-muted">
                    {PASSWORD_POLICY_HINT}
                  </p>
                }
              />

              <AuthPasswordField
                id="reset-confirm-password"
                name="confirmPassword"
                label="Confirm password"
                value={confirmPassword}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_FIELD',
                    field: 'confirmPassword',
                    value: e.target.value,
                  })
                }
                autoComplete="new-password"
                placeholder="Re-enter your password"
                visible={showConfirmPassword}
                onToggleVisible={() => dispatch({ type: 'TOGGLE_SHOW_CONFIRM' })}
                toggleSubject="confirmation"
                invalid={invalidField === 'confirmPassword'}
              />

              <div className="kl-cta-slot">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting ? 'Updating password...' : 'Update password'}
                </Button>
              </div>
            </form>
          )}

          <p className="kl-switch">
            Remembered it? <Link to="/login">Sign in</Link>
          </p>
        </>
      )}
    </AuthSplitLayout>
  );
}
