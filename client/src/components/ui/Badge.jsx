import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn.js';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium',
  {
    variants: {
      variant: {
        default: 'bg-surface-muted text-ink',
        primary: 'bg-primary text-primary-ink',
        accent: 'bg-accent text-accent-ink',
        peach: 'bg-surface-accent text-ink',
        danger: 'bg-danger-soft text-danger',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
