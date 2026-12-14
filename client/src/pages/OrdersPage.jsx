import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  ShoppingBag01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountSidebarShell } from '../components/account/AccountSidebarShell.jsx';
import { ORDER_STATUS_OPTIONS, OrderStatusBadge } from '../components/orders/OrderStatusBadge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { api } from '../lib/api.js';
import { formatOrderDate, formatPrice } from '../lib/formatters.js';
import { downloadOrderInvoice, extractInvoiceErrorMessage } from '../lib/orderInvoice.js';

const PAGE_SIZE = 10;
const MAX_ORDER_PAGE = 1000;

function OrdersSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading order history">
      {Array.from({ length: 4 }, (_, idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-[var(--radius-lg)] border border-border bg-surface-muted"
        />
      ))}
    </div>
  );
}

/** Lists authenticated customer orders with status filtering, item previews, and pagination. */
export function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [downloadingId, setDownloadingId] = useState(null);
  const auth = useAuth();
  const cart = useCart();

  async function handleDownloadInvoice(order) {
    const targetId = String(order._id);
    setDownloadingId(targetId);
    try {
      const filename = await downloadOrderInvoice(order._id, order.orderNumber);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(await extractInvoiceErrorMessage(err));
    } finally {
      setDownloadingId(null);
    }
  }

  const rawStatus = searchParams.get('status') || '';
  const activeStatus = ORDER_STATUS_OPTIONS.includes(rawStatus) ? rawStatus : '';
  const rawPageParam = searchParams.get('page');
  const rawPage = Number(rawPageParam || 1);
  const currentPage =
    Number.isInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, MAX_ORDER_PAGE) : 1;

  const userId = auth.user?.id || auth.user?._id || '';
  const userScope = userId || 'anon';

  useEffect(() => {
    const hasInvalidStatus = Boolean(rawStatus && !activeStatus);
    const hasInvalidPage =
      rawPageParam !== null &&
      (!Number.isInteger(rawPage) || rawPage < 1 || rawPage > MAX_ORDER_PAGE || currentPage === 1);

    if (!hasInvalidStatus && !hasInvalidPage) return;

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (hasInvalidStatus) next.delete('status');
        if (currentPage <= 1) {
          next.delete('page');
        } else {
          next.set('page', String(currentPage));
        }
        return next;
      },
      { replace: true }
    );
  }, [rawStatus, activeStatus, rawPageParam, rawPage, currentPage, setSearchParams]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['my-orders', userScope, activeStatus, currentPage],
    queryFn: async () => {
      const params = {
        page: currentPage,
        pageSize: PAGE_SIZE,
        ...(activeStatus ? { status: activeStatus } : {}),
      };
      const res = await api.get('/orders/my', { params });
      return res.data;
    },
    enabled: Boolean(userId),
    placeholderData: (previousData) => previousData,
    staleTime: 15_000,
  });

  const orders = Array.isArray(data?.data) ? data.data : [];
  const pagination = data?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  };

  useEffect(() => {
    if (!isLoading && data && currentPage > pagination.totalPages && pagination.totalPages >= 1) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (pagination.totalPages <= 1) {
            next.delete('page');
          } else {
            next.set('page', String(pagination.totalPages));
          }
          return next;
        },
        { replace: true }
      );
    }
  }, [isLoading, data, currentPage, pagination.totalPages, setSearchParams]);

  const updateParams = (mutator) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      mutator(next);
      return next;
    });
  };

  const handleStatusChange = (status) => {
    updateParams((next) => {
      if (status) {
        next.set('status', status);
      } else {
        next.delete('status');
      }
      next.delete('page');
    });
  };

  return (
    <AccountSidebarShell activePath="/orders">
      <section className="space-y-8" aria-labelledby="orders-heading">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 id="orders-heading" className="font-display text-3xl text-ink sm:text-4xl">
            Order History
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Track stockroom dispatches, inspect itemized receipts, and review delivery milestones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {cart.totalItems > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link to="/cart">View cart ({cart.totalItems})</Link>
            </Button>
          )}
          <Button asChild variant="primary" size="sm">
            <Link to="/products">Browse catalog</Link>
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter orders by status"
          className="flex flex-wrap items-center gap-2"
        >
          <Button
            type="button"
            size="sm"
            variant={activeStatus === '' ? 'primary' : 'outline'}
            aria-pressed={activeStatus === ''}
            onClick={() => handleStatusChange('')}
          >
            All
          </Button>
          {ORDER_STATUS_OPTIONS.map((status) => (
            <Button
              key={status}
              type="button"
              size="sm"
              variant={activeStatus === status ? 'primary' : 'outline'}
              aria-pressed={activeStatus === status}
              onClick={() => handleStatusChange(status)}
            >
              {status}
            </Button>
          ))}
        </div>

        {isFetching && !isLoading && (
          <span role="status" aria-live="polite" className="text-xs text-ink-muted">
            Updating orders...
          </span>
        )}
      </div>

      {auth.isLoading || isLoading ? (
        <OrdersSkeleton />
      ) : isError ? (
        <div
          role="alert"
          className="rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft p-6 text-center"
        >
          <p className="text-sm font-medium text-danger">
            {error?.response?.data?.error?.message || 'Failed to load orders.'}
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
      ) : orders.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center sm:p-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-muted text-primary">
            <HugeiconsIcon icon={ShoppingBag01Icon} size={22} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-2xl text-ink">
            {activeStatus ? `No ${activeStatus.toLowerCase()} orders` : 'You have not placed any orders yet'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {activeStatus
              ? 'No orders match the selected status filter right now.'
              : 'Explore active STOW inventory to place your first dispatch order.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {activeStatus ? (
              <Button type="button" variant="outline" size="md" onClick={() => handleStatusChange('')}>
                Show all orders
              </Button>
            ) : (
              <Button asChild variant="primary" size="md">
                <Link to="/products">Start browsing</Link>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          aria-busy={isFetching}
          className={
            isFetching
              ? 'space-y-6 opacity-75 transition-opacity duration-200'
              : 'space-y-6 opacity-100 transition-opacity duration-200'
          }
        >
          <ul className="space-y-4" aria-label="Order list">
            {orders.map((order) => {
              const items = Array.isArray(order.items) ? order.items : [];
              const previewNames = items
                .slice(0, 2)
                .map((entry) => `${entry.name} x${entry.quantity}`)
                .join(', ');
              const overflowCount = Math.max(0, items.length - 2);
              const detailHref = `/orders/${encodeURIComponent(String(order._id))}`;

              return (
                <li key={order._id}>
                  <article className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-5 transition-colors hover:border-primary sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <Link
                          to={detailHref}
                          className="font-display text-xl text-ink hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          {order.orderNumber}
                        </Link>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <p className="text-xs text-ink-muted">
                        Placed {formatOrderDate(order.createdAt)} · {items.length}{' '}
                        {items.length === 1 ? 'line item' : 'line items'}
                      </p>
                      {previewNames && (
                        <p className="text-sm text-ink-muted">
                          {previewNames}
                          {overflowCount > 0 ? ` +${overflowCount} more` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 sm:border-t-0 sm:pt-0">
                      <span className="text-xl font-semibold text-ink tabular-nums">
                        {formatPrice(order.totalAmount)}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Download PDF invoice for ${order.orderNumber}`}
                          disabled={downloadingId === String(order._id)}
                          icon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => handleDownloadInvoice(order)}
                        >
                          {downloadingId === String(order._id) ? 'Downloading...' : 'Download PDF'}
                        </Button>
                        <Link
                          to={detailHref}
                          aria-label={`Inspect order ${order.orderNumber}`}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-bg px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          Inspect
                          <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>

          {pagination.totalPages > 1 && (
            <nav
              aria-label="Order history pagination"
              className="flex items-center justify-between border-t border-border pt-5"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
                onClick={() =>
                  updateParams((next) => {
                    next.set('page', String(Math.max(1, currentPage - 1)));
                  })
                }
              >
                Previous
              </Button>

              <span className="text-xs text-ink-muted tabular-nums">
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage >= pagination.totalPages}
                icon={<HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={1.8} />}
                onClick={() =>
                  updateParams((next) => {
                    next.set('page', String(Math.min(pagination.totalPages, currentPage + 1)));
                  })
                }
              >
                Next
              </Button>
            </nav>
          )}
        </div>
      )}
      </section>
    </AccountSidebarShell>
  );
}
