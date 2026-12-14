import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Toaster } from 'sonner';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider } from '../../src/context/CartContext.jsx';
import { OrderDetailPage } from '../../src/pages/OrderDetailPage.jsx';
import { OrdersPage } from '../../src/pages/OrdersPage.jsx';

const ORDER_1_ID = '65f3c0000000000000000901';
const ORDER_2_ID = '65f3c0000000000000000902';
const PROD_CRATE_ID = '65f2b0000000000000000201';

const ORDERS = [
  {
    _id: ORDER_1_ID,
    orderNumber: 'ORD-STOW-901',
    status: 'Processing',
    totalAmount: 84.0,
    createdAt: '2026-12-10T10:30:00.000Z',
    items: [
      {
        product: PROD_CRATE_ID,
        name: 'Corrugated Birch Crate',
        quantity: 2,
        unitPrice: 42.0,
      },
    ],
    shippingAddress: {
      fullName: 'Amina Noor',
      phone: '+1 555-204-8899',
      street: '420 Timber Yard Rd',
      city: 'Portland',
      postalCode: '97209',
      country: 'United States',
    },
    statusHistory: [
      {
        status: 'Pending',
        changedAt: '2026-12-10T10:30:00.000Z',
        note: 'Order placed by customer',
      },
      {
        status: 'Processing',
        changedAt: '2026-12-10T14:00:00.000Z',
        note: 'Packed in bay 4 <script>alert(1)</script>',
      },
    ],
  },
  {
    _id: ORDER_2_ID,
    orderNumber: 'ORD-STOW-888',
    status: 'Delivered',
    totalAmount: 129.0,
    createdAt: '2026-12-01T08:15:00.000Z',
    items: [
      {
        product: '65f2b0000000000000000202',
        name: 'Handheld Barcode Scanner',
        quantity: 1,
        unitPrice: 129.0,
      },
    ],
    shippingAddress: {
      fullName: 'Amina Noor',
      phone: '+1 555-204-8899',
      street: '420 Timber Yard Rd',
      city: 'Portland',
      postalCode: '97209',
      country: 'United States',
    },
    statusHistory: [
      { status: 'Pending', changedAt: '2026-12-01T08:15:00.000Z', note: '' },
      { status: 'Delivered', changedAt: '2026-12-04T16:45:00.000Z', note: 'Signed at dock' },
    ],
  },
];

let ordersError = false;
let orderDetailErrorStatus = 0;
let lastListParams = null;
let orderDetailFetched = false;

const server = setupServer(
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'test-csrf-token' })),
  http.get('/api/auth/session', () =>
    HttpResponse.json({
      user: {
        id: '65f1a0000000000000000010',
        name: 'Amina Noor',
        email: 'amina@stow.test',
        role: 'user',
      },
    })
  ),
  http.get('/api/orders/my', ({ request }) => {
    if (ordersError) {
      return HttpResponse.json(
        { error: { message: 'Failed to load orders' } },
        { status: 500 }
      );
    }

    const url = new URL(request.url);
    const status = url.searchParams.get('status') || '';
    const page = Number(url.searchParams.get('page') || 1);
    lastListParams = { status, page };

    const filtered = status ? ORDERS.filter((o) => o.status === status) : ORDERS;
    return HttpResponse.json({
      data: filtered,
      pagination: {
        page: Math.min(page, 1),
        pageSize: 10,
        totalItems: filtered.length,
        totalPages: 1,
      },
    });
  }),
  http.get('/api/orders/:id', ({ params }) => {
    orderDetailFetched = true;
    if (orderDetailErrorStatus >= 400) {
      return HttpResponse.json(
        { error: { message: 'Temporary order lookup error' } },
        { status: orderDetailErrorStatus }
      );
    }
    const match = ORDERS.find((o) => o._id === params.id);
    if (!match) {
      return HttpResponse.json({ error: { message: 'Order not found' } }, { status: 404 });
    }
    return HttpResponse.json({ order: match });
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  ordersError = false;
  orderDetailErrorStatus = 0;
  lastListParams = null;
  orderDetailFetched = false;
});
afterAll(() => server.close());

