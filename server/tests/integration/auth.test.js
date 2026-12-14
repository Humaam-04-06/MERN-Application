import { PassThrough } from 'node:stream';
import { generate as generateTotp } from 'otplib';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { createAuthMiddleware } from '../../src/middleware/auth.js';
import { User } from '../../src/models/User.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/smart_inventory_test_auth';

function createFakeMailer() {
  const sent = [];
  return {
    sent,
    sendVerificationEmail: async (payload) => {
      sent.push({ type: 'verification', ...payload });
    },
    sendVerificationConfirmedEmail: async (payload) => {
      sent.push({ type: 'verification_confirmed', ...payload });
    },
    sendPasswordResetEmail: async (payload) => {
      sent.push({ type: 'password_reset', ...payload });
    },
    sendPasswordChangedEmail: async (payload) => {
      sent.push({ type: 'password_changed', ...payload });
    },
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

function buildAuthTestApp(overrides = {}) {
  const envConfig = parseEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: TEST_MONGODB_URI,
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'auth-integration-jwt-secret-at-least-32-chars!',
    JWT_EXPIRES_IN: '1d',
    CSRF_SECRET: 'auth-integration-csrf-secret-at-least-32-chars!',
    MFA_ENCRYPTION_KEY: 'auth-integration-mfa-key-at-least-32-chars!!',
    RATE_LIMIT_MAX: '200',
    AUTH_RATE_LIMIT_MAX: '20',
    ...overrides,
  });

  const mailer = createFakeMailer();
  const logger = createLogger({ stream: new PassThrough(), level: 'silent' });
  const { requireAuth, requireRole } = createAuthMiddleware({ envConfig });

  const app = createApp({
    envConfig,
    logger,
    mailer,
    mountExtraRoutes: (expressApp) => {
      expressApp.get(
        '/api/_test-admin-only',
        requireAuth,
        requireRole('admin'),
        (_req, res) => res.status(200).json({ ok: true })
      );
    },
  });

  return { app, mailer, envConfig };
}

async function getCsrfAgent(app) {
  const csrfRes = await request(app).get('/api/csrf-token').expect(200);
  return {
    csrfToken: csrfRes.body.csrfToken,
    cookies: csrfRes.headers['set-cookie'],
  };
}

