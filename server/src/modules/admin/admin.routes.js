import { Router } from 'express';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validate.js';
import { createAdminController } from './admin.controller.js';
import {
  adminUserIdParamSchema,
  adminUserListQuerySchema,
  updateUserStatusSchema,
} from './admin.schema.js';
import { createAdminService } from './admin.service.js';

export function createAdminRouter({ authMiddleware, authLimiter }) {
  const router = Router();
  const controller = createAdminController(createAdminService());
  const { requireAuth, requireRole } = authMiddleware;

  router.use(requireAuth, requireRole('admin'));
  router.get('/dashboard', controller.dashboard);
  router.get('/users', validateQuery(adminUserListQuerySchema), controller.listUsers);
  router.get('/users/:id', validateParams(adminUserIdParamSchema), controller.getUserById);
  router.patch(
    '/users/:id/status',
    authLimiter,
    validateParams(adminUserIdParamSchema),
    validateBody(updateUserStatusSchema),
    controller.updateUserStatus
  );
  router.delete(
    '/users/:id',
    authLimiter,
    validateParams(adminUserIdParamSchema),
    controller.deleteUser
  );

  return router;
}
