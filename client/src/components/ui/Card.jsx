import { cn } from '../../lib/cn.js';

export function Card({ className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-lg)] border border-border bg-surface text-ink',
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn('p-5 pb-3', className)} {...props} />;
}

export function CardTitle({ className, ...props }) {
  return <h3 className={cn('text-xl font-normal tracking-tight', className)} {...props} />;
}

export function CardContent({ className, ...props }) {
  return <div className={cn('p-5 pt-0', className)} {...props} />;
}
