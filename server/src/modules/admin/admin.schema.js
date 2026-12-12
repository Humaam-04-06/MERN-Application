import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

export const adminUserIdParamSchema = z.object({
  id: objectIdSchema,
});

export const adminUserListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(80).optional(),
  role: z.enum(['user', 'admin']).optional(),
  isActive: z
    .preprocess(
      (v) => (v === undefined ? undefined : v === true || v === 'true'),
      z.boolean().optional()
    ),
});

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();
