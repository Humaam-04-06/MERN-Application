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
import { AdminOrdersPage } from '../../src/pages/admin/AdminOrdersPage.jsx';
import { AdminUsersPage } from '../../src/pages/admin/AdminUsersPage.jsx';

const ADMIN_ID = '65f1a0000000000000000099';
const USER_1_ID = '65f1a0000000000000000010';
const USER_2_ID = '65f1a0000000000000000011';
const ORDER_1_ID = '65f3c0000000000000000901';
const ORDER_2_ID = '65f3c0000000000000000902';

let ordersFail = false;
let usersFail = false;
let lastOrderQuery = null;
let lastStatusUpdate = null;
let lastUserStatusPatch = null;
let deletedUserId = null;
let deleteUserConflict = false;

let ORDERS = [];
let USERS = [];

function resetSeedData() {
  ORDERS = [
    {
      _id: ORDER_1_ID,
      orderNumber: 'ORD-STOW-901',
      status: 'Pending',
      totalAmount: 84.0,
      createdAt: '2026-12-10T10:30:00.000Z',
      user: { _id: USER_1_ID, name: 'Amina Noor', email: 'amina@stow.test', phone: '+1 555-0148' },
      items: [{ product: '65f2b0000000000000000201', name: 'Birch Crate', quantity: 2, unitPrice: 42 }],
      shippingAddress: {
        fullName: 'Amina Noor',
        phone: '+1 555-0148',
        street: '420 Timber Yard Rd',
        city: 'Portland',
        postalCode: '97209',
        country: 'United States',
      },
      statusHistory: [
        { status: 'Pending', changedAt: '2026-12-10T10:30:00.000Z', note: 'Placed online' },
      ],
    },
    {
      _id: ORDER_2_ID,
      orderNumber: 'ORD-STOW-888',
      status: 'Delivered',
      totalAmount: 129.0,
      createdAt: '2026-12-01T08:15:00.000Z',
      user: { _id: USER_2_ID, name: 'Bilal Tariq', email: 'bilal@stow.test', phone: '+1 555-0192' },
      items: [{ product: '65f2b0000000000000000202', name: 'Barcode Scanner', quantity: 1, unitPrice: 129 }],
      shippingAddress: {
        fullName: 'Bilal Tariq',
        phone: '+1 555-0192',
        street: '88 Harbor Way',
        city: 'Seattle',
        postalCode: '98101',
        country: 'United States',
      },
      statusHistory: [
        { status: 'Delivered', changedAt: '2026-12-04T16:45:00.000Z', note: 'Signed at dock' },
      ],
    },
  ];

  USERS = [
    {
      _id: ADMIN_ID,
      name: 'Boss Admin',
      email: 'admin@stow.test',
      role: 'admin',
      isActive: true,
      isVerified: true,
      mfaEnabled: true,
      mfaMethod: 'email',
      createdAt: '2026-11-01T09:00:00.000Z',
    },
    {
      _id: USER_1_ID,
      name: 'Amina Noor',
      email: 'amina@stow.test',
      phone: '+1 555-0148',
      role: 'user',
      isActive: true,
      isVerified: true,
      mfaEnabled: false,
      mfaMethod: 'none',
      createdAt: '2026-11-15T11:00:00.000Z',
    },
    {
      _id: USER_2_ID,
      name: 'Bilal Tariq',
      email: 'bilal@stow.test',
      role: 'user',
      isActive: false,
      isVerified: true,
      mfaEnabled: false,
      mfaMethod: 'none',
      createdAt: '2026-11-20T14:00:00.000Z',
    },
  ];
}

resetSeedData();

