import helmet from 'helmet';
import hpp from 'hpp';

/**
 * Builds Helmet CSP, split CORS (headers before rate-limit, reject after), and HPP middlewares.
 */
export function createSecurityMiddleware(envConfig) {
  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: [
          "'self'",
          'data:',
          'https://res.cloudinary.com',
          'https://d2ol7oe51mr4n9.cloudfront.net',
          'https://*.googleusercontent.com',
          'https://avatars.githubusercontent.com',
        ],
        mediaSrc: ["'self'", 'https://d2ol7oe51mr4n9.cloudfront.net'],
        connectSrc: ["'self'", ...envConfig.CLIENT_ORIGINS],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });

  function corsHeaderMiddleware(req, res, next) {
    const origin = req.get('origin');
    res.vary('Origin');

    if (origin && envConfig.CLIENT_ORIGINS.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PUT,PATCH,DELETE,OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,X-CSRF-Token,Idempotency-Key'
      );

      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }

    return next();
  }

  function corsRejectDisallowed(req, _res, next) {
    const origin = req.get('origin');
    if (origin && !envConfig.CLIENT_ORIGINS.includes(origin)) {
      const err = new Error('Origin not allowed by CORS policy');
      err.statusCode = 403;
      err.code = 'CORS_FORBIDDEN';
      return next(err);
    }
    return next();
  }

  const hppMiddleware = hpp();

  return {
    helmetMiddleware,
    corsHeaderMiddleware,
    corsRejectDisallowed,
    hppMiddleware,
  };
}
