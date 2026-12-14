import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider, useCart } from '../../src/context/CartContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { getSwal } from '../../src/lib/sweetAlert.js';
import { CartPage } from '../../src/pages/CartPage.jsx';

const PROD_CRATE_ID = '65f2b0000000000000000201';
const PROD_SCANNER_ID = '65f2b0000000000000000202';
const ORDER_CREATED_ID = '65f3c0000000000000000901';

const SEED_ITEMS = [
  {
    _id: PROD_CRATE_ID,
    name: 'Corrugated Birch Crate',
    price: 42.0,
    stock: 3,
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/birch-crate.jpg',
    qty: 1,
  },
  {
    _id: PROD_SCANNER_ID,
    name: 'Handheld Barcode Scanner',
    price: 129.0,
    stock: 5,
    imageUrl: 'javascript:alert(1)',
    qty: 2,
  },
];

let currentUser = {
  id: '65f1a0000000000000000010',
  name: 'Amina Noor',
  email: 'amina@stow.test',
  phone: '+1 555-0148',
  role: 'user',
};

let orderHandler = null;
let sessionDelayMs = 0;
let productOverrides = {};

const server = setupServer(
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'test-csrf-token' })),
  http.get('/api/auth/session', async () => {
    if (sessionDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, sessionDelayMs));
    }
    return currentUser
      ? HttpResponse.json({ user: currentUser })
      : HttpResponse.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 });
  }),
  http.get('/api/products/:id', ({ params }) => {
    const id = params.id;
    const override = productOverrides[id];
    if (override) {
      return HttpResponse.json({ product: override });
    }
    const seeded = SEED_ITEMS.find((entry) => entry._id === id);
    if (!seeded) {
      return HttpResponse.json({ error: { code: 'PRODUCT_NOT_FOUND' } }, { status: 404 });
    }
    return HttpResponse.json({
      product: {
        _id: seeded._id,
        name: seeded.name,
        price: seeded.price,
        stock: seeded.stock,
        imageUrl: seeded.imageUrl,
        isActive: true,
      },
    });
  }),
  http.post('/api/orders', async ({ request }) => {
    const body = await request.json();
    const idempotencyKey = request.headers.get('idempotency-key');
    if (orderHandler) {
      return orderHandler({ body, idempotencyKey, request });
    }
    return HttpResponse.json(
      {
        order: {
          _id: ORDER_CREATED_ID,
          orderNumber: 'ORD-STOW-901',
          totalAmount: 300,
          status: 'Pending',
          items: body.items,
          shippingAddress: body.shippingAddress,
        },
      },
      { status: 201 }
    );
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetCsrfCache();
  orderHandler = null;
  sessionDelayMs = 0;
  productOverrides = {};
  currentUser = {
    id: '65f1a0000000000000000010',
    name: 'Amina Noor',
    email: 'amina@stow.test',
    phone: '+1 555-0148',
    role: 'user',
  };
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function SeedCart({ seed }) {
  const { addItem } = useCart();
  useEffect(() => {
    seed.forEach(({ qty, ...product }) => addItem(product, qty));
  }, [addItem, seed]);
  return null;
}

function LoginCapture() {
  const location = useLocation();
  return <div data-testid="login-capture">Login from: {location.state?.from || 'none'}</div>;
}

function OrderDetailCapture() {
  return <div data-testid="order-detail-capture">Order detail screen</div>;
}

function renderCartPage({ seed = [], user = currentUser } = {}) {
  currentUser = user;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={['/cart']}>
            {seed.length > 0 && <SeedCart seed={seed} />}
            <Routes>
              <Route path="/cart" element={<CartPage />} />
              <Route path="/login" element={<LoginCapture />} />
              <Route path="/orders/:id" element={<OrderDetailCapture />} />
              <Route path="/products" element={<div>Catalog screen</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P3a CartPage & Checkout (unit)', () => {
  it('renders an accessible empty cart state with browse catalog CTA', async () => {
    renderCartPage({ seed: [] });

    expect(
      await screen.findByRole('heading', { level: 1, name: /shopping cart/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/your stockroom cart is empty/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse catalog/i })).toHaveAttribute(
      'href',
      '/products'
    );
  });

  it('adjusts quantities, sanitizes images, updates subtotal, and confirms item removal via SweetAlert2', async () => {
    const swalSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValue({ isConfirmed: true });

    const { container } = renderCartPage({ seed: SEED_ITEMS });

    expect(await screen.findByText('Corrugated Birch Crate')).toBeInTheDocument();
    expect(screen.getByText('Handheld Barcode Scanner')).toBeInTheDocument();
    expect(screen.getAllByText('$300.00').length).toBeGreaterThanOrEqual(1);

    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/birch-crate.jpg'
    );

    const increaseCrateBtn = screen.getByRole('button', {
      name: /increase quantity of corrugated birch crate/i,
    });
    fireEvent.click(increaseCrateBtn);
    await waitFor(() => {
      expect(screen.getAllByText('$342.00').length).toBeGreaterThanOrEqual(1);
    });

    const removeScannerBtn = screen.getByRole('button', {
      name: /remove handheld barcode scanner/i,
    });
    fireEvent.click(removeScannerBtn);

    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Handheld Barcode Scanner')).not.toBeInTheDocument();
      expect(screen.getAllByText('$84.00').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('prompts unauthenticated visitors to sign in with /cart return location and submits no order', async () => {
    let submitted = false;
    orderHandler = () => {
      submitted = true;
      return HttpResponse.json({}, { status: 201 });
    };

    renderCartPage({ seed: [SEED_ITEMS[0]], user: null });

    const signInCta = await screen.findByRole('button', { name: /sign in to checkout/i });
    fireEvent.click(signInCta);

    expect(await screen.findByTestId('login-capture')).toHaveTextContent('Login from: /cart');
    expect(submitted).toBe(false);
  });

  it('validates shipping fields client-side before sending POST /api/orders and focuses the first invalid input', async () => {
    let submitted = false;
    orderHandler = () => {
      submitted = true;
      return HttpResponse.json({}, { status: 201 });
    };

    renderCartPage({ seed: [SEED_ITEMS[0]] });

    const placeOrderBtn = await screen.findByRole('button', { name: /place order/i });
    await waitFor(() => {
      expect(screen.getByLabelText(/full name/i)).toHaveValue('Amina Noor');
    });

    fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: 'abc' } });
    fireEvent.change(screen.getByLabelText(/street address/i), { target: { value: 'ab' } });
    fireEvent.click(placeOrderBtn);

    expect(
      await screen.findByText(/phone must contain 5-30 valid phone characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/street address must be at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/street address/i)).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(screen.getByLabelText(/phone number/i));
    expect(submitted).toBe(false);
  });

  it('places an order with strict schema + Idempotency-Key, clears cart, confirms via SweetAlert2, and navigates to order detail', async () => {
    let capturedPayload = null;
    let capturedKey = null;
    orderHandler = ({ body, idempotencyKey }) => {
      capturedPayload = body;
      capturedKey = idempotencyKey;
      return HttpResponse.json(
        {
          order: {
            _id: ORDER_CREATED_ID,
            orderNumber: 'ORD-STOW-901',
            totalAmount: 42,
            status: 'Pending',
          },
        },
        { status: 201 }
      );
    };

    const swalSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValue({ isConfirmed: true });

    renderCartPage({ seed: [SEED_ITEMS[0]] });

    await waitFor(() => {
      expect(screen.getByLabelText(/full name/i)).toHaveValue('Amina Noor');
    });

    fireEvent.change(screen.getByLabelText(/phone number/i), {
      target: { value: '+1 555-204-8899' },
    });
    fireEvent.change(screen.getByLabelText(/street address/i), {
      target: { value: '420 Timber Yard Rd' },
    });
    fireEvent.change(screen.getByLabelText(/^city$/i), {
      target: { value: 'Portland' },
    });
    fireEvent.change(screen.getByLabelText(/postal code/i), {
      target: { value: '97209' },
    });
    fireEvent.change(screen.getByLabelText(/country/i), {
      target: { value: 'United States' },
    });

    fireEvent.click(screen.getByRole('button', { name: /place order/i }));

    await waitFor(() => {
      expect(capturedPayload).toEqual({
        items: [{ productId: PROD_CRATE_ID, quantity: 1 }],
        shippingAddress: {
          fullName: 'Amina Noor',
          phone: '+1 555-204-8899',
          street: '420 Timber Yard Rd',
          city: 'Portland',
          postalCode: '97209',
          country: 'United States',
        },
      });
      expect(capturedKey).toBeTruthy();
      expect(capturedKey.length).toBeGreaterThanOrEqual(8);
    });

    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'success',
          title: expect.stringMatching(/order confirmed/i),
        })
      );
      expect(screen.getByTestId('order-detail-capture')).toBeInTheDocument();
    });
  });

  it('preserves cart and surfaces a single inline error alert without duplicate modal when the server reports insufficient stock', async () => {
    orderHandler = () =>
      HttpResponse.json(
        {
          error: {
            code: 'INSUFFICIENT_STOCK',
            message: 'Insufficient stock for Corrugated Birch Crate',
          },
        },
        { status: 409 }
      );

    const swalSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValue({ isConfirmed: true });

    renderCartPage({ seed: [SEED_ITEMS[0]] });

    await waitFor(() => {
      expect(screen.getByLabelText(/full name/i)).toHaveValue('Amina Noor');
    });

    fireEvent.change(screen.getByLabelText(/phone number/i), {
      target: { value: '+1 555-204-8899' },
    });
    fireEvent.change(screen.getByLabelText(/street address/i), {
      target: { value: '420 Timber Yard Rd' },
    });
    fireEvent.change(screen.getByLabelText(/^city$/i), {
      target: { value: 'Portland' },
    });
    fireEvent.change(screen.getByLabelText(/postal code/i), {
      target: { value: '97209' },
    });
    fireEvent.change(screen.getByLabelText(/country/i), {
      target: { value: 'United States' },
    });

    fireEvent.click(screen.getByRole('button', { name: /place order/i }));

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(/insufficient stock for corrugated birch crate/i);
    expect(swalSpy).not.toHaveBeenCalled();
    expect(screen.getByText('Corrugated Birch Crate')).toBeInTheDocument();
  });

  it('reconciles live catalog price updates cleanly and avoids guest flash while session hydrates', async () => {
    sessionDelayMs = 60;
    productOverrides[PROD_CRATE_ID] = {
      _id: PROD_CRATE_ID,
      name: 'Corrugated Birch Crate',
      price: 55.0,
      stock: 3,
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/birch-crate.jpg',
      isActive: true,
    };

    renderCartPage({ seed: [SEED_ITEMS[0]] });

    expect(
      screen.queryByRole('button', { name: /sign in to checkout/i })
    ).not.toBeInTheDocument();

    expect(await screen.findByLabelText(/full name/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('$55.00').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText(/cart updated from live stockroom catalog/i)).toBeInTheDocument();
  });

  it('blocks non-ObjectId cart line items client-side before sending POST /api/orders', async () => {
    let submitted = false;
    orderHandler = () => {
      submitted = true;
      return HttpResponse.json({}, { status: 201 });
    };

    renderCartPage({
      seed: [
        {
          _id: 'not-a-valid-objectid',
          name: 'Corrupt Line',
          price: 10,
          stock: 5,
          qty: 1,
        },
      ],
    });

    await waitFor(() => {
      expect(screen.getByLabelText(/full name/i)).toHaveValue('Amina Noor');
    });

    fireEvent.change(screen.getByLabelText(/street address/i), {
      target: { value: '420 Timber Yard Rd' },
    });
    fireEvent.change(screen.getByLabelText(/^city$/i), {
      target: { value: 'Portland' },
    });
    fireEvent.change(screen.getByLabelText(/postal code/i), {
      target: { value: '97209' },
    });
    fireEvent.change(screen.getByLabelText(/country/i), {
      target: { value: 'United States' },
    });

    fireEvent.click(screen.getByRole('button', { name: /place order/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid product reference/i);
    expect(submitted).toBe(false);
  });

  it('prunes 404 stale products automatically on /cart and shows removal notice even if cart empties', async () => {
    const STALE_DELETED_ID = '65f2b0000000000000000299';
    renderCartPage({
      seed: [
        {
          _id: STALE_DELETED_ID,
          name: 'Legacy Removed Crate',
          price: 55,
          stock: 2,
          qty: 1,
        },
      ],
    });

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(/removed unavailable items \(Legacy Removed Crate\)/i);
    expect(screen.getByText(/your stockroom cart is empty/i)).toBeInTheDocument();
  });
});
