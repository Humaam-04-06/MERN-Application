import {
  ArrowLeft01Icon,
  Delete02Icon,
  MinusSignIcon,
  PackageDeliveredIcon,
  PlusSignIcon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { ProductImage } from '../components/ui/ProductImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { MAX_ITEM_QUANTITY, useCart } from '../context/CartContext.jsx';
import { api } from '../lib/api.js';
import { formatPrice } from '../lib/formatters.js';
import {
  createIdempotencyKey,
  OBJECT_ID_PATTERN,
  validateOrderItems,
  validateShippingAddress,
} from '../lib/orderValidation.js';
import { alertSuccess, confirmDialog } from '../lib/sweetAlert.js';

const INITIAL_ADDRESS = {
  fullName: '',
  phone: '',
  street: '',
  city: '',
  postalCode: '',
  country: '',
};

const ADDRESS_FIELDS = [
  {
    name: 'fullName',
    label: 'Full name',
    placeholder: 'Amina Noor',
    autoComplete: 'name',
    colSpan: 'sm:col-span-2',
  },
  {
    name: 'phone',
    label: 'Phone number',
    type: 'tel',
    placeholder: '+1 555-0148',
    autoComplete: 'tel',
    colSpan: 'sm:col-span-2',
  },
  {
    name: 'street',
    label: 'Street address',
    placeholder: '420 Timber Yard Rd',
    autoComplete: 'street-address',
    colSpan: 'sm:col-span-2',
  },
  {
    name: 'city',
    label: 'City',
    placeholder: 'Portland',
    autoComplete: 'address-level2',
    colSpan: 'sm:col-span-1',
  },
  {
    name: 'postalCode',
    label: 'Postal code',
    placeholder: '97209',
    autoComplete: 'postal-code',
    colSpan: 'sm:col-span-1',
  },
  {
    name: 'country',
    label: 'Country',
    placeholder: 'United States',
    autoComplete: 'country-name',
    colSpan: 'sm:col-span-2',
  },
];

function extractOrderErrorMessage(error) {
  const data = error?.response?.data;
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message.trim();
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim();
  }
  return 'Could not place your order. Please verify your cart and try again.';
}

