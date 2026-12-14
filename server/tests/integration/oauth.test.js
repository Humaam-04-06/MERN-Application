import { PassThrough } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { User } from '../../src/models/User.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/smart_inventory_test_oauth';

function createFakeMailer() {
  const sent = [];
  return {
    sent,
    sendVerificationEmail: async () => {},
    sendVerificationConfirmedEmail: async () => {},
    sendWelcomeEmail: async (payload) => {
      sent.push({ type: 'welcome', ...payload });
    },
    sendPasswordResetEmail: async () => {},
    sendPasswordChangedEmail: async () => {},
    sendMfaOtpEmail: async (payload) => {
      sent.push({ type: 'mfa_otp', ...payload });
    },
    sendOrderConfirmationEmail: async () => {},
    sendOrderStatusUpdateEmail: async () => {},
  };
}

function mergeCookies(existingCookies = [], newSetCookies = []) {
  const map = new Map();
  for (const cookie of existingCookies) {
    const [pair] = cookie.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.trim());
  }
  for (const cookie of newSetCookies) {
    const [pair] = cookie.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.trim());
  }
  return Array.from(map.values());
}

function buildOAuthApp({ oauthFetch, envOverrides = {} } = {}) {
  const envConfig = parseEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: TEST_MONGODB_URI,
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'test-jwt-secret-minimum-32-characters-long',
    JWT_EXPIRES_IN: '1d',
    CSRF_SECRET: 'test-csrf-secret-minimum-32-characters-long',
    MFA_ENCRYPTION_KEY: 'test-mfa-encryption-key-32-chars-minimum',
    GOOGLE_CLIENT_ID: 'google-client-id-123',
    GOOGLE_CLIENT_SECRET: 'google-client-secret-456',
    GITHUB_CLIENT_ID: 'github-client-id-123',
    GITHUB_CLIENT_SECRET: 'github-client-secret-456',
    ...envOverrides,
  });

  const logger = createLogger({ level: 'silent', destination: new PassThrough() });
  const mailer = createFakeMailer();
  const app = createApp({ envConfig, logger, mailer, oauthFetch });
  return { app, mailer, envConfig };
}