describe('Phase 4 Auth, Email Verification, Password Recovery & MFA (integration)', () => {
  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
  }, 15_000);

  afterAll(async () => {
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  it('completes register -> verify email -> login -> /me -> logout lifecycle using httpOnly cookies', async () => {
    const { app, mailer } = buildAuthTestApp();
    let { csrfToken, cookies } = await getCsrfAgent(app);

    const regRes = await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'StrongPassword1',
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('user');
    expect(regRes.body.user.passwordHash).toBeUndefined();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].type).toBe('verification');

    // Unverified login must be blocked
    const unverifiedLogin = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'alice@example.com', password: 'StrongPassword1' });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify email via token extracted from sent URL
    const verifyUrl = new URL(mailer.sent[0].verifyUrl);
    const verifyToken = verifyUrl.searchParams.get('token');
    const verifyRes = await request(app)
      .get(`/api/auth/verify-email?token=${verifyToken}`)
      .expect(200);
    expect(verifyRes.body.message).toContain('verified');
    expect(mailer.sent[1].type).toBe('verification_confirmed');

    // Reusing verification token must fail
    await request(app)
      .get(`/api/auth/verify-email?token=${verifyToken}`)
      .expect(400);

    // Login issues httpOnly access_token cookie (never in JSON body)
    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'alice@example.com', password: 'StrongPassword1' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeUndefined();
    expect(loginRes.body.accessToken).toBeUndefined();
    const setCookies = loginRes.headers['set-cookie'] || [];
    expect(setCookies.some((c) => c.includes('access_token=') && c.includes('HttpOnly'))).toBe(true);
    cookies = mergeCookies(cookies, setCookies);

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('alice@example.com');

    const sessionRes = await request(app).get('/api/auth/session').set('Cookie', cookies);
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.authenticated).toBe(true);
    expect(sessionRes.body.user.email).toBe('alice@example.com');

    // Non-admin user blocked from admin route (RBAC)
    const adminRes = await request(app)
      .get('/api/_test-admin-only')
      .set('Cookie', cookies);
    expect(adminRes.status).toBe(403);

    // Logout clears access_token
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(logoutRes.status).toBe(200);
    cookies = mergeCookies(cookies, logoutRes.headers['set-cookie']);

    await request(app).get('/api/auth/me').set('Cookie', cookies).expect(401);
    const postLogoutSession = await request(app).get('/api/auth/session').set('Cookie', cookies);
    expect(postLogoutSession.status).toBe(200);
    expect(postLogoutSession.body).toEqual({
      authenticated: false,
      user: null,
      oauthProviders: { google: false, github: false },
    });
  });

  it('handles forgot-password -> reset-password and invalidates prior sessions via tokenVersion', async () => {
    const { app, mailer } = buildAuthTestApp();
    let { csrfToken, cookies } = await getCsrfAgent(app);

    await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'OldPassword1',
      })
      .expect(201);

    const verifyToken = new URL(mailer.sent[0].verifyUrl).searchParams.get('token');
    await request(app).get(`/api/auth/verify-email?token=${verifyToken}`).expect(200);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'bob@example.com', password: 'OldPassword1' })
      .expect(200);
    const oldSessionCookies = mergeCookies(cookies, loginRes.headers['set-cookie']);

    // Forgot password returns generic 200 even for non-existent emails
    await request(app)
      .post('/api/auth/forgot-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'nobody@example.com' })
      .expect(200);

    await request(app)
      .post('/api/auth/forgot-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'bob@example.com' })
      .expect(200);

    const resetEmail = mailer.sent.find((m) => m.type === 'password_reset');
    const resetToken = new URL(resetEmail.resetUrl).searchParams.get('token');

    await request(app)
      .post('/api/auth/reset-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ token: resetToken, password: 'NewPassword2' })
      .expect(200);

    expect(mailer.sent.some((m) => m.type === 'password_changed')).toBe(true);

    // Old JWT cookie must be rejected after password reset
    await request(app).get('/api/auth/me').set('Cookie', oldSessionCookies).expect(401);

    // Reusing reset token must fail
    await request(app)
      .post('/api/auth/reset-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ token: resetToken, password: 'AnotherPassword3' })
      .expect(400);

    // Login works with new password
    await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'bob@example.com', password: 'NewPassword2' })
      .expect(200);
  });

  it('enforces Email OTP MFA and locks out after 5 wrong attempts, plus supports encrypted TOTP MFA', async () => {
    const { app, mailer } = buildAuthTestApp();
    let { csrfToken, cookies } = await getCsrfAgent(app);

    await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Carol',
        email: 'carol@example.com',
        password: 'StrongPassword1',
      })
      .expect(201);
    const verifyToken = new URL(mailer.sent[0].verifyUrl).searchParams.get('token');
    await request(app).get(`/api/auth/verify-email?token=${verifyToken}`).expect(200);

    // Enable Email MFA on user
    await User.updateOne(
      { email: 'carol@example.com' },
      { mfaEnabled: true, mfaMethod: 'email' }
    );

    const mfaLoginRes = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'carol@example.com', password: 'StrongPassword1' })
      .expect(200);

    expect(mfaLoginRes.body.mfaRequired).toBe(true);
    expect(mfaLoginRes.body.mfaMethod).toBe('email');
    const pendingCookies = mergeCookies(cookies, mfaLoginRes.headers['set-cookie']);

    // mfa_token must NOT grant access to /api/auth/me
    await request(app).get('/api/auth/me').set('Cookie', pendingCookies).expect(401);

    const otpMsg = mailer.sent.find((m) => m.type === 'mfa_otp');
    expect(otpMsg.otp).toMatch(/^\d{6}$/);

    // 5 wrong OTP attempts trigger lockout and clear OTP
    const wrongOtp = otpMsg.otp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      await request(app)
        .post('/api/auth/mfa/verify')
        .set('Cookie', pendingCookies)
        .set('X-CSRF-Token', csrfToken)
        .send({ code: wrongOtp })
        .expect(401);
    }

    // Even the real OTP is now invalidated after 5 failures
    await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', pendingCookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ code: otpMsg.otp })
      .expect(401);

    // Re-login to get fresh OTP and succeed
    const mfaLogin2 = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'carol@example.com', password: 'StrongPassword1' })
      .expect(200);
    const pending2 = mergeCookies(cookies, mfaLogin2.headers['set-cookie']);
    const otpMsg2 = [...mailer.sent].reverse().find((m) => m.type === 'mfa_otp');

    const verifiedRes = await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', pending2)
      .set('X-CSRF-Token', csrfToken)
      .send({ code: otpMsg2.otp })
      .expect(200);

    const authCookies = mergeCookies(pending2, verifiedRes.headers['set-cookie']);
    await request(app).get('/api/auth/me').set('Cookie', authCookies).expect(200);

    // Setup and confirm TOTP MFA (secret encrypted in DB)
    const totpSetup = await request(app)
      .post('/api/auth/mfa/setup-totp')
      .set('Cookie', authCookies)
      .set('X-CSRF-Token', csrfToken)
      .expect(200);
    expect(totpSetup.body.otpauthUri).toContain('otpauth://totp/');

    const dbUser = await User.findOne({ email: 'carol@example.com' }).select('+mfaTotpSecret');
    const rawSecret = new URL(totpSetup.body.otpauthUri).searchParams.get('secret');
    expect(dbUser.mfaTotpSecret).not.toBe(rawSecret);

    const totpCode = await generateTotp({ secret: rawSecret });
    await request(app)
      .post('/api/auth/mfa/confirm-totp')
      .set('Cookie', authCookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ code: totpCode })
      .expect(200);
  });

  it('blocks deactivated accounts immediately and enforces strict auth rate limiting + CSRF', async () => {
    const { app, mailer } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
    const { csrfToken, cookies } = await getCsrfAgent(app);

    // Register without CSRF rejected
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Dan',
        email: 'dan@example.com',
        password: 'StrongPassword1',
      })
      .expect(403);

    await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Dan',
        email: 'dan@example.com',
        password: 'StrongPassword1',
      })
      .expect(201);

    const verifyToken = new URL(mailer.sent[0].verifyUrl).searchParams.get('token');
    await request(app).get(`/api/auth/verify-email?token=${verifyToken}`).expect(200);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'dan@example.com', password: 'StrongPassword1' })
      .expect(200);
    const authCookies = mergeCookies(cookies, loginRes.headers['set-cookie']);

    // Deactivate user mid-session -> /me immediately returns 403 ACCOUNT_DEACTIVATED
    await User.updateOne({ email: 'dan@example.com' }, { isActive: false });
    const deactivatedMe = await request(app)
      .get('/api/auth/me')
      .set('Cookie', authCookies);
    expect(deactivatedMe.status).toBe(403);
    expect(deactivatedMe.body.error.code).toBe('ACCOUNT_DEACTIVATED');

    // Auth rate limiter returns 429 after AUTH_RATE_LIMIT_MAX=3
    await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'dan@example.com', password: 'WrongPassword1' });
    await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'dan@example.com', password: 'WrongPassword1' });
    const limited = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'dan@example.com', password: 'WrongPassword1' });

    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('revokes session server-side on logout, prevents TOTP replay and concurrent MFA race, and rolls back failed register SMTP', async () => {
    const { app, mailer } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '20' });
    let { csrfToken, cookies } = await getCsrfAgent(app);

    // 1. Register rolls back user if SMTP fails
    const originalSend = mailer.sendVerificationEmail;
    mailer.sendVerificationEmail = async () => {
      throw new Error('Email delivery failed');
    };
    await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Eve',
        email: 'eve@example.com',
        password: 'StrongPassword1',
      })
      .expect(500);
    expect(await User.findOne({ email: 'eve@example.com' })).toBeNull();

    // Restore mailer and register normally
    mailer.sendVerificationEmail = originalSend;
    await request(app)
      .post('/api/auth/register')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Eve',
        email: 'eve@example.com',
        password: 'StrongPassword1',
      })
      .expect(201);

    const verifyToken = new URL(mailer.sent[0].verifyUrl).searchParams.get('token');
    await request(app).get(`/api/auth/verify-email?token=${verifyToken}`).expect(200);

    // 2. Copied cookie is rejected server-side after logout
    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'eve@example.com', password: 'StrongPassword1' })
      .expect(200);
    const stolenCookies = mergeCookies(cookies, loginRes.headers['set-cookie']);

    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', stolenCookies)
      .set('X-CSRF-Token', csrfToken)
      .expect(200);

    await request(app).get('/api/auth/me').set('Cookie', stolenCookies).expect(401);

    // 3. TOTP replay within same 30s step is rejected
    const login2 = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'eve@example.com', password: 'StrongPassword1' })
      .expect(200);
    const authCookies = mergeCookies(cookies, login2.headers['set-cookie']);

    const totpSetup = await request(app)
      .post('/api/auth/mfa/setup-totp')
      .set('Cookie', authCookies)
      .set('X-CSRF-Token', csrfToken)
      .expect(200);
    const rawSecret = new URL(totpSetup.body.otpauthUri).searchParams.get('secret');
    const totpCode = await generateTotp({ secret: rawSecret });

    await request(app)
      .post('/api/auth/mfa/confirm-totp')
      .set('Cookie', authCookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ code: totpCode })
      .expect(200);

    // Login with TOTP MFA using the SAME code (replay) -> must fail
    const mfaPrompt = await request(app)
      .post('/api/auth/login')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'eve@example.com', password: 'StrongPassword1' })
      .expect(200);
    const pendingCookies = mergeCookies(cookies, mfaPrompt.headers['set-cookie']);

    await request(app)
      .post('/api/auth/mfa/verify')
      .set('Cookie', pendingCookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ code: totpCode })
      .expect(401);

    // 4. Concurrent MFA attempts lock out atomically
    const wrongCode = totpCode === '000000' ? '111111' : '000000';
    await Promise.all(
      Array.from({ length: 6 }).map(() =>
        request(app)
          .post('/api/auth/mfa/verify')
          .set('Cookie', pendingCookies)
          .set('X-CSRF-Token', csrfToken)
          .send({ code: wrongCode })
      )
    );
    const afterRaceUser = await User.findOne({ email: 'eve@example.com' }).select(
      '+mfaOtpAttempts'
    );
    expect(afterRaceUser.mfaOtpAttempts).toBeLessThanOrEqual(5);
  });

  it('enforces authLimiter on GET /api/auth/verify-email', async () => {
    const { app } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '2' });
    const fakeToken = 'a'.repeat(64);
    await request(app).get(`/api/auth/verify-email?token=${fakeToken}`).expect(400);
    await request(app).get(`/api/auth/verify-email?token=${fakeToken}`).expect(400);
    const third = await request(app).get(`/api/auth/verify-email?token=${fakeToken}`);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
  });
});
