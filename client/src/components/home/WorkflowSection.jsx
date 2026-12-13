import { DashboardBrowsingIcon, PackageSentIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext.jsx';
import { useFocusPreservingSelection } from '../../hooks/useFocusPreservingSelection.js';
import { Button } from '../ui/Button.jsx';

const CUSTOMER_ITEMS = [
  {
    index: '01',
    title: 'Verified account access',
    detail: 'Sign up with an email verification link, recover passwords securely, and keep HTTP-only sessions.',
  },
  {
    index: '02',
    title: 'Search and category browsing',
    detail: 'Search products by name, filter by category, and verify exact available stock before adding items.',
  },
  {
    index: '03',
    title: 'Cart and tracked checkout',
    detail: 'Adjust cart quantities freely and submit orders validated against live warehouse inventory.',
  },
  {
    index: '04',
    title: 'Order history and profile',
    detail: 'Review placed orders, follow status progress, and update profile details or passwords.',
  },
];

const ADMIN_ITEMS = [
  {
    index: '01',
    title: 'Dashboard totals and stats',
    detail: 'Monitor registered users, active products, order status counts, and basic sales figures.',
  },
  {
    index: '02',
    title: 'Product and image management',
    detail: 'Create, edit, search, filter, and remove inventory items with Cloudinary image uploads.',
  },
  {
    index: '03',
    title: 'Category organization',
    detail: 'Create, update, and remove product categories across the catalog.',
  },
  {
    index: '04',
    title: 'Order and account controls',
    detail: 'Update order statuses across fulfillment stages and activate, deactivate, or remove users.',
  },
];

const ORDER_STAGES = [
  {
    key: 'Pending',
    note: 'Order received and inventory reserved while awaiting staff review.',
  },
  {
    key: 'Processing',
    note: 'Items are picked and packed inside the stockroom before dispatch.',
  },
  {
    key: 'Shipped',
    note: 'Parcel is dispatched and the customer receives a progress notification by email.',
  },
  {
    key: 'Delivered',
    note: 'Delivery is recorded in order history for both shopper and staff.',
  },
  {
    key: 'Cancelled',
    note: 'Order closes and reserved stock is returned to active catalog inventory.',
  },
];

const ORDER_STAGE_KEYS = ORDER_STAGES.map((stage) => stage.key);

export function WorkflowSection() {
  const [selectedStage, setSelectedStage] = useState(ORDER_STAGES[0].key);
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const isHydrating = Boolean(authCtx?.loading);
  const isAdmin = user?.role === 'admin';

  const {
    containerRef: stageBarRef,
    selectWithFocus: selectStage,
    handleGroupKeyDown: handleStageKeyDown,
  } = useFocusPreservingSelection(selectedStage, setSelectedStage, {
    attrName: 'data-stage-key',
    keys: ORDER_STAGE_KEYS,
  });

  const activeStage = ORDER_STAGES.find((s) => s.key === selectedStage) || ORDER_STAGES[0];

  return (
    <section
      aria-labelledby="workflow-heading"
      className="w-full border-t border-border bg-bg text-ink"
    >
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
        <div className="max-w-2xl space-y-3">
          <h2 id="workflow-heading" className="font-display text-3xl text-primary sm:text-4xl">
            Two desks, one shared ledger
          </h2>
          <p className="text-base text-ink-muted">
            STOW separates shopper ordering from warehouse administration behind server-checked roles and live stock counts.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-8 rounded-[var(--radius-lg)] border border-border bg-surface p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface-muted text-primary">
                    <HugeiconsIcon icon={PackageSentIcon} size={18} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-2xl text-ink">Customer desk</h3>
                </div>
                <span className="text-xs text-ink-muted">Ordering &amp; history</span>
              </div>

              <ol className="divide-y divide-border">
                {CUSTOMER_ITEMS.map((item) => (
                  <li key={item.index} className="grid grid-cols-[2rem_1fr] gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="pt-0.5 text-sm text-primary tabular-nums">{item.index}</span>
                    <div className="space-y-0.5">
                      <p className="text-base text-ink">{item.title}</p>
                      <p className="text-sm text-ink-muted">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="space-y-3 rounded-[var(--radius-md)] border border-border bg-surface-muted/35 p-4">
                <p className="text-xs text-ink-muted">Tracked order lifecycle</p>
                <div
                  ref={stageBarRef}
                  role="group"
                  aria-label="Inspect order lifecycle statuses"
                  aria-controls="order-stage-detail"
                  onKeyDown={handleStageKeyDown}
                  className="flex flex-wrap gap-2"
                >
                  {ORDER_STAGES.map((stage) => {
                    const isSelected = stage.key === selectedStage;
                    return (
                      <Button
                        key={stage.key}
                        data-stage-key={stage.key}
                        variant={isSelected ? 'primary' : 'outline'}
                        size="sm"
                        aria-pressed={isSelected}
                        onClick={() => selectStage(stage.key)}
                      >
                        {stage.key}
                      </Button>
                    );
                  })}
                </div>
                <p
                  id="order-stage-detail"
                  data-testid="order-stage-detail"
                  role="status"
                  aria-live="polite"
                  className="text-sm text-ink"
                >
                  {activeStage.note}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
              {isHydrating ? (
                <div
                  aria-busy="true"
                  aria-label="Checking session"
                  className="h-11 w-40 rounded-full border border-border bg-surface-muted/50"
                />
              ) : user ? (
                <>
                  <Button asChild variant={isAdmin ? 'outline' : 'primary'} size="md">
                    <Link to={isAdmin ? '/products' : '/dashboard'}>
                      {isAdmin ? 'View storefront' : 'Open dashboard'}
                    </Link>
                  </Button>
                  {!isAdmin && (
                    <Button asChild variant="outline" size="md">
                      <Link to="/orders">View my orders</Link>
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Button asChild variant="primary" size="md">
                    <Link to="/register">Create account</Link>
                  </Button>
                  <Button asChild variant="outline" size="md">
                    <Link to="/login">Sign in</Link>
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-8 rounded-[var(--radius-lg)] border border-border bg-surface-muted/45 p-6 sm:p-8 lg:col-span-5">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface text-primary">
                    <HugeiconsIcon icon={DashboardBrowsingIcon} size={18} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-2xl text-ink">Admin console</h3>
                </div>
                <span className="text-xs text-ink-muted">Staff control</span>
              </div>

              <ol className="divide-y divide-border">
                {ADMIN_ITEMS.map((item) => (
                  <li key={item.index} className="grid grid-cols-[2rem_1fr] gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="pt-0.5 text-sm text-primary tabular-nums">{item.index}</span>
                    <div className="space-y-0.5">
                      <p className="text-base text-ink">{item.title}</p>
                      <p className="text-sm text-ink-muted">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border-t border-border pt-5">
              {isHydrating ? (
                <div
                  aria-busy="true"
                  aria-label="Checking session"
                  className="h-11 w-40 rounded-full border border-border bg-surface/60"
                />
              ) : isAdmin ? (
                <Button asChild variant="primary" size="md">
                  <Link to="/admin">Open Admin Console</Link>
                </Button>
              ) : user ? (
                <p className="text-sm text-ink-muted">
                  Signed in as customer. The admin console requires a staff account.
                </p>
              ) : (
                <Button asChild variant="outline" size="md">
                  <Link to="/login" state={{ from: '/admin' }}>
                    Sign in as admin
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
