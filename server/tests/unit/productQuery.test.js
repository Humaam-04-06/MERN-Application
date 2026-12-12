import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  buildProductFilter,
  escapeRegex,
} from '../../src/modules/products/product.query.js';
import { productListQuerySchema } from '../../src/modules/products/product.schema.js';

describe('product query & ReDoS protection (unit)', () => {
  it('escapes regex metacharacters to prevent ReDoS attacks', () => {
    const evil = '^(a+)+$ [test].*';
    const escaped = escapeRegex(evil);
    expect(escaped).toBe('\\^\\(a\\+\\)\\+\\$ \\[test\\]\\.\\*');
    expect(() => new RegExp(escaped, 'i')).not.toThrow();
  });

  it('builds safe Mongoose filter with category, price bounds, inStock, and active defaults', () => {
    const catId = new mongoose.Types.ObjectId().toString();
    const filter = buildProductFilter({
      search: 'Pro (2026)',
      category: catId,
      minPrice: 10,
      maxPrice: 200,
      inStock: true,
    });

    expect(filter.isActive).toBe(true);
    expect(String(filter.category)).toBe(catId);
    expect(filter.name).toBeDefined();
    expect(filter.price).toBeDefined();
    expect(filter.stock).toBeDefined();
  });

  it('allows includeInactive only when explicitly requested by admin', () => {
    const adminFilter = buildProductFilter({ includeInactive: true }, { isAdmin: true });
    expect(adminFilter.isActive).toBeUndefined();

    const userFilter = buildProductFilter({ includeInactive: true }, { isAdmin: false });
    expect(userFilter.isActive).toBe(true);
  });

  it('rejects uncapped page values and inverted price ranges in productListQuerySchema', () => {
    expect(productListQuerySchema.safeParse({ page: 1001 }).success).toBe(false);
    expect(
      productListQuerySchema.safeParse({ minPrice: 200, maxPrice: 50 }).success
    ).toBe(false);
    expect(
      productListQuerySchema.safeParse({ page: 2, minPrice: 10, maxPrice: 100 }).success
    ).toBe(true);
  });
});
