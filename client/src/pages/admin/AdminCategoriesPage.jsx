import { Add01Icon, Delete02Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReducer, useRef, useState } from 'react';
import { AdminSidebarShell } from '../../components/admin/AdminSidebarShell.jsx';
import {
  createEntityDialogState,
  entityDialogReducer,
} from '../../components/admin/adminWorkflowMachines.js';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog, DialogContent } from '../../components/ui/Dialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { extractAdminError, validateCategoryForm } from '../../lib/adminValidation.js';
import { api } from '../../lib/api.js';
import { alertSuccess, confirmDialog } from '../../lib/sweetAlert.js';

const EMPTY_FORM = { name: '', description: '' };

/** Manages product category CRUD operations inside the admin workspace. */
export function AdminCategoriesPage() {
  const queryClient = useQueryClient();

  const { data: categories = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return Array.isArray(res.data?.categories) ? res.data.categories : [];
    },
    staleTime: 15_000,
  });

  const [modalState, dispatchModal] = useReducer(
    entityDialogReducer,
    EMPTY_FORM,
    createEntityDialogState
  );
  const {
    mode: modalMode,
    submitPhase,
    entity: editingCategory,
    formState,
    fieldErrors,
    serverError: formServerError,
  } = modalState;
  const dialogOpen = modalMode !== 'closed';
  const submitting = submitPhase !== 'idle';
  const [pageError, setPageError] = useState('');

  const nameInputRef = useRef(null);
  const descriptionInputRef = useRef(null);
  const pageErrorRef = useRef(null);
  const formErrorRef = useRef(null);

  const openCreateModal = () => {
    dispatchModal({ type: 'OPEN_CREATE', emptyForm: EMPTY_FORM });
  };

  const openEditModal = (category) => {
    dispatchModal({
      type: 'OPEN_EDIT',
      entity: category,
      formState: {
        name: category.name || '',
        description: category.description || '',
      },
    });
  };

  const invalidateCategoryCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['landing-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
    ]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    const validation = validateCategoryForm(formState);
    if (!validation.isValid) {
      dispatchModal({ type: 'VALIDATION_ERROR', errors: validation.errors });
      if (validation.errors.name) {
        nameInputRef.current?.focus();
      } else if (validation.errors.description) {
        descriptionInputRef.current?.focus();
      }
      return;
    }

    dispatchModal({ type: 'START_SUBMIT', phase: 'saving' });
    try {
      if (editingCategory) {
        await api.patch(
          `/categories/${encodeURIComponent(String(editingCategory._id))}`,
          validation.clean
        );
      } else {
        await api.post('/categories', validation.clean);
      }

      await invalidateCategoryCaches();
      setPageError('');
      dispatchModal({ type: 'SUBMIT_SUCCESS', emptyForm: EMPTY_FORM });
      await alertSuccess({
        title: editingCategory ? 'Category updated' : 'Category created',
        text: `"${validation.clean.name}" has been saved to the catalog.`,
      });
    } catch (err) {
      dispatchModal({
        type: 'SUBMIT_ERROR',
        error: extractAdminError(err, 'Could not save category.'),
      });
      requestAnimationFrame(() => formErrorRef.current?.focus());
    }
  };

  const handleDelete = async (category) => {
    setPageError('');
    const confirmed = await confirmDialog({
      title: `Delete "${category.name}"?`,
      text: 'Categories currently assigned to products cannot be deleted.',
      confirmButtonText: 'Delete category',
      cancelButtonText: 'Cancel',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.delete(`/categories/${encodeURIComponent(String(category._id))}`);
      await invalidateCategoryCaches();
      await alertSuccess({
        title: 'Category deleted',
        text: `"${category.name}" was removed.`,
      });
    } catch (err) {
      setPageError(extractAdminError(err, 'Could not delete category.'));
      requestAnimationFrame(() => pageErrorRef.current?.focus());
    }
  };

  return (
    <AdminSidebarShell activePath="/admin/categories">
      <div className="space-y-6">
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl text-ink sm:text-4xl">Category Management</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Organize stockroom items into searchable product categories.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            icon={<HugeiconsIcon icon={Add01Icon} size={17} strokeWidth={1.9} />}
            onClick={openCreateModal}
          >
            Add category
          </Button>
        </header>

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
          <div className="space-y-3" aria-busy="true" aria-label="Loading categories">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-20 animate-pulse rounded-[var(--radius-lg)] bg-surface-muted"
              />
            ))}
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft p-6 text-center"
          >
            <p className="text-sm font-medium text-danger">
              {extractAdminError(error, 'Failed to load categories.')}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center">
            <p className="text-sm text-ink-muted">No product categories created yet.</p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Product categories">
            {categories.map((cat) => (
              <li
                key={cat._id}
                className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-xl text-ink">{cat.name}</h2>
                    {cat.slug && <Badge variant="peach">{cat.slug}</Badge>}
                  </div>
                  {cat.description && (
                    <p className="text-sm text-ink-muted">{cat.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Edit ${cat.name}`}
                    icon={<HugeiconsIcon icon={PencilEdit02Icon} size={15} strokeWidth={1.8} />}
                    onClick={() => openEditModal(cat)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    aria-label={`Delete ${cat.name}`}
                    icon={<HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={1.8} />}
                    onClick={() => handleDelete(cat)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && dispatchModal({ type: 'CLOSE' })}>
        <DialogContent title={editingCategory ? 'Edit Category' : 'New Category'}>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
              <label htmlFor="category-name" className="mb-1 block text-xs font-medium text-ink">
                Category name
              </label>
              <Input
                ref={nameInputRef}
                id="category-name"
                value={formState.name}
                disabled={submitting}
                aria-invalid={fieldErrors.name ? 'true' : undefined}
                aria-describedby={fieldErrors.name ? 'category-name-error' : undefined}
                onChange={(e) =>
                  dispatchModal({ type: 'SET_FIELD', field: 'name', value: e.target.value })
                }
              />
              {fieldErrors.name && (
                <p id="category-name-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="category-description" className="mb-1 block text-xs font-medium text-ink">
                Description
              </label>
              <textarea
                ref={descriptionInputRef}
                id="category-description"
                rows={3}
                value={formState.description}
                disabled={submitting}
                aria-invalid={fieldErrors.description ? 'true' : undefined}
                aria-describedby={fieldErrors.description ? 'category-description-error' : undefined}
                onChange={(e) =>
                  dispatchModal({
                    type: 'SET_FIELD',
                    field: 'description',
                    value: e.target.value,
                  })
                }
                className="w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
              />
              {fieldErrors.description && (
                <p id="category-description-error" className="mt-1 text-xs text-danger">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => dispatchModal({ type: 'CLOSE' })}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : editingCategory
                    ? 'Save changes'
                    : 'Create category'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AdminSidebarShell>
  );
}
