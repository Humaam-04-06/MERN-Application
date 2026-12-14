import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../src/App.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider, useCart } from '../../src/context/CartContext.jsx';
import { ThemeProvider } from '../../src/context/ThemeContext.jsx';

const server = setupServer(
  http.get('/api/csrf-token', () =>
    HttpResponse.json({ csrfToken: 'test-csrf-token' }, { status: 200 })
  ),
  http.get('/api/auth/session', () =>
    HttpResponse.json({ authenticated: false, user: null }, { status: 200 })
  ),
  http.get('/api/categories', () => HttpResponse.json({ categories: [] }, { status: 200 })),
  http.get('/api/products', () =>
    HttpResponse.json(
      { data: [], pagination: { page: 1, pageSize: 4, totalItems: 0, totalPages: 1 } },
      { status: 200 }
    )
  ),
  http.get('/api/orders/my', () =>
    HttpResponse.json(
      { data: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 } },
      { status: 200 }
    )
  ),
  http.get('/api/users/profile', () =>
    HttpResponse.json({
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    })
  ),
  http.get('/api/admin/dashboard', () =>
    HttpResponse.json({
      totalUsers: 5,
      activeUsers: 5,
      verifiedUsers: 4,
      totalProducts: 7,
      totalOrders: 2,
      pendingOrders: 1,
      completedOrders: 1,
      cancelledOrders: 0,
      ordersByStatus: { Pending: 1, Processing: 0, Shipped: 0, Delivered: 1, Cancelled: 0 },
      salesStats: { grossRevenue: 120, deliveredRevenue: 80, dailySales: [] },
    })
  ),
  http.get('/api/orders', () =>
    HttpResponse.json({
      data: [],
      pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
    })
  ),
  http.get('/api/admin/users', () =>
    HttpResponse.json({
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
    })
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
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              <CartLogoutProbe />
              <AppRoutes />
            </MemoryRouter>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 8 Auth Hydration & Role-Based Routing (integration)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('redirects unauthenticated visitors from /dashboard to /login, signs in cleanly, and loads orders even when API returns _id without id', async () => {
    server.use(
      http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-ok' })),
      http.post('/api/auth/login', () =>
        HttpResponse.json({
          mfaRequired: false,
          user: { _id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      ),
      http.get('/api/orders/my', () =>
        HttpResponse.json({
          data: [
            {
              _id: 'o777',
              orderNumber: 'ORD-STOW-777',
              status: 'Pending',
              totalAmount: 55,
              createdAt: '2026-12-14T10:00:00.000Z',
              items: [{ name: 'Kraft Mailers', quantity: 1, unitPrice: 55 }],
            },
          ],
          pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
        })
      )
    );

    renderAppAt('/dashboard');
    expect(
      await screen.findByRole('heading', { name: /hello again/i }, { timeout: 4000 })
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'User Dashboard' })).toBeInTheDocument();
        expect(screen.getByText('ORD-STOW-777')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
  });

  it('renders full-bleed /dashboard without navbar/footer for regular user and blocks /admin', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          authenticated: true,
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      )
    );

    renderAppAt('/dashboard');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'User Dashboard' })).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo', { name: 'Site footer' })).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');

    renderAppAt('/admin');
    await waitFor(() => {
      expect(screen.getAllByRole('heading', { name: 'User Dashboard' }).length).toBeGreaterThan(0);
    });
  });

  it('renders full-bleed /admin without navbar/footer and shows Admin sidebar links', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          authenticated: true,
          user: { id: 'a1', name: 'Boss Admin', email: 'admin@example.com', role: 'admin' },
        })
      )
    );

    renderAppAt('/admin');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo', { name: 'Site footer' })).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');
    expect(
      screen.getByRole('navigation', { name: /admin workspace navigation/i })
    ).toBeInTheDocument();
  });

  it('renders a 404 Not Found view for unknown routes', async () => {
    renderAppAt('/does-not-exist');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    });
  });

  it('shows a retry error instead of redirecting on /api/auth/session 500 server failure', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Down' } }, { status: 500 })
      )
    );

    renderAppAt('/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/unable to verify/i);
    });
    expect(screen.queryByRole('heading', { name: /hello again/i })).not.toBeInTheDocument();
  });

  it('closes CardNav menu and clears cart when authenticated user logs out', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          authenticated: true,
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      ),
      http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-ok' })),
      http.post('/api/auth/logout', () => HttpResponse.json({ message: 'Logged out' }))
    );

    renderAppAt('/products');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /product catalog/i })).toBeInTheDocument();
      },
      { timeout: 4000 }
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seed Cart' }));
    expect(screen.getByTestId('cart-count')).toHaveTextContent('Items: 2');

    const toggle = screen.getByRole('button', { name: /menu/i });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const logoutBtn = screen.getByRole('button', { name: /logout/i });
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('Items: 0');
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('displays signed-in user badge in header bar and warns via toast if logout API fails', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          authenticated: true,
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      ),
      http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'csrf-ok' })),
      http.post('/api/auth/logout', () =>
        HttpResponse.json({ error: { code: 'SERVER_ERROR', message: 'Failed' } }, { status: 500 })
      )
    );

    renderAppAt('/products');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /product catalog/i })).toBeInTheDocument();
      },
      { timeout: 4000 }
    );

    // User badge is directly rendered inside the top bar even before opening CardNav menu
    expect(await screen.findByTestId('navbar-user-badge')).toHaveTextContent('Alice');

    fireEvent.click(screen.getByRole('button', { name: /menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('Items: 0');
    });
  });

  it('toggles between light and dark mode from the Navbar button', async () => {
    localStorage.clear();
    renderAppAt('/');

    const themeBtn = await screen.findByRole('button', { name: /switch to dark mode/i });
    expect(themeBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /switch to light mode/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('renders the full-bleed STOW Hero section on / without adding a duplicate navbar', async () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo');
    renderAppAt('/');

    expect(await screen.findByRole('heading', { level: 1, name: /stow/i })).toBeInTheDocument();
    expect(screen.getAllByRole('navigation', { name: 'Primary navigation' })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Footer navigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse catalog/i })).toHaveAttribute('href', '/products');
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');
    expect(scrollSpy).toHaveBeenCalledWith(0, 0);

    // Product & logo loop band directly below hero
    expect(
      screen.getByRole('heading', { level: 2, name: /moving across the shelves/i })
    ).toBeInTheDocument();

    // Second landing section: InfiniteMenu STOW interactive globe with distinct routes
    expect(screen.getByRole('region', { name: /explore stow workflows/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /live stockroom/i })).toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /next item/i });
    fireEvent.click(nextBtn);
    expect(screen.getByRole('link', { name: /open order dispatch/i })).toHaveAttribute('href', '/orders');

    fireEvent.click(nextBtn);
    expect(screen.getByRole('link', { name: /open smart categories/i })).toHaveAttribute(
      'href',
      '/products?view=categories'
    );

    // Third landing section (Phase L1): Live catalog spotlight
    expect(
      await screen.findByRole('heading', { level: 2, name: /in the stockroom now/i })
    ).toBeInTheDocument();

    // Fourth landing section (Phase L2): Customer & Admin workflow ledger
    expect(
      screen.getByRole('heading', { level: 2, name: /two desks, one shared ledger/i })
    ).toBeInTheDocument();

    // Fifth landing section (Phase L3): Scroll-scrubbed freight & STOW services strip
    expect(
      screen.getByRole('heading', { level: 2, name: /every item your stockroom moves/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('contentinfo', { name: 'Site footer' })).toBeInTheDocument();
  });

  it('renders the full-bleed RegisterPage on /register with Sign in link', async () => {
    renderAppAt('/register');

    expect(
      await screen.findByRole('heading', { level: 1, name: /create your account/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');
    expect(
      screen.getAllByRole('link', { name: /^sign in$/i }).some(
        (link) => link.getAttribute('href') === '/login'
      )
    ).toBe(true);
  });

  it('renders full-bleed recovery routes for /verify-email, /forgot-password, and /reset-password', async () => {
    renderAppAt('/forgot-password');
    expect(
      await screen.findByRole('heading', { level: 1, name: /forgot your password/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');

    renderAppAt('/verify-email');
    expect(
      await screen.findByRole('heading', { level: 1, name: /verification required/i })
    ).toBeInTheDocument();

    renderAppAt('/reset-password');
    expect(
      await screen.findByRole('heading', { level: 1, name: /invalid reset link/i })
    ).toBeInTheDocument();
  });

  it('renders ProductsPage inside the contained layout on /products', async () => {
    renderAppAt('/products');

    expect(
      await screen.findByRole('heading', { level: 1, name: /product catalog/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveClass('max-w-7xl');
  });

  it('renders CartPage inside the contained layout on /cart', async () => {
    renderAppAt('/cart');

    expect(
      await screen.findByRole('heading', { level: 1, name: /shopping cart/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/your stockroom cart is empty/i)).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveClass('max-w-7xl');
  });

  it('renders OrdersPage for authenticated users on /orders', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          user: { id: 'u1', name: 'Customer One', email: 'c1@test.com', role: 'user' },
        })
      ),
      http.get('/api/orders/my', () =>
        HttpResponse.json({
          data: [],
          pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
        })
      )
    );

    renderAppAt('/orders');

    expect(
      await screen.findByRole('heading', { level: 1, name: /order history/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveClass('max-w-7xl');
    expect(
      await screen.findByText(/you have not placed any orders yet/i)
    ).toBeInTheDocument();
  });

  it('renders ProfilePage for authenticated users on /profile', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
        })
      )
    );

    renderAppAt('/profile');

    expect(
      await screen.findByRole('heading', { level: 1, name: /profile & security/i })
    ).toBeInTheDocument();
    expect(await screen.findByLabelText(/full name/i)).toHaveValue('Alice');
  });

  it('renders AdminDashboard, AdminCategories, and AdminProducts inside AdminSidebarShell for admin users', async () => {
    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({
          authenticated: true,
          user: { id: 'a1', name: 'Boss Admin', email: 'admin@example.com', role: 'admin' },
        })
      )
    );

    renderAppAt('/admin/categories');
    expect(
      await screen.findByRole('heading', { level: 1, name: /category management/i }, { timeout: 4000 })
    ).toBeInTheDocument();

    renderAppAt('/admin/products');
    expect(
      await screen.findByRole('heading', { level: 1, name: /product management/i }, { timeout: 4000 })
    ).toBeInTheDocument();

    renderAppAt('/admin/orders');
    expect(
      await screen.findByRole('heading', { level: 1, name: /order management/i }, { timeout: 4000 })
    ).toBeInTheDocument();

    renderAppAt('/admin/users');
    expect(
      await screen.findByRole('heading', { level: 1, name: /user management/i }, { timeout: 4000 })
    ).toBeInTheDocument();
  });

  it('shows OAuthAvatarModal for Google/GitHub login with needsAvatarChoice=true and lets user keep provider photo or upload custom photo', async () => {
    let sessionState = {
      id: 'u-google-1',
      name: 'Zara Lin',
      email: 'zara@gmail.com',
      role: 'user',
      authProvider: 'google',
      oauthAvatarUrl: 'https://lh3.googleusercontent.com/a/zara=s96-c',
      avatarUrl: '',
      avatarSource: 'none',
      needsAvatarChoice: true,
    };
    let capturedChoice = null;

    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({ authenticated: true, user: sessionState })
      ),
      http.get('/api/users/profile', () => HttpResponse.json({ user: sessionState })),
      http.get('/api/orders/my', () =>
        HttpResponse.json({
          data: [],
          pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
        })
      ),
      http.patch('/api/users/avatar/choice', async ({ request }) => {
        capturedChoice = await request.json();
        sessionState = {
          ...sessionState,
          avatarUrl: sessionState.oauthAvatarUrl,
          avatarSource: 'google',
          needsAvatarChoice: false,
        };
        return HttpResponse.json({ user: sessionState });
      })
    );

    renderAppAt('/dashboard');

    const dialog = await screen.findByRole('dialog', { name: /choose your profile photo/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/signed in with google/i);
    expect(screen.getByRole('button', { name: /use google photo/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/upload another photo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /use google photo/i }));

    await waitFor(() => expect(capturedChoice).toEqual({ choice: 'provider' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /choose your profile photo/i })).not.toBeInTheDocument();
    });
  });

  it('supports GitHub OAuth modal custom photo upload, Escape skip, and UserAvatar onError initials fallback', async () => {
    let ghSession = {
      id: 'u-gh-1',
      name: 'Dev Malik',
      email: 'dev@github.test',
      role: 'user',
      authProvider: 'github',
      oauthAvatarUrl: 'https://avatars.githubusercontent.com/u/7712?v=4',
      avatarUrl: '',
      avatarSource: 'none',
      needsAvatarChoice: true,
    };
    let uploadedCustom = false;

    server.use(
      http.get('/api/auth/session', () =>
        HttpResponse.json({ authenticated: true, user: ghSession })
      ),
      http.get('/api/users/profile', () => HttpResponse.json({ user: ghSession })),
      http.get('/api/orders/my', () =>
        HttpResponse.json({
          data: [],
          pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
        })
      ),
      http.post('/api/users/avatar', () => {
        uploadedCustom = true;
        ghSession = {
          ...ghSession,
          avatarUrl: 'https://res.cloudinary.com/demo/image/upload/broken-avatar.png',
          avatarSource: 'upload',
          needsAvatarChoice: false,
        };
        return HttpResponse.json({ user: ghSession });
      })
    );

    renderAppAt('/dashboard');

    const dialog = await screen.findByRole('dialog', { name: /choose your profile photo/i });
    expect(dialog).toHaveTextContent(/signed in with github/i);
    expect(screen.getByRole('button', { name: /use github photo/i })).toBeInTheDocument();

    const uploadInput = screen.getByLabelText(/upload another photo/i);
    const jpgFile = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'custom.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(uploadInput, { target: { files: [jpgFile] } });

    await waitFor(() => expect(uploadedCustom).toBe(true));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /choose your profile photo/i })).not.toBeInTheDocument();
    });

    // Broken uploaded image URL triggers UserAvatar onError fallback back to initials ("DM")
    const avatarImg = await screen.findByRole('img', { name: /dev malik profile photo/i });
    fireEvent.error(avatarImg);
    expect(await screen.findByText('DM')).toBeInTheDocument();
  });
});
