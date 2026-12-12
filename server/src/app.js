import cookieParser from 'cookie-parser';
import express from 'express';
import pinoHttp from 'pino-http';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { sanitizeRequest } from './middleware/sanitize.js';
import { createSecurityMiddleware } from './middleware/security.js';

/**
 * Builds and configures the Express application with security middleware and routes.
 */
export function createApp({ envConfig, logger, mountExtraRoutes } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (envConfig.TRUST_PROXY > 0) {
    app.set('trust proxy', envConfig.TRUST_PROXY);
  }

  const isProd = envConfig.NODE_ENV === 'production';
  const {
    helmetMiddleware,
    corsHeaderMiddleware,
    corsRejectDisallowed,
    hppMiddleware,
  } = createSecurityMiddleware(envConfig);
  const { generalLimiter } = createRateLimiters(envConfig);
  const { issueCsrfToken, verifyCsrf } = createCsrfMiddleware({
    secret: envConfig.CSRF_SECRET,
    isProd,
  });

  app.use(helmetMiddleware);
  app.use(corsHeaderMiddleware);
  app.use(pinoHttp({ logger }));
  app.use('/api', generalLimiter);
  app.use(corsRejectDisallowed);
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(hppMiddleware);
  app.use(sanitizeRequest);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  app.get('/api/csrf-token', issueCsrfToken);
  app.use('/api', verifyCsrf);

  if (typeof mountExtraRoutes === 'function') {
    mountExtraRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger, { isProd }));

  return app;
}
