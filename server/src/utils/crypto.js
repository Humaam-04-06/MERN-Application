import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;
const MAX_BCRYPT_BYTES = 72;

function deriveAesKey(secret) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('Encryption key must be at least 32 characters');
  }
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export async function hashPassword(plainPassword) {
  if (
    typeof plainPassword !== 'string' ||
    Buffer.byteLength(plainPassword, 'utf8') > MAX_BCRYPT_BYTES
  ) {
    throw new Error(`Password cannot exceed ${MAX_BCRYPT_BYTES} bytes`);
  }
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (
    typeof plainPassword !== 'string' ||
    !plainPassword ||
    !passwordHash ||
    Buffer.byteLength(plainPassword, 'utf8') > MAX_BCRYPT_BYTES
  ) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function signHmacPayload(payload, secret) {
  return crypto.createHmac('sha256', secret).update(String(payload)).digest('hex');
}

export function verifyHmacSignature(payload, signature, secret) {
  if (typeof signature !== 'string' || !signature || !secret) return false;
  const expected = signHmacPayload(payload, secret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function generateNumericOtp(digits = 6) {
  const max = 10 ** digits;
  return crypto.randomInt(0, max).toString().padStart(digits, '0');
}

/**
 * Encrypts sensitive secrets (e.g. TOTP seed) at rest using AES-256-GCM.
 */
export function encryptSecret(plaintext, secretKey) {
  if (typeof plaintext !== 'string' || !plaintext) {
    throw new Error('Plaintext secret is required');
  }
  const key = deriveAesKey(secretKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts and authenticates an AES-256-GCM encrypted secret.
 */
export function decryptSecret(payload, secretKey) {
  if (typeof payload !== 'string') {
    throw new Error('Encrypted payload must be a string');
  }
  const parts = payload.split(':');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Malformed encrypted payload');
  }

  const key = deriveAesKey(secretKey);
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const ciphertext = Buffer.from(parts[2], 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
