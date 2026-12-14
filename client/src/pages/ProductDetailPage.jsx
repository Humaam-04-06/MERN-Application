import {
  ArrowLeft01Icon,
  MinusSignIcon,
  PlusSignIcon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ProductTiltedCard } from '../components/ui/ProductTiltedCard.jsx';
import { useCart } from '../context/CartContext.jsx';
import { api } from '../lib/api.js';
import { formatPrice, formatPurchaseCount } from '../lib/formatters.js';
import { notifyAddToCartResult } from '../lib/sweetAlert.js';

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const cart = useCart();
  const isValidId = OBJECT_ID_PATTERN.test(String(id || '').trim());

  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setQuantity(1);
  }, [id]);

  const {
    data: product,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['product-detail', id],
    queryFn: async () => {
      const res = await api.get(`/products/${encodeURIComponent(id)}`);
      return res.data?.product || null;
    },
    enabled: isValidId,
    retry: false,
    staleTime: 20_000,
  });

  if (!isValidId) {
    return (
      <section className="mx-auto max-w-2xl rounded-[var(--radius-lg)] border border-border bg-surface p-8">
        <h1 className="font-display text-3xl text-primary">Product not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The product identifier is invalid or no longer exists.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-5">
          <Link to="/products">Back to catalog</Link>
        </Button>
      </section>
    );
  }

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading product details"
        className="grid grid-cols-1 gap-8 py-4 lg:grid-cols-2"
      >
        <div className="aspect-[4/3] rounded-[var(--radius-lg)] border border-border bg-surface-muted/45" />
        <div className="space-y-4">
          <div className="h-10 w-2/3 rounded-[var(--radius-md)] border border-border bg-surface-muted/45" />
          <div className="h-6 w-1/3 rounded-[var(--radius-md)] border border-border bg-surface-muted/45" />
          <div className="h-32 rounded-[var(--radius-md)] border border-border bg-surface-muted/45" />
        </div>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-2xl rounded-[var(--radius-lg)] border border-danger bg-danger-soft p-8 text-danger"
      >
        <h1 className="font-display text-3xl">Product not found</h1>
        <p className="mt-2 text-sm">This item may have been archived or removed from inventory.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/products">Back to catalog</Link>
          </Button>
        </div>
      </section>
    );
  }

  const maxStock = Math.max(0, Math.floor(Number(product.stock) || 0));
  const inStock = maxStock > 0;
  const inCartQty =
    cart.items.find((item) => item.productId === product._id)?.quantity || 0;
  const remainingStock = Math.max(0, maxStock - inCartQty);
  const clampedQuantity = remainingStock > 0 ? Math.min(Math.max(1, quantity), remainingStock) : 0;
  const categoryName = product.category?.name || 'Catalog';
  const categoryHref = product.category?._id
    ? `/products?category=${encodeURIComponent(product.category._id)}`
    : '/products';

  const handleAddToCart = async () => {
    if (remainingStock <= 0) {
      await notifyAddToCartResult({
        result: { added: true, quantity: maxStock, capped: true },
        productName: product.name,
        navigate,
      });
      return;
    }
    const result = cart.addItem(product, clampedQuantity);
    await notifyAddToCartResult({
      result,
      productName: product.name,
      navigate,
    });
  };

  return (
    <div className="space-y-6 py-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <Link to="/products" className="hover:text-primary">
          Catalog
        </Link>
        <span aria-hidden="true">/</span>
        <Link to={categoryHref} className="hover:text-primary">
          {categoryName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">{product.name}</span>
      </nav>

      <article className="grid grid-cols-1 gap-8 rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-8 lg:grid-cols-[1.05fr_1fr]">
        <ProductTiltedCard
          product={product}
          height="360px"
          showOverlayTags={false}
          captionText={`${product.name} — Click to flip specs`}
          backContent={
            <div className="flex h-full flex-col justify-between border border-border bg-bg p-6 text-ink">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-primary">Stockroom Specification</span>
                <p className="font-display text-2xl text-ink">{product.name}</p>
                <p className="text-sm text-ink-muted">{product.description}</p>
              </div>
              <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs">
                <div>
                  <dt className="text-ink-muted">Category</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{categoryName}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Reference</dt>
                  <dd className="mt-0.5 font-semibold text-ink tabular-nums">
                    #{String(product._id).slice(-8).toUpperCase()}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">On-hand Stock</dt>
                  <dd className="mt-0.5 font-semibold text-ink tabular-nums">{maxStock}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Fulfillment</dt>
                  <dd className="mt-0.5 font-semibold text-ink">STOW Dispatch</dd>
                </div>
              </dl>
            </div>
          }
        />

        <div className="flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to={categoryHref}
                className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink no-underline hover:border-primary"
              >
                {categoryName}
              </Link>
              <span
                className={
                  inStock
                    ? 'text-xs font-semibold text-primary'
                    : 'text-xs font-semibold text-danger'
                }
              >
                {inStock
                  ? inCartQty > 0
                    ? `${maxStock} in stock · ${remainingStock} remaining (${inCartQty} already in cart)`
                    : `${maxStock} in stock`
                  : 'Out of stock'}
              </span>
            </div>

            <h1 className="font-display text-3xl text-ink sm:text-4xl">{product.name}</h1>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-2xl font-semibold text-primary tabular-nums">
                {formatPrice(product.price)}
              </p>
              <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-ink-muted tabular-nums">
                {formatPurchaseCount(product.purchaseCount)}
              </span>
            </div>

            {product.description && (
              <p className="pt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                {product.description}
              </p>
            )}
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            {inStock && remainingStock > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-sm font-medium text-ink">Quantity</span>
                <div className="inline-flex items-center rounded-[var(--radius-md)] border border-border bg-bg">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={clampedQuantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="grid h-10 w-10 place-items-center text-ink disabled:opacity-40"
                  >
                    <HugeiconsIcon icon={MinusSignIcon} size={16} strokeWidth={1.8} />
                  </button>
                  <span
                    aria-live="polite"
                    className="min-w-[3rem] px-3 text-center text-sm font-semibold text-ink tabular-nums"
                  >
                    {clampedQuantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={clampedQuantity >= remainingStock}
                    onClick={() => setQuantity((q) => Math.min(remainingStock, q + 1))}
                    className="grid h-10 w-10 place-items-center text-ink disabled:opacity-40"
                  >
                    <HugeiconsIcon icon={PlusSignIcon} size={16} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="flex-1"
                disabled={!inStock}
                icon={<HugeiconsIcon icon={ShoppingCart01Icon} size={18} strokeWidth={1.8} />}
                onClick={handleAddToCart}
              >
                {!inStock
                  ? 'Out of stock'
                  : remainingStock > 0
                    ? 'Add to cart'
                    : 'Max stock in cart'}
              </Button>

              <Button
                asChild
                variant="outline"
                size="lg"
                icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={16} strokeWidth={1.8} />}
              >
                <Link to="/products">Back to catalog</Link>
              </Button>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
