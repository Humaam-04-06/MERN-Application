import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Search01Icon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ProductImage } from '../components/ui/ProductImage.jsx';
import { useCart } from '../context/CartContext.jsx';
import { api } from '../lib/api.js';
import { formatPrice } from '../lib/formatters.js';
import { confirmDialog, notifyAddToCartResult } from '../lib/sweetAlert.js';

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;
const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest arrivals' },
  { value: 'price:asc', label: 'Price: Low to high' },
  { value: 'price:desc', label: 'Price: High to low' },
  { value: 'name:asc', label: 'Name: A to Z' },
  { value: 'stock:desc', label: 'Most in stock' },
];

function parseSortParam(rawSort) {
  const matched = SORT_OPTIONS.find((opt) => opt.value === rawSort);
  const [sortBy, sortOrder] = (matched ? matched.value : 'createdAt:desc').split(':');
  return { value: `${sortBy}:${sortOrder}`, sortBy, sortOrder };
}

function CatalogSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading products"
    >
      {Array.from({ length: 6 }, (_, idx) => (
        <div
          key={idx}
          className="h-80 rounded-[var(--radius-lg)] border border-border bg-surface-muted/45"
        />
      ))}
    </div>
  );
}

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const cart = useCart();

  const urlCategory = (searchParams.get('category') || '').trim();
  const activeCategory = OBJECT_ID_PATTERN.test(urlCategory) ? urlCategory : '';
  const urlSearch = (searchParams.get('search') || '').trim().slice(0, 100);
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sortMeta = parseSortParam(searchParams.get('sort'));
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const currentPage = Number.isFinite(rawPage) && rawPage >= 1 && rawPage <= 1000 ? rawPage : 1;

  const [searchInput, setSearchInput] = useState(urlSearch);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateParams = (mutateFn) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('view');
        mutateFn(next);
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    const trimmed = searchInput.trim().slice(0, 100);
    if (trimmed === urlSearch) return undefined;
    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) {
            next.set('search', trimmed);
          } else {
            next.delete('search');
          }
          next.delete('page');
          return next;
        },
        { replace: true }
      );
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput, urlSearch, setSearchParams]);

  const { data: categories = [] } = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data?.categories) ? res.data.categories : [];
    },
    staleTime: 60_000,
  });

  const {
    data: catalogData,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: [
      'catalog-products',
      {
        page: currentPage,
        search: urlSearch,
        category: activeCategory,
        inStockOnly,
        sort: sortMeta.value,
      },
    ],
    queryFn: async () => {
      const params = {
        page: currentPage,
        pageSize: PAGE_SIZE,
        sortBy: sortMeta.sortBy,
        sortOrder: sortMeta.sortOrder,
      };
      if (urlSearch) params.search = urlSearch;
      if (activeCategory) params.category = activeCategory;
      if (inStockOnly) params.inStock = true;
      const res = await api.get('/products', { params });
      return {
        data: Array.isArray(res.data?.data) ? res.data.data : [],
        pagination: res.data?.pagination || {
          page: currentPage,
          pageSize: PAGE_SIZE,
          totalItems: 0,
          totalPages: 1,
        },
      };
    },
    placeholderData: (prev) => prev,
    staleTime: 20_000,
  });

  const products = catalogData?.data || [];
  const pagination = catalogData?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  };

  useEffect(() => {
    if (!isLoading && catalogData && currentPage > pagination.totalPages && pagination.totalPages >= 1) {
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
  }, [isLoading, catalogData, currentPage, pagination.totalPages, setSearchParams]);

  const hasActiveFilters = Boolean(
    urlSearch || activeCategory || inStockOnly || sortMeta.value !== 'createdAt:desc'
  );

  const selectedCategoryName = useMemo(() => {
    if (!activeCategory) return '';
    return categories.find((cat) => cat._id === activeCategory)?.name || '';
  }, [activeCategory, categories]);

  const handleResetFilters = async () => {
    if (!hasActiveFilters) return;
    const confirmed = await confirmDialog({
      title: 'Reset catalog filters?',
      text: 'This clears active search terms, categories, and sorting.',
      confirmButtonText: 'Reset all',
      cancelButtonText: 'Keep filters',
    });
    if (!confirmed) return;
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  const handleQuickAdd = async (product) => {
    const result = cart.addItem(product, 1);
    await notifyAddToCartResult({
      result,
      productName: product.name,
      navigate,
    });
  };

  return (
    <div className="space-y-8 py-4">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl text-primary sm:text-5xl">Product Catalog</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted sm:text-base">
            {selectedCategoryName
              ? `Browsing ${selectedCategoryName} items with live stock availability.`
              : 'Browse active stockroom inventory, filter by category, and add items directly to your cart.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {hasActiveFilters && (
            <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
              Reset filters
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            size="sm"
            icon={<HugeiconsIcon icon={ShoppingCart01Icon} size={16} strokeWidth={1.7} />}
          >
            <Link to="/cart">Cart ({cart.totalItems})</Link>
          </Button>
        </div>
      </header>

      <section aria-label="Catalog filters" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <label htmlFor="catalog-search" className="sr-only">
              Search products
            </label>
            <span
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            >
              <HugeiconsIcon icon={Search01Icon} size={17} strokeWidth={1.7} />
            </span>
            <input
              id="catalog-search"
              type="search"
              maxLength={100}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search products by name..."
              className="h-11 w-full rounded-[var(--radius-md)] border border-border bg-surface pr-10 pl-10 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:border-primary focus-visible:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="absolute top-1/2 right-2.5 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[var(--radius-sm)] text-ink-muted hover:text-ink"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={1.8} />
              </button>
            )}
          </div>

          <div>
            <label htmlFor="catalog-sort" className="sr-only">
              Sort products
            </label>
            <select
              id="catalog-sort"
              value={sortMeta.value}
              onChange={(e) =>
                updateParams((next) => {
                  next.set('sort', e.target.value);
                  next.delete('page');
                })
              }
              className="h-11 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3.5 text-sm text-ink focus-visible:border-primary focus-visible:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-border bg-surface px-4 text-sm text-ink select-none">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) =>
                updateParams((next) => {
                  if (e.target.checked) next.set('inStock', 'true');
                  else next.delete('inStock');
                  next.delete('page');
                })
              }
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span>In stock only</span>
          </label>
        </div>

        {categories.length > 0 && (
          <div
            role="group"
            aria-label="Filter by category"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              aria-pressed={!activeCategory}
              onClick={() =>
                updateParams((next) => {
                  next.delete('category');
                  next.delete('page');
                })
              }
              className={
                !activeCategory
                  ? 'rounded-full border border-primary bg-primary px-4 py-1.5 text-xs font-semibold text-primary-ink'
                  : 'rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-ink-muted hover:border-primary/50 hover:text-ink'
              }
            >
              All
            </button>
            {categories.map((cat) => {
              const selected = activeCategory === cat._id;
              return (
                <button
                  key={cat._id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    updateParams((next) => {
                      next.set('category', cat._id);
                      next.delete('page');
                    })
                  }
                  className={
                    selected
                      ? 'rounded-full border border-primary bg-primary px-4 py-1.5 text-xs font-semibold text-primary-ink'
                      : 'rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-ink-muted hover:border-primary/50 hover:text-ink'
                  }
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {isLoading ? (
        <CatalogSkeleton />
      ) : isError ? (
        <div
          role="alert"
          className="rounded-[var(--radius-lg)] border border-danger bg-danger-soft p-6 text-sm text-danger"
        >
          <p>Could not load inventory right now.</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-10 text-center">
          <h2 className="font-display text-2xl text-ink">No matching products</h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Try clearing a search keyword or picking a different category.
          </p>
          {hasActiveFilters && (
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
              Show all products
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>
              Showing {products.length} of {pagination.totalItems} item
              {pagination.totalItems === 1 ? '' : 's'}
            </span>
            {isFetching && <span aria-live="polite">Updating...</span>}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const stockNum = Math.max(0, Number(product.stock ?? 0));
              const inStock = stockNum > 0;
              const detailPath = `/products/${encodeURIComponent(String(product._id))}`;
              const categoryName = product.category?.name || 'Catalog';

              return (
                <article
                  key={product._id}
                  className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface transition-colors hover:border-primary/60"
                >
                  <Link to={detailPath} className="block overflow-hidden">
                    <ProductImage imageUrl={product.imageUrl} name={product.name} />
                  </Link>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                        <span>{categoryName}</span>
                        <span className={inStock ? 'text-primary' : 'text-danger'}>
                          {inStock ? `${stockNum} in stock` : 'Out of stock'}
                        </span>
                      </div>

                      <h2 className="font-display text-2xl leading-snug text-ink">
                        <Link
                          to={detailPath}
                          className="no-underline transition-colors hover:text-primary"
                        >
                          {product.name}
                        </Link>
                      </h2>

                      {product.description && (
                        <p className="line-clamp-2 text-sm text-ink-muted">
                          {product.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 border-t border-border pt-3">
                      <div className="flex items-baseline justify-between tabular-nums">
                        <span className="text-xl font-semibold text-ink">
                          {formatPrice(product.price)}
                        </span>
                        <Link
                          to={detailPath}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          Details
                          <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} strokeWidth={1.8} />
                        </Link>
                      </div>

                      <Button
                        type="button"
                        variant={inStock ? 'primary' : 'outline'}
                        size="md"
                        className="w-full"
                        disabled={!inStock}
                        onClick={() => handleQuickAdd(product)}
                      >
                        {inStock ? 'Add to cart' : 'Out of stock'}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {pagination.totalPages > 1 && (
            <nav
              aria-label="Catalog pagination"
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
        </>
      )}
    </div>
  );
}
