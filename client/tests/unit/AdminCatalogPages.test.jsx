import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CartProvider } from '../../src/context/CartContext.jsx';
import { resetCsrfCache } from '../../src/lib/api.js';
import { validateProductForm } from '../../src/lib/adminValidation.js';
import { getSwal } from '../../src/lib/sweetAlert.js';
import { AdminCategoriesPage } from '../../src/pages/admin/AdminCategoriesPage.jsx';
import { AdminDashboardPage } from '../../src/pages/admin/AdminDashboardPage.jsx';
import { AdminProductsPage } from '../../src/pages/admin/AdminProductsPage.jsx';

const CAT_1_ID = '65f1a0000000000000000001';
const CAT_2_ID = '65f1a0000000000000000002';
const PROD_1_ID = '65f2b0000000000000000101';

let adminStatsFail = false;
let lastCategoryCreate = null;
let lastCategoryPatch = null;
let deletedCategoryId = null;
let lastProductMultipartBody = '';
let lastProductPatchId = null;
let deletedProductId = null;

const CATEGORIES = [
  { _id: CAT_1_ID, name: 'Crates', slug: 'crates', description: 'Heavy birch and polymer bins' },
  { _id: CAT_2_ID, name: 'Labels', slug: 'labels', description: 'Thermal roll stock' },
];

const PRODUCTS = [
  {
    _id: PROD_1_ID,
    name: 'Corrugated Birch Crate',
    description: 'Stackable timber crate for modular warehouse bays.',
    price: 42.0,
    stock: 15,
    category: CATEGORIES[0],
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/birch-crate.jpg',
    isActive: true,
  },
];

