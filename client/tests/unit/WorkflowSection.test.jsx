import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { WorkflowSection } from '../../src/components/home/WorkflowSection.jsx';
import { AuthContext } from '../../src/context/AuthContext.jsx';

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="login-route">
      <span>{location.pathname}</span>
      <span data-testid="login-from">{location.state?.from || ''}</span>
    </div>
  );
}

function renderWorkflow(user = null, loading = false) {
  return render(
    <AuthContext.Provider value={{ user, loading }}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<WorkflowSection />} />
          <Route path="/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('WorkflowSection (unit)', () => {
  it('renders Customer Order Desk, Admin Console ledger, and signed-out actions', () => {
    renderWorkflow(null);

    expect(
      screen.getByRole('heading', { level: 2, name: /two desks, one shared ledger/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /customer desk/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /admin console/i })).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /create account/i })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /sign in as admin/i })).toHaveAttribute('href', '/login');
  });

  it('cycles through all five real order statuses with aria-live, arrow-key navigation, and focus retention', () => {
    renderWorkflow(null);

    const pendingBtn = screen.getByRole('button', { name: 'Pending', pressed: true });
    expect(pendingBtn).toBeInTheDocument();

    const detail = screen.getByTestId('order-stage-detail');
    expect(detail).toHaveAttribute('aria-live', 'polite');

    // Keyboard ArrowRight from Pending -> Processing
    pendingBtn.focus();
    fireEvent.keyDown(pendingBtn, { key: 'ArrowRight' });
    const processingBtn = screen.getByRole('button', { name: 'Processing', pressed: true });
    expect(document.activeElement).toBe(processingBtn);
    expect(detail).toHaveTextContent(/picked and packed/i);

    // Click Shipped and Cancelled
    const shippedBtn = screen.getByRole('button', { name: 'Shipped', pressed: false });
    shippedBtn.focus();
    fireEvent.click(shippedBtn);

    const activeShipped = screen.getByRole('button', { name: 'Shipped', pressed: true });
    expect(document.activeElement).toBe(activeShipped);
    expect(detail).toHaveTextContent(/dispatched/i);

    const cancelledBtn = screen.getByRole('button', { name: 'Cancelled', pressed: false });
    fireEvent.click(cancelledBtn);
    expect(detail).toHaveTextContent(/stock is returned/i);
  });

  it('prevents signed-out CTA flicker while loading and preserves /admin redirect state for admin login', () => {
    const { unmount } = renderWorkflow(null, true);

    expect(screen.queryByRole('link', { name: /create account/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /sign in as admin/i })).not.toBeInTheDocument();
    expect(screen.getAllByLabelText(/checking session/i).length).toBeGreaterThanOrEqual(1);

    unmount();

    renderWorkflow(null, false);
    fireEvent.click(screen.getByRole('link', { name: /sign in as admin/i }));
    expect(screen.getByTestId('login-route')).toBeInTheDocument();
    expect(screen.getByTestId('login-from')).toHaveTextContent('/admin');
  });

  it('adapts actions for signed-in customers and signed-in administrators', () => {
    const { unmount } = renderWorkflow({ id: 'u1', name: 'Sam', role: 'user' });

    expect(screen.getByRole('link', { name: /open dashboard/i })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: /view my orders/i })).toHaveAttribute('href', '/orders');
    expect(screen.queryByRole('link', { name: /open admin console/i })).not.toBeInTheDocument();
    expect(screen.getByText(/requires a staff account/i)).toBeInTheDocument();

    unmount();

    renderWorkflow({ id: 'a1', name: 'Admin', role: 'admin' });
    expect(screen.getByRole('link', { name: /open admin console/i })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('link', { name: /view storefront/i })).toHaveAttribute('href', '/products');
  });
});
