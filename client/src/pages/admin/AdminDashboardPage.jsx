import {
  ArrowUpRight01Icon,
  ChartHistogramIcon,
  PackageOpenIcon,
  ShoppingCart01Icon,
  UserMultiple02Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AdminSidebarShell } from '../../components/admin/AdminSidebarShell.jsx';
import { OrderStatusBadge, ORDER_STATUS_OPTIONS } from '../../components/orders/OrderStatusBadge.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { formatPrice } from '../../lib/formatters.js';

/** Renders organization KPIs, order status buckets, and 30-day revenue ledger for administrators. */
export function AdminDashboardPage() {
  const auth = useAuth();

  const { data: stats, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['admin-dashboard', auth.user?.id || 'admin'],
    queryFn: async () => {
      const res = await api.get('/admin/dashboard');
      return res.data;
    },
    enabled: Boolean(auth.user?.id),
    staleTime: 20_000,
  });

  const ordersByStatus = stats?.ordersByStatus || {};
  const dailySales = Array.isArray(stats?.salesStats?.dailySales) ? stats.salesStats.dailySales : [];

  const kpiTiles = [
    {
      label: 'Total Users',
      value: isLoading ? '—' : String(stats?.totalUsers ?? 0),
      hint: isLoading
        ? 'Loading members...'
        : `${stats?.activeUsers ?? 0} active · ${stats?.verifiedUsers ?? 0} verified`,
      icon: UserMultiple02Icon,
      href: '/admin/users',
    },
    {
      label: 'Available Products',
      value: isLoading ? '—' : String(stats?.totalProducts ?? 0),
      hint: 'Active catalog items',
      icon: PackageOpenIcon,
      href: '/admin/products',
    },
    {
      label: 'Total Orders',
      value: isLoading ? '—' : String(stats?.totalOrders ?? 0),
      hint: isLoading
        ? 'Loading order counts...'
        : `${stats?.pendingOrders ?? 0} pending · ${stats?.completedOrders ?? 0} completed · ${stats?.cancelledOrders ?? 0} cancelled`,
      icon: ShoppingCart01Icon,
      href: '/admin/orders',
    },
    {
      label: 'Gross Revenue',
      value: isLoading ? '—' : formatPrice(stats?.salesStats?.grossRevenue ?? 0),
      hint: isLoading
        ? 'Calculating sales...'
        : `Delivered: ${formatPrice(stats?.salesStats?.deliveredRevenue ?? 0)}`,
      icon: ChartHistogramIcon,
      href: '/admin/orders',
    },
  ];

  return (
    <AdminSidebarShell activePath="/admin">
      <div className="space-y-8">
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl text-ink sm:text-4xl">Admin Dashboard</h1>
              <Badge variant="primary">Administrator</Badge>
            </div>
            <p className="text-sm text-ink-muted">
              Centralized metrics across inventory stock, customer accounts, orders, and sales.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Refresh metrics"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              {isFetching && !isLoading ? 'Refreshing...' : 'Refresh'}
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/categories">Categories</Link>
            </Button>
            <Button asChild variant="primary" size="sm">
              <Link to="/admin/products">Manage products</Link>
            </Button>
          </div>
        </header>

        {isError ? (
          <div
            role="alert"
            className="rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft p-6 text-center"
          >
            <p className="text-sm font-medium text-danger">
              {error?.response?.data?.error?.message || 'Failed to load admin metrics.'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpiTiles.map((tile) => (
                <Link
                  key={tile.label}
                  to={tile.href}
                  className="group rounded-[var(--radius-lg)] border border-border bg-surface p-4 transition-colors hover:border-primary sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-ink-muted">
                    <span className="text-xs font-medium uppercase tracking-wide">
                      {tile.label}
                    </span>
                    <HugeiconsIcon
                      icon={tile.icon}
                      size={18}
                      strokeWidth={1.7}
                      className="text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-display text-3xl text-ink tabular-nums group-hover:text-primary">
                    {tile.value}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted tabular-nums">{tile.hint}</p>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_1.3fr] xl:items-start">
              <section
                aria-labelledby="status-breakdown-heading"
                className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h2 id="status-breakdown-heading" className="font-display text-2xl text-ink">
                    Order Lifecycle
                  </h2>
                  <Link
                    to="/admin/orders"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Manage orders
                    <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                  </Link>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {ORDER_STATUS_OPTIONS.map((status) => (
                    <li key={status}>
                      <Link
                        to={`/admin/orders?status=${encodeURIComponent(status)}`}
                        aria-label={`${status}: ${isLoading ? 'loading' : String(ordersByStatus[status] ?? 0)} orders`}
                        className="flex items-center justify-between rounded-[var(--radius-md)] border border-border bg-bg px-3.5 py-2.5 transition-colors hover:border-primary"
                      >
                        <OrderStatusBadge status={status} />
                        <span className="text-base font-semibold text-ink tabular-nums">
                          {isLoading ? '—' : String(ordersByStatus[status] ?? 0)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              <section
                aria-labelledby="sales-ledger-heading"
                className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
              >
                <h2
                  id="sales-ledger-heading"
                  className="border-b border-border pb-3 font-display text-2xl text-ink"
                >
                  30-Day Sales Activity
                </h2>

                {isLoading ? (
                  <div className="mt-4 space-y-2.5" aria-busy="true">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className="h-12 animate-pulse rounded-[var(--radius-md)] bg-surface-muted"
                      />
                    ))}
                  </div>
                ) : dailySales.length === 0 ? (
                  <p className="py-8 text-center text-sm text-ink-muted">
                    No non-cancelled orders recorded in the last 30 days yet.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-border text-xs uppercase text-ink-muted">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Date</th>
                          <th className="py-2 px-3 font-medium">Orders</th>
                          <th className="py-2 pl-3 text-right font-medium">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border tabular-nums">
                        {dailySales.slice(-10).reverse().map((day) => (
                          <tr key={day.date}>
                            <td className="py-2.5 pr-4 font-medium text-ink">{day.date}</td>
                            <td className="py-2.5 px-3 text-ink-muted">{day.orders}</td>
                            <td className="py-2.5 pl-3 text-right font-semibold text-ink">
                              {formatPrice(day.revenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AdminSidebarShell>
  );
}
