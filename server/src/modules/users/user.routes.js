import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import { createUserController } from './user.controller.js';
import {
  changePasswordSchema,
  updateMfaSchema,
  updateProfileSchema,
} from './user.schema.js';
import { createUserService } from './user.service.js';

export function createUserRouter({
  envConfig,
  mailer,
  logger,
  authLimiter,
  authMiddleware,
}) {
  const router = Router();
  const controller = createUserController(
    createUserService({ envConfig, mailer, logger })
  );
  const { requireAuth } = authMiddleware;

  router.use(requireAuth);
  router.get('/profile', controller.getProfile);
  router.patch('/profile', validateBody(updateProfileSchema), controller.updateProfile);
  router.patch(
    '/password',
    authLimiter,
    validateBody(changePasswordSchema),
    controller.changePassword
  );
  router.patch(
    '/mfa',
    authLimiter,
    validateBody(updateMfaSchema),
    controller.updateMfa
  );

  return router;
}
