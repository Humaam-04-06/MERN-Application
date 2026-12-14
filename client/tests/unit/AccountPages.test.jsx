import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider } from '../../src/context/CartContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { getSwal } from '../../src/lib/sweetAlert.js';
import { DashboardPage } from '../../src/pages/DashboardPage.jsx';
import { ProfilePage } from '../../src/pages/ProfilePage.jsx';

const ORDER_ID = '65f3c0000000000000000901';

let sessionUser = {
  id: '65f1a0000000000000000010',
  name: 'Amina Noor',
  email: 'amina@stow.test',
  phone: '+1 555-0148',
  role: 'user',
  isEmailVerified: true,
  mfaEnabled: false,
  mfaMethod: 'none',
};

let profilePatchBody = null;
let passwordPatchBody = null;
let mfaPatchBody = null;
let avatarUploaded = false;
let avatarChoiceBody = null;
let avatarDeleted = false;
let ordersFail = false;

const server = setupServer(
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'test-csrf-token' })),
  http.get('/api/auth/session', () =>
    sessionUser
      ? HttpResponse.json({ authenticated: true, user: sessionUser })
      : HttpResponse.json({ authenticated: false, user: null }, { status: 401 })
  ),
  http.post('/api/auth/logout', () => {
    sessionUser = null;
    return HttpResponse.json({ message: 'Logged out' });
  }),
  http.get('/api/users/profile', () => HttpResponse.json({ user: sessionUser })),
  http.patch('/api/users/profile', async ({ request }) => {
    profilePatchBody = await request.json();
    sessionUser = { ...sessionUser, ...profilePatchBody };
    return HttpResponse.json({ user: sessionUser });
  }),
  http.post('/api/users/avatar', async () => {
    avatarUploaded = true;
    sessionUser = {
      ...sessionUser,
      avatarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/avatars/amina.png',
      avatarSource: 'upload',
      needsAvatarChoice: false,
    };
    return HttpResponse.json({ user: sessionUser });
  }),
  http.patch('/api/users/avatar/choice', async ({ request }) => {
    avatarChoiceBody = await request.json();
    sessionUser = {
      ...sessionUser,
      avatarUrl:
        avatarChoiceBody.choice === 'provider'
          ? sessionUser.oauthAvatarUrl || ''
          : sessionUser.avatarUrl || '',
      avatarSource: avatarChoiceBody.choice === 'provider' ? sessionUser.authProvider : 'dismissed',
      needsAvatarChoice: false,
    };
    return HttpResponse.json({ user: sessionUser });
  }),
  http.delete('/api/users/avatar', () => {
    avatarDeleted = true;
    sessionUser = { ...sessionUser, avatarUrl: '', avatarSource: 'dismissed', needsAvatarChoice: false };
    return HttpResponse.json({ user: sessionUser });
  }),
  http.patch('/api/users/password', async ({ request }) => {
    passwordPatchBody = await request.json();
    if (passwordPatchBody.currentPassword === 'WrongPass1!') {
      return HttpResponse.json(
        { error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect' } },
        { status: 401 }
      );
    }
    return HttpResponse.json({ message: 'Password updated successfully' });
  }),
  http.patch('/api/users/mfa', async ({ request }) => {
    mfaPatchBody = await request.json();
    sessionUser = {
      ...sessionUser,
      mfaEnabled: mfaPatchBody.mfaEnabled,
      mfaMethod: mfaPatchBody.mfaMethod,
    };
    return HttpResponse.json({ user: sessionUser });
  }),
  http.get('/api/orders/my', ({ request }) => {
    if (ordersFail) {
      return HttpResponse.json(
        { error: { message: 'Order stats unavailable' } },
        { status: 500 }
      );
    }
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get('status') || '';
    const allOrders = [
      {
        _id: ORDER_ID,
        orderNumber: 'ORD-STOW-901',
        status: 'Processing',
        totalAmount: 84.0,
        createdAt: '2026-12-10T10:30:00.000Z',
        items: [{ product: '65f2b0000000000000000201', name: 'Birch Crate', quantity: 2, unitPrice: 42 }],
      },
      {
        _id: '65f3c0000000000000000902',
        orderNumber: 'ORD-STOW-888',
        status: 'Delivered',
        totalAmount: 129.0,
        createdAt: '2026-12-01T08:15:00.000Z',
        items: [{ product: '65f2b0000000000000000202', name: 'Scanner', quantity: 1, unitPrice: 129 }],
      },
    ];
    const filtered = statusFilter ? allOrders.filter((o) => o.status === statusFilter) : allOrders;
    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 10, totalItems: filtered.length, totalPages: 1 },
    });
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetCsrfCache();
  profilePatchBody = null;
  passwordPatchBody = null;
  mfaPatchBody = null;
  ordersFail = false;
  sessionUser = {
    id: '65f1a0000000000000000010',
    name: 'Amina Noor',
    email: 'amina@stow.test',
    phone: '+1 555-0148',
    role: 'user',
    isEmailVerified: true,
    mfaEnabled: false,
    mfaMethod: 'none',
  };
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function renderAccountRoute(initialPath) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/orders" element={<div>Orders list route</div>} />
              <Route path="/orders/:id" element={<div>Order detail route</div>} />
              <Route path="/products" element={<div>Catalog route</div>} />
              <Route path="/cart" element={<div>Cart route</div>} />
              <Route path="/login" element={<div>Login route</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P4 DashboardPage & ProfilePage (unit)', () => {
  it('renders User Dashboard inside the Aceternity sidebar shell with live order stats and recent orders', async () => {
    renderAccountRoute('/dashboard');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'User Dashboard' })
    ).toBeInTheDocument();
    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
    expect(screen.getByText('ORD-STOW-888')).toBeInTheDocument();
    expect(screen.getByText('amina@stow.test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ORD-STOW-901/i })).toHaveAttribute(
      'href',
      `/orders/${ORDER_ID}`
    );
  });

  it('surfaces an accessible retry banner when /api/orders/my fails on the dashboard', async () => {
    ordersFail = true;
    renderAccountRoute('/dashboard');

    expect(await screen.findByRole('alert')).toHaveTextContent(/order stats unavailable/i);
    ordersFail = false;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
  });

  it('validates and updates personal profile details via PATCH /api/users/profile', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAccountRoute('/profile');

    expect(
      await screen.findByRole('heading', { level: 1, name: /profile & security/i })
    ).toBeInTheDocument();

    const nameInput = await screen.findByLabelText(/full name/i);
    await waitFor(() => expect(nameInput).toHaveValue('Amina Noor'));

    fireEvent.change(nameInput, { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(await screen.findByText(/name must be between 2 and 80 characters/i)).toBeInTheDocument();
    expect(profilePatchBody).toBeNull();

    fireEvent.change(nameInput, { target: { value: 'Amina Kareem' } });
    fireEvent.change(screen.getByLabelText(/contact phone/i), {
      target: { value: '+1 555-0199' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      expect(profilePatchBody).toEqual({
        name: 'Amina Kareem',
        phone: '+1 555-0199',
      });
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'success',
          title: expect.stringMatching(/profile updated/i),
        })
      );
    });
  });

  it('enforces strong password rules, sends strict { currentPassword, newPassword }, and handles wrong current password', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAccountRoute('/profile');

    const currentInput = await screen.findByLabelText(/^current password$/i);
    const newInput = screen.getByLabelText(/^new password$/i);
    const confirmInput = screen.getByLabelText(/^confirm new password$/i);

    fireEvent.change(currentInput, { target: { value: 'OldPass123!' } });
    fireEvent.change(newInput, { target: { value: 'weak' } });
    fireEvent.change(confirmInput, { target: { value: 'mismatch' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText(/password must be at least 8 characters/i)).toBeInTheDocument();
    expect(passwordPatchBody).toBeNull();

    fireEvent.change(currentInput, { target: { value: 'WrongPass1!' } });
    fireEvent.change(newInput, { target: { value: 'NewStrong99!' } });
    fireEvent.change(confirmInput, { target: { value: 'NewStrong99!' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/current password is incorrect/i);

    fireEvent.change(currentInput, { target: { value: 'OldPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(passwordPatchBody).toEqual({
        currentPassword: 'OldPass123!',
        newPassword: 'NewStrong99!',
      });
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'success',
          title: expect.stringMatching(/password updated/i),
        })
      );
    });
  });

  it('toggles Email MFA preference cleanly via PATCH /api/users/mfa with password confirmation', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAccountRoute('/profile');

    const mfaPassInput = await screen.findByLabelText(/^password to confirm security change$/i);
    fireEvent.change(mfaPassInput, { target: { value: 'OldPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /enable email 2fa/i }));

    await waitFor(() => {
      expect(mfaPatchBody).toEqual({
        mfaEnabled: true,
        mfaMethod: 'email',
        currentPassword: 'OldPass123!',
      });
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'success',
        })
      );
    });
  });

  it('requires danger confirmation before disabling Email 2FA and triggers real Sign out from sidebar', async () => {
    sessionUser = { ...sessionUser, mfaEnabled: true, mfaMethod: 'email' };
    const swalSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValueOnce({ isConfirmed: false })
      .mockResolvedValueOnce({ isConfirmed: true });

    renderAccountRoute('/profile');

    const mfaPassInput = await screen.findByLabelText(/^password to confirm security change$/i);
    const disableBtn = await screen.findByRole('button', { name: /disable 2fa/i });
    fireEvent.change(mfaPassInput, { target: { value: 'OldPass123!' } });
    fireEvent.click(disableBtn);

    await waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(mfaPatchBody).toBeNull();

    const signOutBtn = screen.getByRole('button', { name: /sign out/i });
    fireEvent.click(signOutBtn);

    expect(await screen.findByText('Login route')).toBeInTheDocument();
  });

  it('uploads custom profile avatar, restores OAuth provider photo, and removes avatar cleanly', async () => {
    avatarUploaded = false;
    avatarChoiceBody = null;
    avatarDeleted = false;
    sessionUser = {
      ...sessionUser,
      authProvider: 'google',
      oauthAvatarUrl: 'https://lh3.googleusercontent.com/a/amina=s96-c',
      avatarUrl: '',
      avatarSource: 'dismissed',
      needsAvatarChoice: false,
    };
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });

    renderAccountRoute('/profile');

    const fileInput = await screen.findByLabelText(/upload profile photo/i);
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'amina.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    await waitFor(() => expect(avatarUploaded).toBe(true));
    expect(swalSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        icon: 'success',
        title: expect.stringMatching(/profile photo updated/i),
      })
    );

    const useGoogleBtn = screen.getByRole('button', { name: /use google photo/i });
    await waitFor(() => expect(useGoogleBtn).not.toBeDisabled());
    fireEvent.click(useGoogleBtn);

    await waitFor(() => expect(avatarChoiceBody).toEqual({ choice: 'provider' }));

    const removeBtn = screen.getByRole('button', { name: /remove photo/i });
    await waitFor(() => expect(removeBtn).not.toBeDisabled());
    fireEvent.click(removeBtn);

    await waitFor(() => expect(avatarDeleted).toBe(true));
  });
});
