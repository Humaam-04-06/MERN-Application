import { z } from 'zod';

const strongPasswordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
    'Password cannot exceed 72 bytes'
  )
  .refine((val) => /[A-Z]/.test(val), 'Password must include an uppercase letter')
  .refine((val) => /[a-z]/.test(val), 'Password must include a lowercase letter')
  .refine((val) => /\d/.test(val), 'Password must include a number');

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => val === '' || /^[0-9+\-\s()]{5,30}$/.test(val),
        'Phone must be empty or 5-30 valid phone characters'
      )
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.name !== undefined || data.phone !== undefined,
    'Provide at least one profile field to update'
  );

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1)
      .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= 72,
        'Password cannot exceed 72 bytes'
      ),
    newPassword: strongPasswordField,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must differ from current password',
    path: ['newPassword'],
  });

export const updateMfaSchema = z
  .object({
    mfaEnabled: z.boolean(),
    mfaMethod: z.enum(['none', 'email', 'totp']),
    currentPassword: z
      .string()
      .min(1)
      .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= 72,
        'Password cannot exceed 72 bytes'
      ),
  })
  .strict()
  .refine(
    (data) =>
      (data.mfaEnabled && data.mfaMethod !== 'none') ||
      (!data.mfaEnabled && data.mfaMethod === 'none'),
    { message: 'mfaMethod must match mfaEnabled state', path: ['mfaMethod'] }
  );

export const avatarChoiceSchema = z
  .object({
    choice: z.enum(['provider', 'skip']),
  })
  .strict();
