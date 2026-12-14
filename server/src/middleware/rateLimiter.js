import rateLimit from 'express-rate-limit';

function rateLimitHandler(_req, res) {
  return res.status(429).json({
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests, please try again later',
    },
  });
}

/**
 * Builds general API and strict authentication rate limiters.
 */
export function createRateLimiters(envConfig) {
  const validate =
    envConfig.TRUST_PROXY > 0
      ? undefined
      : { xForwardedForHeader: false };

  const generalLimiter = rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit: envConfig.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate,
    handler: rateLimitHandler,
  });

  const authLimiter = rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit: envConfig.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate,
    handler: rateLimitHandler,
  });

  const primaryClientOrigin = envConfig.CLIENT_ORIGINS[0];

  const oauthLimiter = rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit: Math.max(20, envConfig.AUTH_RATE_LIMIT_MAX * 2),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate,
    handler: (_req, res) =>
      res.redirect(302, `${primaryClientOrigin}/login?oauthError=rate_limited`),
  });

  const invoiceLimiter = rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit: Math.max(15, Math.min(30, envConfig.AUTH_RATE_LIMIT_MAX * 3)),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate,
    handler: rateLimitHandler,
  });

  return { generalLimiter, authLimiter, oauthLimiter, invoiceLimiter };
}
