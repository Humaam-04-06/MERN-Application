import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  PencilEdit02Icon,
  Search01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AdminSidebarShell } from '../../components/admin/AdminSidebarShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog, DialogContent } from '../../components/ui/Dialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { ProductImage } from '../../components/ui/ProductImage.jsx';
import {
  buildProductFormData,
  extractAdminError,
  validateProductForm,
  validateProductImageFile,
} from '../../lib/adminValidation.js';
import { api } from '../../lib/api.js';
import { formatPrice } from '../../lib/formatters.js';
import { alertSuccess, confirmDialog } from '../../lib/sweetAlert.js';

const PAGE_SIZE = 12;
const INITIAL_PRODUCT_FORM = {
  name: '',
  description: '',
  price: '',
  stock: '',
  category: '',
  isActive: true,
};

/** Manages product CRUD inventory, search/filters, and multipart image uploads for admins. */
export function AdminProductsPage() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formState, setFormState] = useState(INITIAL_PRODUCT_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formServerError, setFormServerError] = useState('');
  const [pageError, setPageError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fieldRefs = useRef({});
  const pageErrorRef = useRef(null);
  const formErrorRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl && typeof URL?.revokeObjectURL === 'function') {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data?.categories) ? res.data.categories : [];
    },
    staleTime: 30_000,
  });

  const { data: catalogData, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['admin-products', debouncedSearch, categoryFilter, visibilityFilter, page],
    queryFn: async () => {
      const params = {
        page,
        pageSize: PAGE_SIZE,
        includeInactive: visibilityFilter === 'all',
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(categoryFilter ? { category: categoryFilter } : {}),
      };
      const res = await api.get('/products', { params });
      return res.data;
    },
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });

  const products = Array.isArray(catalogData?.data) ? catalogData.data : [];
  const pagination = catalogData?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  };

  useEffect(() => {
    if (!isLoading && catalogData && page > pagination.totalPages && pagination.totalPages >= 1) {
      setPage(pagination.totalPages);
    }
  }, [isLoading, catalogData, page, pagination.totalPages]);

  const resetPreview = () => {
    if (imagePreviewUrl && typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImagePreviewUrl('');
    setImageFile(null);
    if (fieldRefs.current.image) {
      fieldRefs.current.image.value = '';
    }
  };

  const openCreateModal = () => {
    resetPreview();
    setEditingProduct(null);
    setFormState(INITIAL_PRODUCT_FORM);
    setFieldErrors({});
    setFormServerError('');
    setDialogOpen(true);
  };

  const openEditModal = (product) => {
    resetPreview();
    setEditingProduct(product);
    setFormState({
      name: product.name || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      stock: String(product.stock ?? ''),
      category: product.category?._id || product.category || '',
      isActive: product.isActive !== false,
    });
    setFieldErrors({});
    setFormServerError('');
    setDialogOpen(true);
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0] || null;
    const check = validateProductImageFile(file);
    if (!check.isValid) {
      event.target.value = '';
      resetPreview();
      setFieldErrors((prev) => ({ ...prev, image: check.error }));
      return;
    }

    if (imagePreviewUrl && typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setFieldErrors((prev) => ({ ...prev, image: undefined }));
    setImageFile(file);
    if (file && typeof URL?.createObjectURL === 'function') {
      setImagePreviewUrl(URL.createObjectURL(file));
    } else {
      setImagePreviewUrl('');
    }
  };

  const invalidateCatalogCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['landing-products'] }),
      queryClient.invalidateQueries({ queryKey: ['product-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
    ]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setFormServerError('');

    const validation = validateProductForm(formState, imageFile);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      const firstKey = ['name', 'description', 'price', 'stock', 'category', 'image'].find(
        (key) => validation.errors[key]
      );
      if (firstKey) fieldRefs.current[firstKey]?.focus();
      return;
    }
    setFieldErrors({});

    const payload = buildProductFormData(validation.clean, imageFile);
    setSubmitting(true);
    try {
      if (editingProduct) {
        await api.patch(`/products/${encodeURIComponent(String(editingProduct._id))}`, payload);
      } else {
        await api.post('/products', payload);
      }

      await invalidateCatalogCaches();
      setPageError('');
      setDialogOpen(false);
      resetPreview();
      await alertSuccess({
        title: editingProduct ? 'Product updated' : 'Product created',
        text: `"${validation.clean.name}" saved to inventory.`,
      });
    } catch (err) {
      setFormServerError(extractAdminError(err, 'Could not save product.'));
      requestAnimationFrame(() => formErrorRef.current?.focus());
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (product) => {
    setPageError('');
    const confirmed = await confirmDialog({
      title: `Delete "${product.name}"?`,
      text: 'This removes the product from active inventory.',
      confirmButtonText: 'Delete product',
      cancelButtonText: 'Keep product',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.delete(`/products/${encodeURIComponent(String(product._id))}`);
      await invalidateCatalogCaches();
      await alertSuccess({
        title: 'Product deleted',
        text: `"${product.name}" was removed from inventory.`,
      });
    } catch (err) {
      setPageError(extractAdminError(err, 'Could not delete product.'));
      requestAnimationFrame(() => pageErrorRef.current?.focus());
    }
  };

  const hasFilters = Boolean(debouncedSearch || categoryFilter || visibilityFilter !== 'all');

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setCategoryFilter('');
    setVisibilityFilter('all');
    setPage(1);
  };

  return (
    <AdminSidebarShell activePath="/admin/products">
      <div className="space-y-6">
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl text-ink sm:text-4xl">Product Management</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Add, update, price, photograph, and manage stock quantities across inventory.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            icon={<HugeiconsIcon icon={Add01Icon} size={17} strokeWidth={1.9} />}
            onClick={openCreateModal}
          >
            Add product
          </Button>
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <HugeiconsIcon
              icon={Search01Icon}
              size={16}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Search inventory products"
              placeholder="Search products by name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by visibility"
            value={visibilityFilter}
            onChange={(e) => {
              setVisibilityFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <option value="all">All (including hidden)</option>
            <option value="active">Active storefront only</option>
          </select>
        </div>

        {pageError && (
          <div
            ref={pageErrorRef}
            tabIndex={-1}
            role="alert"
            className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger outline-none"
          >
            {pageError}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading admin inventory">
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
              {extractAdminError(error, 'Failed to load products.')}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center">
            <p className="text-sm text-ink-muted">No inventory products match the current filters.</p>
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={handleClearFilters}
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
            <ul className="space-y-3" aria-label="Inventory products">
              {products.map((product) => (
                <li
                  key={product._id}
                  className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface-muted">
                      <ProductImage
                        imageUrl={product.imageUrl}
                        name={product.name}
                        className="h-16 w-20 sm:h-20 sm:w-24"
                        iconSize={22}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl text-ink">{product.name}</h2>
                        <Badge variant="peach">{product.category?.name || 'Uncategorized'}</Badge>
                        {product.isActive === false && <Badge variant="danger">Hidden</Badge>}
                      </div>
                      <p className="text-sm text-ink-muted tabular-nums">
                        {formatPrice(product.price)} · Stock: {product.stock}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Edit ${product.name}`}
                      icon={<HugeiconsIcon icon={PencilEdit02Icon} size={15} strokeWidth={1.8} />}
                      onClick={() => openEditModal(product)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      aria-label={`Delete ${product.name}`}
                      icon={<HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={1.8} />}
                      onClick={() => handleDelete(product)}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            {pagination.totalPages > 1 && (
              <nav
                aria-label="Admin product pagination"
                className="flex items-center justify-between border-t border-border pt-4"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                  disabled={page >= pagination.totalPages}
                  icon={<HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={1.8} />}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next
                </Button>
              </nav>
            )}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="max-h-[88vh] overflow-y-auto"
          title={editingProduct ? 'Edit Product' : 'Add Product'}
        >
          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            {formServerError && (
              <div
                ref={formErrorRef}
                tabIndex={-1}
                role="alert"
                className="rounded-[var(--radius-md)] border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger outline-none"
              >
                {formServerError}
              </div>
            )}

            <div>
              <label htmlFor="product-name" className="mb-1 block text-xs font-medium text-ink">
                Product name
              </label>
              <Input
                ref={(el) => {
                  fieldRefs.current.name = el;
                }}
                id="product-name"
                value={formState.name}
                disabled={submitting}
                aria-invalid={fieldErrors.name ? 'true' : undefined}
                aria-describedby={fieldErrors.name ? 'product-name-error' : undefined}
                onChange={(e) => {
                  setFormState((p) => ({ ...p, name: e.target.value }));
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
              />
              {fieldErrors.name && (
                <p id="product-name-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="product-description" className="mb-1 block text-xs font-medium text-ink">
                Description
              </label>
              <textarea
                ref={(el) => {
                  fieldRefs.current.description = el;
                }}
                id="product-description"
                rows={3}
                value={formState.description}
                disabled={submitting}
                aria-invalid={fieldErrors.description ? 'true' : undefined}
                aria-describedby={fieldErrors.description ? 'product-description-error' : undefined}
                onChange={(e) => {
                  setFormState((p) => ({ ...p, description: e.target.value }));
                  if (fieldErrors.description) {
                    setFieldErrors((p) => ({ ...p, description: undefined }));
                  }
                }}
                className="w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              {fieldErrors.description && (
                <p id="product-description-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="product-price" className="mb-1 block text-xs font-medium text-ink">
                  Price (USD)
                </label>
                <Input
                  ref={(el) => {
                    fieldRefs.current.price = el;
                  }}
                  id="product-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formState.price}
                  disabled={submitting}
                  aria-invalid={fieldErrors.price ? 'true' : undefined}
                  aria-describedby={fieldErrors.price ? 'product-price-error' : undefined}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, price: e.target.value }));
                    if (fieldErrors.price) setFieldErrors((p) => ({ ...p, price: undefined }));
                  }}
                />
                {fieldErrors.price && (
                  <p id="product-price-error" className="mt-1 text-xs text-danger">
                    {fieldErrors.price}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="product-stock" className="mb-1 block text-xs font-medium text-ink">
                  Stock quantity
                </label>
                <Input
                  ref={(el) => {
                    fieldRefs.current.stock = el;
                  }}
                  id="product-stock"
                  type="number"
                  step="1"
                  min="0"
                  value={formState.stock}
                  disabled={submitting}
                  aria-invalid={fieldErrors.stock ? 'true' : undefined}
                  aria-describedby={fieldErrors.stock ? 'product-stock-error' : undefined}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, stock: e.target.value }));
                    if (fieldErrors.stock) setFieldErrors((p) => ({ ...p, stock: undefined }));
                  }}
                />
                {fieldErrors.stock && (
                  <p id="product-stock-error" className="mt-1 text-xs text-danger">
                    {fieldErrors.stock}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="product-category" className="mb-1 block text-xs font-medium text-ink">
                Category
              </label>
              <select
                ref={(el) => {
                  fieldRefs.current.category = el;
                }}
                id="product-category"
                value={formState.category}
                disabled={submitting}
                aria-invalid={fieldErrors.category ? 'true' : undefined}
                aria-describedby={fieldErrors.category ? 'product-category-error' : undefined}
                onChange={(e) => {
                  setFormState((p) => ({ ...p, category: e.target.value }));
                  if (fieldErrors.category) setFieldErrors((p) => ({ ...p, category: undefined }));
                }}
                className="h-10 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <option value="">Select a category</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p id="product-category-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.category}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="product-image" className="mb-1 block text-xs font-medium text-ink">
                Product image (JPEG, PNG, WebP, max 2 MB)
              </label>
              <input
                ref={(el) => {
                  fieldRefs.current.image = el;
                }}
                id="product-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={submitting}
                aria-invalid={fieldErrors.image ? 'true' : undefined}
                aria-describedby={fieldErrors.image ? 'product-image-error' : undefined}
                onChange={handleImageChange}
                className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-[var(--radius-sm)] file:border file:border-border file:bg-surface-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink"
              />
              {fieldErrors.image && (
                <p id="product-image-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.image}
                </p>
              )}
              {imagePreviewUrl && (
                <img
                  src={imagePreviewUrl}
                  alt="Selected product preview"
                  className="mt-2 h-24 w-32 rounded-[var(--radius-md)] border border-border object-cover"
                />
              )}
            </div>

            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={formState.isActive}
                disabled={submitting}
                onChange={(e) => setFormState((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              Visible in active storefront
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : editingProduct
                    ? 'Save changes'
                    : 'Create product'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AdminSidebarShell>
  );
}