const server = setupServer(
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'test-csrf-token' })),
  http.get('/api/auth/session', () =>
    HttpResponse.json({
      authenticated: true,
      user: {
        id: ADMIN_ID,
        _id: ADMIN_ID,
        name: 'Boss Admin',
        email: 'admin@stow.test',
        role: 'admin',
      },
    })
  ),
  http.get('/api/orders', ({ request }) => {
    if (ordersFail) {
      return HttpResponse.json({ error: { message: 'Order ledger unavailable' } }, { status: 500 });
    }
    const url = new URL(request.url);
    const status = url.searchParams.get('status') || '';
    const search = (url.searchParams.get('search') || '').toLowerCase();
    lastOrderQuery = { status, search };

    const filtered = ORDERS.filter((o) => {
      if (status && o.status !== status) return false;
      if (search && !o.orderNumber.toLowerCase().includes(search)) return false;
      return true;
    });
    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 10, totalItems: filtered.length, totalPages: 1 },
    });
  }),
  http.get('/api/orders/:id', ({ params }) => {
    const order = ORDERS.find((o) => o._id === params.id);
    if (!order) {
      return HttpResponse.json({ error: { message: 'Order not found' } }, { status: 404 });
    }
    return HttpResponse.json({ order });
  }),
  http.patch('/api/orders/:id/status', async ({ params, request }) => {
    const body = await request.json();
    lastStatusUpdate = { id: params.id, ...body };
    const idx = ORDERS.findIndex((o) => o._id === params.id);
    if (idx !== -1) {
      ORDERS[idx] = {
        ...ORDERS[idx],
        status: body.status,
        statusHistory: [
          ...ORDERS[idx].statusHistory,
          { status: body.status, changedAt: '2026-12-14T09:00:00.000Z', note: body.note || '' },
        ],
      };
      return HttpResponse.json({ order: ORDERS[idx] });
    }
    return HttpResponse.json({ error: { message: 'Order not found' } }, { status: 404 });
  }),
  http.get('/api/admin/users', ({ request }) => {
    if (usersFail) {
      return HttpResponse.json({ error: { message: 'User directory unavailable' } }, { status: 500 });
    }
    const url = new URL(request.url);
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const role = url.searchParams.get('role') || '';
    const isActiveParam = url.searchParams.get('isActive');

    const filtered = USERS.filter((u) => {
      if (role && u.role !== role) return false;
      if (isActiveParam === 'true' && !u.isActive) return false;
      if (isActiveParam === 'false' && u.isActive) return false;
      if (
        search &&
        !u.name.toLowerCase().includes(search) &&
        !u.email.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });
    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 20, totalItems: filtered.length, totalPages: 1 },
    });
  }),
  http.get('/api/admin/users/:id', ({ params }) => {
    const user = USERS.find((u) => u._id === params.id);
    if (!user) {
      return HttpResponse.json({ error: { message: 'User not found' } }, { status: 404 });
    }
    return HttpResponse.json({
      user,
      orderSummary: { totalOrders: 3, totalSpent: 213.0 },
    });
  }),
  http.patch('/api/admin/users/:id/status', async ({ params, request }) => {
    const body = await request.json();
    lastUserStatusPatch = { id: params.id, ...body };
    const idx = USERS.findIndex((u) => u._id === params.id);
    if (idx !== -1) {
      USERS[idx] = { ...USERS[idx], isActive: body.isActive };
      return HttpResponse.json({ user: USERS[idx] });
    }
    return HttpResponse.json({ error: { message: 'User not found' } }, { status: 404 });
  }),
  http.delete('/api/admin/users/:id', ({ params }) => {
    if (deleteUserConflict) {
      return HttpResponse.json(
        {
          error: {
            code: 'USER_HAS_ORDERS',
            message: 'Cannot delete a user with existing order history; deactivate account instead',
          },
        },
        { status: 409 }
      );
    }
    deletedUserId = params.id;
    USERS = USERS.filter((u) => u._id !== params.id);
    return HttpResponse.json({ message: 'User deleted successfully' });
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetCsrfCache();
  resetSeedData();
  ordersFail = false;
  usersFail = false;
  lastOrderQuery = null;
  lastStatusUpdate = null;
  lastUserStatusPatch = null;
  deletedUserId = null;
  deleteUserConflict = false;
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function renderAdminOpsRoute(initialPath) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin" element={<div>Admin Home</div>} />
              <Route path="/admin/products" element={<div>Admin Products</div>} />
              <Route path="/admin/categories" element={<div>Admin Categories</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P5b AdminOrdersPage & AdminUsersPage (unit)', () => {
  it('filters orders by URL status, inspects customer order details, and updates order status with SMTP confirmation', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminOpsRoute('/admin/orders?status=Pending');

    expect(
      await screen.findByRole('heading', { level: 1, name: /order management/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
    expect(screen.queryByText('ORD-STOW-888')).not.toBeInTheDocument();
    expect(lastOrderQuery?.status).toBe('Pending');

    fireEvent.click(screen.getByRole('button', { name: /inspect order ORD-STOW-901/i }));
    expect(await screen.findByText('420 Timber Yard Rd')).toBeInTheDocument();
    expect(screen.getByText(/birch crate/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close dialog/i }));

    // Verify admin can download STOW invoice PDF directly from AdminOrdersPage row
    let adminInvoiceId = null;
    server.use(
      http.get('/api/orders/:id/invoice', ({ params }) => {
        adminInvoiceId = params.id;
        return new HttpResponse(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      })
    );
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:admin-stow-invoice');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    fireEvent.click(
      await screen.findByRole('button', { name: /download pdf invoice for ORD-STOW-901/i })
    );
    await waitFor(() => expect(adminInvoiceId).toBe(ORDER_1_ID));
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(anchorClickSpy).toHaveBeenCalled();

    const updateBtn = await screen.findByRole('button', { name: /update status for ORD-STOW-901/i });
    fireEvent.click(updateBtn);

    const statusSelect = await screen.findByLabelText(/next status/i);
    expect(statusSelect).toHaveAttribute('role', 'combobox');
    expect(statusSelect).toHaveTextContent('Processing');
    fireEvent.click(statusSelect);
    fireEvent.click(screen.getByRole('option', { name: 'Shipped' }));
    fireEvent.change(screen.getByLabelText(/status note/i), {
      target: { value: 'Dispatched via carrier' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save status/i }));

    await waitFor(() => {
      expect(lastStatusUpdate).toEqual({
        id: ORDER_1_ID,
        status: 'Shipped',
        note: 'Dispatched via carrier',
      });
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'success',
        })
      );
    });
  });

  it('requires danger confirmation before cancelling an order cleanly and restores dialog on dismiss', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: false });
    renderAdminOpsRoute('/admin/orders');

    const updateBtn = await screen.findByRole('button', { name: /update status for ORD-STOW-901/i });
    fireEvent.click(updateBtn);

    const statusSelect = await screen.findByLabelText(/next status/i);
    fireEvent.click(statusSelect);
    fireEvent.click(screen.getByRole('option', { name: 'Cancelled' }));
    fireEvent.click(screen.getByRole('button', { name: /save status/i }));

    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'warning',
        })
      );
    });
    expect(lastStatusUpdate).toBeNull();
    expect(await screen.findByLabelText(/next status/i)).toBeInTheDocument();
  });

  it('inspects individual user order summary, activates/deactivates accounts, and blocks self-deletion', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminOpsRoute('/admin/users?role=invalid');

    expect(
      await screen.findByRole('heading', { level: 1, name: /user management/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('Amina Noor')).toBeInTheDocument();
    expect(screen.getByText('Bilal Tariq')).toBeInTheDocument();
    expect(screen.getAllByText('Customer').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Admin').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByRole('button', { name: /delete boss admin/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /inspect user amina noor/i }));
    expect(await screen.findByText('$213.00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close dialog/i }));

    const deactivateAminaBtn = await screen.findByRole('button', { name: /deactivate amina noor/i });
    fireEvent.click(deactivateAminaBtn);

    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledWith(expect.objectContaining({ icon: 'warning' }));
      expect(lastUserStatusPatch).toEqual({ id: USER_1_ID, isActive: false });
    });

    const deleteBilalBtn = await screen.findByRole('button', { name: /delete bilal tariq/i });
    fireEvent.click(deleteBilalBtn);

    await waitFor(() => {
      expect(deletedUserId).toBe(USER_2_ID);
    });
  });

  it('surfaces 409 USER_HAS_ORDERS guidance cleanly when deleting a user with order history', async () => {
    deleteUserConflict = true;
    vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminOpsRoute('/admin/users');

    const deleteAminaBtn = await screen.findByRole('button', { name: /delete amina noor/i });
    fireEvent.click(deleteAminaBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(/deactivate account instead/i);
  });
});
