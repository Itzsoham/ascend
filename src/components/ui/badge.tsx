import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium leading-tight',
  {
    variants: {
      variant: {
        default:
          'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]',
        accent:
          'border-[var(--border-strong)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-mono-tabular',
        success:
          'border-[var(--status-success)] bg-[var(--status-success-bg)] text-[var(--status-success)]',
        warning: 'border-[var(--status-warn)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]',
        danger:
          'border-[var(--status-danger)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
        rest: 'border-[var(--status-rest)] bg-[var(--status-rest-bg)] text-[var(--status-rest)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
