import { Router } from 'express';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validate.js';
import { createOrderController } from './order.controller.js';
import {
  createOrderSchema,
  orderIdParamSchema,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from './order.schema.js';
import { createOrderService } from './order.service.js';

export function createOrderRouter({ authMiddleware, mailer, logger, invoiceLimiter }) {
  const router = Router();
  const controller = createOrderController(
    createOrderService({ mailer, logger })
  );
  const { requireAuth, requireRole } = authMiddleware;

  router.post(
    '/',
    requireAuth,
    validateBody(createOrderSchema),
    controller.placeOrder
  );
  router.get(
    '/my',
    requireAuth,
    validateQuery(orderListQuerySchema),
    controller.listMyOrders
  );
  router.get(
    '/',
    requireAuth,
    requireRole('admin'),
    validateQuery(orderListQuerySchema),
    controller.listAllOrders
  );
  const invoiceMiddlewares = invoiceLimiter ? [invoiceLimiter] : [];
  router.get(
    '/:id/invoice',
    requireAuth,
    ...invoiceMiddlewares,
    validateParams(orderIdParamSchema),
    controller.downloadInvoice
  );
  router.get(
    '/:id',
    requireAuth,
    validateParams(orderIdParamSchema),
    controller.getById
  );
  router.patch(
    '/:id/status',
    requireAuth,
    requireRole('admin'),
    validateParams(orderIdParamSchema),
    validateBody(updateOrderStatusSchema),
    controller.updateStatus
  );

  return router;
}
