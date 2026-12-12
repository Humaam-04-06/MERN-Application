import { describe, expect, it, vi } from 'vitest';
import { createCsrfMiddleware } from '../../src/middleware/csrf.js';

const CSRF_SECRET = 'csrf-unit-test-secret-minimum-32-chars';

function mockRes() {
  const res = {
    statusCode: 200,
    cookies: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    cookie(name, val, opts) {
      this.cookies[name] = { val, opts };
      return this;
    },
  };
  return res;
}

describe('CSRF double-submit middleware (unit)', () => {
  it('allows safe GET requests without CSRF header', () => {
    const { verifyCsrf } = createCsrfMiddleware({ secret: CSRF_SECRET, isProd: false });
    const req = { method: 'GET', cookies: {}, get: () => undefined };
    const res = mockRes();
    const next = vi.fn();

    verifyCsrf(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects POST requests missing CSRF cookie or X-CSRF-Token header', () => {
    const { verifyCsrf } = createCsrfMiddleware({ secret: CSRF_SECRET, isProd: false });
    const req = { method: 'POST', cookies: {}, get: () => undefined };
    const res = mockRes();
    const next = vi.fn();

    verifyCsrf(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects forged unsigned matching cookie/header tokens', () => {
    const { verifyCsrf } = createCsrfMiddleware({ secret: CSRF_SECRET, isProd: false });
    const req = {
      method: 'POST',
      cookies: { csrf_token: 'forged.token' },
      get: (h) => (h.toLowerCase() === 'x-csrf-token' ? 'forged.token' : undefined),
    };
    const res = mockRes();
    const next = vi.fn();

    verifyCsrf(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
  });

  it('allows POST when signed csrf_token cookie matches X-CSRF-Token header', () => {
    const { issueCsrfToken, verifyCsrf } = createCsrfMiddleware({
      secret: CSRF_SECRET,
      isProd: false,
    });
    const issueRes = mockRes();
    issueCsrfToken({}, issueRes);

    const token = issueRes.cookies.csrf_token.val;
    expect(issueRes.cookies.csrf_token.opts.sameSite).toBe('lax');

    const req = {
      method: 'POST',
      cookies: { csrf_token: token },
      get: (h) => (h.toLowerCase() === 'x-csrf-token' ? token : undefined),
    };
    const res = mockRes();
    const next = vi.fn();

    verifyCsrf(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects expired CSRF tokens', () => {
    let now = 1_700_000_000_000;
    const { issueCsrfToken, verifyCsrf } = createCsrfMiddleware({
      secret: CSRF_SECRET,
      isProd: false,
      ttlMs: 60_000,
      now: () => now,
    });

    const issueRes = mockRes();
    issueCsrfToken({}, issueRes);
    const token = issueRes.cookies.csrf_token.val;

    now += 61_000;
    const req = {
      method: 'POST',
      cookies: { csrf_token: token },
      get: (h) => (h.toLowerCase() === 'x-csrf-token' ? token : undefined),
    };
    const res = mockRes();
    const next = vi.fn();

    verifyCsrf(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('uses __Host-csrf_token with secure flag in production', () => {
    const { issueCsrfToken, verifyCsrf } = createCsrfMiddleware({
      secret: CSRF_SECRET,
      isProd: true,
    });
    const issueRes = mockRes();
    issueCsrfToken({}, issueRes);

    const cookieEntry = issueRes.cookies['__Host-csrf_token'];
    expect(cookieEntry).toBeDefined();
    expect(cookieEntry.opts.secure).toBe(true);
    expect(cookieEntry.opts.path).toBe('/');

    const req = {
      method: 'POST',
      cookies: { '__Host-csrf_token': cookieEntry.val },
      get: (h) => (h.toLowerCase() === 'x-csrf-token' ? cookieEntry.val : undefined),
    };
    const res = mockRes();
    const next = vi.fn();
    verifyCsrf(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
