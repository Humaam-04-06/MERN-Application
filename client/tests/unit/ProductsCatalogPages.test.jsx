import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider, useCart } from '../../src/context/CartContext.jsx';
import { getSwal } from '../../src/lib/sweetAlert.js';
import { ProductDetailPage } from '../../src/pages/ProductDetailPage.jsx';
import { ProductsPage } from '../../src/pages/ProductsPage.jsx';

const CAT_STORAGE_ID = '65f1a0000000000000000001';
const CAT_PACKAGING_ID = '65f1a0000000000000000002';
const PROD_CEDAR_ID = '65f2b0000000000000000101';
const PROD_TAPE_ID = '65f2b0000000000000000102';

const CATEGORIES = [
  { _id: CAT_STORAGE_ID, name: 'Storage', slug: 'storage' },
  { _id: CAT_PACKAGING_ID, name: 'Packaging', slug: 'packaging' },
];

const PRODUCTS = [
  {
    _id: PROD_CEDAR_ID,
    name: 'Cedar Storage Crate',
    description: 'Hand-finished stackable timber crate with corner braces.',
    price: 48.5,
    stock: 10,
    category: CATEGORIES[0],
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/cedar-crate.jpg',
    isActive: true,
    purchaseCount: 4,
  },
  {
    _id: PROD_TAPE_ID,
    name: 'Kraft Tape Roll',
    description: 'Reinforced water-activated sealing roll.',
    price: 12.0,
    stock: 0,
    category: CATEGORIES[1],
    imageUrl: 'javascript:alert(1)',
    isActive: true,
    purchaseCount: 1,
  },
];

const server = setupServer(
  http.get('/api/auth/session', () =>
    HttpResponse.json({ authenticated: false, user: null }, { status: 200 })
  ),
  http.get('/api/categories', () => HttpResponse.json({ categories: CATEGORIES })),
  http.get('/api/products', ({ request }) => {
    const url = new URL(request.url);
    const cat = url.searchParams.get('category');
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const inStock = url.searchParams.get('inStock') === 'true';

    const filtered = PRODUCTS.filter((item) => {
      if (cat && item.category?._id !== cat) return false;
      if (search && !item.name.toLowerCase().includes(search)) return false;
      if (inStock && item.stock <= 0) return false;
      return true;
    });

    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 12, totalItems: filtered.length, totalPages: 1 },
    });
  }),
  http.get('/api/products/:id', ({ params }) => {
    const found = PRODUCTS.find((p) => p._id === params.id);
    if (!found) {
      return HttpResponse.json(
        { error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found' } },
        { status: 404 }
      );
    }
    return HttpResponse.json({ product: found });
  })
);

function CartProbe() {
  const { totalItems, items } = useCart();
  return (
    <div data-testid="cart-probe">
      Total: {totalItems} | Distinct: {items.length}
    </div>
  );
}