const server = setupServer(
  http.get('/api/csrf-token', () => HttpResponse.json({ csrfToken: 'test-csrf-token' })),
  http.get('/api/auth/session', () =>
    HttpResponse.json({
      authenticated: true,
      user: {
        id: '65f1a0000000000000000099',
        name: 'Boss Admin',
        email: 'admin@stow.test',
        role: 'admin',
        isEmailVerified: true,
      },
    })
  ),
  http.get('/api/admin/dashboard', () => {
    if (adminStatsFail) {
      return HttpResponse.json(
        { error: { message: 'Analytics snapshot failed' } },
        { status: 500 }
      );
    }
    return HttpResponse.json({
      totalUsers: 24,
      activeUsers: 22,
      verifiedUsers: 20,
      totalProducts: 18,
      totalOrders: 41,
      pendingOrders: 7,
      completedOrders: 30,
      cancelledOrders: 4,
      ordersByStatus: {
        Pending: 4,
        Processing: 3,
        Shipped: 0,
        Delivered: 30,
        Cancelled: 4,
      },
      salesStats: {
        grossRevenue: 4820.5,
        deliveredRevenue: 3910.0,
        dailySales: [{ date: '2026-12-12', orders: 5, revenue: 640.0 }],
      },
    });
  }),
  http.get('/api/categories', () => HttpResponse.json({ categories: CATEGORIES })),
  http.post('/api/categories', async ({ request }) => {
    lastCategoryCreate = await request.json();
    return HttpResponse.json(
      { category: { _id: '65f1a0000000000000000009', slug: 'pallets', ...lastCategoryCreate } },
      { status: 201 }
    );
  }),
  http.patch('/api/categories/:id', async ({ request }) => {
    lastCategoryPatch = await request.json();
    return HttpResponse.json({
      category: { ...CATEGORIES[0], ...lastCategoryPatch },
    });
  }),
  http.delete('/api/categories/:id', ({ params }) => {
    deletedCategoryId = params.id;
    return HttpResponse.json({ message: 'Category deleted successfully' });
  }),
  http.get('/api/products', ({ request }) => {
    const url = new URL(request.url);
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const filtered = search
      ? PRODUCTS.filter((p) => p.name.toLowerCase().includes(search))
      : PRODUCTS;
    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 12, totalItems: filtered.length, totalPages: 1 },
    });
  }),
  http.post('/api/products', async ({ request }) => {
    lastProductMultipartBody = await request.text();
    return HttpResponse.json(
      {
        product: {
          _id: '65f2b0000000000000000299',
          name: 'Heavy Steel Dolly',
          description: 'Four-caster industrial steel platform cart.',
          price: 89.5,
          stock: 12,
          category: CATEGORIES[0],
          imageUrl: '',
          isActive: true,
        },
      },
      { status: 201 }
    );
  }),
  http.patch('/api/products/:id', async ({ params, request }) => {
    lastProductPatchId = params.id;
    lastProductMultipartBody = await request.text();
    return HttpResponse.json({
      product: { ...PRODUCTS[0], name: 'Reinforced Birch Crate' },
    });
  }),
  http.delete('/api/products/:id', ({ params }) => {
    deletedProductId = params.id;
    return HttpResponse.json({ message: 'Product deleted successfully' });
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetCsrfCache();
  adminStatsFail = false;
  lastCategoryCreate = null;
  lastCategoryPatch = null;
  deletedCategoryId = null;
  lastProductMultipartBody = '';
  lastProductPatchId = null;
  deletedProductId = null;
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function renderAdminRoute(initialPath) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/categories" element={<AdminCategoriesPage />} />
              <Route path="/admin/products" element={<AdminProductsPage />} />
              <Route path="/admin/orders" element={<div>Admin Orders route</div>} />
              <Route path="/admin/users" element={<div>Admin Users route</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Phase P5a Admin Dashboard, Categories & Products (unit)', () => {
  it('renders Admin Dashboard KPIs, sales stats, status breakdown, and sidebar inside shared Aceternity shell', async () => {
    renderAdminRoute('/admin');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Admin Dashboard' })
    ).toBeInTheDocument();
    expect(await screen.findByText('$4,820.50')).toBeInTheDocument();
    expect(screen.getByText(/\$3,910\.00/)).toBeInTheDocument();
    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('41')).toBeInTheDocument();
    expect(screen.getByText('2026-12-12')).toBeInTheDocument();

    expect(screen.getAllByRole('link', { name: /categories/i })[0]).toHaveAttribute(
      'href',
      '/admin/categories'
    );
    expect(screen.getByRole('link', { name: /^pending:/i })).toHaveAttribute(
      'href',
      '/admin/orders?status=Pending'
    );
    expect(screen.getByRole('button', { name: /refresh metrics/i })).toBeInTheDocument();
  });

  it('shows accessible error alert with Retry when admin dashboard metrics fail', async () => {
    adminStatsFail = true;
    renderAdminRoute('/admin');

    expect(await screen.findByRole('alert')).toHaveTextContent(/analytics snapshot failed/i);
    adminStatsFail = false;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('$4,820.50')).toBeInTheDocument();
  });

  it('creates, edits, and deletes categories with validation and SweetAlert2 confirmation', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminRoute('/admin/categories');

    expect(
      await screen.findByRole('heading', { level: 1, name: /category management/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('Crates')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add category/i }));
    const catNameInput = await screen.findByLabelText(/category name/i);
    fireEvent.change(catNameInput, { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /create category/i }));
    expect(await screen.findByText(/category name must be between 2 and 80 characters/i)).toBeInTheDocument();
    expect(lastCategoryCreate).toBeNull();

    fireEvent.change(catNameInput, { target: { value: 'Steel Pallets' } });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Rackable steel pallets' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create category/i }));

    await waitFor(() => {
      expect(lastCategoryCreate).toEqual({
        name: 'Steel Pallets',
        description: 'Rackable steel pallets',
      });
    });

    const editCratesBtn = await screen.findByRole('button', { name: /edit crates/i });
    fireEvent.click(editCratesBtn);
    const editInput = await screen.findByLabelText(/category name/i);
    fireEvent.change(editInput, { target: { value: 'Heavy Crates' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(lastCategoryPatch).toEqual({
        name: 'Heavy Crates',
        description: 'Heavy birch and polymer bins',
      });
    });

    const deleteCratesBtn = await screen.findByRole('button', { name: /delete crates/i });
    fireEvent.click(deleteCratesBtn);
    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'warning',
        })
      );
      expect(deletedCategoryId).toBe(CAT_1_ID);
    });
  });

  it('rejects whitespace price/stock, clears invalid file input value, and filters storefront visibility', async () => {
    const invalidWhitespace = validateProductForm({
      name: 'Valid Crate',
      description: 'Valid warehouse description',
      price: '   ',
      stock: '   ',
      category: CAT_1_ID,
    });
    expect(invalidWhitespace.isValid).toBe(false);
    expect(invalidWhitespace.errors.price).toBeTruthy();
    expect(invalidWhitespace.errors.stock).toBeTruthy();

    renderAdminRoute('/admin/products');
    expect(await screen.findByText('Corrugated Birch Crate')).toBeInTheDocument();

    const visibilitySelect = screen.getByLabelText(/visibility/i);
    expect(visibilitySelect).toHaveAttribute('role', 'combobox');
    expect(visibilitySelect).toHaveTextContent('All (including hidden)');
    fireEvent.click(visibilitySelect);
    fireEvent.click(screen.getByRole('option', { name: 'Active storefront only' }));
    expect(visibilitySelect).toHaveTextContent('Active storefront only');

    fireEvent.click(screen.getByRole('button', { name: /add product/i }));
    const fileInput = await screen.findByLabelText(/product image/i);
    const badFile = new File(['abc'], 'script.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/only jpeg, png, or webp images/i)).toBeInTheDocument();
    expect(fileInput.value).toBe('');
  });

  it('validates product image MIME type, submits multipart FormData on create/edit, and deletes safely', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminRoute('/admin/products');

    expect(
      await screen.findByRole('heading', { level: 1, name: /product management/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('Corrugated Birch Crate')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add product/i }));

    const fileInput = await screen.findByLabelText(/product image/i);
    const invalidFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });
    expect(await screen.findByText(/only jpeg, png, or webp images/i)).toBeInTheDocument();

    const validImage = new File(['fake-jpg'], 'cart.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [validImage] } });

    fireEvent.change(screen.getByLabelText(/product name/i), {
      target: { value: 'Heavy Steel Dolly' },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Four-caster industrial steel platform cart.' },
    });
    fireEvent.change(screen.getByLabelText(/price/i), { target: { value: '89.50' } });
    fireEvent.change(screen.getByLabelText(/stock quantity/i), { target: { value: '12' } });
    fireEvent.click(screen.getByLabelText(/^category$/i));
    fireEvent.click(screen.getByRole('option', { name: 'Crates' }));

    fireEvent.click(screen.getByRole('button', { name: /create product/i }));

    await waitFor(() => {
      expect(lastProductMultipartBody).toContain('name="name"');
      expect(lastProductMultipartBody).toContain('Heavy Steel Dolly');
      expect(lastProductMultipartBody).toContain('89.5');
      expect(lastProductMultipartBody).toContain(CAT_1_ID);
      expect(lastProductMultipartBody).toContain('filename="cart.jpg"');
    });

    const editProductBtn = await screen.findByRole('button', { name: /edit corrugated birch crate/i });
    fireEvent.click(editProductBtn);
    const editProductName = await screen.findByLabelText(/product name/i);
    fireEvent.change(editProductName, { target: { value: 'Reinforced Birch Crate' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(lastProductPatchId).toBe(PROD_1_ID);
      expect(lastProductMultipartBody).toContain('Reinforced Birch Crate');
    });

    const deleteProductBtn = await screen.findByRole('button', { name: /delete corrugated birch crate/i });
    fireEvent.click(deleteProductBtn);
    await waitFor(() => {
      expect(swalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'warning',
        })
      );
      expect(deletedProductId).toBe(PROD_1_ID);
    });
  });

  it('creates a custom category inline from Add Product Category dropdown and attaches it to the new product', async () => {
    const swalSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });
    renderAdminRoute('/admin/products');

    expect(await screen.findByText('Corrugated Birch Crate')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /add product/i }));

    fireEvent.change(await screen.findByLabelText(/product name/i), {
      target: { value: 'Insulated Gel Cooler' },
    });
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Modular insulated pack for temperature-sensitive crates.' },
    });
    fireEvent.change(screen.getByLabelText(/price/i), { target: { value: '64' } });
    fireEvent.change(screen.getByLabelText(/stock quantity/i), { target: { value: '20' } });

    const categoryTrigger = screen.getByLabelText(/^category$/i);
    fireEvent.click(categoryTrigger);
    fireEvent.click(screen.getByRole('option', { name: /\+ Custom category/i }));

    // Custom inputs appear cleanly inside the dialog
    const customCatInput = await screen.findByLabelText(/new category name/i);
    const customDescInput = screen.getByLabelText(/category description/i);

    // Invalid short name blocks submit client-side
    fireEvent.change(customCatInput, { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /create product/i }));
    expect(await screen.findByText(/category name must be between 2 and 80 characters/i)).toBeInTheDocument();
    expect(lastCategoryCreate).toBeNull();

    // Valid custom category creates category first then submits product with its new _id
    fireEvent.change(customCatInput, { target: { value: 'Cold Chain Bins' } });
    fireEvent.change(customDescInput, { target: { value: 'Temperature-controlled bins' } });
    fireEvent.click(screen.getByRole('button', { name: /create product/i }));

    await waitFor(() => {
      expect(lastCategoryCreate).toEqual({
        name: 'Cold Chain Bins',
        description: 'Temperature-controlled bins',
      });
      expect(lastProductMultipartBody).toContain('65f1a0000000000000000009');
      expect(lastProductMultipartBody).toContain('Insulated Gel Cooler');
      expect(swalSpy).toHaveBeenCalledWith(expect.objectContaining({ icon: 'success' }));
    });
  });
});
