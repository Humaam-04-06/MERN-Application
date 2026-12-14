import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { LoginPage, resolveSafeRedirect } from '../../src/pages/LoginPage.jsx';

const server = setupServer(
  http.get('/api/auth/session', () =>
    HttpResponse.json({ authenticated: false, user: null }, { status: 200 })
  ),
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-login-ok' }))
);

function RouteTarget({ label }) {
  const location = useLocation();
  return (
    <div>
      <h1>{label}</h1>
      <span data-testid="landed-path">{location.pathname}</span>
    </div>
  );
}

function renderLogin(initialEntry = '/login') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<RouteTarget label="User Dashboard" />} />
            <Route path="/admin" element={<RouteTarget label="Admin Dashboard" />} />
            <Route path="/orders" element={<RouteTarget label="Order History" />} />
            <Route path="/register" element={<RouteTarget label="Register" />} />
            <Route path="/forgot-password" element={<RouteTarget label="Forgot Password" />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('LoginPage (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetCsrfCache();
  });
  afterAll(() => server.close());

  it('renders STOW Keylight split-screen branding, Google/GitHub providers, real inputs, and password visibility toggle', async () => {
    renderLogin();

    expect(
      await screen.findByRole('heading', { level: 1, name: /hello again/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /unlock calmly/i })).toBeInTheDocument();
    expect(screen.getByText(/stow\./i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /passkey/i })).not.toBeInTheDocument();

    const googleBtn = screen.getByRole('button', { name: /continue with google/i });
    const githubBtn = screen.getByRole('button', { name: /continue with github/i });
    expect(googleBtn).toBeInTheDocument();
    expect(githubBtn).toBeInTheDocument();

    fireEvent.click(googleBtn);
    expect(await screen.findByRole('status')).toHaveTextContent(/not configured/i);

    const pwInput = screen.getByLabelText(/^password$/i);
    expect(pwInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    fireEvent.click(toggleBtn);
    expect(pwInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /hide password/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    expect(screen.getByRole('link', { name: /forgot password/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute(
      'href',
      '/register'
    );
  });

  it('hardens resolveSafeRedirect against encoded slashes and control chars', () => {
    expect(resolveSafeRedirect('/%2Fevil.com', 'user')).toBe('/dashboard');
    expect(resolveSafeRedirect('/\\tevil.com', 'user')).toBe('/dashboard');
    expect(resolveSafeRedirect('//evil.com', 'admin')).toBe('/admin');
    expect(resolveSafeRedirect('/orders?status=Shipped', 'user')).toBe('/orders?status=Shipped');
  });

  it('blocks invalid inputs client-side, logs in valid credentials, and guards open redirects', async () => {
    let loginCalls = 0;
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        loginCalls += 1;
        const body = await request.json();
        return HttpResponse.json({
          mfaRequired: false,
          user: { id: 'u1', name: 'Sam', email: body.email, role: 'user' },
        });
      })
    );

    // Malicious external redirect attempt in state should be sanitized back to /dashboard
    renderLogin({
      pathname: '/login',
      state: { from: 'https://evil.example.com/phish' },
    });

    fireEvent.change(await screen.findByLabelText(/email address/i), {
      target: { value: 'not-an-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i);
    expect(loginCalls).toBe(0);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'SecretPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'User Dashboard' })).toBeInTheDocument();
    });
    expect(loginCalls).toBe(1);
    expect(screen.getByTestId('landed-path')).toHaveTextContent('/dashboard');
  });

  it('supports resend-verification recovery on 403 unverified email and 6-digit MFA verification step', async () => {
    let attempts = 0;
    let resentEmail = '';
    server.use(
      http.post('/api/auth/login', async () => {
        attempts += 1;
        if (attempts === 1) {
          return HttpResponse.json(
            {
              error: {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Please verify your email address before logging in',
              },
            },
            { status: 403 }
          );
        }
        return HttpResponse.json({ mfaRequired: true, mfaMethod: 'totp' });
      }),
      http.post('/api/auth/resend-verification', async ({ request }) => {
        const body = await request.json();
        resentEmail = body.email;
        return HttpResponse.json({
          message: 'If an unverified account exists, a verification link has been sent',
        });
      }),
      http.post('/api/auth/mfa/verify', async ({ request }) => {
        const body = await request.json();
        if (body.code !== '123456') {
          return HttpResponse.json(
            { error: { code: 'INVALID_OTP', message: 'Invalid code' } },
            { status: 401 }
          );
        }
        return HttpResponse.json({
          user: { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'admin' },
        });
      })
    );

    renderLogin({ pathname: '/login', state: { from: '/admin' } });

    fireEvent.change(await screen.findByLabelText(/email address/i), {
      target: { value: 'admin@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'AdminPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/verify your email/i);
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));
    await waitFor(() => {
      expect(resentEmail).toBe('admin@example.com');
    });

    // Retry login -> triggers MFA step
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('heading', { name: /two-step verification/i })).toBeInTheDocument();

    // Changing email back cleanly drops any old unverified banner state if returned to credentials
    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }));
    const emailInputAgain = await screen.findByLabelText(/email address/i);
    expect(screen.queryByRole('button', { name: /resend verification email/i })).not.toBeInTheDocument();
    fireEvent.change(emailInputAgain, { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'AdminPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('heading', { name: /two-step verification/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/verification code/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('landed-path')).toHaveTextContent('/admin');
  });

  it('clears stale unverified resend alert when the user edits the email input', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json(
          { error: { code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email address before logging in' } },
          { status: 403 }
        )
      )
    );

    renderLogin();
    fireEvent.change(await screen.findByLabelText(/email address/i), {
      target: { value: 'old@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'AdminPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('button', { name: /resend verification email/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'new@example.com' },
    });
    expect(screen.queryByRole('button', { name: /resend verification email/i })).not.toBeInTheDocument();
  });

  it('activates OAuth provider navigation from session config, surfaces oauthError, and handles OAuth MFA redirect', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json(
          {
            authenticated: false,
            user: null,
            oauthProviders: { google: true, github: true },
          },
          { status: 200 }
        )
      )
    );

    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignSpy },
    });

    renderLogin('/login?oauthError=unverified_email');
    expect(await screen.findByRole('alert')).toHaveTextContent(/verified email/i);
    expect(screen.queryByText(/social sign-in activates once/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(assignSpy).toHaveBeenCalledWith('/api/auth/oauth/google');

    renderLogin('/login?mfa=pending&method=email');
    expect(
      await screen.findByRole('heading', { name: /two-step verification/i })
    ).toBeInTheDocument();
  });
});
