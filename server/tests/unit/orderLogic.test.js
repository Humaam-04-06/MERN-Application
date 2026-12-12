import { describe, expect, it } from 'vitest';
import {
  assertValidStatusTransition,
  calculateOrderPricing,
} from '../../src/modules/orders/order.logic.js';

describe('order domain logic (unit)', () => {
  it('computes line items and cents-rounded totalAmount strictly from DB product records', () => {
    const priced = calculateOrderPricing([
      {
        product: { _id: 'p1', name: 'Keyboard', price: 19.99 },
        quantity: 2,
      },
      {
        product: { _id: 'p2', name: 'Mousepad', price: 10.05 },
        quantity: 3,
      },
    ]);

    expect(priced.totalAmount).toBe(70.13);
    expect(priced.items).toEqual([
      { product: 'p1', name: 'Keyboard', quantity: 2, unitPrice: 19.99 },
      { product: 'p2', name: 'Mousepad', quantity: 3, unitPrice: 10.05 },
    ]);
  });

  it('enforces valid order status transitions and blocks terminal/backward transitions', () => {
    expect(() => assertValidStatusTransition('Pending', 'Processing')).not.toThrow();
    expect(() => assertValidStatusTransition('Processing', 'Shipped')).not.toThrow();
    expect(() => assertValidStatusTransition('Shipped', 'Delivered')).not.toThrow();
    expect(() => assertValidStatusTransition('Pending', 'Cancelled')).not.toThrow();

    expect(() => assertValidStatusTransition('Delivered', 'Cancelled')).toThrow();
    expect(() => assertValidStatusTransition('Shipped', 'Cancelled')).toThrow();
    expect(() => assertValidStatusTransition('Cancelled', 'Pending')).toThrow();
    expect(() => assertValidStatusTransition('Shipped', 'Pending')).toThrow();
    expect(() => assertValidStatusTransition('Pending', 'Pending')).toThrow();
  });
});
