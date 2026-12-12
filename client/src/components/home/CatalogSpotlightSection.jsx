import { ArrowUpRight01Icon, PackageOpenIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { sanitizeImageUrl } from '../../lib/sanitizeUrl.js';
import { Button } from '../ui/Button.jsx';

const PRICE_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const MAX_SPOTLIGHT_CATEGORIES = 6;

function formatPrice(value) {
  const num = Number(value);
  return Number.isFinite(num) ? PRICE_FORMATTER.format(num) : '$0.00';
}

function ProductImage({ imageUrl, name, isFeatured }) {
  const candidateSrc = sanitizeImageUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState('');
  const safeSrc = candidateSrc && failedSrc !== candidateSrc ? candidateSrc : '';

  return (
    <div
      className={
        isFeatured
          ? 'relative aspect-[4/3] w-full overflow-hidden bg-surface-muted sm:aspect-auto sm:h-full sm:min-h-[260px]'
          : 'relative aspect-[4/3] w-full overflow-hidden bg-surface-muted'
      }
    >
      {safeSrc ? (
        <img
          src={safeSrc}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(candidateSrc)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-ink-muted"
          aria-hidden="true"
        >
          <HugeiconsIcon icon={PackageOpenIcon} size={32} strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}

function SpotlightSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Loading live inventory">
      <div className="h-64 rounded-[var(--radius-lg)] border border-border bg-surface-muted/45 sm:col-span-2" />
      <div className="h-64 rounded-[var(--radius-lg)] border border-border bg-surface-muted/45" />
      <div className="h-64 rounded-[var(--radius-lg)] border border-border bg-surface-muted/45" />
    </div>
  );
}

export function CatalogSpotlightSection() {
  const [activeCategory, setActiveCategory] = useState('');
  const authCtx = useContext(AuthContext);
  const isAdmin = authCtx?.user?.role === 'admin';
  const filterBarRef = useRef(null);
  const pendingFocusKeyRef = useRef(null);

  const { data: allCategories = [], isError: isCategoriesError } = useQuery({
    queryKey: ['landing-categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data?.categories) ? res.data.categories : [];
    },
    staleTime: 60_000,
  });

  const categories = allCategories.slice(0, MAX_SPOTLIGHT_CATEGORIES);
  const hiddenCategoryCount = Math.max(0, allCategories.length - MAX_SPOTLIGHT_CATEGORIES);

  useEffect(() => {
    const key = pendingFocusKeyRef.current;
    if (key === null || !filterBarRef.current) return;
    pendingFocusKeyRef.current = null;
    const wrappers = filterBarRef.current.querySelectorAll('[data-filter-key]');
    for (const wrapper of wrappers) {
      if (wrapper.getAttribute('data-filter-key') === key) {
        wrapper.querySelector('button')?.focus();
        break;
      }
    }
  }, [activeCategory]);

  const selectCategory = (categoryId) => {
    if (filterBarRef.current?.contains(document.activeElement)) {
      pendingFocusKeyRef.current = categoryId || 'all';
    }
    setActiveCategory(categoryId);
  };

  const {
    data: productsData,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['landing-products', activeCategory],
    queryFn: async () => {
      const params = {
        page: 1,
        pageSize: 4,
        sortBy: 'createdAt',
        sortOrder: 'desc',
        ...(activeCategory ? { category: activeCategory } : {}),
      };
      const res = await api.get('/products', { params });
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
    placeholderData: (previousData) => previousData,
    staleTime: 30_000,
  });

  const products = Array.isArray(productsData) ? productsData : [];
  const hasAsymmetricLead = products.length >= 3;
  const catalogTarget = activeCategory
    ? `/products?category=${encodeURIComponent(activeCategory)}`
    : '/products';

  return (
    <section
      aria-labelledby="spotlight-heading"
      className="w-full border-t border-border bg-bg text-ink"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-4">
          <div className="space-y-4">
            <h2 id="spotlight-heading" className="font-display text-3xl text-primary sm:text-4xl">
              In the stockroom now
            </h2>
            <p className="max-w-sm text-base text-ink-muted">
              Live items pulled from your catalog. Pick a category or open any item to inspect stock and price.
            </p>

            {isCategoriesError ? (
              <p className="text-xs text-ink-muted">Categories unavailable right now.</p>
            ) : categories.length > 0 ? (
              <div
                ref={filterBarRef}
                role="group"
                aria-label="Filter spotlight by category"
                className="flex flex-wrap items-center gap-2 pt-2"
              >
                <Button
                  data-filter-key="all"
                  variant={activeCategory === '' ? 'primary' : 'outline'}
                  size="sm"
                  aria-pressed={activeCategory === ''}
                  onClick={() => selectCategory('')}
                >
                  All stock
                </Button>
                {categories.map((cat) => (
                  <Button
                    key={cat._id}
                    data-filter-key={String(cat._id)}
                    variant={activeCategory === cat._id ? 'primary' : 'outline'}
                    size="sm"
                    aria-pressed={activeCategory === cat._id}
                    onClick={() => selectCategory(cat._id)}
                  >
                    {cat.name}
                  </Button>
                ))}
                {hiddenCategoryCount > 0 && (
                  <Link
                    to="/products?view=categories"
                    className="px-2 py-1 text-xs text-ink-muted underline-offset-4 hover:text-primary hover:underline"
                  >
                    +{hiddenCategoryCount} more
                  </Link>
                )}
              </div>
            ) : null}
          </div>

          <div className="pt-2">
            <Button asChild variant="primary" size="md">
              <Link to={catalogTarget}>Browse full catalog</Link>
            </Button>
          </div>
        </div>

        <div className="lg:col-span-8">
          {isLoading ? (
            <SpotlightSkeleton />
          ) : isError ? (
            <div
              role="alert"
              className="flex flex-col items-start justify-between gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-6 sm:flex-row sm:items-center"
            >
              <p className="text-sm text-ink-muted">
                Unable to load live catalog right now.
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-start justify-between gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-8">
              <p className="text-base text-ink">No active items stocked yet in this view.</p>
              <p className="text-sm text-ink-muted">
                {activeCategory
                  ? 'Reset the category filter or explore all catalog pages.'
                  : isAdmin
                    ? 'Add categories and stock counts from the admin workspace.'
                    : 'Browse the full catalog page as new stock is added.'}
              </p>
              {activeCategory ? (
                <Button variant="outline" size="sm" onClick={() => selectCategory('')}>
                  Show all stock
                </Button>
              ) : isAdmin ? (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/admin/products">Open Admin Products</Link>
                </Button>
              ) : (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/products">Open catalog</Link>
                </Button>
              )}
            </div>
          ) : (
            <div
              className={
                isFetching
                  ? 'grid grid-cols-1 gap-4 opacity-75 transition-opacity duration-200 sm:grid-cols-2'
                  : 'grid grid-cols-1 gap-4 opacity-100 transition-opacity duration-200 sm:grid-cols-2'
              }
            >
              {products.map((product, index) => {
                const isFeatured = hasAsymmetricLead && index === 0;
                const stockNum = Number(product.stock ?? 0);
                const stockLabel = stockNum > 0 ? `${stockNum} in stock` : 'Out of stock';
                const productHref = `/products/${encodeURIComponent(String(product._id))}`;
                const categoryName = product.category?.name || 'Catalog';

                return (
                  <Link
                    key={product._id}
                    to={productHref}
                    className={
                      isFeatured
                        ? 'group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface transition-colors duration-200 hover:border-primary sm:col-span-2 sm:grid sm:grid-cols-[1.1fr_1fr]'
                        : 'group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface transition-colors duration-200 hover:border-primary'
                    }
                  >
                    <ProductImage
                      imageUrl={product.imageUrl}
                      name={product.name}
                      isFeatured={isFeatured}
                    />

                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                          <span>{categoryName}</span>
                          <HugeiconsIcon
                            icon={ArrowUpRight01Icon}
                            size={16}
                            strokeWidth={1.5}
                            className="shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                            aria-hidden="true"
                          />
                        </div>
                        <h3 className="line-clamp-1 font-display text-xl text-ink group-hover:text-primary">
                          {product.name}
                        </h3>
                        {product.description && (
                          <p className="line-clamp-2 text-sm text-ink-muted">
                            {product.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between border-t border-border pt-3 tabular-nums">
                        <span className="text-lg text-ink">{formatPrice(product.price)}</span>
                        <span
                          className={
                            stockNum > 0 ? 'text-xs text-primary' : 'text-xs text-danger'
                          }
                        >
                          {stockLabel}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
