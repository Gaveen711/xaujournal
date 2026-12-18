import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * Presentation-only adaptation of the supplied Analytics Bento reference.
 * Slots retain the application's charts, formatting, controls and data owners.
 * A container query stacks the panels when the trade form narrows the workspace.
 */
export function AnalyticsBento({ className, children, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('analytics-bento', className)} {...props}>
      {children}
    </div>
  );
}
