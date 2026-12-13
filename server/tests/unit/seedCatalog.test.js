import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Category, slugifyCategory } from '../../src/models/Category.js';
import { Product } from '../../src/models/Product.js';
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  buildCatalogSeedOperations,
} from '../../src/scripts/seedCatalog.data.js';

describe('seedCatalog sample dataset & validation (unit)', () => {
  it('defines valid unique STOW categories and at least 6 valid products including stock/out-of-stock cases', async () => {
    expect(SEED_CATEGORIES.length).toBeGreaterThanOrEqual(4);
    expect(SEED_PRODUCTS.length).toBeGreaterThanOrEqual(6);

    const categoryBySlug = new Map();
    for (const cat of SEED_CATEGORIES) {
      const slug = slugifyCategory(cat.name);
      expect(slug).toBeTruthy();
      expect(categoryBySlug.has(slug)).toBe(false);

      const doc = new Category({
        name: cat.name,
        slug,
        description: cat.description,
      });
      await expect(doc.validate()).resolves.toBeUndefined();
      categoryBySlug.set(slug, new mongoose.Types.ObjectId());
    }

    let hasOutOfStock = false;
    let hasInStock = false;

    for (const prod of SEED_PRODUCTS) {
      const catId = categoryBySlug.get(prod.categorySlug);
      expect(catId).toBeDefined();
      if (prod.stock === 0) hasOutOfStock = true;
      if (prod.stock > 0) hasInStock = true;

      const productDoc = new Product({
        name: prod.name,
        description: prod.description,
        price: prod.price,
        stock: prod.stock,
        category: catId,
        imageUrl: prod.imageUrl,
        isActive: prod.isActive,
      });
      await expect(productDoc.validate()).resolves.toBeUndefined();
    }

    expect(hasOutOfStock).toBe(true);
    expect(hasInStock).toBe(true);
  });

  it('builds idempotent upsert payloads keyed by category slug and product name', () => {
    const idMap = new Map(
      SEED_CATEGORIES.map((c) => [slugifyCategory(c.name), new mongoose.Types.ObjectId()])
    );
    const ops = buildCatalogSeedOperations(idMap);
    expect(ops).toHaveLength(SEED_PRODUCTS.length);
    for (const op of ops) {
      expect(op.filter).toEqual({ name: op.doc.name });
      expect(op.doc.category).toBeInstanceOf(mongoose.Types.ObjectId);
    }
  });
});
