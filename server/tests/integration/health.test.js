import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PassThrough } from 'node:stream';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { AppError } from '../../src/middleware/errorHandler.js';

function buildTestApp(overrides = {}) {
  const envConfig = parseEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/smart_inventory_test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'integration-test-jwt-secret-minimum-32-chars',
    JWT_EXPIRES_IN: '1d',
    CSRF_SECRET: 'integration-test-csrf-secret-minimum-32-chars',
    MFA_ENCRYPTION_KEY: 'integration-test-mfa-key-minimum-32-chars!!',
    RATE_LIMIT_MAX: '20',
    AUTH_RATE_LIMIT_MAX: '5',
    ...overrides,
  });

  const sink = new PassThrough();
  const logger = createLogger({ stream: sink, level: 'silent' });
  const app = createApp({
    envConfig,
    logger,
    mountExtraRoutes: (expressApp) => {
      // Test-only mutating endpoint to verify CSRF & sanitization pipeline on mutations
      expressApp.post('/api/_test-echo', (req, res) => {
        res.status(200).json({ body: req.body });
      });
      expressApp.get('/api/_test-error', () => {
        throw new AppError(400, 'BAD_INPUT', 'Invalid request', { rawSql: 'internal detail' });
      });
    },
  });

  return app;
}

describe('Phase 1 Security Foundation & Health API (integration)', () => {
  it('GET /api/health returns 200 with security headers and hides x-powered-by', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['ratelimit']).toBeDefined();
  });

  it('allows configured CLIENT_URL via CORS and blocks untrusted origins', async () => {
    const app = buildTestApp();

    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('enforces CSRF on POST routes and strips NoSQL $ operators when CSRF is valid', async () => {
    const app = buildTestApp();

    const noCsrf = await request(app).post('/api/_test-echo').send({ name: 'test' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');

    const csrfRes = await request(app).get('/api/csrf-token');
    expect(csrfRes.status).toBe(200);
    const csrfToken = csrfRes.body.csrfToken;
    const cookies = csrfRes.headers['set-cookie'];

    const validPost = await request(app)
      .post('/api/_test-echo')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ username: 'alice', password: { $ne: '' } });

    expect(validPost.status).toBe(200);
    expect(validPost.body.body).toEqual({ username: 'alice', password: {} });
  });

  it('returns consistent 400 JSON without stack trace on malformed JSON body', async () => {
    const app = buildTestApp();
    const csrfRes = await request(app).get('/api/csrf-token');

    const res = await request(app)
      .post('/api/_test-echo')
      .set('Cookie', csrfRes.headers['set-cookie'])
      .set('X-CSRF-Token', csrfRes.body.csrfToken)
      .set('Content-Type', 'application/json')
      .send('{"bad": json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.stack).toBeUndefined();
  });

  it('enforces general API rate limit and returns 429 once exceeded', async () => {
    const app = buildTestApp({ RATE_LIMIT_MAX: '3' });

    await request(app).get('/api/health').expect(200);
    await request(app).get('/api/health').expect(200);
    await request(app).get('/api/health').expect(200);
    const fourth = await request(app).get('/api/health');

    expect(fourth.status).toBe(429);
    expect(fourth.body.error.code).toBe('RATE_LIMITED');
  });

  it('prevents X-Forwarded-For rate-limit spoofing when TRUST_PROXY is 0 and throttles untrusted-origin floods', async () => {
    const app = buildTestApp({ RATE_LIMIT_MAX: '2', TRUST_PROXY: '0' });

    await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example')
      .set('X-Forwarded-For', '1.1.1.1')
      .expect(403);

    await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example')
      .set('X-Forwarded-For', '2.2.2.2')
      .expect(403);

    const third = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example')
      .set('X-Forwarded-For', '3.3.3.3');

    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
  });

  it('hides non-explicit AppError details in production mode', async () => {
    const app = buildTestApp({ NODE_ENV: 'production' });
    const res = await request(app).get('/api/_test-error');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_INPUT');
    expect(res.body.error.details).toBeUndefined();
  });

  it('GET /api/auth/session returns 200 with user=null for guests while /api/auth/me enforces 401', async () => {
    const app = buildTestApp();
    const sessionRes = await request(app).get('/api/auth/session');

    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body).toEqual({
      authenticated: false,
      user: null,
      oauthProviders: { google: false, github: false },
    });

    await request(app).get('/api/auth/me').expect(401);
  });
});
