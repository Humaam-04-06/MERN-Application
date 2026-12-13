import { ArrowLeft01Icon, Mail01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AuthSplitLayout,
  EMAIL_PATTERN,
  formatRateLimitOrApiError,
} from '../components/auth/AuthSplitLayout.jsx';
import { Button } from '../components/ui/Button.jsx';
import { api } from '../lib/api.js';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState('form');
  const [sentEmail, setSentEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const normalized = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
      setErrorMsg('Please enter a valid email address.');
      document.getElementById('forgot-email')?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: normalized });
      setSentEmail(normalized);
      setStep('sent');
      toast.success(
        res.data?.message ||
          'If an account with that email exists, a password reset link has been sent.'
      );
    } catch (err) {
      setErrorMsg(formatRateLimitOrApiError(err, 'Unable to send reset link right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      heroTitle="Reset fast. Keep your stock moving."
      heroCopy="We email a short-lived reset link directly through STOW Mailer so only you can restore access."
      panelLabelledBy="forgot-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/login', label: 'Sign in' },
        { to: '/register', label: 'Register' },
      ]}
    >
      {step === 'form' ? (
        <>
          <h1 className="kl-panel-title" id="forgot-title">
            Forgot your password?
          </h1>
          <p className="kl-panel-sub">
            Enter your account email and we&apos;ll send you a reset link.
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {errorMsg}
            </div>
          )}

          <form className="kl-form" id="forgot-password" onSubmit={handleSubmit} noValidate>
            <div className="kl-field">
              <label className="kl-label" htmlFor="forgot-email">
                Email address
              </label>
              <div className="kl-control">
                <span className="kl-control-icon" aria-hidden="true">
                  <HugeiconsIcon icon={Mail01Icon} size={16} strokeWidth={1.5} />
                </span>
                <input
                  className="kl-input"
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    if (errorMsg) setErrorMsg('');
                    setEmail(e.target.value);
                  }}
                  aria-invalid={errorMsg ? 'true' : undefined}
                  required
                />
              </div>
            </div>

            <div className="kl-cta-slot">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? 'Sending link...' : 'Send reset link'}
              </Button>
            </div>
          </form>

          <p className="kl-switch">
            Remembered it? <Link to="/login">Sign in</Link>
          </p>
        </>
      ) : (
        <>
          <h1 className="kl-panel-title" id="forgot-title">
            Check your email
          </h1>
          <p className="kl-panel-sub">
            If an active account matches <strong>{sentEmail}</strong>, a password reset link is on
            the way.
          </p>

          <div className="kl-cta-slot">
            <Button
              asChild
              variant="primary"
              size="lg"
              className="w-full"
              icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={16} strokeWidth={1.8} />}
            >
              <Link to="/login">Return to sign in</Link>
            </Button>
          </div>

          <div className="mt-4">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => {
                setStep('form');
                setErrorMsg('');
              }}
            >
              Try another email
            </Button>
          </div>
        </>
      )}
    </AuthSplitLayout>
  );
}
