import { Router } from 'express';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { createCategoryController } from './category.controller.js';
import {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './category.schema.js';
import { createCategoryService } from './category.service.js';

export function createCategoryRouter({ authMiddleware }) {
  const router = Router();
  const controller = createCategoryController(createCategoryService());
  const { requireAuth, optionalAuth, requireRole } = authMiddleware;

  router.get('/', optionalAuth, controller.list);
  router.post(
    '/',
    requireAuth,
    requireRole('admin'),
    validateBody(createCategorySchema),
    controller.create
  );
  router.patch(
    '/:id',
    requireAuth,
    requireRole('admin'),
    validateParams(categoryIdParamSchema),
    validateBody(updateCategorySchema),
    controller.update
  );
  router.delete(
    '/:id',
    requireAuth,
    requireRole('admin'),
    validateParams(categoryIdParamSchema),
    controller.remove
  );

  return router;
}