describe('Google & GitHub OAuth Integration', () => {
  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  it('exposes configured oauthProviders cleanly on /api/auth/session without secrets', async () => {
    const configured = buildOAuthApp();
    const res1 = await request(configured.app).get('/api/auth/session');
    expect(res1.status).toBe(200);
    expect(res1.body.oauthProviders).toEqual({ google: true, github: true });
    expect(JSON.stringify(res1.body)).not.toContain('google-client-secret');

    const unconfigured = buildOAuthApp({
      envOverrides: {
        GOOGLE_CLIENT_ID: '',
        GOOGLE_CLIENT_SECRET: '',
        GITHUB_CLIENT_ID: '',
        GITHUB_CLIENT_SECRET: '',
      },
    });
    const res2 = await request(unconfigured.app).get('/api/auth/session');
    expect(res2.status).toBe(200);
    expect(res2.body.oauthProviders).toEqual({ google: false, github: false });
  });

  it('completes Google OAuth PKCE flow, creates verified passwordless user, sets HttpOnly cookie, and redirects to /dashboard', async () => {
    const fakeFetch = async (url, options = {}) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        const bodyStr = String(options.body || '');
        expect(bodyStr).toContain('code=google-auth-code');
        expect(bodyStr).toContain('code_verifier=');
        return {
          ok: true,
          json: async () => ({ access_token: 'google-access-tok' }),
        };
      }
      if (String(url).startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
        return {
          ok: true,
          json: async () => ({
            sub: 'google-sub-777',
            email: 'GoogleUser@example.com',
            email_verified: true,
            name: 'Zara Khan',
          }),
        };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });

    const startRes = await request(app).get('/api/auth/oauth/google?from=%2Forders');
    expect(startRes.status).toBe(302);
    expect(startRes.headers['cache-control']).toBe('no-store');
    const authUrl = new URL(startRes.headers.location);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('client_id')).toBe('google-client-id-123');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    const state = authUrl.searchParams.get('state');
    expect(state).toBeTruthy();

    const cookies = mergeCookies([], startRes.headers['set-cookie']);

    const cbRes = await request(app)
      .get(`/api/auth/oauth/google/callback?code=google-auth-code&state=${encodeURIComponent(state)}`)
      .set('Cookie', cookies);

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers['cache-control']).toBe('no-store');
    expect(cbRes.headers.location).toBe('http://localhost:5173/orders');

    const sessionCookies = mergeCookies(cookies, cbRes.headers['set-cookie']);
    const meRes = await request(app).get('/api/auth/me').set('Cookie', sessionCookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('googleuser@example.com');
    expect(meRes.body.user.isVerified).toBe(true);
    expect(meRes.body.user.hasPassword).toBe(false);

    // Ensure passwordless user calling change-password gets crisp 400 PASSWORD_NOT_SET instead of 500
    const csrfRes = await request(app).get('/api/csrf-token').set('Cookie', sessionCookies);
    const authedCookies = mergeCookies(sessionCookies, csrfRes.headers['set-cookie']);
    const pwRes = await request(app)
      .patch('/api/users/password')
      .set('Cookie', authedCookies)
      .set('X-CSRF-Token', csrfRes.body.csrfToken)
      .send({ currentPassword: 'AnyPassword1', newPassword: 'NewPassword1' });
    expect(pwRes.status).toBe(400);
    expect(pwRes.body.error.code).toBe('PASSWORD_NOT_SET');
  });

  it('rejects CSRF state mismatch and unverified Google email without authenticating', async () => {
    const fakeFetch = async (url) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        return { ok: true, json: async () => ({ access_token: 'tok' }) };
      }
      if (String(url).startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
        return {
          ok: true,
          json: async () => ({
            sub: 'google-sub-unverified',
            email: 'unverified@example.com',
            email_verified: false,
            name: 'Unverified Person',
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });

    // Tampered state
    const startRes = await request(app).get('/api/auth/oauth/google');
    const cookies = mergeCookies([], startRes.headers['set-cookie']);
    const badStateRes = await request(app)
      .get('/api/auth/oauth/google/callback?code=abc&state=tampered-state')
      .set('Cookie', cookies);
    expect(badStateRes.status).toBe(302);
    expect(badStateRes.headers.location).toBe('http://localhost:5173/login?oauthError=invalid_state');

    // Unverified email
    const startRes2 = await request(app).get('/api/auth/oauth/google');
    const state2 = new URL(startRes2.headers.location).searchParams.get('state');
    const cookies2 = mergeCookies([], startRes2.headers['set-cookie']);
    const unverifiedRes = await request(app)
      .get(`/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(state2)}`)
      .set('Cookie', cookies2);
    expect(unverifiedRes.status).toBe(302);
    expect(unverifiedRes.headers.location).toBe(
      'http://localhost:5173/login?oauthError=unverified_email'
    );
    expect(await User.findOne({ email: 'unverified@example.com' })).toBeNull();
  });

  it('completes GitHub OAuth flow via verified primary email and enforces MFA on MFA-enabled accounts', async () => {
    await User.create({
      name: 'Aliya Dev',
      email: 'aliya@example.com',
      passwordHash: 'hashed-local-pw',
      role: 'admin',
      isVerified: true,
      isActive: true,
      mfaEnabled: true,
      mfaMethod: 'email',
    });

    const fakeFetch = async (url) => {
      if (String(url).startsWith('https://github.com/login/oauth/access_token')) {
        return { ok: true, json: async () => ({ access_token: 'gh-tok-123' }) };
      }
      if (String(url) === 'https://api.github.com/user') {
        return { ok: true, json: async () => ({ id: 998877, login: 'aliyadev', name: 'Aliya Dev' }) };
      }
      if (String(url).startsWith('https://api.github.com/user/emails')) {
        return {
          ok: true,
          json: async () => [
            { email: 'unverified@example.com', primary: false, verified: false },
            { email: 'aliya@example.com', primary: true, verified: true },
          ],
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });
    const startRes = await request(app).get('/api/auth/oauth/github');
    expect(startRes.status).toBe(302);
    const ghUrl = new URL(startRes.headers.location);
    expect(ghUrl.origin).toBe('https://github.com');
    const state = ghUrl.searchParams.get('state');
    const cookies = mergeCookies([], startRes.headers['set-cookie']);

    const cbRes = await request(app)
      .get(`/api/auth/oauth/github/callback?code=gh-code&state=${encodeURIComponent(state)}`)
      .set('Cookie', cookies);

    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('http://localhost:5173/login?mfa=pending&method=email');
    expect(mailer.sent.some((m) => m.type === 'mfa_otp' && m.to === 'aliya@example.com')).toBe(
      true
    );

    const setCookies = cbRes.headers['set-cookie'] || [];
    expect(setCookies.some((c) => c.startsWith('access_token='))).toBe(false);
    expect(setCookies.some((c) => c.startsWith('mfa_token='))).toBe(true);
  });

  it('wipes unverified pre-registered attacker passwordHash and bumps tokenVersion on OAuth claim', async () => {
    await User.create({
      name: 'Victim Unverified',
      email: 'victim@example.com',
      passwordHash: 'attacker-preseeded-bcrypt-hash',
      role: 'user',
      authProvider: 'local',
      isVerified: false,
      isActive: true,
      tokenVersion: 1,
    });

    const fakeFetch = async (url) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        return { ok: true, json: async () => ({ access_token: 'tok' }) };
      }
      if (String(url).startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
        return {
          ok: true,
          json: async () => ({
            sub: 'google-victim-sub',
            email: 'victim@example.com',
            email_verified: true,
            name: 'Victim Real',
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });
    const startRes = await request(app).get('/api/auth/oauth/google?from=%2Fadmin');
    const state = new URL(startRes.headers.location).searchParams.get('state');
    const cookies = mergeCookies([], startRes.headers['set-cookie']);

    const cbRes = await request(app)
      .get(`/api/auth/oauth/google/callback?code=ok&state=${encodeURIComponent(state)}`)
      .set('Cookie', cookies);

    // Non-admin cannot jump to /admin via OAuth returnTo
    expect(cbRes.headers.location).toBe('http://localhost:5173/dashboard');

    const claimed = await User.findOne({ email: 'victim@example.com' }).select('+passwordHash');
    expect(claimed.isVerified).toBe(true);
    expect(claimed.authProvider).toBe('google');
    expect(claimed.passwordHash).toBeUndefined();
    expect(claimed.tokenVersion).toBe(2);
  });

  it('captures provider avatar into oauthAvatarUrl and sets needsAvatarChoice=true on first OAuth sign-in', async () => {
    const fakeFetch = async (url) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        return { ok: true, json: async () => ({ access_token: 'tok-avatar' }) };
      }
      if (String(url).startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
        return {
          ok: true,
          json: async () => ({
            sub: 'google-avatar-sub-1',
            email: 'avatar-user@example.com',
            email_verified: true,
            name: 'Zara Lin',
            picture: 'https://lh3.googleusercontent.com/a/example-photo=s96-c',
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });
    const startRes = await request(app).get('/api/auth/oauth/google');
    const state = new URL(startRes.headers.location).searchParams.get('state');
    const initCookies = mergeCookies([], startRes.headers['set-cookie']);

    const cbRes = await request(app)
      .get(`/api/auth/oauth/google/callback?code=ok&state=${encodeURIComponent(state)}`)
      .set('Cookie', initCookies);

    expect(cbRes.status).toBe(302);
    const authCookies = mergeCookies(initCookies, cbRes.headers['set-cookie']);

    const sessionRes = await request(app)
      .get('/api/auth/session')
      .set('Cookie', authCookies)
      .expect(200);

    expect(sessionRes.body.user.oauthAvatarUrl).toBe(
      'https://lh3.googleusercontent.com/a/example-photo=s96-c'
    );
    expect(sessionRes.body.user.avatarUrl).toBe('');
    expect(sessionRes.body.user.needsAvatarChoice).toBe(true);

    // Brand-new OAuth signup must receive a STOW welcome email once
    const welcomeEmails = mailer.sent.filter((m) => m.type === 'welcome');
    expect(welcomeEmails).toHaveLength(1);
    expect(welcomeEmails[0]).toEqual(
      expect.objectContaining({
        to: 'avatar-user@example.com',
        provider: 'google',
        dashboardUrl: 'http://localhost:5173/dashboard',
      })
    );
  });

  it('sends OAuth welcome email only on first account creation and still logs in if SMTP fails', async () => {
    const fakeFetch = async (url) => {
      if (String(url).startsWith('https://github.com/login/oauth/access_token')) {
        return { ok: true, json: async () => ({ access_token: 'gh-tok-welcome' }) };
      }
      if (String(url) === 'https://api.github.com/user') {
        return { ok: true, json: async () => ({ id: 90125, login: 'octodev', name: 'Octo Dev' }) };
      }
      if (String(url).startsWith('https://api.github.com/user/emails')) {
        return {
          ok: true,
          json: async () => [{ email: 'octo-welcome@example.com', primary: true, verified: true }],
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { app, mailer } = buildOAuthApp({ oauthFetch: fakeFetch });
    mailer.sendWelcomeEmail = async () => {
      throw new Error('Transient SMTP failure');
    };

    const firstStart = await request(app).get('/api/auth/oauth/github');
    const firstState = new URL(firstStart.headers.location).searchParams.get('state');
    const firstCookies = mergeCookies([], firstStart.headers['set-cookie']);

    const firstCb = await request(app)
      .get(`/api/auth/oauth/github/callback?code=ok&state=${encodeURIComponent(firstState)}`)
      .set('Cookie', firstCookies);

    // Login still succeeds cleanly even if welcome SMTP rejects
    expect(firstCb.status).toBe(302);
    expect(firstCb.headers.location).toBe('http://localhost:5173/dashboard');

    let welcomeCalls = 0;
    mailer.sendWelcomeEmail = async () => {
      welcomeCalls += 1;
    };

    // Returning login must NOT send duplicate welcome email
    const repeatStart = await request(app).get('/api/auth/oauth/github');
    const repeatState = new URL(repeatStart.headers.location).searchParams.get('state');
    const repeatCookies = mergeCookies([], repeatStart.headers['set-cookie']);
    const repeatCb = await request(app)
      .get(`/api/auth/oauth/github/callback?code=ok&state=${encodeURIComponent(repeatState)}`)
      .set('Cookie', repeatCookies);

    expect(repeatCb.status).toBe(302);
    expect(repeatCb.headers.location).toBe('http://localhost:5173/dashboard');
    expect(welcomeCalls).toBe(0);
  });
});
