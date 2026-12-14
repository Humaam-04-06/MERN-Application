import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  Search01Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminSidebarShell } from '../../components/admin/AdminSidebarShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog, DialogContent } from '../../components/ui/Dialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { extractAdminError } from '../../lib/adminValidation.js';
import { api } from '../../lib/api.js';
import { formatOrderDate, formatPrice } from '../../lib/formatters.js';
import { alertSuccess, confirmDialog } from '../../lib/sweetAlert.js';

const PAGE_SIZE = 20;
const MAX_PAGE = 1000;
const VALID_ROLES = new Set(['user', 'admin']);
const VALID_ACCOUNT_STATES = new Set(['active', 'inactive']);

/** Lists registered users with URL-synced filtering, account inspection, activation, and safe deletion. */
export function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useAuth();
  const queryClient = useQueryClient();

  const rawRole = searchParams.get('role') || '';
  const roleFilter = VALID_ROLES.has(rawRole) ? rawRole : '';
  const rawActive = searchParams.get('status') || '';
  const activeFilter = VALID_ACCOUNT_STATES.has(rawActive) ? rawActive : '';
  const urlSearch = (searchParams.get('search') || '').trim().slice(0, 80);
  const rawPageParam = searchParams.get('page');
  const parsedPage = Number(rawPageParam || 1);
  const page =
    Number.isInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, MAX_PAGE) : 1;

  const isAdmin = auth.user?.role === 'admin';
  const adminScope = auth.user?.id || 'anon';

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [inspectUserId, setInspectUserId] = useState(null);
  const [pageError, setPageError] = useState('');
  const [busyUserId, setBusyUserId] = useState('');

  const pageErrorRef = useRef(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  // Canonicalize invalid filter/page URL params cleanly.
  useEffect(() => {
    const rawSearchParam = searchParams.get('search');
    const hasInvalidRole = Boolean(rawRole && !roleFilter);
    const hasInvalidStatus = Boolean(rawActive && !activeFilter);
    const hasInvalidPage =
      rawPageParam !== null &&
      (!Number.isInteger(parsedPage) || parsedPage < 1 || parsedPage > MAX_PAGE || page === 1);
    const hasUncanonicalSearch = rawSearchParam !== null && rawSearchParam !== urlSearch;

    if (!hasInvalidRole && !hasInvalidStatus && !hasInvalidPage && !hasUncanonicalSearch) return;

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (hasInvalidRole) next.delete('role');
        if (hasInvalidStatus) next.delete('status');
        if (hasUncanonicalSearch) {
          if (urlSearch) next.set('search', urlSearch);
          else next.delete('search');
        }
        if (page <= 1) next.delete('page');
        else next.set('page', String(page));
        return next;
      },
      { replace: true }
    );
  }, [
    rawRole,
    roleFilter,
    rawActive,
    activeFilter,
    rawPageParam,
    parsedPage,
    page,
    urlSearch,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim().slice(0, 80);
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
    queryKey: ['admin-users', adminScope, urlSearch, roleFilter, activeFilter, page],
    queryFn: async () => {
      const params = {
        page,
        pageSize: PAGE_SIZE,
        ...(urlSearch ? { search: urlSearch } : {}),
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(activeFilter === 'active'
          ? { isActive: true }
          : activeFilter === 'inactive'
            ? { isActive: false }
            : {}),
      };
      const res = await api.get('/admin/users', { params });
      return res.data;
    },
    enabled: isAdmin,
    placeholderData: (prev) => prev,
    staleTime: 10_000,
  });

  const {
    data: userDetail,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    error: detailError,
  } = useQuery({
    queryKey: ['admin-user-detail', adminScope, inspectUserId],
    queryFn: async () => {
      const res = await api.get(`/admin/users/${encodeURIComponent(String(inspectUserId))}`);
      return res.data;
    },
    enabled: Boolean(inspectUserId) && isAdmin,
    retry: false,
  });

  const users = Array.isArray(data?.data) ? data.data : [];
  const pagination = data?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  };

  useEffect(() => {
    if (!isLoading && data && page > pagination.totalPages && pagination.totalPages >= 1) {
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
  }, [isLoading, data, page, pagination.totalPages, setSearchParams]);

  const invalidateUsers = async (targetId) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-user-detail', adminScope, targetId] }),
    ]);
  };

  const handleToggleStatus = async (user) => {
    const userId = String(user._id || user.id);
    const nextActive = !user.isActive;
    setPageError('');

    const confirmed = await confirmDialog({
      title: `${nextActive ? 'Activate' : 'Deactivate'} ${user.name}?`,
      text: nextActive
        ? 'This restores sign-in access for this account.'
        : 'Existing sessions will be invalidated and sign-in blocked.',
      confirmButtonText: nextActive ? 'Activate user' : 'Deactivate user',
      cancelButtonText: 'Cancel',
      danger: !nextActive,
    });
    if (!confirmed) return;

    setBusyUserId(userId);
    try {
      await api.patch(`/admin/users/${encodeURIComponent(userId)}/status`, {
        isActive: nextActive,
      });
      await invalidateUsers(userId);
      await alertSuccess({
        title: nextActive ? 'Account activated' : 'Account deactivated',
        text: `${user.name} is now ${nextActive ? 'active' : 'deactivated'}.`,
      });
    } catch (err) {
      setPageError(extractAdminError(err, 'Could not update user account status.'));
      requestAnimationFrame(() => pageErrorRef.current?.focus());
    } finally {
      setBusyUserId('');
    }
  };

  const handleDeleteUser = async (user) => {
    const userId = String(user._id || user.id);
    setPageError('');

    const confirmed = await confirmDialog({
      title: `Delete ${user.name}?`,
      text: 'Accounts with existing order history cannot be deleted and should be deactivated instead.',
      confirmButtonText: 'Delete account',
      cancelButtonText: 'Keep account',
      danger: true,
    });
    if (!confirmed) return;

    setBusyUserId(userId);
    try {
      await api.delete(`/admin/users/${encodeURIComponent(userId)}`);
      if (inspectUserId === userId) {
        setInspectUserId(null);
      }
      await invalidateUsers(userId);
      await alertSuccess({
        title: 'Account deleted',
        text: `${user.name} was permanently removed.`,
      });
    } catch (err) {
      setPageError(extractAdminError(err, 'Could not delete user account.'));
      requestAnimationFrame(() => pageErrorRef.current?.focus());
    } finally {
      setBusyUserId('');
    }
  };

  const currentAdminId = String(auth.user?.id || auth.user?._id || '');
  const hasFilters = Boolean(urlSearch || roleFilter || activeFilter);

  return (
    <AdminSidebarShell activePath="/admin/users">
      <div className="space-y-6">
        <header className="border-b border-border pb-6">
          <h1 className="font-display text-3xl text-ink sm:text-4xl">User Management</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Inspect customer accounts, review spending totals, and manage account access.
          </p>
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
              aria-label="Search users by name or email"
              placeholder="Search by name or email..."
              maxLength={80}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              const value = e.target.value;
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (value) next.set('role', value);
                else next.delete('role');
                next.delete('page');
                return next;
              });
            }}
            className="h-10 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <option value="">All roles</option>
            <option value="user">Customers</option>
            <option value="admin">Admins</option>
          </select>

          <select
            aria-label="Filter by account status"
            value={activeFilter}
            onChange={(e) => {
              const value = e.target.value;
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (value) next.set('status', value);
                else next.delete('status');
                next.delete('page');
                return next;
              });
            }}
            className="h-10 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <option value="">All statuses</option>
            <option value="active">Active only</option>
            <option value="inactive">Deactivated only</option>
          </select>
        </div>

        <p role="status" aria-live="polite" className="sr-only">
          {isFetching && !isLoading ? 'Updating user directory...' : ''}
        </p>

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
          <div className="space-y-3" aria-busy="true" aria-label="Loading users">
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
              {extractAdminError(error, 'Failed to load users.')}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center">
            <p className="text-sm text-ink-muted">No user accounts match the current filters.</p>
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
            <ul className="space-y-3" aria-label="Registered users">
              {users.map((user) => {
                const userId = String(user._id || user.id);
                const isSelf = currentAdminId && userId === currentAdminId;
                const isAdminRole = user.role === 'admin';
                const rowBusy = busyUserId === userId;

                return (
                  <li
                    key={userId}
                    className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl text-ink">{user.name}</h2>
                        <Badge variant={isAdminRole ? 'accent' : 'peach'}>
                          {isAdminRole ? 'Admin' : 'Customer'}
                        </Badge>
                        <Badge variant={user.isActive ? 'primary' : 'danger'}>
                          {user.isActive ? 'Active' : 'Deactivated'}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {user.email} · Joined {formatOrderDate(user.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Inspect user ${user.name}`}
                        icon={<HugeiconsIcon icon={ViewIcon} size={15} strokeWidth={1.8} />}
                        onClick={() => setInspectUserId(userId)}
                      >
                        Inspect
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSelf || rowBusy}
                        aria-label={`${user.isActive ? 'Deactivate' : 'Activate'} ${user.name}`}
                        onClick={() => handleToggleStatus(user)}
                      >
                        {user.isActive ? 'Deactivate' : 'Activate'}
                      </Button>

                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={isSelf || isAdminRole || rowBusy}
                        aria-label={`Delete ${user.name}`}
                        icon={<HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={1.8} />}
                        onClick={() => handleDeleteUser(user)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {pagination.totalPages > 1 && (
              <nav
                aria-label="Admin user pagination"
                className="flex items-center justify-between border-t border-border pt-4"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  icon={<HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={1.8} />}
                  onClick={() =>
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      const target = Math.max(1, page - 1);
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
                  disabled={page >= pagination.totalPages}
                  icon={<HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={1.8} />}
                  onClick={() =>
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      next.set('page', String(Math.min(pagination.totalPages, page + 1)));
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

      <Dialog open={Boolean(inspectUserId)} onOpenChange={(open) => !open && setInspectUserId(null)}>
        <DialogContent title={userDetail?.user?.name || 'Account Details'}>
          {isLoadingDetail ? (
            <div className="space-y-3 py-4" aria-busy="true">
              <div className="h-5 w-1/2 animate-pulse rounded bg-surface-muted" />
              <div className="h-16 w-full animate-pulse rounded bg-surface-muted" />
            </div>
          ) : isDetailError ? (
            <div role="alert" className="space-y-3 rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger">
              <p>{extractAdminError(detailError, 'Could not load user profile.')}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setInspectUserId(null)}>
                Dismiss
              </Button>
            </div>
          ) : userDetail?.user ? (
            <div className="space-y-4 text-sm">
              <dl className="grid grid-cols-2 gap-3 border-b border-border pb-4">
                <div>
                  <dt className="text-xs text-ink-muted">Email</dt>
                  <dd className="mt-0.5 break-all font-medium text-ink">{userDetail.user.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Phone</dt>
                  <dd className="mt-0.5 font-medium text-ink tabular-nums">
                    {userDetail.user.phone || 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Email Verified</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {userDetail.user.isVerified || userDetail.user.isEmailVerified ? 'Yes' : 'No'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">2FA Security</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {userDetail.user.mfaEnabled
                      ? String(userDetail.user.mfaMethod || 'email').toUpperCase()
                      : 'Off'}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-border bg-bg p-4 tabular-nums">
                <div>
                  <p className="text-xs text-ink-muted">Completed/Active Orders</p>
                  <p className="mt-1 font-display text-2xl text-ink">
                    {userDetail.orderSummary?.totalOrders ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-muted">Total Spent</p>
                  <p className="mt-1 font-display text-2xl text-primary">
                    {formatPrice(userDetail.orderSummary?.totalSpent ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </AdminSidebarShell>
  );
}
