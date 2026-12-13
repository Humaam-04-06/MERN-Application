import { Call02Icon, Mail01Icon, User02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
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

const PENDING_VERIFICATION_KEY = 'stow_pending_verification_email';
const PHONE_PATTERN = /^[+\d\s().-]{5,30}$/;

function readPendingEmail() {
  try {
    return window.sessionStorage.getItem(PENDING_VERIFICATION_KEY) || '';
  } catch {
    return '';
  }
}

function writePendingEmail(email) {
  try {
    if (email) {
      window.sessionStorage.setItem(PENDING_VERIFICATION_KEY, email);
    } else {
      window.sessionStorage.removeItem(PENDING_VERIFICATION_KEY);
    }
  } catch {
    // Ignore restricted sessionStorage environments
  }
}

function validateRegistration({ name, email, phone, password, confirmPassword }) {
  const trimmedName = name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return {
      field: 'name',
      inputId: 'reg-name',
      error: 'Full name must be at least 2 characters and at most 80 characters.',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    return {
      field: 'email',
      inputId: 'reg-email',
      error: 'Please enter a valid email address.',
    };
  }

  const trimmedPhone = phone.trim();
  if (trimmedPhone && (trimmedPhone.length > 30 || !PHONE_PATTERN.test(trimmedPhone))) {
    return {
      field: 'phone',
      inputId: 'reg-phone',
      error: 'Please enter a valid phone number (5–30 characters, digits, spaces, +, -, or ()).',
    };
  }

  if (password.length < 8) {
    return {
      field: 'password',
      inputId: 'reg-password',
      error: 'Password must be at least 8 characters.',
    };
  }
  if (new TextEncoder().encode(password).length > 72) {
    return {
      field: 'password',
      inputId: 'reg-password',
      error: 'Password must be at most 72 bytes.',
    };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return {
      field: 'password',
      inputId: 'reg-password',
      error: 'Password must include an uppercase letter, a lowercase letter, and a number.',
    };
  }

  if (password !== confirmPassword) {
    return {
      field: 'confirmPassword',
      inputId: 'reg-confirm-password',
      error: 'Passwords do not match.',
    };
  }

  const payload = {
    name: trimmedName,
    email: normalizedEmail,
    password,
  };
  if (trimmedPhone) {
    payload.phone = trimmedPhone;
  }

  return { payload };
}

export function RegisterPage() {
  const auth = useAuth();
  const location = useLocation();
  const emailInputRef = useRef(null);

  const initialPendingEmail = readPendingEmail();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [step, setStep] = useState(initialPendingEmail ? 'sent' : 'form');
  const [registeredEmail, setRegisteredEmail] = useState(initialPendingEmail);
  const [conflictEmail, setConflictEmail] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const isBusy = submitting || resending;

  useEffect(() => {
    if (auth.user) {
      writePendingEmail('');
    }
  }, [auth.user]);

  if (auth.user) {
    const dest = resolveSafeRedirect(location.state?.from, auth.user.role);
    return <Navigate to={dest} replace />;
  }

  const clearFieldError = (fieldName) => {
    if (invalidField === fieldName) {
      setInvalidField('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setStatusNote('');
    setConflictEmail('');
    setInvalidField('');

    const check = validateRegistration({ name, email, phone, password, confirmPassword });
    if (check.error) {
      setInvalidField(check.field);
      setErrorMsg(check.error);
      document.getElementById(check.inputId)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/auth/register', check.payload);
      writePendingEmail(check.payload.email);
      setRegisteredEmail(check.payload.email);
      setPassword('');
      setConfirmPassword('');
      setStep('sent');
      toast.success(
        res.data?.message || 'Registration successful. Check your email to verify your account.'
      );
    } catch (err) {
      const apiErr = err?.response?.data?.error;
      if (err?.response?.status === 409 || apiErr?.code === 'EMAIL_TAKEN') {
        setConflictEmail(check.payload.email);
        setInvalidField('email');
      }
      setErrorMsg(apiErr?.message || 'Unable to create account right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async (targetEmail) => {
    const recipient = targetEmail || registeredEmail || conflictEmail;
    if (!recipient || isBusy) return;
    setErrorMsg('');
    setStatusNote('');
    setResending(true);
    try {
      const res = await api.post('/auth/resend-verification', { email: recipient });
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

  const handleUseDifferentEmail = () => {
    writePendingEmail('');
    setStep('form');
    setRegisteredEmail('');
    setConflictEmail('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setInvalidField('');
    setErrorMsg('');
    setStatusNote('');
    window.requestAnimationFrame?.(() => {
      emailInputRef.current?.focus();
    });
  };

  return (
    <AuthSplitLayout
      reverseDesktop
      heroTitle="Open once. Track every order cleanly."
      heroCopy="Create your STOW account to save delivery details, browse live inventory, and receive order emails."
      isLoadingSession={auth.isLoading && step === 'form'}
      sessionBusyLabel="Checking active session"
      panelLabelledBy="register-title"
      footerLinks={[
        { to: '/products', label: 'Catalog' },
        { to: '/orders', label: 'Orders' },
        { to: '/forgot-password', label: 'Forgot password' },
      ]}
    >
      {step === 'form' ? (
        <>
          <h1 className="kl-panel-title" id="register-title">
            Create your account
          </h1>
          <p className="kl-panel-sub">Set up your customer profile and verify by email.</p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              <p>{errorMsg}</p>
              {conflictEmail && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleResendVerification(conflictEmail)}
                  >
                    {resending ? 'Sending link...' : 'Resend verification email'}
                  </Button>
                  <Link className="kl-link-strong text-xs" to="/login">
                    Sign in instead
                  </Link>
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

          <form className="kl-form" id="register" onSubmit={handleSubmit} noValidate>
            <div className="kl-field">
              <label className="kl-label" htmlFor="reg-name">
                Full name
              </label>
              <div className="kl-control">
                <span className="kl-control-icon" aria-hidden="true">
                  <HugeiconsIcon icon={User02Icon} size={16} strokeWidth={1.5} />
                </span>
                <input
                  className="kl-input"
                  id="reg-name"
                  name="name"
                  type="text"
                  maxLength={80}
                  autoComplete="name"
                  placeholder="Jordan Patel"
                  value={name}
                  onChange={(e) => {
                    clearFieldError('name');
                    setName(e.target.value);
                  }}
                  aria-invalid={invalidField === 'name' ? 'true' : undefined}
                  required
                />
              </div>
            </div>

            <div className="kl-field">
              <label className="kl-label" htmlFor="reg-email">
                Email address
              </label>
              <div className="kl-control">
                <span className="kl-control-icon" aria-hidden="true">
                  <HugeiconsIcon icon={Mail01Icon} size={16} strokeWidth={1.5} />
                </span>
                <input
                  ref={emailInputRef}
                  className="kl-input"
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    clearFieldError('email');
                    setEmail(e.target.value);
                  }}
                  aria-invalid={invalidField === 'email' ? 'true' : undefined}
                  required
                />
              </div>
            </div>

            <div className="kl-field">
              <label className="kl-label" htmlFor="reg-phone">
                Phone number (optional)
              </label>
              <div className="kl-control">
                <span className="kl-control-icon" aria-hidden="true">
                  <HugeiconsIcon icon={Call02Icon} size={16} strokeWidth={1.5} />
                </span>
                <input
                  className="kl-input"
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  maxLength={30}
                  autoComplete="tel"
                  placeholder="+1 555 010 2020"
                  value={phone}
                  onChange={(e) => {
                    clearFieldError('phone');
                    setPhone(e.target.value);
                  }}
                  aria-invalid={invalidField === 'phone' ? 'true' : undefined}
                />
              </div>
            </div>

            <AuthPasswordField
              id="reg-password"
              name="password"
              label="Password"
              value={password}
              onChange={(e) => {
                clearFieldError('password');
                setPassword(e.target.value);
              }}
              autoComplete="new-password"
              placeholder="Create a strong password"
              visible={showPassword}
              onToggleVisible={() => setShowPassword((prev) => !prev)}
              describedBy="reg-password-hint"
              invalid={invalidField === 'password'}
              hint={
                <p id="reg-password-hint" className="mt-1.5 text-xs text-ink-muted">
                  Use 8+ characters with an uppercase letter, lowercase letter, and number (max 72
                  bytes).
                </p>
              }
            />

            <AuthPasswordField
              id="reg-confirm-password"
              name="confirmPassword"
              label="Confirm password"
              value={confirmPassword}
              onChange={(e) => {
                clearFieldError('confirmPassword');
                setConfirmPassword(e.target.value);
              }}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              visible={showConfirmPassword}
              onToggleVisible={() => setShowConfirmPassword((prev) => !prev)}
              toggleSubject="confirmation"
              invalid={invalidField === 'confirmPassword'}
            />

            <div className="kl-cta-slot">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isBusy}
                className="w-full"
              >
                {submitting ? 'Creating account...' : 'Create account'}
              </Button>
            </div>
          </form>

          <OAuthProviderGroup
            disabled={isBusy}
            onProviderClick={(providerName) =>
              triggerOAuthProvider({
                providerName,
                verb: 'Register',
                setErrorMsg,
                setStatusNote,
              })
            }
          />

          <p className="kl-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </>
      ) : (
        <>
          <h1 className="kl-panel-title" id="register-title">
            Check your email
          </h1>
          <p className="kl-panel-sub">
            We sent a verification link to <strong>{registeredEmail}</strong>. Open the link in your
            inbox to activate your STOW account.
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-[var(--radius-md)] border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {errorMsg}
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

          <div className="kl-cta-slot">
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={isBusy}
              className="w-full"
              onClick={() => handleResendVerification(registeredEmail)}
            >
              {resending ? 'Sending link...' : 'Resend verification email'}
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={isBusy}
              className="w-full"
              onClick={handleUseDifferentEmail}
            >
              Use a different email
            </Button>
          </div>

          <p className="kl-switch">
            Already verified? <Link to="/login">Sign in</Link>
          </p>
        </>
      )}
    </AuthSplitLayout>
  );
}
