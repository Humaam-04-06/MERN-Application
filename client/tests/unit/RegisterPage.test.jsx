import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { RegisterPage } from '../../src/pages/RegisterPage.jsx';

const server = setupServer(
  http.get('/api/auth/session', () =>
    HttpResponse.json({ authenticated: false, user: null }, { status: 200 })
  ),
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-reg-ok' }))
);

function renderRegister() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<h1>Login Screen</h1>} />
            <Route path="/products" element={<h1>Catalog</h1>} />
            <Route path="/dashboard" element={<h1>User Dashboard</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('RegisterPage (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetCsrfCache();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  it('renders split-screen registration fields, password toggles, and Google/GitHub providers', async () => {
    renderRegister();

    expect(
      await screen.findByRole('heading', { level: 1, name: /create your account/i })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/phone/i)).toBeInTheDocument();

    const pwInput = screen.getByLabelText(/^password$/i);
    expect(pwInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwInput).toHaveAttribute('type', 'text');

    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue with github/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
  });

  it('enforces name, email, strict password policy, and confirmation match before submitting', async () => {
    let registerCalls = 0;
    server.use(
      http.post('/api/auth/register', () => {
        registerCalls += 1;
        return HttpResponse.json({ message: 'ok' }, { status: 201 });
      })
    );

    renderRegister();
    fireEvent.change(await screen.findByLabelText(/full name/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 2 characters/i);

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Jordan Patel' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'jordan@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'weakpass' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'weakpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/uppercase/i);

    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass1' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'Mismatch1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/match/i);
    expect(registerCalls).toBe(0);
  });

  it('posts strict registration payload, renders verification-sent screen with resend, and handles 409 error', async () => {
    let submittedPayload = null;
    let resendCalled = '';
    let firstTry = true;

    server.use(
      http.post('/api/auth/register', async ({ request }) => {
        submittedPayload = await request.json();
        if (firstTry) {
          firstTry = false;
          return HttpResponse.json(
            { error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' } },
            { status: 409 }
          );
        }
        return HttpResponse.json(
          {
            message: 'Registration successful. Please check your email to verify your account.',
            user: { id: 'u9', name: submittedPayload.name, email: submittedPayload.email },
          },
          { status: 201 }
        );
      }),
      http.post('/api/auth/resend-verification', async ({ request }) => {
        const body = await request.json();
        resendCalled = body.email;
        return HttpResponse.json({
          message: 'If an unverified account exists, a verification link has been sent',
        });
      })
    );

    renderRegister();

    fireEvent.change(await screen.findByLabelText(/full name/i), {
      target: { value: 'Jordan Patel' },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'Jordan@Example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass1' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'StrongPass1' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already exists/i);

    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));
    expect(
      await screen.findByRole('heading', { name: /check your email/i })
    ).toBeInTheDocument();

    // Exact strict schema keys only (no confirmPassword or empty phone sent)
    expect(submittedPayload).toEqual({
      name: 'Jordan Patel',
      email: 'jordan@example.com',
      password: 'StrongPass1',
    });

    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));
    await waitFor(() => {
      expect(resendCalled).toBe('jordan@example.com');
    });
  });

  it('places the form panel on the left (reversed desktop shell), preserves h1-before-h2 hierarchy, exposes persistent password rules, and supports 409/refresh recovery', async () => {
    let resentEmail = '';
    server.use(
      http.post('/api/auth/register', () =>
        HttpResponse.json(
          { error: { code: 'EMAIL_TAKEN', message: 'An account with this email already exists' } },
          { status: 409 }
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

    const view = renderRegister();

    const nameInput = await screen.findByLabelText(/full name/i);

    // Swapped opposite side on desktop & accessible heading order (h1 before h2)
    const shell = view.container.querySelector('.kl-shell');
    expect(shell).toHaveClass('kl-shell--reversed');

    const headings = view.container.querySelectorAll('h1, h2');
    expect(headings[0].tagName).toBe('H1');
    expect(headings[1].tagName).toBe('H2');

    // Persistent WCAG 3.3.2 password guidance linked via aria-describedby & input maxLength caps
    expect(nameInput).toHaveAttribute('maxLength', '80');
    expect(screen.getByLabelText(/phone/i)).toHaveAttribute('maxLength', '30');

    const pwInput = screen.getByLabelText(/^password$/i);
    const hintId = pwInput.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId)).toHaveTextContent(/8\+ characters/i);

    // Invalid phone sets aria-invalid on the phone field
    fireEvent.change(nameInput, { target: { value: 'Jordan Patel' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'taken@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/phone/i), { target: { value: 'not-a-phone!!!' } });
    fireEvent.change(pwInput, { target: { value: 'StrongPass1' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'StrongPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid phone number/i);
    expect(screen.getByLabelText(/phone/i)).toHaveAttribute('aria-invalid', 'true');

    // Clear phone and submit -> 409 EMAIL_TAKEN offers direct Resend verification & Sign in recovery
    fireEvent.change(screen.getByLabelText(/phone/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^create account$/i }));

    const alertBox = await screen.findByRole('alert');
    expect(alertBox).toHaveTextContent(/already exists/i);
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));
    await waitFor(() => {
      expect(resentEmail).toBe('taken@example.com');
    });

    // Editing email after 409 conflict clears the stale conflict recovery banner
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'brandnew@example.com' },
    });
    expect(screen.queryByRole('button', { name: /resend verification email/i })).not.toBeInTheDocument();

    // Pending confirmation survives remount via sessionStorage and resets cleanly on "Use a different email"
    sessionStorage.setItem('stow_pending_verification_email', 'pending@example.com');
    view.unmount();
    renderRegister();
    expect(
      await screen.findByRole('heading', { name: /check your email/i })
    ).toBeInTheDocument();
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /use a different email/i }));
    const resetEmailInput = await screen.findByLabelText(/email address/i);
    expect(resetEmailInput).toHaveValue('');
    expect(sessionStorage.getItem('stow_pending_verification_email')).toBeNull();
  });
});