function renderCatalog(initialEntry = '/products') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <CartProbe />
            <Routes>
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:id" element={<ProductDetailPage />} />
              <Route path="/cart" element={<h1>Shopping Cart View</h1>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P2 Product Catalog & Detail Pages (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
  });
  afterAll(() => server.close());

  it('filters by category/search/stock on /products, sanitizes images, and adds to cart with SweetAlert2 confirmation', async () => {
    const fireSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValue({ isConfirmed: true });

    renderCatalog('/products');

    expect(
      await screen.findByRole('heading', { level: 1, name: /product catalog/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('Cedar Storage Crate')).toBeInTheDocument();
    expect(screen.getByText('Kraft Tape Roll')).toBeInTheDocument();
    expect(document.querySelectorAll('.tilted-card')).toHaveLength(2);

    // Only safe HTTPS Cloudinary image renders
    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/cedar-crate.jpg'
    );

    // Category filter click narrows catalog
    fireEvent.click(screen.getByRole('button', { name: 'Packaging' }));
    await waitFor(() => {
      expect(screen.queryByText('Cedar Storage Crate')).not.toBeInTheDocument();
      expect(screen.getByText('Kraft Tape Roll')).toBeInTheDocument();
    });

    // Switch back to All, click Add to cart -> triggers CartContext + SweetAlert -> navigates to /cart on confirm
    fireEvent.click(screen.getByRole('button', { name: /^all$/i }));
    expect(await screen.findByText('Cedar Storage Crate')).toBeInTheDocument();

    const addButtons = screen.getAllByRole('button', { name: /add to cart/i });
    fireEvent.click(addButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('cart-probe')).toHaveTextContent('Total: 1');
    });
    expect(fireSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        icon: 'success',
        title: 'Added to cart',
      })
    );
    expect(await screen.findByRole('heading', { name: 'Shopping Cart View' })).toBeInTheDocument();
  });

  it('renders product details on /products/:id with quantity stepper and guards invalid ObjectIds', async () => {
    vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: false, isDismissed: true });

    renderCatalog(`/products/${PROD_CEDAR_ID}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cedar Storage Crate' })
    ).toBeInTheDocument();
    expect(document.querySelector('.tilted-card')).toBeInTheDocument();
    const specToggle = screen.getByRole('button', { name: /cedar storage crate/i });
    expect(specToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(specToggle);
    expect(specToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('$48.50')).toBeInTheDocument();
    expect(screen.getByText('4 people purchased')).toBeInTheDocument();
    expect(screen.getByText(/10 in stock/i)).toBeInTheDocument();

    // Increment quantity to 3 and add to cart
    const plusBtn = screen.getByRole('button', { name: /increase quantity/i });
    fireEvent.click(plusBtn);
    fireEvent.click(plusBtn);
    fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));

    await waitFor(() => {
      expect(screen.getByTestId('cart-probe')).toHaveTextContent('Total: 3');
    });
    expect(await screen.findByText(/3 already in cart/i)).toBeInTheDocument();

    // Malformed ObjectId renders safe not-found state without crashing
    renderCatalog('/products/not-a-valid-id');
    expect(
      await screen.findByRole('heading', { level: 1, name: /product not found/i })
    ).toBeInTheDocument();
  });

  it('auto-clamps out-of-range page numbers and preserves category selection during debounced search', async () => {
    const requestedPages = [];
    const requestedCategories = [];
    server.use(
      http.get('/api/products', ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') || '1');
        const category = url.searchParams.get('category') || '';
        const search = (url.searchParams.get('search') || '').toLowerCase();
        requestedPages.push(page);
        if (search) requestedCategories.push(category);
        const filtered = PRODUCTS.filter((p) => {
          if (category && p.category?._id !== category) return false;
          if (search && !p.name.toLowerCase().includes(search)) return false;
          return true;
        });
        return HttpResponse.json({
          data: page > 1 ? [] : filtered,
          pagination: { page, pageSize: 12, totalItems: filtered.length, totalPages: 1 },
        });
      })
    );

    renderCatalog('/products?page=9');

    // Out-of-range ?page=9 should automatically recover to page 1 and display items
    expect(await screen.findByText('Cedar Storage Crate')).toBeInTheDocument();
    expect(requestedPages).toContain(1);

    // Type search then click category immediately before 220ms debounce fires
    fireEvent.change(screen.getByLabelText(/search products/i), {
      target: { value: 'Cedar' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Storage' }));

    await waitFor(() => {
      expect(requestedCategories[requestedCategories.length - 1]).toBe(CAT_STORAGE_ID);
    });
  });

  it('supports sorting /products by Most purchased and displays customer buyer counts on cards', async () => {
    let lastSort = null;
    server.use(
      http.get('/api/products', ({ request }) => {
        const url = new URL(request.url);
        lastSort = {
          sortBy: url.searchParams.get('sortBy'),
          sortOrder: url.searchParams.get('sortOrder'),
        };
        return HttpResponse.json({
          data: PRODUCTS,
          pagination: { page: 1, pageSize: 12, totalItems: PRODUCTS.length, totalPages: 1 },
        });
      })
    );

    renderCatalog('/products');
    expect(await screen.findByText('Cedar Storage Crate')).toBeInTheDocument();
    expect(screen.getByText('4 people purchased')).toBeInTheDocument();
    expect(screen.getByText('1 person purchased')).toBeInTheDocument();

    const sortSelect = screen.getByLabelText(/sort products/i);
    expect(sortSelect).toHaveAttribute('role', 'combobox');
    fireEvent.click(sortSelect);
    fireEvent.click(screen.getByRole('option', { name: /most purchased/i }));

    await waitFor(() => {
      expect(lastSort).toEqual({ sortBy: 'popular', sortOrder: 'desc' });
    });
  });
});
