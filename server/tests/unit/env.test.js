import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

const validBaseEnv = {
  NODE_ENV: 'test',
  PORT: '5000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/smart_inventory',
  CLIENT_URL: 'http://localhost:5173',
  JWT_SECRET: 'a-very-strong-jwt-secret-at-least-32-chars',
  JWT_EXPIRES_IN: '1d',
  CSRF_SECRET: 'a-separate-strong-csrf-secret-32-chars!',
  MFA_ENCRYPTION_KEY: 'a-separate-mfa-encryption-key-32-chars!!',
};

describe('parseEnv (unit)', () => {
  it('parses valid environment configuration and splits CLIENT_URL allowlist', () => {
    const config = parseEnv({
      ...validBaseEnv,
      CLIENT_URL: 'http://localhost:5173, https://app.example.com',
    });

    expect(config.PORT).toBe(5000);
    expect(config.CLIENT_ORIGINS).toEqual([
      'http://localhost:5173',
      'https://app.example.com',
    ]);
    expect(config.JWT_SECRET).toBe(validBaseEnv.JWT_SECRET);
  });

  it('throws when JWT_SECRET is missing or shorter than 32 characters', () => {
    expect(() => parseEnv({ ...validBaseEnv, JWT_SECRET: 'short' })).toThrow();
    const { JWT_SECRET: _removed, ...withoutJwt } = validBaseEnv;
    expect(() => parseEnv(withoutJwt)).toThrow();
  });

  it('throws when CSRF_SECRET matches JWT_SECRET or is too short', () => {
    expect(() =>
      parseEnv({ ...validBaseEnv, CSRF_SECRET: validBaseEnv.JWT_SECRET })
    ).toThrow();
    expect(() => parseEnv({ ...validBaseEnv, CSRF_SECRET: 'tiny' })).toThrow();
  });

  it('rejects wildcard (*) in CLIENT_URL', () => {
    expect(() => parseEnv({ ...validBaseEnv, CLIENT_URL: '*' })).toThrow();
  });

  it('defaults TRUST_PROXY to 0 and rejects negative values', () => {
    const config = parseEnv(validBaseEnv);
    expect(config.TRUST_PROXY).toBe(0);
    expect(() => parseEnv({ ...validBaseEnv, TRUST_PROXY: '-1' })).toThrow();
  });

  it('rejects weak or duplicated MFA_ENCRYPTION_KEY', () => {
    expect(() =>
      parseEnv({ ...validBaseEnv, MFA_ENCRYPTION_KEY: 'short' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...validBaseEnv, MFA_ENCRYPTION_KEY: validBaseEnv.JWT_SECRET })
    ).toThrow();
  });
});
