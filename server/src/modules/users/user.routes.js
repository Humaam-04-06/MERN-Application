import { Router } from 'express';
import { uploadAvatarImage } from '../../middleware/upload.js';
import { validateBody } from '../../middleware/validate.js';
import { createUserController } from './user.controller.js';
import {
  avatarChoiceSchema,
  changePasswordSchema,
  updateMfaSchema,
  updateProfileSchema,
} from './user.schema.js';
import { createUserService } from './user.service.js';

export function createUserRouter({
  envConfig,
  mailer,
  imageStorage,
  logger,
  authLimiter,
  authMiddleware,
}) {
  const router = Router();
  const controller = createUserController(
    createUserService({ envConfig, mailer, imageStorage, logger })
  );
  const { requireAuth } = authMiddleware;

  router.use(requireAuth);
  router.get('/profile', controller.getProfile);
  router.patch('/profile', validateBody(updateProfileSchema), controller.updateProfile);
  router.post('/avatar', authLimiter, uploadAvatarImage, controller.uploadAvatar);
  router.patch(
    '/avatar/choice',
    authLimiter,
    validateBody(avatarChoiceSchema),
    controller.setAvatarChoice
  );
  router.delete('/avatar', authLimiter, controller.removeAvatar);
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
