import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ProductLoopSection } from '../../src/components/home/ProductLoopSection.jsx';

const server = setupServer(
  http.get('/api/products', () =>
    HttpResponse.json({
      data: [
        {
          _id: 'prod-101',
          name: 'Birch Storage Bin',
          price: 34.5,
          stock: 18,
          category: { _id: 'cat-1', name: 'Storage' },
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/birch-bin.jpg',
        },
        {
          _id: 'prod-102',
          name: 'Unsafe Script Tape',
          price: 11.0,
          stock: 4,
          category: { _id: 'cat-2', name: 'Packaging' },
          imageUrl: 'javascript:alert(1)',
        },
      ],
      pagination: { page: 1, pageSize: 12, totalItems: 2, totalPages: 1 },
    })
  ),
  http.get('/api/categories', () =>
    HttpResponse.json({
      categories: [
        { _id: 'cat-1', name: 'Storage' },
        { _id: 'cat-2', name: 'Packaging' },
      ],
    })
  )
);

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ProductLoopSection />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ProductLoopSection (unit)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('renders a single clean LogoLoop with live STOW products, image onError fallback, and unsafe URL sanitization', async () => {
    renderSection();

    expect(
      await screen.findByRole('heading', { level: 2, name: /moving across the shelves/i })
    ).toBeInTheDocument();

    // Only one LogoLoop band (boxed card track removed)
    expect(screen.getAllByRole('list')).toHaveLength(1);

    const productLink = await screen.findByRole('link', { name: /birch storage bin/i });
    expect(productLink).toHaveAttribute('href', '/products/prod-101');

    const [primaryList] = screen.getAllByRole('list');
    expect(within(primaryList).getByText('Birch Storage Bin')).toBeInTheDocument();
    expect(within(primaryList).getByText('$34.50')).toBeInTheDocument();
    expect(within(primaryList).getByText('Unsafe Script Tape')).toBeInTheDocument();

    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/birch-bin.jpg'
    );
    const pictureSource = imgs[0].closest('picture')?.querySelector('source');
    expect(pictureSource).toHaveAttribute(
      'srcset',
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_160,c_limit/birch-bin.jpg'
    );

    // Broken remote thumbnail falls back gracefully instead of showing broken img icon
    fireEvent.error(imgs[0]);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('falls back to clickable live categories or STOW modules cleanly', async () => {
    server.use(
      http.get('/api/products', () =>
        HttpResponse.json({
          data: [],
          pagination: { page: 1, pageSize: 12, totalItems: 0, totalPages: 1 },
        })
      )
    );

    renderSection();
    expect(await screen.findByRole('link', { name: 'Storage' })).toHaveAttribute(
      'href',
      '/products?category=cat-1'
    );
    expect(screen.getByRole('link', { name: 'Packaging' })).toHaveAttribute(
      'href',
      '/products?category=cat-2'
    );

    server.use(http.get('/api/categories', () => HttpResponse.json({ categories: [] })));
    renderSection();

    expect(await screen.findByRole('link', { name: 'Catalog' })).toHaveAttribute(
      'href',
      '/products'
    );
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
  });
});
