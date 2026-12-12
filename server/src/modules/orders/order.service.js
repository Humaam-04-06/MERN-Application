import mongoose from 'mongoose';
import { AppError } from '../../middleware/errorHandler.js';
import { Order } from '../../models/Order.js';
import { Product } from '../../models/Product.js';
import { hashToken } from '../../utils/crypto.js';
import { scopeQueryByActor } from '../../utils/rls.js';
import { escapeRegex } from '../products/product.query.js';
import {
  assertValidStatusTransition,
  calculateOrderPricing,
} from './order.logic.js';

const MAX_ITEM_QUANTITY = 1000;

function aggregateOrderItems(rawItems) {
  const merged = new Map();
  for (const item of rawItems) {
    const prev = merged.get(item.productId) || 0;
    const next = prev + item.quantity;
    if (next > MAX_ITEM_QUANTITY) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        `Total quantity for a single product cannot exceed ${MAX_ITEM_QUANTITY}`,
        undefined,
        { exposeDetails: true }
      );
    }
    merged.set(item.productId, next);
  }
  return Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, quantity]) => ({ productId, quantity }));
}

function sanitizeOrderForRole(orderDoc, role) {
  const obj = typeof orderDoc?.toJSON === 'function' ? orderDoc.toJSON() : { ...orderDoc };
  if (role !== 'admin' && Array.isArray(obj.statusHistory)) {
    obj.statusHistory = obj.statusHistory.map(({ changedBy: _hidden, ...rest }) => rest);
  }
  return obj;
}

