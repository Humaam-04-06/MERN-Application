import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

export const productIdParamSchema = z.object({
  id: objectIdSchema,
});

export const productListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(12),
    search: z.string().trim().max(100).optional(),
    category: objectIdSchema.optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    inStock: z
      .preprocess(
        (v) => (v === undefined ? undefined : v === true || v === 'true'),
        z.boolean().optional()
      ),
    includeInactive: z
      .preprocess(
        (v) => (v === undefined ? undefined : v === true || v === 'true'),
        z.boolean().optional()
      ),
    sortBy: z.enum(['createdAt', 'price', 'name', 'stock', 'popular']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine(
    (q) =>
      q.minPrice === undefined ||
      q.maxPrice === undefined ||
      q.minPrice <= q.maxPrice,
    { message: 'minPrice cannot exceed maxPrice', path: ['minPrice'] }
  );

export const createProductSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().min(2).max(2000),
    price: z.coerce.number().finite().min(0),
    stock: z.coerce.number().int().min(0),
    category: objectIdSchema,
    isActive: z
      .preprocess(
        (v) => (v === undefined ? true : v === true || v === 'true'),
        z.boolean()
      )
      .default(true),
  })
  .strict();

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().min(2).max(2000).optional(),
    price: z.coerce.number().finite().min(0).optional(),
    stock: z.coerce.number().int().min(0).optional(),
    category: objectIdSchema.optional(),
    isActive: z
      .preprocess(
        (v) => (v === undefined ? undefined : v === true || v === 'true'),
        z.boolean().optional()
      ),
  })
  .strict();
