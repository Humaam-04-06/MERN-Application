import crypto from 'node:crypto';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 60_000;

function signPayload(nonce, issuedAt, secret) {
  const payload = `${nonce}.${issuedAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidSignedToken(token, secret, ttlMs, currentMs) {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;

  const issuedAt = Number(parts[1]);
  if (!Number.isFinite(issuedAt)) return false;
  if (currentMs - issuedAt > ttlMs) return false;
  if (issuedAt - currentMs > MAX_CLOCK_SKEW_MS) return false;

  const expected = signPayload(parts[0], parts[1], secret);
  return constantTimeEquals(token, expected);
}

/**
 * Creates expiring HMAC-signed double-submit CSRF cookie issuer and verification middleware.
 */
export function createCsrfMiddleware({
  secret,
  isProd,
  ttlMs = DEFAULT_TTL_MS,
  now = () => Date.now(),
}) {
  if (!secret || secret.length < 32) {
    throw new Error('CSRF secret must be at least 32 characters');
  }

  const cookieName = isProd ? '__Host-csrf_token' : 'csrf_token';

  function issueCsrfToken(_req, res) {
    const nonce = crypto.randomBytes(24).toString('hex');
    const issuedAt = String(now());
    const token = signPayload(nonce, issuedAt, secret);

    res.cookie(cookieName, token, {
      httpOnly: false, // Must be readable by SPA to mirror in X-CSRF-Token header
      sameSite: 'lax',
      secure: Boolean(isProd),
      path: '/',
      maxAge: ttlMs,
    });

    return res.status(200).json({ csrfToken: token });
  }

  function verifyCsrf(req, res, next) {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    const cookieToken = req.cookies?.[cookieName];
    const headerToken = req.get('x-csrf-token');

    if (
      !cookieToken ||
      !headerToken ||
      !constantTimeEquals(cookieToken, headerToken) ||
      !isValidSignedToken(headerToken, secret, ttlMs, now())
    ) {
      return res.status(403).json({
        error: {
          code: 'CSRF_INVALID',
          message: 'Invalid or missing CSRF token',
        },
      });
    }

    return next();
  }

  return { issueCsrfToken, verifyCsrf, cookieName };
}
