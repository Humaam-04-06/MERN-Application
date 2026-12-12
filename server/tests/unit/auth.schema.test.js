import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../../src/modules/auth/auth.schema.js';

describe('auth Zod schemas (unit)', () => {
  it('rejects mass-assignment fields like role or isVerified during registration', () => {
    const parsed = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'StrongPassword1',
      role: 'admin',
      isVerified: true,
    });
    expect(parsed.success).toBe(false);
  });

  it('enforces password complexity and 72-byte upper limit', () => {
    const weak = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password',
    });
    expect(weak.success).toBe(false);

    const tooLong = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: `Aa1${'x'.repeat(70)}`,
    });
    expect(tooLong.success).toBe(false);

    const valid = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'StrongPassword1',
    });
    expect(valid.success).toBe(true);
  });

  it('validates login and resetPassword inputs cleanly', () => {
    expect(
      loginSchema.safeParse({ email: 'a@b.com', password: 'StrongPassword1' })
        .success
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        password: 'NewStrongPassword1',
      }).success
    ).toBe(true);
  });
});
