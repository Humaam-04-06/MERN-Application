import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  PackageOpenIcon,
  TruckDeliveryIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Badge } from '../ui/Badge.jsx';

export const ORDER_STATUS_OPTIONS = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
export const ORDER_TIMELINE_STEPS = ['Pending', 'Processing', 'Shipped', 'Delivered'];

const STATUS_META = {
  Pending: { variant: 'peach', icon: Clock01Icon },
  Processing: { variant: 'accent', icon: PackageOpenIcon },
  Shipped: { variant: 'default', icon: TruckDeliveryIcon },
  Delivered: { variant: 'primary', icon: CheckmarkCircle02Icon },
  Cancelled: { variant: 'danger', icon: Cancel01Icon },
};

/** Renders a semantic badge paired with status iconography for an order lifecycle state. */
export function OrderStatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.Pending;
  return (
    <Badge variant={meta.variant} className="gap-1.5 px-3 py-1 text-xs">
      <HugeiconsIcon icon={meta.icon} size={13} strokeWidth={1.9} aria-hidden="true" />
      <span>{status || 'Pending'}</span>
    </Badge>
  );
}
