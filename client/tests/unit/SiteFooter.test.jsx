import fs from 'node:fs/promises';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SiteFooter } from '../../src/components/layout/SiteFooter.jsx';
import { computeWordMetrics } from '../../src/components/layout/depotThreeScene.js';
import { AuthContext } from '../../src/context/AuthContext.jsx';

function renderFooter(user = null) {
  return render(
    <AuthContext.Provider value={{ user, loading: false }}>
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('SiteFooter interactive 3D depot (unit)', () => {
  it('renders STOW DEPOT backdrop wordmark, instructions pill, 7 interactive container triggers, and footer nav links', () => {
    renderFooter(null);

    expect(screen.getByRole('contentinfo', { name: 'Site footer' })).toBeInTheDocument();
    const depotWord = screen.getByLabelText('STOW DEPOT');
    expect(depotWord).toBeInTheDocument();
    expect(depotWord.tagName).toBe('DIV');
    expect(depotWord).toHaveClass('shuffle-parent', 'depot-word-text');
    expect(depotWord).toHaveStyle({ textAlign: 'center' });
    expect(depotWord.closest('.depot-word')).not.toBeNull();
    expect(screen.getByText(/pick a container/i)).toBeInTheDocument();
    expect(screen.getByText(/stow depot · 7 containers/i)).toBeInTheDocument();

    const triggers = screen.getAllByRole('button', { name: /open .* container/i });
    expect(triggers).toHaveLength(7);

    expect(screen.getByRole('navigation', { name: 'Footer navigation' })).toBeInTheDocument();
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

  it('opens an interactive container card on selection and closes on close button or Escape', () => {
    renderFooter(null);

    expect(screen.queryByTestId('depot-open-card')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open all stock container/i }));

    const card = screen.getByTestId('depot-open-card');
    expect(card).toBeInTheDocument();
    expect(card).toHaveTextContent(/02 \/ storefront/i);
    expect(card).toHaveTextContent(/live inventory/i);
    expect(screen.getByRole('link', { name: /open all products/i })).toHaveAttribute(
      'href',
      '/products'
    );

    fireEvent.click(screen.getByRole('button', { name: /open admin panel container/i }));
    expect(screen.getByTestId('depot-open-card')).toHaveTextContent(/07 \/ staff/i);
    expect(screen.getByRole('link', { name: /staff sign in/i })).toHaveAttribute('href', '/login');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('depot-open-card')).not.toBeInTheDocument();
  });

  it('adapts ADMIN HUB card for customer vs admin roles and computes exact word baseline metrics', () => {
    const { unmount } = renderFooter({ id: 'u1', name: 'Alex', role: 'user' });
    fireEvent.click(screen.getByRole('button', { name: /open admin panel container/i }));
    const customerCard = screen.getByTestId('depot-open-card');
    expect(customerCard).toHaveTextContent(/staff account required/i);
    expect(customerCard.querySelector('a[href="/admin"]')).toBeNull();
    expect(customerCard.querySelector('a[href="/dashboard"]')).not.toBeNull();

    unmount();

    renderFooter({ id: 'a1', name: 'Boss', role: 'admin' });
    fireEvent.click(screen.getByRole('button', { name: /open admin panel container/i }));
    const adminCard = screen.getByTestId('depot-open-card');
    expect(adminCard.querySelector('a[href="/admin"]')).not.toBeNull();

    const metrics = computeWordMetrics(1440, 35, {
      font: '',
      measureText: () => ({
        width: 1120,
        fontBoundingBoxAscent: 170,
        fontBoundingBoxDescent: 40,
        actualBoundingBoxAscent: 148,
      }),
    });
    expect(metrics.fs).toBeGreaterThan(200);
    expect(metrics.wordX).toBe(0);
    expect(metrics.wordBottom).toBeLessThan(35);
    expect(metrics.capsHeight).toBeGreaterThan(100);

    // Narrow 320px screen drops cleanly below 46px instead of overflowing
    const narrowMetrics = computeWordMetrics(320, 34, {
      font: '',
      measureText: () => ({
        width: 1650,
        fontBoundingBoxAscent: 170,
        fontBoundingBoxDescent: 40,
        actualBoundingBoxAscent: 148,
      }),
    });
    expect(narrowMetrics.fs).toBeLessThan(46);
    expect(narrowMetrics.fs).toBeGreaterThanOrEqual(28);
  });

  it('scrolls to top cleanly when footer navigation links are clicked', () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    renderFooter(null);

    fireEvent.click(screen.getByRole('link', { name: 'Categories' }));
    expect(scrollSpy).toHaveBeenCalled();
    scrollSpy.mockRestore();
  });

  it('hides scrollbars cleanly on open .depot-card panels in DepotFooter.css', async () => {
    const css = await fs.readFile(
      path.join(process.cwd(), 'src/components/layout/DepotFooter.css'),
      'utf8'
    );
    expect(css).toMatch(/\.depot-card\s*\{[\s\S]*scrollbar-width:\s*none;/);
    expect(css).toMatch(/\.depot-card\s*\{[\s\S]*-ms-overflow-style:\s*none;/);
    expect(css).toMatch(/\.depot-card::-webkit-scrollbar\s*\{[\s\S]*display:\s*none;/);
  });
});
