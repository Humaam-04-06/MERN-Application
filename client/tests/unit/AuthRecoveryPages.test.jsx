import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { ForgotPasswordPage } from '../../src/pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from '../../src/pages/ResetPasswordPage.jsx';
import { VerifyEmailPage } from '../../src/pages/VerifyEmailPage.jsx';

const VALID_TOKEN = 'a'.repeat(48);

const server = setupServer(
  http.get('/api/auth/session', () =>
    HttpResponse.json({ authenticated: false, user: null }, { status: 200 })
  ),
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-recovery-ok' }))
);

function LocationSearchProbe() {
  const location = useLocation();
  return <span data-testid="location-search">{location.search}</span>;
}

function renderRecoveryRoute(initialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <LocationSearchProbe />
          <Routes>
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/login" element={<h1>Sign In Screen</h1>} />
            <Route path="/register" element={<h1>Register Screen</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P1c Auth Recovery Pages (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetCsrfCache();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  describe('VerifyEmailPage', () => {
    it('verifies token automatically, scrubs ?token= from URL, clears pending verification storage, and links to /login', async () => {
      let receivedToken = '';
      sessionStorage.setItem('stow_pending_verification_email', 'alex@example.com');
      server.use(
        http.get('/api/auth/verify-email', ({ request }) => {
          receivedToken = new URL(request.url).searchParams.get('token') || '';
          return HttpResponse.json({ message: 'Email verified successfully' });
        })
      );

      renderRecoveryRoute(`/verify-email?token=${VALID_TOKEN}`);

      expect(
        await screen.findByRole('heading', { level: 1, name: /email verified/i })
      ).toBeInTheDocument();
      expect(receivedToken).toBe(VALID_TOKEN);
      expect(screen.getByTestId('location-search')).toBeEmptyDOMElement();
      expect(sessionStorage.getItem('stow_pending_verification_email')).toBeNull();
      expect(screen.getByRole('link', { name: /continue to sign in/i })).toHaveAttribute(
        'href',
        '/login'
      );
    });

    it('rejects malformed tokens with spaces and binds aria-invalid on resend email validation', async () => {
      let sentEmail = '';
      server.use(
        http.post('/api/auth/resend-verification', async ({ request }) => {
          const body = await request.json();
          sentEmail = body.email;
          return HttpResponse.json({
            message: 'If an unverified account exists, a verification link has been sent',
          });
        })
      );

      renderRecoveryRoute('/verify-email?token=bad%20token%20with%20spaces%20exceeding%20length');

      expect(await screen.findByRole('alert')).toHaveTextContent(/missing or invalid/i);
      const emailInput = screen.getByLabelText(/email address/i);
      fireEvent.change(emailInput, { target: { value: 'not-an-email' } });
      fireEvent.click(screen.getByRole('button', { name: /send new link/i }));

      expect(await screen.findByText(/valid email address/i)).toBeInTheDocument();
      expect(emailInput).toHaveAttribute('aria-invalid', 'true');

      fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
      expect(emailInput).not.toHaveAttribute('aria-invalid');
      fireEvent.click(screen.getByRole('button', { name: /send new link/i }));
      await waitFor(() => {
        expect(sentEmail).toBe('user@example.com');
      });
    });

    it('handles expired/invalid token with resend verification recovery form', async () => {
      let resentEmail = '';
      server.use(
        http.get('/api/auth/verify-email', () =>
          HttpResponse.json(
            {
              error: {
                code: 'INVALID_VERIFICATION_TOKEN',
                message: 'Verification link is invalid or has expired',
              },
            },
            { status: 400 }
          )
        ),
        http.post('/api/auth/resend-verification', async ({ request }) => {
          const body = await request.json();
          resentEmail = body.email;
          return HttpResponse.json({
            message: 'If an unverified account exists, a verification link has been sent',
          });
        })
      );

      renderRecoveryRoute(`/verify-email?token=${VALID_TOKEN}`);

      expect(await screen.findByRole('alert')).toHaveTextContent(/invalid or has expired/i);
      fireEvent.change(screen.getByLabelText(/email address/i), {
        target: { value: 'Alex@Example.com' },
      });
      fireEvent.click(screen.getByRole('button', { name: /send new link/i }));

      await waitFor(() => {
        expect(resentEmail).toBe('alex@example.com');
      });
      expect(await screen.findByRole('status')).toHaveTextContent(/verification link has been sent/i);
    });
  });

  describe('ForgotPasswordPage', () => {
    it('validates email client-side and posts normalized email to /auth/forgot-password', async () => {
      let postedBody = null;
      server.use(
        http.post('/api/auth/forgot-password', async ({ request }) => {
          postedBody = await request.json();
          return HttpResponse.json({
            message: 'If an account with that email exists, a password reset link has been sent',
          });
        })
      );

      renderRecoveryRoute('/forgot-password');

      expect(
        await screen.findByRole('heading', { level: 1, name: /forgot your password/i })
      ).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/email address/i), {
        target: { value: 'invalid-email' },
      });
      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i);
      expect(postedBody).toBeNull();

      fireEvent.change(screen.getByLabelText(/email address/i), {
        target: { value: 'Sam@Example.com' },
      });
      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      expect(
        await screen.findByRole('heading', { level: 1, name: /check your email/i })
      ).toBeInTheDocument();
      expect(postedBody).toEqual({ email: 'sam@example.com' });
    });
  });

  describe('ResetPasswordPage', () => {
    it('enforces strict password policy, posts { token, password } only, and renders completion view', async () => {
      let resetPayload = null;
      server.use(
        http.post('/api/auth/reset-password', async ({ request }) => {
          resetPayload = await request.json();
          return HttpResponse.json({ message: 'Password reset successfully' });
        })
      );

      renderRecoveryRoute(`/reset-password?token=${VALID_TOKEN}`);

      expect(
        await screen.findByRole('heading', { level: 1, name: /choose a new password/i })
      ).toBeInTheDocument();

      const pwInput = screen.getByLabelText(/^new password$/i);
      const confirmInput = screen.getByLabelText(/confirm password/i);
      fireEvent.change(pwInput, { target: { value: 'weak' } });
      fireEvent.change(confirmInput, { target: { value: 'weak' } });
      fireEvent.click(screen.getByRole('button', { name: /update password/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/at least 8 characters/i);
      expect(resetPayload).toBeNull();

      fireEvent.change(pwInput, { target: { value: 'NewStrongPass9' } });
      fireEvent.change(confirmInput, { target: { value: 'NewStrongPass9' } });
      fireEvent.click(screen.getByRole('button', { name: /update password/i }));

      expect(
        await screen.findByRole('heading', { level: 1, name: /password updated/i })
      ).toBeInTheDocument();
      expect(resetPayload).toEqual({
        token: VALID_TOKEN,
        password: 'NewStrongPass9',
      });
      expect(screen.getByRole('link', { name: /back to sign in/i })).toHaveAttribute(
        'href',
        '/login'
      );
    });

    it('blocks submission and directs user to request a new link when token is missing', async () => {
      renderRecoveryRoute('/reset-password');

      expect(await screen.findByRole('alert')).toHaveTextContent(/missing or invalid/i);
      expect(screen.getByRole('link', { name: /request a new reset link/i })).toHaveAttribute(
        'href',
        '/forgot-password'
      );
    });

    it('scrubs ?token= from URL on load and offers direct reset recovery on server 400 INVALID_RESET_TOKEN', async () => {
      server.use(
        http.post('/api/auth/reset-password', () =>
          HttpResponse.json(
            {
              error: {
                code: 'INVALID_RESET_TOKEN',
                message: 'Password reset link is invalid or has expired',
              },
            },
            { status: 400 }
          )
        )
      );

      renderRecoveryRoute(`/reset-password?token=${VALID_TOKEN}`);

      expect(
        await screen.findByRole('heading', { level: 1, name: /choose a new password/i })
      ).toBeInTheDocument();
      expect(screen.getByTestId('location-search')).toBeEmptyDOMElement();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'NewStrongPass9' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'NewStrongPass9' },
      });
      fireEvent.click(screen.getByRole('button', { name: /update password/i }));

      const alertBox = await screen.findByRole('alert');
      expect(alertBox).toHaveTextContent(/invalid or has expired/i);
      expect(screen.getByRole('link', { name: /request a new reset link/i })).toHaveAttribute(
        'href',
        '/forgot-password'
      );
    });
  });
});
