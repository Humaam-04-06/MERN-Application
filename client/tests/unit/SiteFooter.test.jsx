import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from '../../src/components/layout/SiteFooter.jsx';

describe('SiteFooter (unit)', () => {
  it('renders structured STOW route navigation across storefront, orders, and operations', () => {
    render(
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>
    );

    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByText('STOW Inventory')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'All Products' })).toHaveAttribute('href', '/products');
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute(
      'href',
      '/products?view=categories'
    );
    expect(screen.getByRole('link', { name: 'Shopping Cart' })).toHaveAttribute('href', '/cart');
    expect(screen.getByRole('link', { name: 'Order History' })).toHaveAttribute('href', '/orders');
    expect(screen.getByRole('link', { name: 'User Account' })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('link', { name: 'Admin Panel' })).toHaveAttribute('href', '/admin');
  });
});
