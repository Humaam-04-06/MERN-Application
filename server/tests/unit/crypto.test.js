import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  generateNumericOtp,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signHmacPayload,
  verifyHmacSignature,
  verifyPassword,
} from '../../src/utils/crypto.js';

describe('crypto security helpers (unit)', () => {
  it('hashes passwords with bcrypt cost >= 12 and verifies correctly', async () => {
    const hash = await hashPassword('StrongPass!2026');

    expect(hash).toMatch(/^\$2[aby]\$(1[2-9]|[2-9]\d)\$/);
    await expect(verifyPassword('StrongPass!2026', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPass!2026', hash)).resolves.toBe(false);
  });

  it('generates opaque tokens and deterministic SHA-256 hex digests', () => {
    const tokenA = generateOpaqueToken();
    const tokenB = generateOpaqueToken();

    expect(tokenA).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    const digest1 = hashToken(tokenA);
    const digest2 = hashToken(tokenA);
    expect(digest1).toMatch(/^[0-9a-f]{64}$/);
    expect(digest1).toBe(digest2);
    expect(digest1).not.toBe(tokenA);
  });

  it('signs and verifies webhook/action HMAC-SHA256 signatures timing-safely', () => {
    const secret = 'webhook-hmac-secret-minimum-32-chars!!';
    const payload = JSON.stringify({ event: 'order.paid', orderId: 'ord_123' });

    const sig = signHmacPayload(payload, secret);
    expect(verifyHmacSignature(payload, sig, secret)).toBe(true);
    expect(verifyHmacSignature(`${payload} `, sig, secret)).toBe(false);
    expect(verifyHmacSignature(payload, '0'.repeat(64), secret)).toBe(false);
    expect(verifyHmacSignature(payload, 'short', secret)).toBe(false);
    expect(verifyHmacSignature(payload, sig, 'wrong-secret-minimum-32-chars!!!!!')).toBe(
      false
    );
  });

  it('generates cryptographically random 6-digit numeric OTPs', () => {
    for (let i = 0; i < 20; i += 1) {
      const otp = generateNumericOtp(6);
      expect(otp).toMatch(/^\d{6}$/);
    }
  });

  it('rejects passwords exceeding 72 UTF-8 bytes to prevent bcrypt truncation and DoS', async () => {
    const oversized = 'a'.repeat(73);
    await expect(hashPassword(oversized)).rejects.toThrow(/72/);
    const validHash = await hashPassword('ValidPass!2026');
    await expect(verifyPassword(oversized, validHash)).resolves.toBe(false);
  });

  it('encrypts and decrypts MFA TOTP secrets with AES-256-GCM and rejects tampering', () => {
    const key = 'mfa-encryption-key-at-least-32-chars!!';
    const secret = 'JBSWY3DPEHPK3PXP';

    const encrypted = encryptSecret(secret, key);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, key)).toBe(secret);

    const tampered = `${encrypted.slice(0, -2)}00`;
    expect(() => decryptSecret(tampered, key)).toThrow();
  });
});
