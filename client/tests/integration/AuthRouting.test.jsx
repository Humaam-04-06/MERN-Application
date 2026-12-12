import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppRoutes } from '../../src/App.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider, useCart } from '../../src/context/CartContext.jsx';

const server = setupServer(
  http.get('/api/auth/me', () =>
    HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Not logged in' } }, { status: 401 })
  )
);

function CartLogoutProbe() {
  const { totalItems, addItem } = useCart();
  return (
    <div>
      <span data-testid="cart-count">Items: {totalItems}</span>
      <button
        type="button"
        onClick={() => addItem({ _id: 'p1', name: 'Test Item', price: 10, stock: 5 }, 2)}
      >
        Seed Cart
      </button>
    </div>
  );
}

function renderAppAt(initialPath) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <CartLogoutProbe />
            <AppRoutes />
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase 8 Auth Hydration & Role-Based Routing (integration)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('redirects unauthenticated visitors from /dashboard to /login', async () => {
    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Login' })).toBeInTheDocument();
    });
  });

  it('allows authenticated regular user into /dashboard but blocks /admin', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      )
    );

    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'User Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText('Alice')).toBeInTheDocument();

    renderAppAt('/admin');
    await waitFor(() => {
      expect(screen.getAllByRole('heading', { name: 'User Dashboard' }).length).toBeGreaterThan(0);
    });
  });

  it('allows admin users into /admin and displays Admin nav link', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          user: { id: 'a1', name: 'Boss Admin', email: 'admin@example.com', role: 'admin' },
        })
      )
    );

    renderAppAt('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /admin/i })).toBeInTheDocument();
  });

  it('renders a 404 Not Found view for unknown routes', async () => {
    renderAppAt('/does-not-exist');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    });
  });

  it('shows a retry error instead of redirecting on /api/auth/me 500 server failure', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Down' } }, { status: 500 })
      )
    );

    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/unable to verify/i);
    });
    expect(screen.queryByRole('heading', { name: 'Login' })).not.toBeInTheDocument();
  });

  it('closes mobile menu and clears cart when authenticated user logs out', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      ),
      http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-ok' })),
      http.post('/api/auth/logout', () => HttpResponse.json({ message: 'Logged out' }))
    );

    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'User Dashboard' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Seed Cart' }));
    expect(screen.getByTestId('cart-count')).toHaveTextContent('Items: 2');

    const toggle = screen.getByRole('button', { name: /open navigation menu/i });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const logoutButtons = screen.getAllByRole('button', { name: /logout/i });
    fireEvent.click(logoutButtons[logoutButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('Items: 0');
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });
});
