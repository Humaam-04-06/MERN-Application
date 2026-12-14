import {
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AccountSidebarShell } from '../components/account/AccountSidebarShell.jsx';
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { api } from '../lib/api.js';
import { formatOrderDate, formatPrice } from '../lib/formatters.js';

const ACTIVE_ORDER_STATUSES = ['Pending', 'Processing', 'Shipped'];

/** Displays signed-in customer order stats, queued cart metrics, and recent dispatches. */
export function DashboardPage() {
  const auth = useAuth();
  const cart = useCart();
  const userId = auth.user?.id || auth.user?._id || '';
  const userScope = userId || 'anon';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-orders', userScope, '', 1],
    queryFn: async () => {
      const res = await api.get('/orders/my', {
        params: { page: 1, pageSize: 10 },
      });
      return res.data;
    },
    enabled: Boolean(userId),
    staleTime: 15_000,
  });

  const { data: statusCounts } = useQuery({
    queryKey: ['my-orders-counts', userScope],
    queryFn: async () => {
      const [pending, processing, shipped, delivered] = await Promise.all([
        ...ACTIVE_ORDER_STATUSES.map((status) =>
          api
            .get('/orders/my', { params: { status, page: 1, pageSize: 1 } })
            .then((r) => Number(r.data?.pagination?.totalItems ?? 0) || 0)
        ),
        api
          .get('/orders/my', { params: { status: 'Delivered', page: 1, pageSize: 1 } })
          .then((r) => Number(r.data?.pagination?.totalItems ?? 0) || 0),
      ]);
      return {
        activeCount: pending + processing + shipped,
        deliveredCount: delivered,
      };
    },
    enabled: Boolean(userId),
    staleTime: 15_000,
  });

  const recentOrders = Array.isArray(data?.data) ? data.data : [];
  const totalOrders = Number(data?.pagination?.totalItems ?? recentOrders.length) || 0;
  const activeCount =
    statusCounts?.activeCount ??
    recentOrders.filter((order) => ACTIVE_ORDER_STATUSES.includes(order.status)).length;
  const deliveredCount =
    statusCounts?.deliveredCount ??
    recentOrders.filter((order) => order.status === 'Delivered').length;

  const statTiles = [
    {
      label: 'Total Orders',
      value: isLoading ? '—' : String(totalOrders),
      hint: 'All recorded customer dispatches',
    },
    {
      label: 'In Progress',
      value: isLoading ? '—' : String(activeCount),
      hint: 'Pending, processing, or shipped',
    },
    {
      label: 'Delivered',
      value: isLoading ? '—' : String(deliveredCount),
      hint: 'Completed stockroom deliveries',
    },
    {
      label: 'Queued Cart',
      value: String(cart.totalItems),
      hint: cart.totalItems > 0 ? `${formatPrice(cart.subtotal)} subtotal` : 'No items queued',
    },
  ];

  return (
    <AccountSidebarShell activePath="/dashboard">
      <div className="space-y-8">
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl text-ink sm:text-4xl">User Dashboard</h1>
              <Badge variant={auth.user?.isEmailVerified ? 'primary' : 'peach'}>
                {auth.user?.isEmailVerified ? 'Verified Account' : 'Customer'}
              </Badge>
            </div>
            <p className="text-sm text-ink-muted">
              Welcome back, <span className="font-semibold text-ink">{auth.user?.name || 'Member'}</span>.
              Monitor your orders, cart queue, and account security from one workspace.
            </p>
          </div>

          <Button asChild variant="primary" size="sm">
            <Link to="/products">Browse catalog</Link>
          </Button>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statTiles.map((tile) => (
            <div
              key={tile.label}
              className="rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:p-5"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
                {tile.label}
              </p>
              <p className="mt-2 font-display text-3xl text-ink tabular-nums">{tile.value}</p>
              <p className="mt-1 text-xs text-ink-muted">{tile.hint}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.45fr_1fr] xl:items-start">
          <section
            aria-labelledby="recent-orders-heading"
            className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <h2 id="recent-orders-heading" className="font-display text-2xl text-ink">
                Recent Orders
              </h2>
              <Link
                to="/orders"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                View all orders
                <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </div>

            {isLoading ? (
              <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading recent orders">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-16 animate-pulse rounded-[var(--radius-md)] bg-surface-muted"
                  />
                ))}
              </div>
            ) : isError ? (
              <div
                role="alert"
                className="mt-4 rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft p-5 text-center"
              >
                <p className="text-sm font-medium text-danger">
                  {error?.response?.data?.error?.message || 'Unable to load order stats right now.'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : recentOrders.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-ink-muted">
                  You have not placed any stockroom orders yet.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link to="/products">Start an order</Link>
                </Button>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {recentOrders.slice(0, 5).map((order) => (
                  <li key={order._id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/orders/${encodeURIComponent(String(order._id))}`}
                          className="font-display text-lg text-ink hover:text-primary"
                        >
                          {order.orderNumber}
                        </Link>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <p className="text-xs text-ink-muted">
                        Placed {formatOrderDate(order.createdAt)} ·{' '}
                        {Array.isArray(order.items) ? order.items.length : 0}{' '}
                        {(order.items?.length || 0) === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                    <span className="text-base font-semibold text-ink tabular-nums">
                      {formatPrice(order.totalAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="account-snapshot-heading"
            className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
          >
            <h2 id="account-snapshot-heading" className="font-display text-2xl text-ink">
              Account Snapshot
            </h2>

            <dl className="mt-4 space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">Email</dt>
                <dd className="truncate font-medium text-ink">{auth.user?.email}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">Contact phone</dt>
                <dd className="font-medium text-ink tabular-nums">
                  {auth.user?.phone || 'Not set'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">Two-factor auth</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-ink">
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={15}
                    strokeWidth={1.8}
                    className={auth.user?.mfaEnabled ? 'text-primary' : 'text-ink-muted'}
                    aria-hidden="true"
                  />
                  {auth.user?.mfaEnabled ? `${auth.user.mfaMethod?.toUpperCase()} active` : 'Off'}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-col gap-2.5 border-t border-border pt-5">
              <Button asChild variant="outline" size="md" className="w-full">
                <Link to="/profile">Edit profile &amp; security</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="md"
                className="w-full"
                icon={<HugeiconsIcon icon={ShoppingCart01Icon} size={16} strokeWidth={1.8} />}
              >
                <Link to="/cart">Open shopping cart ({cart.totalItems})</Link>
              </Button>
            </div>
          </section>
        </div>
      </div>
    </AccountSidebarShell>
  );
}
