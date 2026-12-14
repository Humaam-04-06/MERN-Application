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

  it('requires OAuth client ID and secret pairs together and validates OAUTH_CALLBACK_BASE_URL', () => {
    expect(() =>
      parseEnv({ ...validBaseEnv, GOOGLE_CLIENT_ID: 'only-id' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...validBaseEnv, GITHUB_CLIENT_SECRET: 'only-secret' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...validBaseEnv, OAUTH_CALLBACK_BASE_URL: 'not-a-url' })
    ).toThrow();

    const parsed = parseEnv({
      ...validBaseEnv,
      GOOGLE_CLIENT_ID: 'gid',
      GOOGLE_CLIENT_SECRET: 'gsec',
      OAUTH_CALLBACK_BASE_URL: 'https://stow.example.com/',
    });
    expect(parsed.OAUTH_CALLBACK_BASE_URL).toBe('https://stow.example.com');
  });

  it('parses optional SMTP settings with safe defaults and boolean SMTP_SECURE', () => {
    const config = parseEnv({
      ...validBaseEnv,
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'mailer@example.com',
      SMTP_PASS: 'app-password',
      EMAIL_FROM: 'Inventory <noreply@example.com>',
    });

    expect(config.SMTP_HOST).toBe('smtp.example.com');
    expect(config.SMTP_PORT).toBe(465);
    expect(config.SMTP_SECURE).toBe(true);
    expect(config.EMAIL_FROM).toBe('Inventory <noreply@example.com>');

    const defaults = parseEnv(validBaseEnv);
    expect(defaults.SMTP_PORT).toBe(1025);
    expect(defaults.SMTP_SECURE).toBe(false);
  });

  it('rejects partial SMTP_USER / SMTP_PASS configuration', () => {
    expect(() =>
      parseEnv({ ...validBaseEnv, SMTP_USER: 'only-user' })
    ).toThrow(/SMTP_PASS/i);
    expect(() =>
      parseEnv({ ...validBaseEnv, SMTP_PASS: 'only-pass' })
    ).toThrow(/SMTP_USER/i);
  });

  it('defaults TRUST_PROXY to 1 under VERCEL unless explicitly overridden', () => {
    const vercelDefault = parseEnv({ ...validBaseEnv, VERCEL: '1' });
    expect(vercelDefault.TRUST_PROXY).toBe(1);

    const vercelExplicit = parseEnv({
      ...validBaseEnv,
      VERCEL: '1',
      TRUST_PROXY: '0',
    });
    expect(vercelExplicit.TRUST_PROXY).toBe(0);
  });

  it('derives CLIENT_ORIGINS from VERCEL host variables when CLIENT_URL is omitted under VERCEL=1', () => {
    const { CLIENT_URL: _omitted, ...envWithoutClientUrl } = validBaseEnv;
    const config = parseEnv({
      ...envWithoutClientUrl,
      VERCEL: '1',
      VERCEL_PROJECT_PRODUCTION_URL: 'stow-inventory.vercel.app',
      VERCEL_URL: 'stow-inventory-preview.vercel.app',
    });

    expect(config.CLIENT_ORIGINS).toEqual([
      'https://stow-inventory.vercel.app',
      'https://stow-inventory-preview.vercel.app',
    ]);
  });
});
