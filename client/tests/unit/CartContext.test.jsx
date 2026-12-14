import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CartProvider, useCart } from '../../src/context/CartContext.jsx';

const wrapper = ({ children }) => <CartProvider>{children}</CartProvider>;

describe('CartContext (unit)', () => {
  it('adds items, merges duplicates capped at available stock, and computes subtotal', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(
        { _id: 'p1', name: 'Mechanical Keyboard', price: 49.99, stock: 3, imageUrl: '' },
        2
      );
    });
    expect(result.current.totalItems).toBe(2);
    expect(result.current.subtotal).toBe(99.98);

    // Adding 5 more caps cleanly at stock = 3 and reports capped status
    let res;
    act(() => {
      res = result.current.addItem(
        { _id: 'p1', name: 'Mechanical Keyboard', price: 49.99, stock: 3, imageUrl: '' },
        5
      );
    });
    expect(res).toEqual({ added: true, quantity: 3, capped: true });
    expect(result.current.items[0].quantity).toBe(3);
    expect(result.current.totalItems).toBe(3);
    expect(result.current.subtotal).toBe(149.97);

    // Rejects invalid/negative pricing cleanly
    act(() => {
      res = result.current.addItem(
        { _id: 'p-bad', name: 'Bad Item', price: -5, stock: 3, imageUrl: '' },
        1
      );
    });
    expect(res).toEqual({ added: false, quantity: 0, capped: false });
    expect(result.current.items).toHaveLength(1);
  });

  it('updates quantities, removes items at 0, and clears cart', () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    act(() => {
      result.current.addItem(
        { _id: 'p2', name: 'USB-C Dock', price: 30, stock: 10, imageUrl: '' },
        2
      );
    });

    act(() => {
      result.current.updateQuantity('p2', 0);
    });
    expect(result.current.items).toHaveLength(0);

    act(() => {
      result.current.addItem(
        { _id: 'p2', name: 'USB-C Dock', price: 30, stock: 10, imageUrl: '' },
        4
      );
      result.current.clearCart();
    });
    expect(result.current.items).toHaveLength(0);
    expect(result.current.subtotal).toBe(0);
  });

  it('persists safe cart lines across remounts, enforces max 1000 units per SKU, and reconciles live stock/price', () => {
    const first = renderHook(() => useCart(), { wrapper });

    let overflowRes;
    act(() => {
      overflowRes = first.result.current.addItem(
        { _id: '65f2b0000000000000000301', name: 'Bulk Envelope Box', price: 20, stock: 2500 },
        1200
      );
    });
    expect(overflowRes).toEqual({ added: true, quantity: 1000, capped: true });
    first.unmount();

    const remounted = renderHook(() => useCart(), { wrapper });
    expect(remounted.result.current.items).toHaveLength(1);
    expect(remounted.result.current.items[0].quantity).toBe(1000);

    let reconciliation;
    act(() => {
      reconciliation = remounted.result.current.reconcileProducts([
        {
          _id: '65f2b0000000000000000301',
          name: 'Bulk Envelope Box',
          price: 22.5,
          stock: 4,
          isActive: true,
        },
      ]);
    });

    expect(reconciliation.changed).toBe(true);
    expect(remounted.result.current.items[0].price).toBe(22.5);
    expect(remounted.result.current.items[0].stock).toBe(4);
    expect(remounted.result.current.items[0].quantity).toBe(4);

    let removedRec;
    act(() => {
      removedRec = remounted.result.current.reconcileProducts([], ['65f2b0000000000000000301']);
    });
    expect(removedRec.changed).toBe(true);
    expect(removedRec.removedNames).toEqual(['Bulk Envelope Box']);
    expect(remounted.result.current.items).toHaveLength(0);
  });
});