function renderOrderRoute(initialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Toaster />
            <Routes>
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
              <Route path="/products" element={<div>Catalog</div>} />
              <Route path="/products/:id" element={<div>Product Detail</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P3b OrdersPage & OrderDetailPage (unit)', () => {
  it('lists customer orders with totals, statuses, links, and filters by status', async () => {
    renderOrderRoute('/orders');

    expect(
      await screen.findByRole('heading', { level: 1, name: /order history/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
    expect(screen.getByText('ORD-STOW-888')).toBeInTheDocument();
    expect(screen.getByText('$84.00')).toBeInTheDocument();
    expect(screen.getByText('$129.00')).toBeInTheDocument();

    const orderLink = screen.getByRole('link', { name: 'ORD-STOW-901' });
    expect(orderLink).toHaveAttribute('href', `/orders/${ORDER_1_ID}`);
    expect(
      screen.getByRole('link', { name: /inspect order ORD-STOW-901/i })
    ).toHaveAttribute('href', `/orders/${ORDER_1_ID}`);

    const deliveredFilter = screen.getByRole('button', { name: /^delivered$/i });
    fireEvent.click(deliveredFilter);

    await waitFor(() => {
      expect(lastListParams?.status).toBe('Delivered');
      expect(screen.queryByText('ORD-STOW-901')).not.toBeInTheDocument();
      expect(screen.getByText('ORD-STOW-888')).toBeInTheDocument();
    });
  });

  it('auto-clamps out-of-range page numbers and shows retry alert on server errors', async () => {
    ordersError = true;
    renderOrderRoute('/orders?page=9');

    expect(await screen.findByRole('alert')).toHaveTextContent(/failed to load orders/i);
    ordersError = false;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
  });

  it('blocks malformed order IDs without requesting the server and shows order not found state', async () => {
    renderOrderRoute('/orders/invalid-order-id');

    expect(await screen.findByRole('heading', { level: 1, name: /order not found/i })).toBeInTheDocument();
    expect(orderDetailFetched).toBe(false);
  });

  it('renders order details, itemized breakdown, dispatch address, and safe timeline notes', async () => {
    const { container } = renderOrderRoute(`/orders/${ORDER_1_ID}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: /ORD-STOW-901/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Corrugated Birch Crate')).toBeInTheDocument();
    expect(screen.getByText('$42.00')).toBeInTheDocument();
    expect(screen.getAllByText('$84.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('420 Timber Yard Rd')).toBeInTheDocument();
    expect(screen.getByText('Order placed by customer')).toBeInTheDocument();
    expect(screen.getByText(/Packed in bay 4/)).toBeInTheDocument();
    expect(screen.getByText(/latest update/i)).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
  });

  it('clamps URL ?page above 1000 and ignores unknown ?status params before hitting API', async () => {
    renderOrderRoute('/orders?page=2500&status=bogus');

    expect(await screen.findByText('ORD-STOW-901')).toBeInTheDocument();
    expect(lastListParams?.page).toBeLessThanOrEqual(1000);
    expect(lastListParams?.status).toBe('');
  });

  it('renders a retryable alert on transient 500 errors on /orders/:id instead of masking as Order not found', async () => {
    orderDetailErrorStatus = 500;
    renderOrderRoute(`/orders/${ORDER_1_ID}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(/temporary order lookup error/i);
    expect(screen.queryByRole('heading', { name: /order not found/i })).not.toBeInTheDocument();

    orderDetailErrorStatus = 0;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /ORD-STOW-901/i })
    ).toBeInTheDocument();
  });

  it('downloads STOW PDF invoice from both /orders history cards and /orders/:id detail header', async () => {
    const requestedInvoices = [];
    server.use(
      http.get('/api/orders/:id/invoice', ({ params }) => {
        requestedInvoices.push(params.id);
        return new HttpResponse(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      })
    );

    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:stow-invoice-url');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    renderOrderRoute('/orders');
    const historyPdfBtn = await screen.findByRole('button', {
      name: /download pdf invoice for ORD-STOW-901/i,
    });
    fireEvent.click(historyPdfBtn);

    await waitFor(() => expect(requestedInvoices).toEqual([ORDER_1_ID]));
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(anchorClickSpy).toHaveBeenCalled();
    // Must not synchronously revoke object URL before the download finishes starting
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();

    renderOrderRoute(`/orders/${ORDER_2_ID}`);
    const detailPdfBtn = await screen.findByRole('button', {
      name: /download invoice pdf/i,
    });
    fireEvent.click(detailPdfBtn);

    await waitFor(() => expect(requestedInvoices).toEqual([ORDER_1_ID, ORDER_2_ID]));
    await waitFor(() => expect(revokeObjectUrlSpy).toHaveBeenCalledTimes(2), { timeout: 2000 });

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
    anchorClickSpy.mockRestore();
  });

  it('extracts and announces Blob JSON errors when invoice PDF download fails', async () => {
    server.use(
      http.get('/api/orders/:id/invoice', () =>
        new HttpResponse(
          JSON.stringify({ error: { message: 'Invoice ledger temporarily locked' } }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    );

    renderOrderRoute('/orders');
    const historyPdfBtn = await screen.findByRole('button', {
      name: /download pdf invoice for ORD-STOW-901/i,
    });
    fireEvent.click(historyPdfBtn);

    expect(await screen.findByText(/invoice ledger temporarily locked/i)).toBeInTheDocument();
  });
});
