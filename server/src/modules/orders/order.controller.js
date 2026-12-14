import { generateOrderInvoicePdf } from '../../utils/invoicePdf.js';

export function createOrderController(orderService) {
  return {
    placeOrder: async (req, res, next) => {
      try {
        const idempotencyKey = req.get('idempotency-key');
        const { order, replayed } = await orderService.placeOrder(
          req.user,
          req.body,
          { idempotencyKey }
        );
        res.status(replayed ? 200 : 201).json({ order });
      } catch (err) {
        next(err);
      }
    },

    listMyOrders: async (req, res, next) => {
      try {
        const result = await orderService.listMyOrders(
          req.user,
          req.validated.query
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getById: async (req, res, next) => {
      try {
        const order = await orderService.getOrderById(
          req.user,
          req.validated.params.id
        );
        res.status(200).json({ order });
      } catch (err) {
        next(err);
      }
    },

    downloadInvoice: async (req, res, next) => {
      try {
        const order = await orderService.getOrderById(
          req.user,
          req.validated.params.id
        );
        const pdfBuffer = await generateOrderInvoicePdf(order);
        const safeNum = String(order.orderNumber || order._id || 'order').replace(
          /[^a-zA-Z0-9._-]/g,
          ''
        );
        res.set({
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="stow-invoice-${safeNum}.pdf"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.status(200).send(pdfBuffer);
      } catch (err) {
        next(err);
      }
    },

    listAllOrders: async (req, res, next) => {
      try {
        const result = await orderService.listAllOrders(req.validated.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    updateStatus: async (req, res, next) => {
      try {
        const order = await orderService.updateOrderStatus(
          req.user,
          req.validated.params.id,
          req.body
        );
        res.status(200).json({ order });
      } catch (err) {
        next(err);
      }
    },
  };
}
