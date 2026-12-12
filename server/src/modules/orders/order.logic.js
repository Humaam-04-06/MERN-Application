import { AppError } from '../../middleware/errorHandler.js';

const ALLOWED_TRANSITIONS = {
  Pending: new Set(['Processing', 'Shipped', 'Delivered', 'Cancelled']),
  Processing: new Set(['Shipped', 'Delivered', 'Cancelled']),
  Shipped: new Set(['Delivered']),
  Delivered: new Set(),
  Cancelled: new Set(),
};

/**
 * Computes normalized order items and cents-rounded total strictly from DB product prices.
 */
export function calculateOrderPricing(entries) {
  let rawTotal = 0;
  const items = entries.map(({ product, quantity }) => {
    const unitPrice = Number(product.price);
    rawTotal += unitPrice * quantity;
    return {
      product: product._id,
      name: product.name,
      quantity,
      unitPrice,
    };
  });

  return {
    items,
    totalAmount: Math.round(rawTotal * 100) / 100,
  };
}

/**
 * Enforces valid order state machine transitions and blocks terminal state changes.
 */
export function assertValidStatusTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.has(nextStatus)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition order from ${currentStatus} to ${nextStatus}`
    );
  }
}
