import { cn } from '../../lib/cn.js';

export function Skeleton({ className, ...props }) {
  return (
    <div
      className={cn('animate-pulse rounded-[var(--radius-md)] bg-surface-muted', className)}
      {...props}
    />
  );
}
