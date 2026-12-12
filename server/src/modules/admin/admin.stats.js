import { ORDER_STATUSES } from '../../models/Order.js';

/**
 * Normalizes dashboard counts and revenue metrics with zero-filled status buckets.
 */
export function formatDashboardStats({
  totalUsers = 0,
  activeUsers = 0,
  verifiedUsers = 0,
  totalProducts = 0,
  statusBuckets = [],
  dailyBuckets = [],
}) {
  const ordersByStatus = {};
  for (const status of ORDER_STATUSES) {
    ordersByStatus[status] = 0;
  }

  let totalOrders = 0;
  let grossRevenue = 0;
  let deliveredRevenue = 0;

  for (const bucket of statusBuckets) {
    if (!ORDER_STATUSES.includes(bucket._id)) continue;
    const count = Number(bucket.count) || 0;
    const rev = Number(bucket.revenue) || 0;

    ordersByStatus[bucket._id] = count;
    totalOrders += count;

    if (bucket._id !== 'Cancelled') {
      grossRevenue += rev;
    }
    if (bucket._id === 'Delivered') {
      deliveredRevenue += rev;
    }
  }

  const dailySales = dailyBuckets.map((b) => ({
    date: b._id,
    orders: Number(b.orders) || 0,
    revenue: Math.round((Number(b.revenue) || 0) * 100) / 100,
  }));

  return {
    totalUsers,
    activeUsers,
    verifiedUsers,
    totalProducts,
    totalOrders,
    pendingOrders: ordersByStatus.Pending + ordersByStatus.Processing,
    completedOrders: ordersByStatus.Delivered,
    cancelledOrders: ordersByStatus.Cancelled,
    ordersByStatus,
    salesStats: {
      grossRevenue: Math.round(grossRevenue * 100) / 100,
      deliveredRevenue: Math.round(deliveredRevenue * 100) / 100,
      dailySales,
    },
  };
}
