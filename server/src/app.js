import cookieParser from 'cookie-parser';
import express from 'express';
import pinoHttp from 'pino-http';
import { createImageStorage } from './config/cloudinary.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { sanitizeRequest } from './middleware/sanitize.js';
import { createSecurityMiddleware } from './middleware/security.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCategoryRouter } from './modules/categories/category.routes.js';
import { createOrderRouter } from './modules/orders/order.routes.js';
import { createProductRouter } from './modules/products/product.routes.js';
import { createUserRouter } from './modules/users/user.routes.js';
import { createMailer } from './utils/mailer.js';

/**
 * Builds and configures the Express application with security middleware and routes.
 */
export function createApp({
  envConfig,
  logger,
  mailer,
  imageStorage,
  oauthFetch,
  mountExtraRoutes,
} = {}) {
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
  const { generalLimiter, authLimiter, oauthLimiter, invoiceLimiter } = createRateLimiters(envConfig);
  const { issueCsrfToken, verifyCsrf } = createCsrfMiddleware({
    secret: envConfig.CSRF_SECRET,
    isProd,
  });
  const authMiddleware = createAuthMiddleware({ envConfig });
  const activeMailer = mailer || createMailer({ envConfig, logger });
  const activeStorage = imageStorage || createImageStorage(envConfig);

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

  app.use(
    '/api/auth',
    createAuthRouter({
      envConfig,
      mailer: activeMailer,
      logger,
      oauthFetch,
      authLimiter,
      oauthLimiter,
      authMiddleware,
    })
  );
  app.use('/api/categories', createCategoryRouter({ authMiddleware }));
  app.use(
    '/api/products',
    createProductRouter({ authMiddleware, imageStorage: activeStorage, logger })
  );
  app.use(
    '/api/orders',
    createOrderRouter({ authMiddleware, mailer: activeMailer, logger, invoiceLimiter })
  );
  app.use(
    '/api/users',
    createUserRouter({
      envConfig,
      mailer: activeMailer,
      imageStorage: activeStorage,
      logger,
      authLimiter,
      authMiddleware,
    })
  );
  app.use('/api/admin', createAdminRouter({ authMiddleware, authLimiter }));

  if (typeof mountExtraRoutes === 'function') {
    mountExtraRoutes(app, { authMiddleware, authLimiter, mailer: activeMailer });
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger, { isProd }));

  return app;
}
