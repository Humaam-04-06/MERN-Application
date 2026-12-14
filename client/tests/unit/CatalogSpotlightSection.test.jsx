import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CatalogSpotlightSection } from '../../src/components/home/CatalogSpotlightSection.jsx';

const CATEGORIES = [
  { _id: '65f1a0000000000000000001', name: 'Storage', slug: 'storage' },
  { _id: '65f1a0000000000000000002', name: 'Packaging', slug: 'packaging' },
];

const PRODUCTS = [
  {
    _id: '65f2b0000000000000000101',
    name: 'Cedar Crate',
    description: 'Stackable birch and olive-stained shipping crate for dry goods.',
    price: 48.5,
    stock: 14,
    category: CATEGORIES[0],
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/cedar-crate.jpg',
    isActive: true,
    purchaseCount: 5,
  },
  {
    _id: '65f2b0000000000000000102',
    name: 'Kraft Tape Roll',
    description: 'Water-activated reinforced gummed paper tape.',
    price: 12,
    stock: 0,
    category: CATEGORIES[1],
    imageUrl: 'javascript:alert(1)',
    isActive: true,
    purchaseCount: 1,
  },
  {
    _id: '65f2b0000000000000000103',
    name: 'Brass Label Clips',
    description: 'Clip-on shelf index tags.',
    price: 19.99,
    stock: 8,
    category: CATEGORIES[0],
    imageUrl: 'http://insecure.example.com/tag.jpg',
    isActive: true,
    purchaseCount: 0,
  },
  {
    _id: '65f2b0000000000000000104',
    name: 'Twine Spool',
    description: 'Natural hemp parcel cord.',
    price: 9.5,
    stock: 22,
    category: CATEGORIES[0],
    imageUrl: '/\\evil.example.com/pixel.png',
    isActive: true,
  },
];

const server = setupServer(
  http.get('/api/categories', () => HttpResponse.json({ categories: CATEGORIES })),
  http.get('/api/products', ({ request }) => {
    const url = new URL(request.url);
    const cat = url.searchParams.get('category');
    const filtered = cat ? PRODUCTS.filter((p) => p.category?._id === cat) : PRODUCTS;
    return HttpResponse.json({
      data: filtered,
      pagination: { page: 1, pageSize: 4, totalItems: filtered.length, totalPages: 1 },
    });
  })
);

