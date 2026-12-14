import { ArrowLeft01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountSidebarShell } from '../components/account/AccountSidebarShell.jsx';
import {
  ORDER_TIMELINE_STEPS,
  OrderStatusBadge,
} from '../components/orders/OrderStatusBadge.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { formatOrderDateTime, formatPrice } from '../lib/formatters.js';
import { downloadOrderInvoice, extractInvoiceErrorMessage } from '../lib/orderInvoice.js';
import { OBJECT_ID_PATTERN } from '../lib/orderValidation.js';

function sortChronologicalHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .map((entry, idx) => ({
      ...entry,
      _idx: idx,
      _ms: entry?.changedAt ? new Date(entry.changedAt).getTime() : 0,
    }))
    .sort((a, b) => {
      const aTime = Number.isFinite(a._ms) ? a._ms : 0;
      const bTime = Number.isFinite(b._ms) ? b._ms : 0;
      return aTime !== bTime ? aTime - bTime : a._idx - b._idx;
    });
}

/** Renders full order receipt, shipping destination, and status progression timeline. */
export function OrderDetailPage() {
  const { id } = useParams();
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const auth = useAuth();
  const validId = OBJECT_ID_PATTERN.test(String(id || ''));
  const userId = auth.user?.id || auth.user?._id || '';
  const userScope = userId || 'anon';

  async function handleDownloadInvoice(order) {
    setDownloadingInvoice(true);
    try {
      const filename = await downloadOrderInvoice(order._id, order.orderNumber);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(await extractInvoiceErrorMessage(err));
    } finally {
      setDownloadingInvoice(false);
    }
  }

  const { data: order, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['order-detail', userScope, id],
    queryFn: async () => {
      const res = await api.get(`/orders/${encodeURIComponent(id)}`);
      return res.data?.order || null;
    },
    enabled: validId && Boolean(userId),
    retry: false,
  });

  if (auth.isLoading || (validId && isLoading)) {
    return (
      <AccountSidebarShell activePath="/orders">
        <div className="space-y-6" aria-busy="true" aria-label="Loading order details">
          <div className="h-24 animate-pulse rounded-[var(--radius-lg)] border border-border bg-surface-muted" />
          <div className="h-64 animate-pulse rounded-[var(--radius-lg)] border border-border bg-surface-muted" />
        </div>
      </AccountSidebarShell>
    );
  }

  const errorStatus = error?.response?.status;
  const isNotFound =
    !validId ||
    errorStatus === 404 ||
    errorStatus === 403 ||
    (!isError && !order);

  if (isNotFound) {
    return (
      <AccountSidebarShell activePath="/orders">
        <section className="mx-auto max-w-2xl py-8">
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center">
            <h1 className="font-display text-3xl text-ink">Order not found</h1>
            <p className="mt-2 text-sm text-ink-muted">
              {error?.response?.data?.error?.message ||
                'This order could not be located or you do not have access to it.'}
            </p>
            <Button asChild variant="primary" size="md" className="mt-6">
              <Link to="/orders">Back to order history</Link>
            </Button>
          </div>
        </section>
      </AccountSidebarShell>
    );
  }

  if (isError) {
    return (
      <AccountSidebarShell activePath="/orders">
        <section className="mx-auto max-w-2xl py-8">
          <div
            role="alert"
            className="rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft p-8 text-center"
          >
            <h1 className="font-display text-2xl text-danger">Unable to load order</h1>
            <p className="mt-2 text-sm text-danger">
              {error?.response?.data?.error?.message ||
                'A temporary server error prevented loading this order.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button type="button" variant="outline" size="md" onClick={() => refetch()}>
                Retry
              </Button>
              <Button asChild variant="primary" size="md">
                <Link to="/orders">Back to orders</Link>
              </Button>
            </div>
          </div>
        </section>
      </AccountSidebarShell>
    );
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const history = sortChronologicalHistory(order.statusHistory);
  const shipping = order.shippingAddress || {};
  const isCancelled = order.status === 'Cancelled';
  const activeStepIndex = ORDER_TIMELINE_STEPS.indexOf(order.status);

  return (
    <AccountSidebarShell activePath="/orders">
      <section className="space-y-8" aria-labelledby="order-detail-heading">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <Link to="/products" className="hover:text-primary">
          Catalog
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/orders" className="hover:text-primary">
          Order History
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">{order.orderNumber}</span>
      </nav>

      <header className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="order-detail-heading" className="font-display text-3xl text-ink sm:text-4xl">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-sm text-ink-muted">
            Placed on {formatOrderDateTime(order.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={downloadingInvoice}
            icon={<Download className="h-4 w-4" aria-hidden="true" />}
            onClick={() => handleDownloadInvoice(order)}
          >
            {downloadingInvoice ? 'Preparing PDF...' : 'Download Invoice PDF'}
          </Button>
          <Button
            asChild
            variant="outline"
            size="md"
            icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
          >
            <Link to="/orders">Back to orders</Link>
          </Button>
        </div>
      </header>

      <section
        aria-labelledby="order-progress-heading"
        className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-7"
      >
        <h2 id="order-progress-heading" className="font-display text-2xl text-ink">
          Dispatch Progress
        </h2>

        {isCancelled ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
            <HugeiconsIcon icon={Cancel01Icon} size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>This order has been cancelled and reserved stock was released.</span>
          </div>
        ) : activeStepIndex === -1 ? (
          <div className="mt-4 rounded-[var(--radius-md)] border border-border bg-bg px-4 py-3 text-sm text-ink">
            Current order status: <span className="font-semibold">{order.status}</span>
          </div>
        ) : (
          <ol
            aria-label="Order fulfillment milestones"
            className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {ORDER_TIMELINE_STEPS.map((step, index) => {
              const reached = activeStepIndex >= index;
              return (
                <li
                  key={step}
                  aria-current={order.status === step ? 'step' : undefined}
                  className={
                    reached
                      ? 'rounded-[var(--radius-md)] border border-primary/40 bg-surface-accent px-3.5 py-3 text-sm font-semibold text-primary'
                      : 'rounded-[var(--radius-md)] border border-border bg-bg px-3.5 py-3 text-sm text-ink-muted'
                  }
                >
                  <span className="block text-xs opacity-75">Step {index + 1}</span>
                  <span className="mt-0.5 block">{step}</span>
                </li>
              );
            })}
          </ol>
        )}

        {history.length > 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Status Timeline
            </h3>
            <ol className="mt-3 space-y-3">
              {history.map((entry, idx) => {
                const isLatest = idx === history.length - 1;
                return (
                  <li
                    key={`${entry.status}-${entry._idx}`}
                    aria-current={isLatest ? 'step' : undefined}
                    className={
                      isLatest
                        ? 'flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-primary/40 bg-surface-accent px-4 py-3 sm:flex-row sm:items-center sm:justify-between'
                        : 'flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-border bg-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between'
                    }
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <OrderStatusBadge status={entry.status} />
                      {isLatest && (
                        <Badge variant="primary" className="text-xs">
                          Latest update
                        </Badge>
                      )}
                      {entry.note && <span className="text-sm text-ink">{entry.note}</span>}
                    </div>
                    <span className="text-xs text-ink-muted tabular-nums">
                      {formatOrderDateTime(entry.changedAt)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <section
          aria-labelledby="order-items-heading"
          className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-7"
        >
          <h2 id="order-items-heading" className="font-display text-2xl text-ink">
            Ordered Items
          </h2>

          <ul className="mt-4 divide-y divide-border">
            {items.map((item, idx) => {
              const unitPrice = Number(item.unitPrice) || 0;
              const qty = Number(item.quantity) || 0;
              const lineSubtotal = unitPrice * qty;
              const productId = item.product ? String(item.product) : '';
              const hasProductLink = OBJECT_ID_PATTERN.test(productId);

              return (
                <li
                  key={`${productId || item.name}-${idx}`}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div className="space-y-0.5">
                    {hasProductLink ? (
                      <Link
                        to={`/products/${encodeURIComponent(productId)}`}
                        className="font-medium text-ink hover:text-primary"
                      >
                        {item.name}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">{item.name}</span>
                    )}
                    <p className="text-xs text-ink-muted tabular-nums">
                      <span>{formatPrice(unitPrice)}</span> × {qty}
                    </p>
                  </div>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatPrice(lineSubtotal)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-base font-semibold text-ink tabular-nums">
            <span>Total paid</span>
            <span className="text-xl text-primary">{formatPrice(order.totalAmount)}</span>
          </div>
        </section>

        <section
          aria-labelledby="shipping-address-heading"
          className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-7"
        >
          <h2 id="shipping-address-heading" className="font-display text-2xl text-ink">
            Shipping Destination
          </h2>
          <address className="mt-4 space-y-1.5 text-sm not-italic text-ink-muted">
            <p className="font-semibold text-ink">{shipping.fullName || 'Customer'}</p>
            {shipping.phone && <p className="tabular-nums">{shipping.phone}</p>}
            {shipping.street && <p>{shipping.street}</p>}
            {(shipping.city || shipping.postalCode) && (
              <p>
                {[shipping.city, shipping.postalCode].filter(Boolean).join(', ')}
              </p>
            )}
            {shipping.country && <p>{shipping.country}</p>}
          </address>
        </section>
      </div>
      </section>
    </AccountSidebarShell>
  );
}
