import { z } from 'zod';

const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
    'Password cannot exceed 72 bytes'
  )
  .refine((val) => /[A-Z]/.test(val), 'Password must include an uppercase letter')
  .refine((val) => /[a-z]/.test(val), 'Password must include a lowercase letter')
  .refine((val) => /\d/.test(val), 'Password must include a number');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().toLowerCase(),
    password: passwordField,
    phone: z.string().trim().max(30).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z
      .string()
      .min(1)
      .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= 72,
        'Password cannot exceed 72 bytes'
      ),
  })
  .strict();

export const verifyEmailQuerySchema = z.object({
  token: z.string().trim().min(32).max(256),
});

export const emailOnlySchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
  })
  .strict();

export const otpCodeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32).max(256),
    password: passwordField,
  })
  .strict();
