import { describe, expect, it } from 'vitest';
import { formatDashboardStats } from '../../src/modules/admin/admin.stats.js';
import {
  changePasswordSchema,
  updateProfileSchema,
} from '../../src/modules/users/user.schema.js';

describe('admin dashboard stats & user profile schemas (unit)', () => {
  it('formats dashboard KPIs with zero-filled status buckets and rounded revenue', () => {
    const formatted = formatDashboardStats({
      totalUsers: 12,
      totalProducts: 30,
      statusBuckets: [
        { _id: 'Pending', count: 2, revenue: 120.5 },
        { _id: 'Delivered', count: 5, revenue: 500.25 },
        { _id: 'Cancelled', count: 1, revenue: 99.99 },
      ],
      dailyBuckets: [
        { _id: '2026-12-11', orders: 3, revenue: 300.5 },
        { _id: '2026-12-12', orders: 4, revenue: 320.25 },
      ],
    });

    expect(formatted.totalUsers).toBe(12);
    expect(formatted.activeUsers).toBe(0);
    expect(formatted.verifiedUsers).toBe(0);
    expect(formatted.totalProducts).toBe(30);
    expect(formatted.totalOrders).toBe(8);
    expect(formatted.ordersByStatus).toEqual({
      Pending: 2,
      Processing: 0,
      Shipped: 0,
      Delivered: 5,
      Cancelled: 1,
    });
    expect(formatted.pendingOrders).toBe(2);
    expect(formatted.completedOrders).toBe(5);
    expect(formatted.cancelledOrders).toBe(1);
    expect(formatted.salesStats.grossRevenue).toBe(620.75);
    expect(formatted.salesStats.deliveredRevenue).toBe(500.25);
    expect(formatted.salesStats.dailySales).toHaveLength(2);
  });

  it('rejects mass-assignment fields on updateProfileSchema and weak passwords on changePasswordSchema', () => {
    expect(
      updateProfileSchema.safeParse({
        name: 'Alice Updated',
        role: 'admin',
      }).success
    ).toBe(false);

    expect(
      updateProfileSchema.safeParse({
        name: 'Alice Updated',
        phone: '+1 555 010 2233',
      }).success
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword1',
        newPassword: 'weak',
      }).success
    ).toBe(false);
  });
});
