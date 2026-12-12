import { Router } from 'express';
import { uploadProductImage } from '../../middleware/upload.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validate.js';
import { createProductController } from './product.controller.js';
import {
  createProductSchema,
  productIdParamSchema,
  productListQuerySchema,
  updateProductSchema,
} from './product.schema.js';
import { createProductService } from './product.service.js';

export function createProductRouter({ authMiddleware, imageStorage, logger }) {
  const router = Router();
  const controller = createProductController(
    createProductService({ imageStorage, logger })
  );
  const { requireAuth, optionalAuth, requireRole } = authMiddleware;

  router.get('/', optionalAuth, validateQuery(productListQuerySchema), controller.list);
  router.get(
    '/:id',
    optionalAuth,
    validateParams(productIdParamSchema),
    controller.getById
  );
  router.post(
    '/',
    requireAuth,
    requireRole('admin'),
    uploadProductImage,
    validateBody(createProductSchema),
    controller.create
  );
  router.patch(
    '/:id',
    requireAuth,
    requireRole('admin'),
    validateParams(productIdParamSchema),
    uploadProductImage,
    validateBody(updateProductSchema),
    controller.update
  );
  router.delete(
    '/:id',
    requireAuth,
    requireRole('admin'),
    validateParams(productIdParamSchema),
    controller.remove
  );

  return router;
}
