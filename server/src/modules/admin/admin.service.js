import mongoose from 'mongoose';
import { AppError } from '../../middleware/errorHandler.js';
import { Order } from '../../models/Order.js';
import { Product } from '../../models/Product.js';
import { User } from '../../models/User.js';
import { escapeRegex } from '../products/product.query.js';
import { formatDashboardStats } from './admin.stats.js';

export function createAdminService() {
  async function getDashboardStats() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      verifiedUsers,
      totalProducts,
      statusBuckets,
      dailyBuckets,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ isVerified: true }),
      Product.countDocuments({ isActive: true }),
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            revenue: { $sum: '$totalAmount' },
          },
        },
      ]),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: thirtyDaysAgo },
            status: { $ne: 'Cancelled' },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            orders: { $sum: 1 },
            revenue: { $sum: '$totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    return formatDashboardStats({
      totalUsers,
      activeUsers,
      verifiedUsers,
      totalProducts,
      statusBuckets,
      dailyBuckets,
    });
  }

  async function listUsers(query) {
    const filter = {};
    if (query.role) filter.role = query.role;
    if (query.isActive !== undefined) filter.isActive = query.isActive;
    if (query.search) {
      const pattern = escapeRegex(query.search);
      filter.$or = [
        { name: mongoose.trusted({ $regex: pattern, $options: 'i' }) },
        { email: mongoose.trusted({ $regex: pattern, $options: 'i' }) },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, totalItems] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.pageSize),
      User.countDocuments(filter),
    ]);

    return {
      data: data.map((u) => u.toJSON()),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async function getUserById(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const [agg] = await Order.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(userId),
          status: { $ne: 'Cancelled' },
        },
      },
      {
        $group: {
          _id: '$user',
          totalOrders: { $sum: 1 },
          totalSpent: { $sum: '$totalAmount' },
        },
      },
    ]);

    return {
      user: user.toJSON(),
      orderSummary: {
        totalOrders: agg?.totalOrders || 0,
        totalSpent: Math.round((agg?.totalSpent || 0) * 100) / 100,
      },
    };
  }

  async function updateUserStatus(adminId, targetUserId, { isActive }) {
    if (adminId === targetUserId) {
      throw new AppError(
        409,
        'CANNOT_MODIFY_SELF',
        'Administrators cannot activate or deactivate their own account'
      );
    }

    const update = {
      $set: { isActive },
      ...(!isActive ? { $inc: { tokenVersion: 1 } } : {}),
    };

    const user = await User.findByIdAndUpdate(targetUserId, update, {
      returnDocument: 'after',
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    return user.toJSON();
  }

  async function deleteUser(adminId, targetUserId) {
    if (adminId === targetUserId) {
      throw new AppError(
        409,
        'CANNOT_DELETE_SELF',
        'Administrators cannot delete their own account'
      );
    }

    const target = await User.findById(targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (target.role === 'admin') {
      throw new AppError(
        409,
        'CANNOT_DELETE_ADMIN',
        'Administrator accounts cannot be deleted via this endpoint'
      );
    }

    const hasOrders = await Order.exists({ user: targetUserId });
    if (hasOrders) {
      throw new AppError(
        409,
        'USER_HAS_ORDERS',
        'Cannot delete a user with existing order history; deactivate account instead'
      );
    }

    await target.deleteOne();
  }

  return {
    getDashboardStats,
    listUsers,
    getUserById,
    updateUserStatus,
    deleteUser,
  };
}