/** Displays active cart items with live catalog reconciliation, stock controls, and checkout. */
export function CartPage() {
  const auth = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [address, setAddress] = useState(INITIAL_ADDRESS);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [catalogNotice, setCatalogNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const prefilledRef = useRef({ fullName: false, phone: false });
  const idempotencyRef = useRef({ signature: '', key: '' });
  const inputRefs = useRef({});
  const removeBtnRefs = useRef({});
  const headingRef = useRef(null);
  const errorAlertRef = useRef(null);

  const validProductIds = useMemo(
    () =>
      cart.items
        .map((item) => item.productId)
        .filter((id) => OBJECT_ID_PATTERN.test(String(id || '')))
        .sort(),
    [cart.items]
  );

  const { data: reconciledCatalog } = useQuery({
    queryKey: ['cart-reconcile', validProductIds],
    queryFn: async () => {
      const results = await Promise.allSettled(
        validProductIds.map((id) =>
          api.get(`/products/${encodeURIComponent(id)}`).then((res) => res.data?.product || null)
        )
      );
      const products = [];
      const missingIds = [];

      results.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          if (result.value) {
            products.push(result.value);
          } else {
            missingIds.push(validProductIds[idx]);
          }
          return;
        }
        if (result.reason?.response?.status === 404) {
          missingIds.push(validProductIds[idx]);
        }
      });

      return { products, missingIds };
    },
    enabled: validProductIds.length > 0,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!reconciledCatalog) return;
    const { products = [], missingIds = [] } = reconciledCatalog;
    if (products.length === 0 && missingIds.length === 0) return;
    const summary = cart.reconcileProducts(products, missingIds);
    if (!summary.changed) return;

    setServerError('');
    const parts = [];
    if (summary.adjustedNames.length > 0) {
      parts.push(`updated pricing or stock for ${summary.adjustedNames.join(', ')}`);
    }
    if (summary.removedNames.length > 0) {
      parts.push(`removed unavailable items (${summary.removedNames.join(', ')})`);
    }
    if (parts.length > 0) {
      setCatalogNotice(`Cart updated from live stockroom catalog: ${parts.join('; ')}.`);
    }
  }, [reconciledCatalog, cart.reconcileProducts]);

  useEffect(() => {
    if (!auth.user) {
      setAddress(INITIAL_ADDRESS);
      prefilledRef.current = { fullName: false, phone: false };
      return;
    }

    setAddress((prev) => {
      const next = { ...prev };
      let changed = false;

      if (!prefilledRef.current.fullName && !prev.fullName && auth.user.name) {
        next.fullName = auth.user.name;
        prefilledRef.current.fullName = true;
        changed = true;
      }
      if (!prefilledRef.current.phone && !prev.phone && auth.user.phone) {
        next.phone = auth.user.phone;
        prefilledRef.current.phone = true;
        changed = true;
      }

      return changed ? next : prev;
    });
  }, [auth.user]);

  const handleFieldChange = (fieldName, value) => {
    setAddress((prev) => ({ ...prev, [fieldName]: value }));
    if (fieldName === 'fullName') prefilledRef.current.fullName = true;
    if (fieldName === 'phone') prefilledRef.current.phone = true;
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
    if (serverError) setServerError('');
  };

  const handleRemoveItem = async (item, index) => {
    const confirmed = await confirmDialog({
      title: `Remove ${item.name}?`,
      text: 'This removes the item from your active stockroom cart.',
      confirmButtonText: 'Remove item',
      cancelButtonText: 'Keep item',
      danger: true,
    });
    if (!confirmed) return;

    const nextCandidate =
      cart.items[index + 1]?.productId || cart.items[index - 1]?.productId || null;
    cart.removeItem(item.productId);

    requestAnimationFrame(() => {
      if (nextCandidate && removeBtnRefs.current[nextCandidate]) {
        removeBtnRefs.current[nextCandidate].focus();
      } else {
        headingRef.current?.focus();
      }
    });
  };

  const handleClearCart = async () => {
    if (cart.items.length === 0) return;
    const confirmed = await confirmDialog({
      title: 'Clear entire cart?',
      text: 'All queued items will be removed from your cart.',
      confirmButtonText: 'Clear cart',
      cancelButtonText: 'Keep items',
      danger: true,
    });
    if (confirmed) {
      cart.clearCart();
      setServerError('');
      setCatalogNotice('');
    }
  };

  const handlePlaceOrder = async (event) => {
    event.preventDefault();
    if (submitting || cart.items.length === 0) return;

    if (!auth.isAuthenticated) {
      navigate('/login', { state: { from: '/cart' } });
      return;
    }

    setServerError('');

    const itemCheck = validateOrderItems(cart.items);
    if (!itemCheck.isValid) {
      setServerError(itemCheck.error);
      requestAnimationFrame(() => errorAlertRef.current?.focus());
      return;
    }

    const validation = validateShippingAddress(address);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      const firstInvalidField = ADDRESS_FIELDS.find((f) => validation.errors[f.name]);
      if (firstInvalidField) {
        inputRefs.current[firstInvalidField.name]?.focus();
      }
      return;
    }
    setFieldErrors({});

    const payloadItems = cart.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    }));
    const payload = {
      items: payloadItems,
      shippingAddress: validation.clean,
    };

    const signature = JSON.stringify(payload);
    if (idempotencyRef.current.signature !== signature || !idempotencyRef.current.key) {
      idempotencyRef.current = {
        signature,
        key: createIdempotencyKey(),
      };
    }

    setSubmitting(true);
    try {
      const response = await api.post('/orders', payload, {
        headers: {
          'Idempotency-Key': idempotencyRef.current.key,
        },
      });
      const createdOrder = response.data?.order;

      cart.clearCart();
      setAddress(INITIAL_ADDRESS);
      prefilledRef.current = { fullName: false, phone: false };
      idempotencyRef.current = { signature: '', key: '' };

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['landing-products'] }),
        queryClient.invalidateQueries({ queryKey: ['product-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['my-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['my-orders-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);

      const promptResult = await alertSuccess({
        title: 'Order confirmed',
        text: `${createdOrder?.orderNumber ? `Order ${createdOrder.orderNumber}` : 'Your order'} has been placed. A confirmation email is on its way.`,
        confirmButtonText: 'View order details',
        showCancelButton: true,
        cancelButtonText: 'Browse catalog',
      });

      if (promptResult?.isConfirmed && createdOrder?._id) {
        navigate(`/orders/${encodeURIComponent(String(createdOrder._id))}`);
      } else {
        navigate('/products');
      }
    } catch (error) {
      const message = extractOrderErrorMessage(error);
      setServerError(message);
      queryClient.invalidateQueries({ queryKey: ['cart-reconcile'] });
      requestAnimationFrame(() => errorAlertRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <section className="mx-auto max-w-3xl space-y-4 py-8">
        {catalogNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-[var(--radius-md)] border border-primary/35 bg-surface-accent px-4 py-3 text-sm text-ink"
          >
            {catalogNotice}
          </div>
        )}
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface-muted text-primary">
            <HugeiconsIcon icon={ShoppingCart01Icon} size={26} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-5 font-display text-3xl text-ink outline-none sm:text-4xl"
          >
            Shopping Cart
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-ink-muted sm:text-base">
            Your stockroom cart is empty. Pick crates, packaging supplies, or hardware from the
            catalog to prepare a dispatch.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button asChild variant="primary" size="md">
              <Link to="/products">Browse catalog</Link>
            </Button>
            {auth.isAuthenticated && (
              <Button asChild variant="outline" size="md">
                <Link to="/orders">View order history</Link>
              </Button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-8 py-4" aria-labelledby="cart-page-heading">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              ref={headingRef}
              id="cart-page-heading"
              tabIndex={-1}
              className="font-display text-3xl text-ink outline-none sm:text-4xl"
            >
              Shopping Cart
            </h1>
            <Badge variant="peach" className="tabular-nums">
              {cart.totalItems} {cart.totalItems === 1 ? 'item' : 'items'}
            </Badge>
          </div>
          <p className="mt-1.5 text-sm text-ink-muted">
            Review item quantities against live stockroom availability and enter dispatch details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="sm"
            icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
          >
            <Link to="/products">Continue shopping</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearCart}
            disabled={submitting}
          >
            Clear cart
          </Button>
        </div>
      </header>

      {catalogNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[var(--radius-md)] border border-primary/35 bg-surface-accent px-4 py-3 text-sm text-ink"
        >
          {catalogNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        <div className="space-y-4">
          <ul className="space-y-4" aria-label="Cart items">
            {cart.items.map((item, index) => {
              const lineTotal = item.price * item.quantity;
              const maxAllowed = Math.min(item.stock, MAX_ITEM_QUANTITY);
              const detailPath = `/products/${encodeURIComponent(String(item.productId))}`;

              return (
                <li
                  key={item.productId}
                  className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex items-start gap-4">
                    <Link
                      to={detailPath}
                      className="shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <ProductImage
                        imageUrl={item.imageUrl}
                        name={item.name}
                        className="h-20 w-24 sm:h-24 sm:w-28"
                        iconSize={26}
                      />
                    </Link>

                    <div className="min-w-0 space-y-1">
                      <Link
                        to={detailPath}
                        className="block font-display text-xl text-ink hover:text-primary"
                      >
                        {item.name}
                      </Link>
                      <p className="text-sm text-ink-muted tabular-nums">
                        {formatPrice(item.price)} each · {item.stock} available
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3 sm:border-t-0 sm:pt-0">
                    <div className="inline-flex items-center rounded-[var(--radius-md)] border border-border bg-bg">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        disabled={submitting || item.quantity <= 1}
                        onClick={() => cart.updateQuantity(item.productId, item.quantity - 1)}
                        className="grid h-9 w-9 place-items-center text-ink transition-colors hover:bg-surface-muted disabled:opacity-40"
                      >
                        <HugeiconsIcon icon={MinusSignIcon} size={15} strokeWidth={1.8} />
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-[2.5rem] px-2 text-center text-sm font-semibold text-ink tabular-nums"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={submitting || item.quantity >= maxAllowed}
                        onClick={() => cart.updateQuantity(item.productId, item.quantity + 1)}
                        className="grid h-9 w-9 place-items-center text-ink transition-colors hover:bg-surface-muted disabled:opacity-40"
                      >
                        <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={1.8} />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="min-w-[4.5rem] text-right text-base font-semibold text-ink tabular-nums">
                        {formatPrice(lineTotal)}
                      </span>
                      <button
                        ref={(el) => {
                          if (el) removeBtnRefs.current[item.productId] = el;
                          else delete removeBtnRefs.current[item.productId];
                        }}
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        disabled={submitting}
                        onClick={() => handleRemoveItem(item, index)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-border bg-bg text-ink-muted transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger disabled:opacity-40"
                      >
                        <HugeiconsIcon icon={Delete02Icon} size={16} strokeWidth={1.7} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <aside
          aria-labelledby="checkout-summary-heading"
          className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex items-center gap-2.5 border-b border-border pb-4">
            <HugeiconsIcon
              icon={PackageDeliveredIcon}
              size={22}
              strokeWidth={1.7}
              className="text-primary"
              aria-hidden="true"
            />
            <h2 id="checkout-summary-heading" className="font-display text-2xl text-ink">
              Order Dispatch
            </h2>
          </div>

          <dl className="mt-4 space-y-2.5 border-b border-border pb-4 text-sm tabular-nums">
            <div className="flex items-center justify-between text-ink-muted">
              <dt>Items ({cart.totalItems})</dt>
              <dd className="font-medium text-ink">{formatPrice(cart.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between text-ink-muted">
              <dt>Standard dispatch</dt>
              <dd className="font-medium text-primary">Complimentary</dd>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2.5 text-base font-semibold text-ink">
              <dt>Estimated total</dt>
              <dd>{formatPrice(cart.subtotal)}</dd>
            </div>
          </dl>

          {auth.isLoading ? (
            <div
              aria-busy="true"
              aria-label="Checking session"
              className="mt-5 space-y-3"
            >
              <div className="h-4 w-3/4 animate-pulse rounded bg-surface-muted" />
              <div className="h-10 w-full animate-pulse rounded-[var(--radius-md)] bg-surface-muted" />
              <div className="h-10 w-full animate-pulse rounded-[var(--radius-md)] bg-surface-muted" />
            </div>
          ) : !auth.isAuthenticated ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-ink-muted">
                Sign in with your STOW account to verify stock, enter your shipping address, and
                receive an email order confirmation. Your cart items remain queued while you sign in.
              </p>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => navigate('/login', { state: { from: '/cart' } })}
              >
                Sign in to checkout
              </Button>
              <p className="text-center text-xs text-ink-muted">
                New to STOW?{' '}
                <Link to="/register" className="font-medium text-primary hover:underline">
                  Create an account
                </Link>
              </p>
            </div>
          ) : (
            <form onSubmit={handlePlaceOrder} noValidate className="mt-5 space-y-4">
              {serverError && (
                <div
                  ref={errorAlertRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger outline-none"
                >
                  {serverError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {ADDRESS_FIELDS.map((field) => {
                  const inputId = `checkout-${field.name}`;
                  const errorId = `checkout-${field.name}-error`;
                  const errorText = fieldErrors[field.name];

                  return (
                    <div key={field.name} className={field.colSpan}>
                      <label
                        htmlFor={inputId}
                        className="mb-1 block text-xs font-medium text-ink"
                      >
                        {field.label}
                      </label>
                      <Input
                        ref={(el) => {
                          inputRefs.current[field.name] = el;
                        }}
                        id={inputId}
                        type={field.type || 'text'}
                        value={address[field.name]}
                        autoComplete={field.autoComplete}
                        placeholder={field.placeholder}
                        disabled={submitting}
                        aria-invalid={errorText ? 'true' : undefined}
                        aria-describedby={errorText ? errorId : undefined}
                        onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      />
                      {errorText && (
                        <p id={errorId} className="mt-1 text-xs text-danger">
                          {errorText}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                {submitting ? 'Placing order...' : 'Place order'}
              </Button>
            </form>
          )}
        </aside>
      </div>
    </section>
  );
}
