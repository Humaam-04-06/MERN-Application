import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGODB_URI: z
      .string()
      .trim()
      .min(1, 'MONGODB_URI is required')
      .refine(
        (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
        'MONGODB_URI must start with mongodb:// or mongodb+srv://'
      ),
    CLIENT_URL: z
      .string()
      .trim()
      .min(1, 'CLIENT_URL is required')
      .refine((val) => !val.includes('*'), 'CLIENT_URL must not contain wildcard (*)'),
    JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET must be at least 32 characters long'),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),
    CSRF_SECRET: z
      .string()
      .min(32, 'CSRF_SECRET must be at least 32 characters long'),
    MFA_ENCRYPTION_KEY: z
      .string()
      .min(32, 'MFA_ENCRYPTION_KEY must be at least 32 characters long'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    SMTP_HOST: z.string().trim().min(1).default('127.0.0.1'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    SMTP_SECURE: z
      .preprocess((val) => val === true || val === 'true', z.boolean())
      .default(false),
    SMTP_USER: z.string().trim().default(''),
    SMTP_PASS: z.string().default(''),
    EMAIL_FROM: z
      .string()
      .trim()
      .min(1)
      .default('"Smart Inventory" <noreply@smartinventory.local>'),
    CLOUDINARY_CLOUD_NAME: z.string().trim().default(''),
    CLOUDINARY_API_KEY: z.string().trim().default(''),
    CLOUDINARY_API_SECRET: z.string().default(''),
    GOOGLE_CLIENT_ID: z.string().trim().default(''),
    GOOGLE_CLIENT_SECRET: z.string().trim().default(''),
    GITHUB_CLIENT_ID: z.string().trim().default(''),
    GITHUB_CLIENT_SECRET: z.string().trim().default(''),
    OAUTH_CALLBACK_BASE_URL: z.string().trim().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.CSRF_SECRET === data.JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['CSRF_SECRET'],
        message: 'CSRF_SECRET must be distinct from JWT_SECRET',
      });
    }
    if (
      data.MFA_ENCRYPTION_KEY === data.JWT_SECRET ||
      data.MFA_ENCRYPTION_KEY === data.CSRF_SECRET
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['MFA_ENCRYPTION_KEY'],
        message: 'MFA_ENCRYPTION_KEY must be distinct from JWT_SECRET and CSRF_SECRET',
      });
    }
    if (Boolean(data.SMTP_USER) !== Boolean(data.SMTP_PASS)) {
      ctx.addIssue({
        code: 'custom',
        path: [data.SMTP_USER ? 'SMTP_PASS' : 'SMTP_USER'],
        message: 'SMTP_USER and SMTP_PASS must both be provided together',
      });
    }
    if (Boolean(data.GOOGLE_CLIENT_ID) !== Boolean(data.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: [data.GOOGLE_CLIENT_ID ? 'GOOGLE_CLIENT_SECRET' : 'GOOGLE_CLIENT_ID'],
        message: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be provided together',
      });
    }
    if (Boolean(data.GITHUB_CLIENT_ID) !== Boolean(data.GITHUB_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: [data.GITHUB_CLIENT_ID ? 'GITHUB_CLIENT_SECRET' : 'GITHUB_CLIENT_ID'],
        message: 'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must both be provided together',
      });
    }
    if (data.OAUTH_CALLBACK_BASE_URL) {
      try {
        const parsed = new URL(data.OAUTH_CALLBACK_BASE_URL);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['OAUTH_CALLBACK_BASE_URL'],
          message: 'OAUTH_CALLBACK_BASE_URL must be a valid http(s) origin URL',
        });
      }
    }

    const origins = data.CLIENT_URL.split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (origins.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL must contain at least one valid origin',
      });
      return;
    }

    for (const origin of origins) {
      try {
        const parsed = new URL(origin);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['CLIENT_URL'],
          message: `Invalid origin URL in CLIENT_URL: ${origin}`,
        });
      }
    }
  });

/**
 * Validates raw environment variables at startup and returns a normalized config object.
 */
export function parseEnv(rawEnv = process.env) {
  const isVercel = rawEnv.VERCEL === '1' || rawEnv.VERCEL === 'true';
  const normalizedInput = { ...rawEnv };

  if (isVercel && normalizedInput.TRUST_PROXY === undefined) {
    normalizedInput.TRUST_PROXY = '1';
  }

  if (isVercel && !String(normalizedInput.CLIENT_URL || '').trim()) {
    const derivedHosts = [
      normalizedInput.VERCEL_PROJECT_PRODUCTION_URL,
      normalizedInput.VERCEL_URL,
    ]
      .map((host) =>
        String(host || '')
          .trim()
          .replace(/^https?:\/\//i, '')
          .replace(/\/+$/, '')
      )
      .filter((host) => host && !host.includes('*'));

    if (derivedHosts.length > 0) {
      normalizedInput.CLIENT_URL = Array.from(
        new Set(derivedHosts.map((host) => `https://${host}`))
      ).join(',');
    }
  }

  const result = envSchema.safeParse(normalizedInput);
  if (!result.success) {
    const messages = result.error.issues.map(
      (issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`
    );
    throw new Error(`Invalid environment configuration:\n- ${messages.join('\n- ')}`);
  }

  const CLIENT_ORIGINS = result.data.CLIENT_URL.split(',')
    .map((s) => new URL(s.trim()).origin)
    .filter(Boolean);

  const normalizedOAuthBase = result.data.OAUTH_CALLBACK_BASE_URL
    ? new URL(result.data.OAUTH_CALLBACK_BASE_URL).origin
    : '';

  return {
    ...result.data,
    OAUTH_CALLBACK_BASE_URL: normalizedOAuthBase,
    CLIENT_ORIGINS,
  };
}
