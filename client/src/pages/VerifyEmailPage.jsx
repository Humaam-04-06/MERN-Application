import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Mail01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  createInitialVerifyResendState,
  resolveVerifyViewPhase,
  verifyResendReducer,
} from '../components/auth/authStateMachines.js';
import {
  AuthSplitLayout,
  clearPendingVerificationEmail,
  EMAIL_PATTERN,
  formatRateLimitOrApiError,
  isValidOpaqueToken,
} from '../components/auth/AuthSplitLayout.jsx';
import { Button } from '../components/ui/Button.jsx';
import { api } from '../lib/api.js';

export function VerifyEmailPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rawToken] = useState(() => (searchParams.get('token') || '').trim());
  const hasToken = isValidOpaqueToken(rawToken);

  const [resendState, dispatchResend] = useReducer(
    verifyResendReducer,
    undefined,
    createInitialVerifyResendState
  );
  const resending = resendState.phase === 'submitting';
  const resendError = resendState.errorMsg;
  const resendStatus = resendState.statusMsg;

  useEffect(() => {
    if (searchParams.has('token')) {
      const next = new URLSearchParams(searchParams);
      next.delete('token');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    data: verifyResult,
    isLoading,
    isSuccess,
    error,
  } = useQuery({
    queryKey: ['verify-email', rawToken],
    queryFn: async () => {
      const res = await api.get('/auth/verify-email', {
        params: { token: rawToken },
      });
      return res.data;
    },
    enabled: hasToken,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  const viewPhase = resolveVerifyViewPhase(hasToken, { isLoading, isSuccess });

  useEffect(() => {
    if (viewPhase === 'verified') {
      clearPendingVerificationEmail();
    }
  }, [viewPhase]);

  const handleResend = async (event) => {
    event.preventDefault();
    if (resending) return;

    const normalized = resendState.email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
      dispatchResend({
        type: 'VALIDATION_ERROR',
        errorMsg: 'Please enter a valid email address.',
      });
      document.getElementById('verify-resend-email')?.focus();
      return;
    }

    dispatchResend({ type: 'SUBMIT' });
    try {
      const res = await api.post('/auth/resend-verification', { email: normalized });
      const msg =
        res.data?.message ||
        'If an unverified account exists, a verification link has been sent.';
      dispatchResend({ type: 'SENT', statusMsg: msg });
      toast.success(msg);
    } catch (err) {
      dispatchResend({
        type: 'FAILED',
        errorMsg: formatRateLimitOrApiError(
          err,
          'Unable to resend verification email right now.'
        ),
      });
    }
  };

  const serverErrorMsg = formatRateLimitOrApiError(
    error,
    'Verification link is invalid or has expired.'
  );

  return (
    <AuthSplitLayout
      heroTitle="Confirm once. Shop and track orders seamlessly."
      heroCopy="Email verification protects customer accounts and ensures order and shipping receipts reach your inbox."
      panelLabelledBy="verify-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/login', label: 'Sign in' },
        { to: '/register', label: 'Register' },
      ]}
    >
      {viewPhase === 'verifying' && (
        <div aria-busy="true" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-primary">
            <HugeiconsIcon icon={RefreshIcon} size={20} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <h1 className="kl-panel-title" id="verify-title">
            Verifying your email
          </h1>
          <p className="kl-panel-sub">Checking your activation token with STOW...</p>
        </div>
      )}

      {viewPhase === 'verified' && (
        <div>
          <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary/30 bg-surface text-primary">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              size={22}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>
          <h1 className="kl-panel-title" id="verify-title">
            Email verified
          </h1>
          <p className="kl-panel-sub">
            {verifyResult?.message ||
              'Your account is verified and ready for shopping and order updates.'}
          </p>

          <div className="kl-cta-slot">
            <Button asChild variant="primary" size="lg" className="w-full">
              <Link to="/login">Continue to sign in</Link>
            </Button>
          </div>
        </div>
      )}

      {(viewPhase === 'missing_token' || viewPhase === 'invalid_token') && (
        <div>
          <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-danger/40 bg-danger-soft text-danger">
            <HugeiconsIcon icon={AlertCircleIcon} size={22} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <h1 className="kl-panel-title" id="verify-title">
            Verification required
          </h1>
          <p className="kl-panel-sub">
            Request a fresh activation link below to activate your account.
          </p>

          <div
            role="alert"
            className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {hasToken
              ? serverErrorMsg
              : 'The verification token is missing or invalid. Enter your email to receive a fresh link.'}
          </div>

          {resendError && (
            <div
              role="alert"
              className="mt-3 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {resendError}
            </div>
          )}

          {resendStatus && (
            <div
              role="status"
              className="mt-4 rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3 text-sm text-primary"
            >
              {resendStatus}
            </div>
          )}

          <form className="kl-form" onSubmit={handleResend} noValidate>
            <div className="kl-field">
              <label className="kl-label" htmlFor="verify-resend-email">
                Email address
              </label>
              <div className="kl-control">
                <span className="kl-control-icon" aria-hidden="true">
                  <HugeiconsIcon icon={Mail01Icon} size={16} strokeWidth={1.5} />
                </span>
                <input
                  className="kl-input"
                  id="verify-resend-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={resendState.email}
                  onChange={(e) => dispatchResend({ type: 'SET_EMAIL', value: e.target.value })}
                  aria-invalid={resendError ? 'true' : undefined}
                  required
                />
              </div>
            </div>

            <div className="kl-cta-slot">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={resending}
                className="w-full"
              >
                {resending ? 'Sending link...' : 'Send new link'}
              </Button>
            </div>
          </form>

          <p className="kl-switch">
            Already verified? <Link to="/login">Sign in</Link>
          </p>
        </div>
      )}
    </AuthSplitLayout>
  );
}