export function createOrderService({ mailer, logger }) {
  async function rollbackDecrements(decremented) {
    if (decremented.length === 0) return;
    try {
      await Product.bulkWrite(
        decremented.map((entry) => ({
          updateOne: {
            filter: { _id: entry.productId },
            update: { $inc: { stock: entry.quantity } },
          },
        })),
        { ordered: false }
      );
    } catch (err) {
      logger?.error(
        { errMessage: err?.message },
        'Failed to roll back product stock'
      );
    }
  }

  async function placeOrder(
    actor,
    { items: rawItems, shippingAddress },
    { idempotencyKey } = {}
  ) {
    const requestedItems = aggregateOrderItems(rawItems);

    let keyHash;
    let requestHash;
    if (idempotencyKey !== undefined) {
      const trimmedKey = String(idempotencyKey).trim();
      if (trimmedKey.length < 8 || trimmedKey.length > 128) {
        throw new AppError(
          422,
          'INVALID_IDEMPOTENCY_KEY',
          'Idempotency-Key must be between 8 and 128 characters'
        );
      }
      keyHash = hashToken(trimmedKey);
      requestHash = hashToken(JSON.stringify({ requestedItems, shippingAddress }));

      const existing = await Order.findOne({
        user: actor.id,
        idempotencyKeyHash: keyHash,
      }).select('+idempotencyRequestHash');

      if (existing) {
        if (existing.idempotencyRequestHash !== requestHash) {
          throw new AppError(
            422,
            'IDEMPOTENCY_KEY_REUSED',
            'Idempotency key reused with a different order payload'
          );
        }
        return {
          order: sanitizeOrderForRole(existing, actor.role),
          replayed: true,
        };
      }
    }

    const decremented = [];
    const pricedEntries = [];

    try {
      for (const reqItem of requestedItems) {
        const claimedProduct = await Product.findOneAndUpdate(
          {
            _id: reqItem.productId,
            isActive: true,
            stock: mongoose.trusted({ $gte: reqItem.quantity }),
          },
          { $inc: { stock: -reqItem.quantity } },
          { returnDocument: 'after' }
        );

        if (!claimedProduct) {
          const existing = await Product.findById(reqItem.productId).lean();
          if (!existing || !existing.isActive) {
            throw new AppError(
              404,
              'PRODUCT_NOT_FOUND',
              'One or more requested products do not exist or are inactive'
            );
          }
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Insufficient stock for ${existing.name}`
          );
        }

        decremented.push({
          productId: claimedProduct._id,
          quantity: reqItem.quantity,
        });
        pricedEntries.push({
          product: claimedProduct,
          quantity: reqItem.quantity,
        });
      }

      const { items, totalAmount } = calculateOrderPricing(pricedEntries);
      const order = await Order.create({
        user: actor.id,
        items,
        totalAmount,
        status: 'Pending',
        statusHistory: [
          { status: 'Pending', changedBy: actor.id, note: 'Order placed' },
        ],
        shippingAddress,
        ...(keyHash
          ? { idempotencyKeyHash: keyHash, idempotencyRequestHash: requestHash }
          : {}),
      });

      try {
        await mailer.sendOrderConfirmationEmail({
          to: actor.email,
          name: actor.name,
          orderNumber: order.orderNumber,
          items: order.items,
          totalAmount: order.totalAmount,
        });
      } catch (mailErr) {
        logger?.warn(
          { orderId: order._id.toString(), errMessage: mailErr?.message },
          'Order confirmation email failed'
        );
      }

      return { order: sanitizeOrderForRole(order, actor.role), replayed: false };
    } catch (err) {
      await rollbackDecrements(decremented);
      if (err?.code === 11000 && keyHash) {
        const winner = await Order.findOne({
          user: actor.id,
          idempotencyKeyHash: keyHash,
        }).select('+idempotencyRequestHash');
        if (winner) {
          if (winner.idempotencyRequestHash !== requestHash) {
            throw new AppError(
              422,
              'IDEMPOTENCY_KEY_REUSED',
              'Idempotency key reused with a different order payload'
            );
          }
          return {
            order: sanitizeOrderForRole(winner, actor.role),
            replayed: true,
          };
        }
      }
      throw err;
    }
  }

  async function listMyOrders(actor, query) {
    const baseFilter = {};
    if (query.status) baseFilter.status = query.status;
    const filter = scopeQueryByActor(baseFilter, actor, 'user');
    const skip = (query.page - 1) * query.pageSize;

    const [rows, totalItems] = await Promise.all([
      Order.find(filter)
        .select('-idempotencyKeyHash -idempotencyRequestHash -__v')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.pageSize)
        .lean(),
      Order.countDocuments(filter),
    ]);

    return {
      data: rows.map((row) => sanitizeOrderForRole(row, actor.role)),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async function getOrderById(actor, orderId) {
    const filter = scopeQueryByActor({ _id: orderId }, actor, 'user');
    const order = await Order.findOne(filter).populate(
      'user',
      'name email phone'
    );
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    return sanitizeOrderForRole(order, actor.role);
  }

  async function listAllOrders(query) {
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.orderNumber = mongoose.trusted({
        $regex: escapeRegex(query.search),
        $options: 'i',
      });
    }
    const skip = (query.page - 1) * query.pageSize;

    const [data, totalItems] = await Promise.all([
      Order.find(filter)
        .select('-idempotencyKeyHash -idempotencyRequestHash -__v')
        .populate('user', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.pageSize)
        .lean(),
      Order.countDocuments(filter),
    ]);

    return {
      data,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async function updateOrderStatus(adminActor, orderId, { status, note }) {
    const current = await Order.findById(orderId);
    if (!current) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    assertValidStatusTransition(current.status, status);

    const updated = await Order.findOneAndUpdate(
      { _id: orderId, status: current.status },
      {
        $set: { status },
        $push: {
          statusHistory: {
            status,
            changedBy: adminActor.id,
            note: note || '',
          },
        },
      },
      { returnDocument: 'after' }
    ).populate('user', 'name email phone');

    if (!updated) {
      throw new AppError(
        409,
        'ORDER_CONCURRENT_MODIFICATION',
        'Order status was modified concurrently, please retry'
      );
    }

    if (status === 'Cancelled' && updated.items.length > 0) {
      try {
        await Product.bulkWrite(
          updated.items.map((item) => ({
            updateOne: {
              filter: { _id: item.product },
              update: { $inc: { stock: item.quantity } },
            },
          })),
          { ordered: false }
        );
      } catch (err) {
        logger?.error(
          { orderId: updated._id.toString(), errMessage: err?.message },
          'Bulk stock restoration failed on order cancellation'
        );
      }
    }

    if (updated.user?.email) {
      try {
        await mailer.sendOrderStatusUpdateEmail({
          to: updated.user.email,
          name: updated.user.name,
          orderNumber: updated.orderNumber,
          status: updated.status,
          note: note || '',
        });
      } catch (mailErr) {
        logger?.warn(
          { orderId: updated._id.toString(), errMessage: mailErr?.message },
          'Order status update email failed'
        );
      }
    }

    return updated.toJSON();
  }

  return {
    placeOrder,
    listMyOrders,
    getOrderById,
    listAllOrders,
    updateOrderStatus,
  };
}
