import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  PencilEdit02Icon,
  Search01Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminSidebarShell } from '../../components/admin/AdminSidebarShell.jsx';
import {
  ORDER_STATUS_OPTIONS,
  OrderStatusBadge,
} from '../../components/orders/OrderStatusBadge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog, DialogContent } from '../../components/ui/Dialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  extractAdminError,
  getAllowedOrderTransitions,
  validateOrderStatusUpdate,
} from '../../lib/adminValidation.js';
import { api } from '../../lib/api.js';
import { formatOrderDateTime, formatPrice } from '../../lib/formatters.js';
import { downloadOrderInvoice, extractInvoiceErrorMessage } from '../../lib/orderInvoice.js';
import { alertSuccess, confirmDialog } from '../../lib/sweetAlert.js';

const PAGE_SIZE = 10;
const MAX_PAGE = 1000;

/** Lists all customer orders for administrators with live detail inspection and status transitions. */
export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useAuth();
  const queryClient = useQueryClient();

  const rawStatus = searchParams.get('status') || '';
  const activeStatus = ORDER_STATUS_OPTIONS.includes(rawStatus) ? rawStatus : '';
  const urlSearch = (searchParams.get('search') || '').trim().slice(0, 60);
  const rawPageParam = searchParams.get('page');
  const parsedPage = Number(rawPageParam || 1);
  const currentPage =
    Number.isInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, MAX_PAGE) : 1;

  const isAdmin = auth.user?.role === 'admin';
  const adminScope = auth.user?.id || 'anon';

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [inspectOrderId, setInspectOrderId] = useState(null);

  const [statusOrder, setStatusOrder] = useState(null);
  const [awaitingCancelConfirm, setAwaitingCancelConfirm] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [statusErrors, setStatusErrors] = useState({});
  const [statusServerError, setStatusServerError] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [downloadingOrderId, setDownloadingOrderId] = useState(null);

  async function handleDownloadInvoice(order) {
    const targetId = String(order._id);
    setDownloadingOrderId(targetId);
    try {
      const filename = await downloadOrderInvoice(order._id, order.orderNumber);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(await extractInvoiceErrorMessage(err));
    } finally {
      setDownloadingOrderId(null);
    }
  }

  const statusErrorRef = useRef(null);
  const nextStatusRef = useRef(null);
  const statusNoteRef = useRef(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  // Canonicalize invalid URL parameters without mutating valid deep links.
  useEffect(() => {
    const rawSearchParam = searchParams.get('search');
    const hasInvalidStatus = Boolean(rawStatus && !activeStatus);
    const hasInvalidPage =
      rawPageParam !== null &&
      (!Number.isInteger(parsedPage) || parsedPage < 1 || parsedPage > MAX_PAGE || currentPage === 1);
    const hasUncanonicalSearch = rawSearchParam !== null && rawSearchParam !== urlSearch;

    if (!hasInvalidStatus && !hasInvalidPage && !hasUncanonicalSearch) return;

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (hasInvalidStatus) next.delete('status');
        if (hasUncanonicalSearch) {
          if (urlSearch) next.set('search', urlSearch);
          else next.delete('search');
        }
        if (currentPage <= 1) next.delete('page');
        else next.set('page', String(currentPage));
        return next;
      },
      { replace: true }
    );
  }, [rawStatus, activeStatus, rawPageParam, parsedPage, currentPage, urlSearch, searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim().slice(0, 60);
      if (trimmed === urlSearch) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) next.set('search', trimmed);
          else next.delete('search');
          next.delete('page');
          return next;
        },
        { replace: true }
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, setSearchParams]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['admin-orders', adminScope, activeStatus, urlSearch, currentPage],
    queryFn: async () => {
      const params = {
        page: currentPage,
        pageSize: PAGE_SIZE,
        ...(activeStatus ? { status: activeStatus } : {}),
        ...(urlSearch ? { search: urlSearch } : {}),
      };
      const res = await api.get('/orders', { params });
      return res.data;
    },
    enabled: isAdmin,
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });

  const orders = Array.isArray(data?.data) ? data.data : [];
  const pagination = data?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  };

  const cachedInspectOrder = useMemo(
    () => orders.find((row) => String(row._id) === inspectOrderId) || null,
    [orders, inspectOrderId]
  );

  const {
    data: liveInspectOrder,
    isError: isInspectError,
    error: inspectError,
  } = useQuery({
    queryKey: ['admin-order-detail', adminScope, inspectOrderId],
    queryFn: async () => {
      const res = await api.get(`/orders/${encodeURIComponent(String(inspectOrderId))}`);
      return res.data?.order || res.data;
    },
    enabled: Boolean(inspectOrderId) && isAdmin,
    initialData: () => cachedInspectOrder || undefined,
    retry: false,
  });

  const inspectOrder = liveInspectOrder || cachedInspectOrder;

  const sortedHistory = useMemo(() => {
    if (!Array.isArray(inspectOrder?.statusHistory)) return [];
    return [...inspectOrder.statusHistory].sort(
      (a, b) => new Date(a.changedAt || 0).getTime() - new Date(b.changedAt || 0).getTime()
    );
  }, [inspectOrder]);

  useEffect(() => {
    if (!isLoading && data && currentPage > pagination.totalPages && pagination.totalPages >= 1) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (pagination.totalPages <= 1) next.delete('page');
          else next.set('page', String(pagination.totalPages));
          return next;
        },
        { replace: true }
      );
    }
  }, [isLoading, data, currentPage, pagination.totalPages, setSearchParams]);

  const handleStatusFilter = (status) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (status) next.set('status', status);
      else next.delete('status');
      next.delete('page');
      return next;
    });
  };

  const openStatusModal = (order) => {
    const allowed = getAllowedOrderTransitions(order.status);
    setStatusOrder(order);
    setAwaitingCancelConfirm(false);
    setNextStatus(allowed[0] || '');
    setStatusNote('');
    setStatusErrors({});
    setStatusServerError('');
  };

  const handleSaveStatus = async (event) => {
    event.preventDefault();
    if (!statusOrder || updatingStatus) return;
    setStatusServerError('');

    const validation = validateOrderStatusUpdate({
      currentStatus: statusOrder.status,
      nextStatus,
      note: statusNote,
    });
    if (!validation.isValid) {
      setStatusErrors(validation.errors);
      if (validation.errors.status) {
        requestAnimationFrame(() => nextStatusRef.current?.focus());
      } else if (validation.errors.note) {
        requestAnimationFrame(() => statusNoteRef.current?.focus());
      }
      return;
    }
    setStatusErrors({});

    if (validation.clean.status === 'Cancelled') {
      // Yield Radix Dialog's focus trap while SweetAlert2 confirms cancellation.
      setAwaitingCancelConfirm(true);
      const confirmed = await confirmDialog({
        title: `Cancel order ${statusOrder.orderNumber}?`,
        text: 'Reserved inventory will be restored and the customer will receive a cancellation email.',
        confirmButtonText: 'Cancel order',
        cancelButtonText: 'Keep active',
        danger: true,
      });
      setAwaitingCancelConfirm(false);
      if (!confirmed) return;
    }

    setUpdatingStatus(true);
    try {
      const targetId = String(statusOrder._id);
      await api.patch(
        `/orders/${encodeURIComponent(targetId)}/status`,
        validation.clean
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-order-detail', adminScope, targetId] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['landing-products'] }),
        queryClient.invalidateQueries({ queryKey: ['product-detail'] }),
      ]);

      const orderNum = statusOrder.orderNumber;
      setStatusOrder(null);
      await alertSuccess({
        title: 'Order status updated',
        text: `${orderNum} moved to ${validation.clean.status}. Customer email notification triggered.`,
      });
    } catch (err) {
      setStatusServerError(extractAdminError(err, 'Could not update order status.'));
      requestAnimationFrame(() => statusErrorRef.current?.focus());
    } finally {
      setUpdatingStatus(false);
    }
  };

  const hasFilters = Boolean(activeStatus || urlSearch);

  return (
    <AdminSidebarShell activePath="/admin/orders">
      <div className="space-y-6">
        <header className="border-b border-border pb-6">
          <h1 className="font-display text-3xl text-ink sm:text-4xl">Order Management</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Inspect customer orders, track shipping details, and advance fulfillment stages.
          </p>
        </header>

        <div className="space-y-3">
          <div className="relative max-w-md">
            <HugeiconsIcon
              icon={Search01Icon}
              size={16}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Search by order number"
              placeholder="Search order # (e.g. ORD-...)"
              maxLength={60}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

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
              onClick={() => handleStatusFilter('')}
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
                onClick={() => handleStatusFilter(status)}
              >
                {status}
              </Button>
            ))}
          </div>
        </div>

        <p role="status" aria-live="polite" className="sr-only">
          {isFetching && !isLoading ? 'Updating orders list...' : ''}
        </p>

        {isLoading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading orders">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-[var(--radius-lg)] bg-surface-muted"
              />
            ))}
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft p-6 text-center"
          >
            <p className="text-sm font-medium text-danger">
              {extractAdminError(error, 'Failed to load orders.')}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center">
            <p className="text-sm text-ink-muted">No customer orders match the current filters.</p>
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSearchInput('');
                  setSearchParams({}, { replace: true });
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div
            aria-busy={isFetching}
            className={
              isFetching
                ? 'space-y-5 opacity-75 transition-opacity duration-200'
                : 'space-y-5 opacity-100 transition-opacity duration-200'
            }
          >
            <ul className="space-y-3" aria-label="All customer orders">
              {orders.map((order) => {
                const allowedNext = getAllowedOrderTransitions(order.status);
                const canUpdate = allowedNext.length > 0;
                const customerName = order.user?.name || order.shippingAddress?.fullName || 'Customer';
                const customerEmail = order.user?.email || '';

                return (
                  <li
                    key={order._id}
                    className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-xl text-ink">{order.orderNumber}</h2>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <p className="text-xs text-ink-muted">
                        {customerName}
                        {customerEmail ? ` (${customerEmail})` : ''} ·{' '}
                        {formatOrderDateTime(order.createdAt)}
                      </p>
                      <p className="text-sm font-semibold text-ink tabular-nums">
                        {formatPrice(order.totalAmount)} · {order.items?.length || 0}{' '}
                        {(order.items?.length || 0) === 1 ? 'line' : 'lines'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Download PDF invoice for ${order.orderNumber}`}
                        disabled={downloadingOrderId === String(order._id)}
                        icon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => handleDownloadInvoice(order)}
                      >
                        {downloadingOrderId === String(order._id) ? 'Downloading...' : 'Download PDF'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Inspect order ${order.orderNumber}`}
                        icon={<HugeiconsIcon icon={ViewIcon} size={15} strokeWidth={1.8} />}
                        onClick={() => setInspectOrderId(String(order._id))}
                      >
                        Inspect
                      </Button>
                      <Button
                        type="button"
                        variant={canUpdate ? 'primary' : 'outline'}
                        size="sm"
                        disabled={!canUpdate}
                        aria-label={`Update status for ${order.orderNumber}`}
                        icon={<HugeiconsIcon icon={PencilEdit02Icon} size={15} strokeWidth={1.8} />}
                        onClick={() => openStatusModal(order)}
                      >
                        {canUpdate ? 'Update status' : 'Finalized'}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {pagination.totalPages > 1 && (
              <nav
                aria-label="Admin order pagination"
                className="flex items-center justify-between border-t border-border pt-4"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
                  onClick={() =>
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      const target = Math.max(1, currentPage - 1);
                      if (target <= 1) next.delete('page');
                      else next.set('page', String(target));
                      return next;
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
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      next.set('page', String(Math.min(pagination.totalPages, currentPage + 1)));
                      return next;
                    })
                  }
                >
                  Next
                </Button>
              </nav>
            )}
          </div>
        )}
      </div>

      <Dialog open={Boolean(inspectOrderId)} onOpenChange={(open) => !open && setInspectOrderId(null)}>
        <DialogContent
          className="max-h-[88vh] overflow-y-auto"
          title={inspectOrder ? `Order ${inspectOrder.orderNumber}` : 'Order Details'}
        >
          {isInspectError && !inspectOrder ? (
            <div role="alert" className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger">
              {extractAdminError(inspectError, 'Could not load order details.')}
            </div>
          ) : inspectOrder ? (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <OrderStatusBadge status={inspectOrder.status} />
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-base font-semibold text-ink tabular-nums">
                    {formatPrice(inspectOrder.totalAmount)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={downloadingOrderId === String(inspectOrder._id)}
                    icon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => handleDownloadInvoice(inspectOrder)}
                  >
                    {downloadingOrderId === String(inspectOrder._id) ? 'Preparing PDF...' : 'Invoice PDF'}
                  </Button>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Customer &amp; Shipping
                </h3>
                <address className="mt-1.5 space-y-0.5 not-italic text-ink">
                  <p className="font-medium">
                    {inspectOrder.shippingAddress?.fullName || inspectOrder.user?.name}
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {inspectOrder.shippingAddress?.phone || inspectOrder.user?.phone || ''}
                    {inspectOrder.user?.email ? ` · ${inspectOrder.user.email}` : ''}
                  </p>
                  {inspectOrder.shippingAddress?.street && <p>{inspectOrder.shippingAddress.street}</p>}
                  <p>
                    {[
                      inspectOrder.shippingAddress?.city,
                      inspectOrder.shippingAddress?.postalCode,
                      inspectOrder.shippingAddress?.country,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </address>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Line Items
                </h3>
                <ul className="mt-1.5 divide-y divide-border rounded-[var(--radius-md)] border border-border px-3">
                  {(inspectOrder.items || []).map((item, idx) => (
                    <li
                      key={`${item.productId || item.name}-${idx}`}
                      className="flex items-center justify-between gap-2 py-2 tabular-nums"
                    >
                      <span>
                        {item.name} × {item.quantity}
                      </span>
                      <span className="font-medium">
                        {formatPrice((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {sortedHistory.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    History
                  </h3>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-ink-muted">
                    {sortedHistory.map((h, idx) => (
                      <li
                        key={h._id || `${h.status}-${h.changedAt || idx}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>
                          <strong className="text-ink">{h.status}</strong>
                          {h.note ? ` — ${h.note}` : ''}
                        </span>
                        <span className="tabular-nums">{formatOrderDateTime(h.changedAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(statusOrder) && !awaitingCancelConfirm}
        onOpenChange={(open) => {
          if (!open && !awaitingCancelConfirm && !updatingStatus) {
            setStatusOrder(null);
          }
        }}
      >
        <DialogContent
          title={statusOrder ? `Update ${statusOrder.orderNumber}` : 'Update Status'}
        >
          {statusOrder && (
            <form onSubmit={handleSaveStatus} noValidate className="space-y-4">
              {statusServerError && (
                <div
                  ref={statusErrorRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger outline-none"
                >
                  {statusServerError}
                </div>
              )}

              <div>
                <label htmlFor="admin-next-status" className="mb-1 block text-xs font-medium text-ink">
                  Next status
                </label>
                <select
                  ref={nextStatusRef}
                  id="admin-next-status"
                  value={nextStatus}
                  disabled={updatingStatus}
                  aria-invalid={Boolean(statusErrors.status) || undefined}
                  aria-describedby={statusErrors.status ? 'admin-next-status-error' : undefined}
                  onChange={(e) => {
                    setNextStatus(e.target.value);
                    if (statusErrors.status) setStatusErrors((p) => ({ ...p, status: undefined }));
                  }}
                  className="h-10 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {getAllowedOrderTransitions(statusOrder.status).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {statusErrors.status && (
                  <p id="admin-next-status-error" className="mt-1 text-xs text-danger">
                    {statusErrors.status}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="admin-status-note" className="mb-1 block text-xs font-medium text-ink">
                  Status note (optional, max 200 chars)
                </label>
                <textarea
                  ref={statusNoteRef}
                  id="admin-status-note"
                  rows={3}
                  maxLength={200}
                  value={statusNote}
                  disabled={updatingStatus}
                  aria-invalid={Boolean(statusErrors.note) || undefined}
                  aria-describedby={statusErrors.note ? 'admin-status-note-error' : undefined}
                  onChange={(e) => {
                    setStatusNote(e.target.value);
                    if (statusErrors.note) setStatusErrors((p) => ({ ...p, note: undefined }));
                  }}
                  placeholder="Carrier tracking note or dispatch update..."
                  className="w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                {statusErrors.note && (
                  <p id="admin-status-note-error" className="mt-1 text-xs text-danger">
                    {statusErrors.note}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={updatingStatus}
                  onClick={() => setStatusOrder(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={updatingStatus}>
                  {updatingStatus ? 'Updating...' : 'Save status'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AdminSidebarShell>
  );
}