function renderSpotlight() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CatalogSpotlightSection />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CatalogSpotlightSection (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('loads live categories and products with formatted prices, stock labels, and sanitized HTTPS images', async () => {
    renderSpotlight();

    expect(await screen.findByText('Cedar Crate')).toBeInTheDocument();
    expect(screen.getByText('$48.50')).toBeInTheDocument();
    expect(screen.getByText('14 in stock')).toBeInTheDocument();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();

    const cedarLink = screen.getByRole('link', { name: /cedar crate/i });
    expect(cedarLink).toHaveAttribute('href', '/products/65f2b0000000000000000101');

    // Safe HTTPS Cloudinary URL is rendered; javascript: and plain http:// URLs are blocked
    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/cedar-crate.jpg'
    );
  });

  it('filters spotlight products by category and updates catalog CTA href', async () => {
    renderSpotlight();
    await screen.findByText('Cedar Crate');

    const packagingBtn = screen.getByRole('button', { name: 'Packaging' });
    fireEvent.click(packagingBtn);

    expect(await screen.findByText('Kraft Tape Roll')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Cedar Crate')).not.toBeInTheDocument();
    });

    const catalogLink = screen.getByRole('link', { name: /browse full catalog/i });
    expect(catalogLink).toHaveAttribute(
      'href',
      '/products?category=65f1a0000000000000000002'
    );
  });

  it('shows calm empty state when zero products exist and retry control on API error', async () => {
    let attempts = 0;
    server.use(
      http.get('/api/products', () => {
        attempts += 1;
        if (attempts === 1) {
          return HttpResponse.json(
            { error: { code: 'SERVER_ERROR', message: 'Database unavailable' } },
            { status: 500 }
          );
        }
        return HttpResponse.json({
          data: [],
          pagination: { page: 1, pageSize: 4, totalItems: 0, totalPages: 1 },
        });
      })
    );

    renderSpotlight();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/unable to load live catalog/i);

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText(/no active items stocked yet/i)).toBeInTheDocument();
    // Guest users should not be pointed straight to /admin/products
    expect(screen.queryByRole('link', { name: /open admin products/i })).not.toBeInTheDocument();
  });

  it('tracks aria-pressed & keyboard focus on category toggles, resets stale image errors on URL update, and surfaces >6 categories or category errors', async () => {
    const manyCategories = [
      ...CATEGORIES,
      { _id: '65f1a0000000000000000003', name: 'Pallets', slug: 'pallets' },
      { _id: '65f1a0000000000000000004', name: 'Labels', slug: 'labels' },
      { _id: '65f1a0000000000000000005', name: 'Bins', slug: 'bins' },
      { _id: '65f1a0000000000000000006', name: 'Racks', slug: 'racks' },
      { _id: '65f1a0000000000000000007', name: 'Scales', slug: 'scales' },
    ];
    let imageFixed = false;

    server.use(
      http.get('/api/categories', () => HttpResponse.json({ categories: manyCategories })),
      http.get('/api/products', () =>
        HttpResponse.json({
          data: [
            {
              ...PRODUCTS[0],
              imageUrl: imageFixed
                ? 'https://res.cloudinary.com/demo/image/upload/cedar-fixed.jpg'
                : 'https://res.cloudinary.com/demo/image/upload/cedar-broken.jpg',
            },
          ],
          pagination: { page: 1, pageSize: 4, totalItems: 1, totalPages: 1 },
        })
      )
    );

    renderSpotlight();

    const firstImg = await screen.findByRole('img', { name: 'Cedar Crate' });
    fireEvent.error(firstImg);
    expect(screen.queryByRole('img', { name: 'Cedar Crate' })).not.toBeInTheDocument();

    // More than 6 categories displays a clear overflow link
    expect(screen.getByRole('link', { name: /\+1 more/i })).toHaveAttribute(
      'href',
      '/products?view=categories'
    );

    const storageBtn = screen.getByRole('button', { name: 'Storage' });
    expect(storageBtn).toHaveAttribute('aria-pressed', 'false');
    storageBtn.focus();
    imageFixed = true;
    fireEvent.click(storageBtn);

    const activeStorageBtn = await screen.findByRole('button', {
      name: 'Storage',
      pressed: true,
    });
    expect(document.activeElement).toBe(activeStorageBtn);
    expect(await screen.findByRole('img', { name: 'Cedar Crate' })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/cedar-fixed.jpg'
    );
  });

  it('caps spotlight at 3 top purchased products, sends sortBy=popular&pageSize=3, and displays live buyer counts', async () => {
    let capturedQuery = null;
    server.use(
      http.get('/api/products', ({ request }) => {
        const url = new URL(request.url);
        capturedQuery = {
          pageSize: url.searchParams.get('pageSize'),
          sortBy: url.searchParams.get('sortBy'),
          sortOrder: url.searchParams.get('sortOrder'),
        };
        return HttpResponse.json({
          data: PRODUCTS,
          pagination: { page: 1, pageSize: 3, totalItems: PRODUCTS.length, totalPages: 2 },
        });
      })
    );

    renderSpotlight();

    expect(await screen.findByText('Cedar Crate')).toBeInTheDocument();
    expect(capturedQuery).toEqual({
      pageSize: '3',
      sortBy: 'popular',
      sortOrder: 'desc',
    });

    // Shows max 3 cards even when API returns 4 items
    expect(screen.getByText('Kraft Tape Roll')).toBeInTheDocument();
    expect(screen.getByText('Brass Label Clips')).toBeInTheDocument();
    expect(screen.queryByText('Twine Spool')).not.toBeInTheDocument();

    // Renders dynamic customer purchase stats cleanly
    expect(screen.getByText('5 people purchased')).toBeInTheDocument();
    expect(screen.getByText('1 person purchased')).toBeInTheDocument();
    expect(screen.getByText('0 purchased')).toBeInTheDocument();
  });
});
