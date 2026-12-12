import mongoose from 'mongoose';
import { z } from 'zod';
import { ORDER_STATUSES } from '../../models/Order.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

export const orderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
  search: z.string().trim().max(60).optional(),
});

export const createOrderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: objectIdSchema,
            quantity: z.coerce.number().int().min(1).max(1000),
          })
          .strict()
      )
      .min(1, 'Order must contain at least one item')
      .max(50, 'Order cannot contain more than 50 line items'),
    shippingAddress: z
      .object({
        fullName: z.string().trim().min(2).max(100),
        phone: z
          .string()
          .trim()
          .regex(
            /^[0-9+\-\s()]{5,30}$/,
            'Phone must contain 5-30 valid phone characters'
          ),
        street: z.string().trim().min(3).max(200),
        city: z.string().trim().min(2).max(80),
        postalCode: z.string().trim().min(2).max(20),
        country: z.string().trim().min(2).max(80),
      })
      .strict(),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    note: z.string().trim().max(200).optional().default(''),
  })
  .strict();
