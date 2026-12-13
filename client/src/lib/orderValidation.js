export const SHIPPING_PHONE_PATTERN = /^[0-9+\-\s()]{5,30}$/;
export const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;
export const MAX_CART_LINES = 50;
export const MAX_ITEM_QUANTITY = 1000;

/** Validates queued cart line items against backend order constraints before submit. */
export function validateOrderItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return { isValid: false, error: 'Your cart has no items to place an order.' };
  }
  if (items.length > MAX_CART_LINES) {
    return {
      isValid: false,
      error: `Orders cannot exceed ${MAX_CART_LINES} distinct items. Remove extra lines to proceed.`,
    };
  }

  for (const item of items) {
    const id = String(item?.productId || '').trim();
    const qty = Number(item?.quantity);
    const stock = Number(item?.stock);

    if (!OBJECT_ID_PATTERN.test(id)) {
      return {
        isValid: false,
        error: 'Invalid product reference in cart. Please remove invalid rows and re-add from the catalog.',
      };
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_ITEM_QUANTITY) {
      return {
        isValid: false,
        error: `Item quantities must be whole numbers between 1 and ${MAX_ITEM_QUANTITY}.`,
      };
    }
    if (Number.isFinite(stock) && qty > stock) {
      return {
        isValid: false,
        error: `Requested quantity for ${item.name || 'an item'} exceeds current stock (${stock}).`,
      };
    }
  }

  return { isValid: true, error: '' };
}

/** Sanitizes and validates a shipping address against the server order schema. */
export function validateShippingAddress(raw = {}) {
  const clean = {
    fullName: String(raw.fullName || '').trim(),
    phone: String(raw.phone || '').trim(),
    street: String(raw.street || '').trim(),
    city: String(raw.city || '').trim(),
    postalCode: String(raw.postalCode || '').trim(),
    country: String(raw.country || '').trim(),
  };

  const errors = {};

  if (clean.fullName.length < 2 || clean.fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.';
  }
  if (!SHIPPING_PHONE_PATTERN.test(clean.phone)) {
    errors.phone = 'Phone must contain 5-30 valid phone characters.';
  }
  if (clean.street.length < 3 || clean.street.length > 200) {
    errors.street = 'Street address must be at least 3 characters.';
  }
  if (clean.city.length < 2 || clean.city.length > 80) {
    errors.city = 'City must be between 2 and 80 characters.';
  }
  if (clean.postalCode.length < 2 || clean.postalCode.length > 20) {
    errors.postalCode = 'Postal code must be between 2 and 20 characters.';
  }
  if (clean.country.length < 2 || clean.country.length > 80) {
    errors.country = 'Country must be between 2 and 80 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    clean,
  };
}

/** Generates a cryptographically strong Idempotency-Key for POST /api/orders retries. */
export function createIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure Web Crypto API is unavailable for idempotency generation');
}
