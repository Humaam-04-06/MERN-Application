import { Router } from 'express';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import {
  emailOnlySchema,
  loginSchema,
  otpCodeSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailQuerySchema,
} from './auth.schema.js';
import { createAuthService } from './auth.service.js';
import { createOAuthService } from './oauth.service.js';

export function createAuthRouter({
  envConfig,
  mailer,
  logger,
  oauthFetch,
  authLimiter,
  oauthLimiter,
  authMiddleware,
}) {
  const router = Router();
  const authService = createAuthService({ envConfig, mailer });
  const oauthService = createOAuthService({
    envConfig,
    authService,
    mailer,
    logger,
    fetchFn: oauthFetch,
  });
  const controller = createAuthController(authService, oauthService);
  const { requireAuth, optionalAuth, requireVerified } = authMiddleware;

  router.post('/register', authLimiter, validateBody(registerSchema), controller.register);
  router.get(
    '/verify-email',
    authLimiter,
    validateQuery(verifyEmailQuerySchema),
    controller.verifyEmail
  );
  router.post(
    '/resend-verification',
    authLimiter,
    validateBody(emailOnlySchema),
    controller.resendVerification
  );
  router.post('/login', authLimiter, validateBody(loginSchema), controller.login);
  router.post('/mfa/verify', authLimiter, validateBody(otpCodeSchema), controller.verifyMfa);
  router.get('/oauth/:provider', oauthLimiter || authLimiter, controller.startOAuth);
  router.get('/oauth/:provider/callback', oauthLimiter || authLimiter, controller.oauthCallback);
  router.post(
    '/mfa/setup-totp',
    requireAuth,
    requireVerified,
    controller.setupTotp
  );
  router.post(
    '/mfa/confirm-totp',
    requireAuth,
    requireVerified,
    validateBody(otpCodeSchema),
    controller.confirmTotp
  );
  router.post('/logout', controller.logout);
  router.get('/session', optionalAuth, controller.session);
  router.get('/me', requireAuth, controller.me);
  router.post(
    '/forgot-password',
    authLimiter,
    validateBody(emailOnlySchema),
    controller.forgotPassword
  );
  router.post(
    '/reset-password',
    authLimiter,
    validateBody(resetPasswordSchema),
    controller.resetPassword
  );

  return router;
}
